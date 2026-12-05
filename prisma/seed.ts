// Зарежда демо данните: `npm run db:seed` (или `npm run db:reset` за чиста база).
import 'dotenv/config';
import path from 'node:path';
import { PrismaLibSql } from '@prisma/adapter-libsql';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '../src/generated/prisma/client';
import { bboxOf } from '../src/lib/geo';
import type { ZoneGeometry } from '../src/types/geo';
import { priceFor } from '../src/lib/pricing';
import { sofiaParts, sofiaToUtc, addDays } from '../src/lib/time';
import { BURGAS_ZONES, DEMO_PASSWORD, MUNICIPALITIES, OTHER_PLATES, ZONES } from './seed-data';
import { demoSeedAllowed } from './seed-guard';

function createClient() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  if (/^postgres(ql)?:\/\//i.test(url)) return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  const m = /^file:(.+)$/i.exec(url);
  const file = m && !path.isAbsolute(m[1]) ? path.join(process.cwd(), m[1]).split(path.sep).join('/') : null;
  const resolved = file ? `file:${/^[A-Za-z]:/.test(file) ? '///' : ''}${file}` : url;
  return new PrismaClient({ adapter: new PrismaLibSql({ url: resolved }) });
}

const prisma = createClient();

/** Детерминиран генератор (mulberry32) — едни и същи данни при всяко пускане. */
function rng(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MINUTE = 60_000;

async function main() {
  if (BURGAS_ZONES.length === 0) {
    throw new Error('Липсва prisma/data/burgas-zones.json — първо генерирайте зоните на Бургас (scripts/burgas-zones).');
  }
  console.log('Изчистване на старите данни…');
  await prisma.payment.deleteMany();
  await prisma.parkingSession.deleteMany();
  await prisma.vehicle.deleteMany();
  await prisma.user.deleteMany();
  await prisma.holiday.deleteMany();
  await prisma.zone.deleteMany();
  await prisma.municipality.deleteMany();

  const municipalities = new Map<string, string>();
  for (const m of MUNICIPALITIES) {
    const row = await prisma.municipality.create({ data: { ...m, isDemo: m.slug !== 'burgas' } });
    municipalities.set(m.slug, row.id);
  }

  const zoneIds: string[] = [];
  const mainZones: { id: string; price: number; step: number; sms: boolean }[] = [];
  for (const z of ZONES) {
    const polygon: ZoneGeometry = z.geometry ?? { type: 'Polygon', coordinates: [z.ring] };
    const bbox = bboxOf(polygon);
    const row = await prisma.zone.create({
      data: {
        municipalityId: municipalities.get(z.municipality)!,
        name: z.name,
        nameEn: z.nameEn,
        color: z.color,
        polygon: JSON.stringify(polygon),
        ...bbox,
        priceCentsPerHour: z.priceCentsPerHour,
        maxMinutes: z.maxMinutes,
        stepMinutes: z.stepMinutes,
        schedule: JSON.stringify(z.schedule),
        supportsSms: z.sms !== null,
        supportsDirect: z.direct,
        smsNumber: z.sms,
        smsFormat: z.sms ? '{plate}' : null,
        smsMinutesPerMessage: z.sms ? 60 : null,
        isActive: true,
        isDemo: true,
        dataStatus: z.dataStatus,
        district: z.district ?? null,
        districtEn: z.districtEn ?? null,
        shortName: z.shortName ?? null,
        shortNameEn: z.shortNameEn ?? null,
      },
    });
    zoneIds.push(row.id);
    if (z.municipality === 'burgas') {
      mainZones.push({ id: row.id, price: z.priceCentsPerHour, step: z.stepMinutes, sms: z.sms !== null });
    }
  }

  // Официалните празници се изчисляват в src/lib/holidays.ts — таблицата Holiday остава за допълнителни почивни дни.

  if (!demoSeedAllowed(process.env)) {
    console.log('Production (NODE_ENV=production) без ALLOW_DEMO_SEED=true: демо акаунтите, колите и паркиранията НЕ се създават.');
    console.log(`Готово: ${MUNICIPALITIES.length} общини, ${zoneIds.length} зони, без демо акаунти.`);
    return;
  }

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const user = await prisma.user.create({
    data: { email: 'user@demo.bg', name: 'Демо Потребител', passwordHash, role: 'user' },
  });
  await prisma.user.create({
    data: { email: 'admin@demo.bg', name: 'Демо Админ (Бургас)', passwordHash, role: 'admin', municipalityId: municipalities.get('burgas') },
  });
  await prisma.user.create({
    data: { email: 'inspector@demo.bg', name: 'Демо Контрольор', passwordHash, role: 'inspector' },
  });

  const family = await prisma.vehicle.create({ data: { userId: user.id, plate: 'CB1234AB', nickname: 'Семейна' } });
  const work = await prisma.vehicle.create({ data: { userId: user.id, plate: 'A1234KH', nickname: 'Служебна' } });

  // Други шофьори (без вход) — само за да има данни в таблото и при контрольора.
  const others = await prisma.user.create({
    data: { email: 'drivers@demo.bg', name: 'Демо шофьори', passwordHash, role: 'user' },
  });
  const otherVehicles = [];
  for (const plate of OTHER_PLATES) {
    otherVehicles.push(await prisma.vehicle.create({ data: { userId: others.id, plate } }));
  }

  const random = rng(20261130);
  const now = new Date();
  const today = sofiaParts(now).date;
  let n = 0;

  async function addSession(opts: {
    userId: string;
    vehicle: { id: string; plate: string };
    zone: { id: string; price: number };
    method: 'CARD' | 'SMS';
    startAt: Date;
    minutes: number;
  }) {
    n += 1;
    const endAt = new Date(opts.startAt.getTime() + opts.minutes * MINUTE);
    const amount = priceFor(opts.zone.price, opts.minutes);
    await prisma.parkingSession.create({
      data: {
        userId: opts.userId,
        vehicleId: opts.vehicle.id,
        zoneId: opts.zone.id,
        plate: opts.vehicle.plate,
        method: opts.method,
        status: 'ACTIVE',
        startAt: opts.startAt,
        endAt,
        amountCents: amount,
        idempotencyKey: `seed-session-${n}`,
        // Активните сега заключват колата (една активна сесия на кола), както при истинско паркиране.
        activeKey: endAt > now ? `${opts.userId}:${opts.vehicle.plate}` : null,
        createdAt: opts.startAt,
        payments: {
          create: {
            kind: 'START',
            provider: opts.method === 'CARD' ? 'MOCK' : 'SMS',
            status: opts.method === 'CARD' ? 'SUCCEEDED' : 'DECLARED',
            amountCents: amount,
            minutes: opts.minutes,
            idempotencyKey: `seed-payment-${n}`,
            paidAt: opts.startAt,
            createdAt: opts.startAt,
          },
        },
      },
    });
  }

  // Около 60 минали паркирания в зоните на Бургас за последните 14 дни (в работни дни, 09:00–17:00).
  for (let d = 14; d >= 1; d--) {
    const date = addDays(today, -d);
    const dow = new Date(`${date}T12:00:00Z`).getUTCDay();
    // Платените зони в Бургас работят в работни дни (зелената е платена и през уикенда само през лятото).
    if (dow === 0 || dow === 6) continue;
    const count = 4 + Math.floor(random() * 3);
    for (let i = 0; i < count; i++) {
      const zone = mainZones[Math.floor(random() * mainZones.length)];
      const vehicle = otherVehicles[Math.floor(random() * otherVehicles.length)];
      const startMin = 9 * 60 + Math.floor(random() * 8) * 60;
      await addSession({
        userId: others.id,
        vehicle,
        zone,
        method: zone.sms && random() < 0.35 ? 'SMS' : 'CARD',
        startAt: sofiaToUtc(date, startMin),
        minutes: (1 + Math.floor(random() * 3)) * 60,
      });
    }
  }

  // История на демо потребителя (8 паркирания).
  for (let i = 0; i < 8; i++) {
    const date = addDays(today, -(2 + i * 2));
    const zone = mainZones[i % mainZones.length];
    await addSession({
      userId: user.id,
      vehicle: i % 3 === 2 ? work : family,
      zone,
      method: i % 4 === 3 && zone.sms ? 'SMS' : 'CARD',
      startAt: sofiaToUtc(date, 10 * 60 + (i % 4) * 60),
      minutes: i % 2 === 0 ? 60 : 120,
    });
  }

  // Две паркирания, активни в момента — за контрольора и „Активни сега“ в таблото.
  // И двете остават активни поне 85 минути след зареждането: демото и пълното e2e пускане (×3 трае до ~40 мин)
  // не бива да зависят от това колко бързо е минало времето. По-рано SMS сесията изтичаше след 25 мин.
  await addSession({
    userId: others.id, vehicle: otherVehicles[0], zone: mainZones[0], method: 'CARD',
    startAt: new Date(now.getTime() - 20 * MINUTE), minutes: 120,
  });
  await addSession({
    userId: others.id, vehicle: otherVehicles[1], zone: mainZones[1], method: 'SMS',
    startAt: new Date(now.getTime() - 35 * MINUTE), minutes: 120,
  });

  console.log(`Готово: ${MUNICIPALITIES.length} общини, ${zoneIds.length} зони, ${n} паркирания.`);
  console.log(`Демо акаунти (парола ${DEMO_PASSWORD}): user@demo.bg, admin@demo.bg, inspector@demo.bg`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

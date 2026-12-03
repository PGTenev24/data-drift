import 'server-only';
import { GPS_TOLERANCE_METERS, PENDING_TTL_MINUTES, STRIPE_MIN_CENTS } from '@/lib/constants';
import { isNearOrInside } from '@/lib/geo';
import { formatPlate } from '@/lib/plate';
import { parseGeometryJson } from '@/lib/schemas';
import { effectiveStatus, isSmsUndoWindow } from '@/lib/session';
import { buildSmsBody } from '@/lib/sms';
import { sofiaParts, sofiaToUtc } from '@/lib/time';
import type {
  CreateSessionRequest,
  CreateSessionResponse,
  ExtendSessionRequest,
  HistoryResponse,
  PaymentNextStep,
} from '@/types/api';
import type { PaymentMethod } from '@/types/domain';
import type { Prisma } from '@/generated/prisma/client';
import { prisma } from '../db';
import { sessionInclude, toPaymentDTO, toSessionDTO, type SessionFull } from '../dto';
import { env } from '../env';
import { apiError } from '../http';
import { quoteFor, zoneStatus } from './quote';
import { createCheckout, expireCheckout } from './stripe';
import { getZoneRow } from './zones';

const MINUTE = 60_000;
const minutesBetween = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / MINUTE);

async function loadSession(id: string): Promise<SessionFull> {
  const s = await prisma.parkingSession.findUnique({ where: { id }, include: sessionInclude });
  if (!s) throw apiError('NOT_FOUND');
  return s;
}

/** Само сесия на текущия потребител (чужда → NOT_FOUND, без да издаваме, че съществува). */
export async function ownSession(userId: string, id: string): Promise<SessionFull> {
  const s = await prisma.parkingSession.findFirst({ where: { id, userId }, include: sessionInclude });
  if (!s) throw apiError('NOT_FOUND');
  return s;
}

/**
 * Активно паркиране на този номер от същия потребител (във всички зони).
 * Само собствените паркирания: иначе чужд профил с „откраднат“ номер би блокирал плащането на
 * истинския шофьор, а грешката би издала дали някой номер е паркиран в момента.
 */
async function activeForPlate(userId: string, plate: string, now: Date) {
  return prisma.parkingSession.findFirst({
    where: {
      userId,
      plate,
      OR: [
        { status: 'ACTIVE', endAt: { gt: now } },
        { status: 'PENDING', createdAt: { gt: new Date(now.getTime() - PENDING_TTL_MINUTES * MINUTE) } },
      ],
    },
  });
}

/** Ключът на заключването „една активна сесия на кола“ (виж ParkingSession.activeKey). */
export const activeKeyFor = (userId: string, plate: string) => `${userId}:${plate}`;

/**
 * Освобождава заключването на паркирания на тази кола, които вече не са активни (изтекли по време,
 * изоставени чакащи плащания). Изтичането се смята при четене, затова заключването се чисти тук —
 * преди ново паркиране. Активна сесия не се пипа.
 */
async function releaseStaleLocks(key: string, now: Date) {
  await prisma.parkingSession.updateMany({
    where: {
      activeKey: key,
      OR: [
        { status: { notIn: ['ACTIVE', 'PENDING'] } },
        { status: 'ACTIVE', endAt: { lte: now } },
        { status: 'PENDING', createdAt: { lte: new Date(now.getTime() - PENDING_TTL_MINUTES * MINUTE) } },
      ],
    },
    data: { activeKey: null },
  });
}

/** Сигнал вътре в транзакцията на удължаването: друга заявка е променила паркирането междувременно. */
class StaleVersion extends Error {}

function smsStep(zone: { smsNumber: string | null; smsFormat: string | null; dataStatus: string }, plate: string): PaymentNextStep {
  return {
    type: 'OPEN_SMS',
    number: zone.smsNumber ?? '',
    body: buildSmsBody(zone.smsFormat, plate),
    // Официалните SMS номера (Бургас) са истински → реален SMS; останалите са примерни.
    isDemoNumber: zone.dataStatus !== 'OFFICIAL',
  };
}

function describe(s: SessionFull, minutes: number) {
  return `${s.zone.name}, ${s.zone.municipality.name} · ${formatPlate(s.plate)} · ${minutes} min`;
}

/** Плащане с карта: mock (демо) или Stripe Checkout. */
async function cardNextStep(s: SessionFull, paymentId: string, amountCents: number, minutes: number, origin: string): Promise<PaymentNextStep> {
  if (env.paymentProvider === 'MOCK') return { type: 'MOCK_CONFIRM', paymentId };
  const checkout = await createCheckout({
    paymentId,
    sessionId: s.id,
    zoneId: s.zoneId,
    amountCents,
    description: describe(s, minutes),
    origin,
  });
  await prisma.payment.update({ where: { id: paymentId }, data: { providerRef: checkout.id } });
  return { type: 'REDIRECT', url: checkout.url };
}

async function respond(sessionId: string, paymentId: string, next: PaymentNextStep): Promise<CreateSessionResponse> {
  const s = await loadSession(sessionId);
  const p = s.payments.find((x) => x.id === paymentId)!;
  return { session: toSessionDTO(s), payment: toPaymentDTO(p), next };
}

/**
 * Започва паркиране. `attempt` брои повторните опити след сблъсък на уникален ключ:
 * повтаряме само веднъж, за да не се върти заявката безкрайно.
 */
export async function createSession(
  userId: string,
  input: CreateSessionRequest,
  origin: string,
  attempt = 0,
): Promise<CreateSessionResponse> {
  const now = new Date();

  // Повторна заявка със същия ключ (двойно натискане) → същият резултат, без ново плащане.
  const repeat = await prisma.parkingSession.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
    include: sessionInclude,
  });
  if (repeat) {
    if (repeat.userId !== userId) throw apiError('NOT_FOUND');
    const p = repeat.payments[0];
    const next: PaymentNextStep =
      p.status === 'PENDING' && p.provider === 'MOCK'
        ? { type: 'MOCK_CONFIRM', paymentId: p.id }
        : repeat.method === 'SMS'
          ? smsStep(repeat.zone, repeat.plate)
          : { type: 'NONE' };
    return { session: toSessionDTO(repeat), payment: toPaymentDTO(p), next };
  }

  const vehicle = await prisma.vehicle.findFirst({ where: { id: input.vehicleId, userId, deletedAt: null } });
  if (!vehicle) throw apiError('NOT_FOUND');
  const zone = await getZoneRow(input.zoneId);
  if (!zone.isActive) throw apiError('ZONE_INACTIVE');

  const status = await zoneStatus(zone, now);
  if (!status.paidNow) throw apiError('ZONE_FREE_NOW');

  if (input.location?.source === 'GPS') {
    const inside = isNearOrInside(input.location.point, parseGeometryJson(zone.polygon), GPS_TOLERANCE_METERS);
    if (!inside) throw apiError('LOCATION_OUTSIDE_ZONE');
  }

  if (await activeForPlate(userId, vehicle.plate, now)) throw apiError('ACTIVE_SESSION_EXISTS');

  const method: PaymentMethod = input.method;
  const minutes = method === 'SMS' ? (zone.smsMinutesPerMessage ?? 60) : input.minutes;
  const { quote } = await quoteFor(zone, { method, minutes, now });
  if (!quote) throw apiError('INVALID_DURATION');
  if (method === 'CARD' && env.paymentProvider === 'STRIPE' && quote.amountCents < STRIPE_MIN_CENTS) {
    throw apiError('AMOUNT_TOO_SMALL');
  }

  const endAt = new Date(now.getTime() + quote.minutes * MINUTE);
  const isSms = method === 'SMS';
  const lockKey = activeKeyFor(userId, vehicle.plate);
  await releaseStaleLocks(lockKey, now);
  const created = await prisma.parkingSession
    .create({
    data: {
      userId,
      vehicleId: vehicle.id,
      zoneId: zone.id,
      plate: vehicle.plate,
      method,
      // SMS: оптимистично активно веднага (таймерът тръгва). Карта: чака потвърждение на плащането.
      status: isSms ? 'ACTIVE' : 'PENDING',
      startAt: now,
      endAt,
      amountCents: quote.amountCents,
      idempotencyKey: input.idempotencyKey,
      // Уникално: втора едновременна заявка за същата кола (друг ключ, друг раздел) получава P2002.
      activeKey: lockKey,
      payments: {
        create: {
          kind: 'START',
          provider: isSms ? 'SMS' : env.paymentProvider,
          status: isSms ? 'DECLARED' : 'PENDING',
          amountCents: quote.amountCents,
          minutes: quote.minutes,
          idempotencyKey: `${input.idempotencyKey}:start`,
          paidAt: isSms ? now : null,
        },
      },
    },
    include: sessionInclude,
    })
    .catch(async (err: unknown) => {
      if (!isUniqueViolation(err)) throw err;
      // Сблъсък на уникално поле. Ако вече има паркиране със същия ключ — това е втора паралелна заявка
      // със същия ключ: връщаме резултата на първата (един повторен опит). Иначе е заключването на колата:
      // друга заявка (друг раздел, друг ключ) току-що е паркирала същата кола.
      const sameKey = await prisma.parkingSession.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
      if (sameKey && attempt === 0) return null;
      throw apiError('ACTIVE_SESSION_EXISTS');
    });
  if (!created) return createSession(userId, input, origin, attempt + 1);
  const payment = created.payments[0];

  if (isSms) return respond(created.id, payment.id, smsStep(zone, vehicle.plate));
  try {
    const next = await cardNextStep(created, payment.id, quote.amountCents, minutes, origin);
    return respond(created.id, payment.id, next);
  } catch (err) {
    await prisma.$transaction([
      prisma.payment.update({ where: { id: payment.id }, data: { status: 'FAILED' } }),
      prisma.parkingSession.update({ where: { id: created.id }, data: { status: 'CANCELLED', cancelledAt: now, activeKey: null } }),
    ]);
    throw err;
  }
}

/**
 * Удължава паркирането. Добавя и таксува само платено време (виж clipExtendToPaidHours).
 * Записът е в транзакция с проверка на версията на паркирането: две едновременни удължавания не могат
 * да запишат върху едно и също състояние (иначе едното SMS удължаване се губи, а сумата се брои два пъти,
 * или се отварят две плащания с карта над максималния престой). Губещата заявка опитва наново веднъж —
 * тогава вижда новото състояние (новия край или чакащото плащане).
 */
export async function extendSession(
  userId: string,
  id: string,
  input: ExtendSessionRequest,
  origin: string,
  attempt = 0,
): Promise<CreateSessionResponse> {
  const now = new Date();
  const repeat = await prisma.payment.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
  if (repeat) {
    if (repeat.sessionId !== id) throw apiError('NOT_FOUND');
    const s = await ownSession(userId, repeat.sessionId);
    const next: PaymentNextStep =
      repeat.status === 'PENDING' && repeat.provider === 'MOCK'
        ? { type: 'MOCK_CONFIRM', paymentId: repeat.id }
        : repeat.provider === 'SMS'
          ? smsStep(s.zone, s.plate)
          : { type: 'NONE' };
    return { session: toSessionDTO(s), payment: toPaymentDTO(repeat), next };
  }

  const s = await ownSession(userId, id);
  if (effectiveStatus(s.status, s.endAt, s.createdAt, now) !== 'ACTIVE') throw apiError('SESSION_NOT_ACTIVE');
  if (s.payments.some((p) => p.status === 'PENDING' && now.getTime() - p.createdAt.getTime() < PENDING_TTL_MINUTES * MINUTE)) {
    throw apiError('PAYMENT_PENDING');
  }
  const status = await zoneStatus(s.zone, now);
  if (!status.paidNow) throw apiError('ZONE_FREE_NOW');

  // Удължаването е винаги със същия начин на плащане като паркирането. Иначе паркиране с карта,
  // удължено с непроверен SMS, щеше да изглежда на контрольора като изцяло платено с карта.
  const method = s.method as PaymentMethod;
  const minutes = method === 'SMS' ? (s.zone.smsMinutesPerMessage ?? 60) : input.minutes;
  const { quote } = await quoteFor(s.zone, {
    method,
    minutes,
    now,
    extend: { from: s.endAt, usedMinutes: minutesBetween(s.startAt, s.endAt) },
  });
  if (!quote) throw apiError('INVALID_DURATION');
  if (method === 'CARD' && env.paymentProvider === 'STRIPE' && quote.amountCents < STRIPE_MIN_CENTS) {
    throw apiError('AMOUNT_TOO_SMALL');
  }

  const isSms = method === 'SMS';
  let payment;
  try {
    payment = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      // Версията (и при SMS — новият край) се записват само ако никой не е променил паркирането междувременно.
      const bumped = await tx.parkingSession.updateMany({
        where: { id: s.id, version: s.version },
        data: {
          version: { increment: 1 },
          ...(isSms ? { endAt: new Date(quote.endAt), amountCents: { increment: quote.amountCents } } : {}),
        },
      });
      if (bumped.count === 0) throw new StaleVersion();
      return tx.payment.create({
        data: {
          sessionId: s.id,
          kind: 'EXTEND',
          provider: isSms ? 'SMS' : env.paymentProvider,
          status: isSms ? 'DECLARED' : 'PENDING',
          amountCents: quote.amountCents,
          minutes: quote.minutes,
          idempotencyKey: input.idempotencyKey,
          paidAt: isSms ? now : null,
        },
      });
    });
  } catch (err) {
    // Същият ключ от паралелна заявка (P2002) → следващият опит минава през `repeat` и връща същия резултат.
    // Остаряла версия → следващият опит вижда новото състояние. Повтаряме само веднъж.
    if ((err instanceof StaleVersion || isUniqueViolation(err)) && attempt === 0) {
      return extendSession(userId, id, input, origin, attempt + 1);
    }
    if (err instanceof StaleVersion) throw apiError('CONCURRENT_UPDATE');
    throw err;
  }

  if (isSms) return respond(s.id, payment.id, smsStep(s.zone, s.plate));
  try {
    return respond(s.id, payment.id, await cardNextStep(s, payment.id, quote.amountCents, quote.minutes, origin));
  } catch (err) {
    await prisma.payment.update({ where: { id: payment.id }, data: { status: 'FAILED' } });
    throw err;
  }
}

/**
 * Потвърждава плащане с карта и активира/удължава паркирането. Идемпотентно —
 * може да се извика и от връщането от Stripe, и от webhook-а, и от mock.
 * Платеното време започва от момента на плащането.
 */
export async function activatePayment(paymentId: string): Promise<SessionFull> {
  // Краят на платеното време за удължаване (смята се извън транзакцията — чете празниците).
  const pre = await prisma.payment.findUnique({ where: { id: paymentId }, include: { session: { include: { zone: true } } } });
  let paidEnd: Date | null = null;
  if (pre && pre.kind === 'EXTEND' && pre.status === 'PENDING') {
    const at = pre.session.endAt > new Date() ? pre.session.endAt : new Date();
    const st = await zoneStatus(pre.session.zone, at);
    paidEnd = st.paidNow ? (st.paidUntil ? new Date(st.paidUntil) : null) : at;
  }
  await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const p = await tx.payment.findUnique({ where: { id: paymentId }, include: { session: true } });
    if (!p) throw apiError('NOT_FOUND');
    if (p.status !== 'PENDING') return;
    const now = new Date();
    // Записът минава само ако плащането още чака — при едновременни webhook и връщане от Stripe
    // само едното активира, а другото не прави нищо (минутите не се добавят два пъти).
    const claimed = await tx.payment.updateMany({
      where: { id: p.id, status: 'PENDING' },
      data: { status: 'SUCCEEDED', paidAt: now },
    });
    if (claimed.count === 0) return;
    if (p.kind === 'START') {
      await tx.parkingSession.update({
        where: { id: p.sessionId },
        data: {
          status: 'ACTIVE',
          startAt: now,
          endAt: new Date(now.getTime() + p.minutes * MINUTE),
          amountCents: p.amountCents,
          cancelledAt: null,
        },
      });
    } else {
      const from = p.session.endAt > now ? p.session.endAt : now;
      // И при късно потвърдено плащане (Stripe) удължаването не минава края на платеното време.
      const end = clipToPaidEnd(new Date(from.getTime() + p.minutes * MINUTE), paidEnd);
      await tx.parkingSession.update({
        where: { id: p.sessionId },
        data: { endAt: end > from ? end : from, amountCents: { increment: p.amountCents }, version: { increment: 1 } },
      });
    }
  });
  const p = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
  return loadSession(p.sessionId);
}

export async function cancelSession(userId: string, id: string) {
  const now = new Date();
  const s = await ownSession(userId, id);
  const status = effectiveStatus(s.status, s.endAt, s.createdAt, now);
  if (status !== 'ACTIVE' && status !== 'PENDING') throw apiError('SESSION_NOT_ACTIVE');
  // Отмяна веднага след SMS паркиране = SMS-ът не е изпратен: нищо не е платено, затова и
  // декларираното SMS плащане се отказва и паркирането не остава в историята и приходите.
  const undo = status === 'ACTIVE' && isSmsUndoWindow(s.method, s.startAt, now);
  // Отворените страници за плащане в Stripe се затварят, за да не се плати отказано паркиране.
  const openCheckouts = s.payments.filter((p) => p.status === 'PENDING' && p.provider === 'STRIPE' && p.providerRef);
  await Promise.all(openCheckouts.map((p) => expireCheckout(p.providerRef!)));
  await prisma.$transaction([
    prisma.payment.updateMany({
      where: { sessionId: s.id, status: { in: undo ? ['PENDING', 'DECLARED'] : ['PENDING'] } },
      data: { status: 'CANCELLED' },
    }),
    prisma.parkingSession.update({
      where: { id: s.id },
      data: {
        status: 'CANCELLED',
        cancelledAt: now,
        activeKey: null,
        endAt: status === 'PENDING' || undo ? s.startAt : now,
        ...(undo ? { amountCents: 0 } : {}),
      },
    }),
  ]);
  return toSessionDTO(await loadSession(s.id), now);
}

export async function activeSessions(userId: string) {
  const now = new Date();
  const rows = await prisma.parkingSession.findMany({
    where: {
      userId,
      OR: [
        { status: 'ACTIVE', endAt: { gt: now } },
        { status: 'PENDING', createdAt: { gt: new Date(now.getTime() - PENDING_TTL_MINUTES * MINUTE) } },
      ],
    },
    include: sessionInclude,
    orderBy: { endAt: 'asc' },
  });
  return rows.map((s) => toSessionDTO(s, now));
}

/** Паркирания с поне едно минало/декларирано плащане (без неплатените опити). */
const paidOnly: Prisma.ParkingSessionWhereInput = { payments: { some: { status: { in: ['SUCCEEDED', 'DECLARED'] } } } };

export async function history(userId: string, limit: number, cursor?: string): Promise<HistoryResponse> {
  const now = new Date();
  const rows = await prisma.parkingSession.findMany({
    where: { userId, ...paidOnly },
    include: sessionInclude,
    orderBy: [{ startAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
  const items = rows.slice(0, limit).map((s) => toSessionDTO(s, now));

  const today = sofiaParts(now).date;
  const monthStart = sofiaToUtc(`${today.slice(0, 7)}-01`, 0);
  const [month, total] = await Promise.all([
    prisma.parkingSession.aggregate({
      where: { userId, ...paidOnly, startAt: { gte: monthStart } },
      _sum: { amountCents: true },
    }),
    prisma.parkingSession.aggregate({ where: { userId, ...paidOnly }, _sum: { amountCents: true }, _count: true }),
  ]);
  return {
    items,
    nextCursor: rows.length > limit ? rows[limit - 1].id : null,
    summary: {
      monthAmountCents: month._sum.amountCents ?? 0,
      totalAmountCents: total._sum.amountCents ?? 0,
      count: total._count,
    },
  };
}

/** По-ранното от двете: краят на удължаването или краят на платеното време (null = без край). */
export const clipToPaidEnd = (end: Date, paidEnd: Date | null): Date => (paidEnd && paidEnd < end ? paidEnd : end);

/** Грешка от базата за нарушена уникалност (напр. същият ключ за повторна заявка). */
function isUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: unknown }).code === 'P2002';
}

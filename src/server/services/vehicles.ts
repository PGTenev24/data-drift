import 'server-only';
import { MAX_VEHICLES, PENDING_TTL_MINUTES } from '@/lib/constants';
import { checkPlate } from '@/lib/plate';
import type { CreateVehicleRequest, UpdateVehicleRequest } from '@/types/api';
import { prisma } from '../db';
import { toVehicleDTO } from '../dto';
import { apiError } from '../http';

export async function listVehicles(userId: string) {
  const rows = await prisma.vehicle.findMany({
    where: { userId, deletedAt: null },
    orderBy: { createdAt: 'asc' },
  });
  return rows.map(toVehicleDTO);
}

/** Има ли колата активно (или чакащо плащане) паркиране в момента. */
export async function hasActiveSession(vehicleId: string, now = new Date()) {
  const count = await prisma.parkingSession.count({
    where: {
      vehicleId,
      OR: [
        { status: 'ACTIVE', endAt: { gt: now } },
        { status: 'PENDING', createdAt: { gt: new Date(now.getTime() - PENDING_TTL_MINUTES * 60_000) } },
      ],
    },
  });
  return count > 0;
}

function plateOrThrow(input: string, isForeign: boolean) {
  const check = checkPlate(input, isForeign);
  if (!check.ok) throw apiError('INVALID_PLATE', { plate: 'fields.invalidPlate' });
  return check.plate;
}

export async function createVehicle(userId: string, input: CreateVehicleRequest) {
  const isForeign = input.isForeign ?? false;
  const plate = plateOrThrow(input.plate, isForeign);
  const existing = await prisma.vehicle.findUnique({ where: { userId_plate: { userId, plate } } });
  if (existing && !existing.deletedAt) throw apiError('VEHICLE_EXISTS', { plate: 'fields.invalidPlate' });
  const count = await prisma.vehicle.count({ where: { userId, deletedAt: null } });
  if (count >= MAX_VEHICLES) throw apiError('VEHICLE_LIMIT');

  // Изтрита по-рано кола със същия номер се „възкресява“ — историята ѝ остава свързана.
  const row = existing
    ? await prisma.vehicle.update({
        where: { id: existing.id },
        data: { deletedAt: null, nickname: input.nickname ?? null, isForeign },
      })
    : await prisma.vehicle.create({ data: { userId, plate, nickname: input.nickname ?? null, isForeign } });
  return toVehicleDTO(row);
}

async function ownVehicle(userId: string, id: string) {
  const v = await prisma.vehicle.findFirst({ where: { id, userId, deletedAt: null } });
  if (!v) throw apiError('NOT_FOUND');
  return v;
}

export async function updateVehicle(userId: string, id: string, input: UpdateVehicleRequest) {
  const v = await ownVehicle(userId, id);
  const isForeign = input.isForeign ?? v.isForeign;
  const data: { plate?: string; nickname?: string | null; isForeign?: boolean } = {};
  if (input.nickname !== undefined) data.nickname = input.nickname || null;
  if (input.isForeign !== undefined) data.isForeign = isForeign;
  // Смяна само на „чужд номер“: сегашният номер трябва да е валиден и по новото правило
  // (иначе чужд „ABC12“ би останал записан като български номер, който не минава проверката).
  if (input.isForeign !== undefined && input.plate === undefined && isForeign !== v.isForeign) {
    plateOrThrow(v.plate, isForeign);
  }
  if (input.plate !== undefined) {
    const plate = plateOrThrow(input.plate, isForeign);
    if (plate !== v.plate) {
      if (await hasActiveSession(v.id)) throw apiError('VEHICLE_HAS_ACTIVE_SESSION');
      const clash = await prisma.vehicle.findUnique({ where: { userId_plate: { userId, plate } } });
      if (clash) throw apiError('VEHICLE_EXISTS', { plate: 'fields.invalidPlate' });
      data.plate = plate;
    }
  }
  return toVehicleDTO(await prisma.vehicle.update({ where: { id: v.id }, data }));
}

export async function deleteVehicle(userId: string, id: string) {
  const v = await ownVehicle(userId, id);
  if (await hasActiveSession(v.id)) throw apiError('VEHICLE_HAS_ACTIVE_SESSION');
  await prisma.vehicle.update({ where: { id: v.id }, data: { deletedAt: new Date() } });
}

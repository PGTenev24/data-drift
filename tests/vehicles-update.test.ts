import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const db = vi.hoisted(() => ({
  vehicle: { findFirst: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
  parkingSession: { count: vi.fn() },
}));
vi.mock('@/server/db', () => ({ prisma: db }));

import { updateVehicle } from '@/server/services/vehicles';

const base = { id: 'v1', userId: 'u1', nickname: null, deletedAt: null, createdAt: new Date(), updatedAt: new Date() };

describe('updateVehicle: смяна на „чужд номер“', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.vehicle.update.mockImplementation(async ({ data }: { data: object }) => ({ ...base, plate: 'ABC12', isForeign: true, ...data }));
    db.parkingSession.count.mockResolvedValue(0);
  });

  it('чужд номер ABC12 не може да стане български, без да се смени и номерът', async () => {
    db.vehicle.findFirst.mockResolvedValue({ ...base, plate: 'ABC12', isForeign: true });
    await expect(updateVehicle('u1', 'v1', { isForeign: false })).rejects.toMatchObject({ code: 'INVALID_PLATE' });
    expect(db.vehicle.update).not.toHaveBeenCalled();
  });

  it('български номер може да се отбележи като чужд (минава и по-свободната проверка)', async () => {
    db.vehicle.findFirst.mockResolvedValue({ ...base, plate: 'CB1234AB', isForeign: false });
    await expect(updateVehicle('u1', 'v1', { isForeign: true })).resolves.toMatchObject({ isForeign: true });
  });

  it('смяна на номера и на „чужд“ едновременно се проверява по новото правило', async () => {
    db.vehicle.findFirst.mockResolvedValue({ ...base, plate: 'ABC12', isForeign: true });
    db.vehicle.findUnique.mockResolvedValue(null);
    await expect(updateVehicle('u1', 'v1', { isForeign: false, plate: 'СВ 1234 АВ' })).resolves.toMatchObject({ plate: 'CB1234AB' });
  });
});

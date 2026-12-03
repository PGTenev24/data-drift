import bcrypt from 'bcryptjs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const db = vi.hoisted(() => ({
  user: { findUnique: vi.fn(), delete: vi.fn() },
  payment: { deleteMany: vi.fn() },
  parkingSession: { deleteMany: vi.fn() },
  vehicle: { deleteMany: vi.fn() },
  $transaction: vi.fn(async (ops: unknown[]) => ops),
}));
const who = vi.hoisted(() => ({ id: 'u1', email: 'user@demo.bg', role: 'user' }));
vi.mock('@/server/db', () => ({ prisma: db }));
vi.mock('@/server/auth-guards', () => ({ requireUser: async () => who }));

import { DELETE } from '@/app/api/me/route';

let hash = '';
beforeAll(async () => {
  hash = await bcrypt.hash('correct-horse', 4);
});

const call = (body: object) =>
  DELETE(new Request('http://localhost/api/me', { method: 'DELETE', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }));

describe('DELETE /api/me', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    who.id = `u-${Math.random()}`; // отделен брояч за лимита във всеки тест
    db.user.findUnique.mockResolvedValue({ email: 'user@demo.bg', passwordHash: hash });
  });

  it('refuses without the password (a stolen session alone is not enough)', async () => {
    const res = await call({ email: 'user@demo.bg' });
    expect(res.status).toBe(400);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('refuses a wrong password with the same error as a wrong email', async () => {
    const wrongPw = await call({ email: 'user@demo.bg', password: 'nope' });
    const wrongEmail = await call({ email: 'other@demo.bg', password: 'correct-horse' });
    for (const res of [wrongPw, wrongEmail]) {
      expect(res.status).toBe(401);
      expect((await res.json()).error.code).toBe('INVALID_CREDENTIALS');
    }
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('deletes only the caller with the right email and password', async () => {
    const res = await call({ email: ' USER@demo.bg ', password: 'correct-horse' });
    expect(res.status).toBe(200);
    expect(db.user.delete).toHaveBeenCalledWith({ where: { id: who.id } });
    expect(db.parkingSession.deleteMany).toHaveBeenCalledWith({ where: { userId: who.id } });
  });

  it('limits password guessing to 5 attempts per 10 minutes', async () => {
    for (let i = 0; i < 5; i++) expect((await call({ email: 'user@demo.bg', password: `x${i}` })).status).toBe(401);
    expect((await call({ email: 'user@demo.bg', password: 'correct-horse' })).status).toBe(429);
  });
});

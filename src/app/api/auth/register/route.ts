import bcrypt from 'bcryptjs';
import { registerSchema } from '@/lib/schemas';
import type { RegisterResponse } from '@/types/api';
import { prisma } from '@/server/db';
import { toUserDTO } from '@/server/dto';
import { apiError, clientIp, handle, json, rateLimit, readJson, validate } from '@/server/http';

export const POST = handle(async (req: Request) => {
  rateLimit(`register:${clientIp(req)}`, 10, 60 * 60 * 1000);
  const input = validate(registerSchema, await readJson(req));
  const exists = await prisma.user.findUnique({ where: { email: input.email } });
  if (exists) throw apiError('EMAIL_TAKEN', { email: 'fields.invalidEmail' });
  const user = await prisma.user.create({
    data: {
      email: input.email,
      name: input.name,
      passwordHash: await bcrypt.hash(input.password, 10),
      role: 'user',
    },
  });
  return json<RegisterResponse>({ user: toUserDTO(user) }, 201);
});

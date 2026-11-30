import type { ReceiptResponse } from '@/types/api';
import { requireUser } from '@/server/auth-guards';
import { handle, json } from '@/server/http';
import { getReceipt } from '@/server/services/receipts';

type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (_req: Request, ctx: Ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  return json<ReceiptResponse>({ receipt: await getReceipt(user, id) });
});

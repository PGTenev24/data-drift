import { NextResponse } from 'next/server';
import { getSessionUser } from '@/server/auth-guards';
import { prisma } from '@/server/db';
import { activatePayment } from '@/server/services/sessions';
import { requestOrigin, stripe } from '@/server/services/stripe';

/** Връщане от Stripe Checkout: проверява плащането и пренасочва към паркирането. */
export async function GET(req: Request) {
  const origin = requestOrigin(req);
  const cs = new URL(req.url).searchParams.get('cs');
  const user = await getSessionUser();
  if (!cs || !user) return NextResponse.redirect(`${origin}/`);

  const payment = await prisma.payment.findUnique({ where: { providerRef: cs }, include: { session: true } });
  if (!payment || payment.session.userId !== user.id) return NextResponse.redirect(`${origin}/`);

  try {
    const checkout = await stripe().checkout.sessions.retrieve(cs);
    if (checkout.payment_status === 'paid') {
      await activatePayment(payment.id);
      return NextResponse.redirect(`${origin}/session/${payment.sessionId}?paid=1`);
    }
  } catch (err) {
    console.error('[stripe] return check failed', err);
  }
  return NextResponse.redirect(`${origin}/park/${payment.session.zoneId}?payment=failed`);
}

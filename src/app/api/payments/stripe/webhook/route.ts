import { NextResponse } from 'next/server';
import type Stripe from 'stripe';
import type { StripeWebhookResponse } from '@/types/api';
import { prisma } from '@/server/db';
import { env } from '@/server/env';
import { activatePayment } from '@/server/services/sessions';
import { stripe } from '@/server/services/stripe';

/** Stripe webhook: checkout.session.completed → активира плащането (идемпотентно). */
export async function POST(req: Request) {
  const secret = env.stripeWebhookSecret;
  const signature = req.headers.get('stripe-signature');
  if (!secret || !signature) return NextResponse.json({ error: 'not configured' }, { status: 400 });

  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(await req.text(), signature, secret);
  } catch {
    return NextResponse.json({ error: 'bad signature' }, { status: 400 });
  }

  if (event.type === 'checkout.session.completed') {
    const cs = event.data.object;
    if (cs.payment_status === 'paid') {
      const payment = await prisma.payment.findUnique({ where: { providerRef: cs.id } });
      if (payment) await activatePayment(payment.id);
    }
  }
  return NextResponse.json<StripeWebhookResponse>({ received: true });
}

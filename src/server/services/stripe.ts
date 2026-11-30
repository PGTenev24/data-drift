import 'server-only';
import Stripe from 'stripe';
import { env } from '../env';
import { apiError } from '../http';

let client: Stripe | null = null;

export function stripe(): Stripe {
  const key = env.stripeKey;
  if (!key) throw apiError('PAYMENT_PROVIDER_UNAVAILABLE');
  client ??= new Stripe(key);
  return client;
}

/** Адресът, от който е дошла заявката (работи и през HTTPS тунел). */
export function requestOrigin(req: Request): string {
  const url = new URL(req.url);
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? url.host;
  const proto = req.headers.get('x-forwarded-proto') ?? url.protocol.replace(':', '');
  return `${proto.split(',')[0].trim()}://${host.split(',')[0].trim()}`;
}

/** Stripe Checkout страница за едно плащане. */
export async function createCheckout(opts: {
  paymentId: string;
  sessionId: string;
  zoneId: string;
  amountCents: number;
  description: string;
  origin: string;
}): Promise<{ id: string; url: string }> {
  try {
    const cs = await stripe().checkout.sessions.create({
      mode: 'payment',
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: 'eur',
            unit_amount: opts.amountCents,
            product_data: { name: opts.description },
          },
        },
      ],
      metadata: { paymentId: opts.paymentId, sessionId: opts.sessionId },
      success_url: `${opts.origin}/api/payments/stripe/return?cs={CHECKOUT_SESSION_ID}`,
      cancel_url: `${opts.origin}/park/${opts.zoneId}?payment=failed`,
    });
    if (!cs.url) throw new Error('Stripe returned no checkout URL');
    return { id: cs.id, url: cs.url };
  } catch (err) {
    console.error('[stripe] checkout failed', err);
    throw apiError('PAYMENT_PROVIDER_UNAVAILABLE');
  }
}

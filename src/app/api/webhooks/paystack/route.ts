import { NextResponse } from 'next/server';
import { getPaymentProvider } from '@/lib/payments';
import { verifyAndApplyPayment } from '@/lib/domain/bookings';

export const dynamic = 'force-dynamic';

/**
 * Paystack webhook. The signature is checked against the raw body before
 * anything else, and the event payload is only used to learn *which*
 * reference changed — the amount and status are always re-fetched from
 * Paystack inside verifyAndApplyPayment().
 */
export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get('x-paystack-signature');
  const provider = getPaymentProvider();

  if (!provider.verifyWebhook(rawBody, signature)) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  }

  let event: { event?: string; data?: { reference?: string } };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
  }

  const reference = event.data?.reference;
  if (!reference) {
    return NextResponse.json({ received: true, ignored: 'no reference' });
  }

  try {
    const outcome = await verifyAndApplyPayment(reference);
    return NextResponse.json({ received: true, status: outcome.status });
  } catch (error) {
    console.error('[paystack webhook] verification failed', error);
    // 500 so Paystack retries.
    return NextResponse.json({ error: 'Verification failed' }, { status: 500 });
  }
}

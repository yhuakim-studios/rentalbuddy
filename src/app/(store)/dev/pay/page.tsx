import { notFound } from 'next/navigation';
import { env } from '@/lib/env';
import { confirmDevPayment } from '@/app/actions/dev-payment';
import { formatNaira } from '@/lib/money';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Development payment' };

/**
 * Local stand-in for the provider's hosted checkout. Only reachable when no
 * Paystack key is configured; nothing is marked paid without this click.
 */
export default async function DevPayPage(props: PageProps<'/dev/pay'>) {
  if (env.paymentProvider !== 'dev') notFound();

  const params = await props.searchParams;
  const reference = typeof params.reference === 'string' ? params.reference : '';
  const amount = Number(typeof params.amount === 'string' ? params.amount : 0);
  if (!reference) notFound();

  return (
    <div className="container-page py-12">
      <div className="card mx-auto max-w-md border-amber-300 bg-amber-50 p-6">
        <h1 className="text-xl font-bold text-amber-900">Development payment mode</h1>
        <p className="mt-2 text-sm text-amber-900">
          Paystack is not configured, so no real charge can be made. Confirming below records a
          successful payment locally so the rest of the booking flow can be exercised.
        </p>
        <dl className="mt-4 space-y-1 rounded-lg bg-white p-3 text-sm">
          <div className="flex justify-between">
            <dt className="text-[var(--color-muted)]">Reference</dt>
            <dd className="font-mono text-xs">{reference}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-[var(--color-muted)]">Amount</dt>
            <dd className="font-semibold">{formatNaira(amount)}</dd>
          </div>
        </dl>
        <form action={confirmDevPayment} className="mt-5 space-y-2">
          <input type="hidden" name="reference" value={reference} />
          <button className="btn-primary w-full" type="submit" name="outcome" value="success">
            Simulate a successful payment
          </button>
          <button className="btn-secondary w-full" type="submit" name="outcome" value="cancel">
            Simulate an abandoned payment
          </button>
        </form>
      </div>
    </div>
  );
}

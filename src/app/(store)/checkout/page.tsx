import Link from 'next/link';
import { redirect } from 'next/navigation';
import { buildCartView } from '@/lib/domain/cart-view';
import { getBusinessSettings } from '@/lib/domain/business';
import { CheckoutForm } from './checkout-form';
import { formatNaira } from '@/lib/money';
import { formatDate } from '@/lib/dates';
import { env } from '@/lib/env';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Checkout' };

export default async function CheckoutPage() {
  const [view, settings] = await Promise.all([buildCartView(), getBusinessSettings()]);
  if (view.lines.length === 0) redirect('/cart');

  return (
    <div className="container-page py-10">
      <h1 className="text-3xl font-bold tracking-tight">Checkout</h1>
      <p className="mt-2 text-[var(--color-muted)]">
        Pay {view.quote.advancePercent}% now to confirm. The balance is due before or on
        collection.
      </p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_1fr]">
        <section className="card p-5">
          <h2 className="mb-4 font-semibold">Your details</h2>
          <CheckoutForm advanceLabel={formatNaira(view.quote.advanceDueKobo)} />
        </section>

        <aside className="space-y-4">
          <div className="card p-5">
            <h2 className="font-semibold">Booking summary</h2>
            <p className="hint mt-1">
              {formatDate(view.collectionDate)} → {formatDate(view.returnDate)} ·{' '}
              {view.rentalDays} day{view.rentalDays === 1 ? '' : 's'}
            </p>
            <ul className="mt-4 space-y-2 text-sm">
              {view.lines.map((line) => (
                <li key={line.product.id} className="flex justify-between gap-4">
                  <span>
                    {line.product.name} × {line.quantity}
                  </span>
                  <span className="font-medium">{formatNaira(line.lineTotalKobo)}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-4 space-y-2 border-t border-[var(--color-line)] pt-4 text-sm">
              <div className="flex justify-between">
                <dt className="text-[var(--color-muted)]">Total rental</dt>
                <dd className="font-semibold">{formatNaira(view.quote.subtotalKobo)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--color-muted)]">Advance now</dt>
                <dd className="font-semibold text-[var(--color-brand)]">
                  {formatNaira(view.quote.advanceDueKobo)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--color-muted)]">Balance on collection</dt>
                <dd className="font-semibold">{formatNaira(view.quote.balanceKobo)}</dd>
              </div>
            </dl>
            <Link className="btn-secondary mt-4 w-full" href="/cart">
              Edit booking
            </Link>
          </div>

          <div className="card p-5 text-sm">
            <h2 className="font-semibold">Collection point</h2>
            <p className="mt-2 text-[var(--color-muted)]">
              {settings.pickup_address ?? 'Contact the business for directions.'}
            </p>
            {settings.terms && (
              <p className="mt-3 whitespace-pre-line text-[var(--color-muted)]">{settings.terms}</p>
            )}
          </div>

          {env.paymentProvider === 'dev' && (
            <div className="card border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
              <strong>Development payment mode.</strong> No Paystack key is configured, so
              checkout uses a local stand-in that requires an explicit confirmation click. Set
              <code className="mx-1">PAYSTACK_SECRET_KEY</code> to take real payments.
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

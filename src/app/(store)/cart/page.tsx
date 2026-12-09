import Link from 'next/link';
import { buildCartView } from '@/lib/domain/cart-view';
import { DateRangeForm } from '@/components/date-range-form';
import { updateCartLine, removeCartLine, emptyCart } from '@/app/actions/cart';
import { formatNaira } from '@/lib/money';
import { formatDate } from '@/lib/dates';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Your booking' };

export default async function CartPage() {
  const view = await buildCartView();

  if (view.lines.length === 0) {
    return (
      <div className="container-page py-16 text-center">
        <h1 className="text-2xl font-bold">Your booking is empty</h1>
        <p className="mt-2 text-[var(--color-muted)]">
          Add equipment and pick your collection and return dates.
        </p>
        <Link className="btn-primary mt-6" href="/products">
          Browse equipment
        </Link>
      </div>
    );
  }

  return (
    <div className="container-page py-10">
      <h1 className="text-3xl font-bold tracking-tight">Your booking</h1>

      <div className="mt-6 grid gap-8 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-6">
          <div className="card p-4">
            <h2 className="mb-3 font-semibold">Rental dates</h2>
            <DateRangeForm
              collectionDate={view.collectionDate}
              returnDate={view.returnDate}
              redirectTo="/cart"
              compact
            />
            <p className="mt-3 hint">
              {formatDate(view.collectionDate)} → {formatDate(view.returnDate)} ·{' '}
              {view.rentalDays} day{view.rentalDays === 1 ? '' : 's'} billed
            </p>
          </div>

          <div className="card divide-y divide-[var(--color-line)]">
            {view.lines.map((line) => (
              <div key={line.product.id} className="flex gap-4 p-4">
                <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-[var(--color-canvas)]">
                  {line.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={line.imageUrl} alt="" className="h-full w-full object-cover" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/products/${line.product.slug}`}
                    className="font-semibold hover:underline"
                  >
                    {line.product.name}
                  </Link>
                  <p className="hint mt-0.5">
                    {formatNaira(line.product.daily_price_kobo)} / day × {view.rentalDays} day
                    {view.rentalDays === 1 ? '' : 's'}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <form action={updateCartLine} className="flex items-center gap-2">
                      <input type="hidden" name="productId" value={line.product.id} />
                      <label className="hint" htmlFor={`qty-${line.product.id}`}>
                        Qty
                      </label>
                      <input
                        id={`qty-${line.product.id}`}
                        className="field w-20 py-1.5"
                        type="number"
                        name="quantity"
                        min={1}
                        max={Math.max(line.available, 1)}
                        defaultValue={line.quantity}
                      />
                      <button className="btn-secondary px-3 py-1.5" type="submit">
                        Update
                      </button>
                    </form>
                    <form action={removeCartLine}>
                      <input type="hidden" name="productId" value={line.product.id} />
                      <button className="btn-ghost px-2 py-1.5 text-red-700 hover:bg-red-50" type="submit">
                        Remove
                      </button>
                    </form>
                  </div>

                  {line.issue && (
                    <p className="mt-2 text-sm font-medium text-red-700">{line.issue}</p>
                  )}
                </div>
                <div className="text-right font-semibold">{formatNaira(line.lineTotalKobo)}</div>
              </div>
            ))}
          </div>

          <form action={emptyCart}>
            <button className="btn-ghost text-red-700 hover:bg-red-50" type="submit">
              Empty booking
            </button>
          </form>
        </div>

        <aside className="card h-fit p-5 lg:sticky lg:top-24">
          <h2 className="font-semibold">Summary</h2>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-[var(--color-muted)]">Rental subtotal</dt>
              <dd className="font-medium">{formatNaira(view.quote.subtotalKobo)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[var(--color-muted)]">
                Advance due now ({view.quote.advancePercent}%)
              </dt>
              <dd className="font-medium">{formatNaira(view.quote.advanceDueKobo)}</dd>
            </div>
            <div className="flex justify-between border-t border-[var(--color-line)] pt-2">
              <dt className="text-[var(--color-muted)]">Balance on collection</dt>
              <dd className="font-medium">{formatNaira(view.quote.balanceKobo)}</dd>
            </div>
          </dl>

          {view.issues.length > 0 && (
            <ul className="mt-4 space-y-1 rounded-lg bg-red-50 p-3 text-sm text-red-800">
              {view.issues.map((issue) => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
          )}

          <Link
            href="/checkout"
            aria-disabled={!view.isBookable}
            className={`btn-primary mt-5 w-full ${view.isBookable ? '' : 'pointer-events-none opacity-50'}`}
          >
            Continue to checkout
          </Link>
          <p className="mt-3 hint">
            The advance is part of your rental price, not a separate deposit.
          </p>
        </aside>
      </div>
    </div>
  );
}

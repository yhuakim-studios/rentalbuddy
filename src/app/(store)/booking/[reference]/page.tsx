import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getBookingForGuest, listPayments, amountDueNow } from '@/lib/domain/bookings';
import { getBusinessSettings } from '@/lib/domain/business';
import { payBalance } from '@/app/actions/booking';
import { StatusBadge } from '@/components/status-badge';
import { formatNaira } from '@/lib/money';
import { formatDate, formatDateTime } from '@/lib/dates';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Booking details' };

export default async function BookingPage(props: PageProps<'/booking/[reference]'>) {
  const { reference } = await props.params;
  const search = await props.searchParams;
  const token = typeof search.token === 'string' ? search.token : '';
  const errorMessage = typeof search.error === 'string' ? search.error : null;

  const booking = await getBookingForGuest(reference, token);
  if (!booking) notFound();

  const [payments, settings] = await Promise.all([
    listPayments(booking.id),
    getBusinessSettings(),
  ]);
  const due = amountDueNow(booking);
  const canPay =
    due > 0 && !['cancelled', 'expired', 'completed'].includes(booking.status);

  return (
    <div className="container-page py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{booking.reference}</h1>
          <p className="hint mt-1">Booked {formatDateTime(booking.created_at)}</p>
        </div>
        <StatusBadge status={booking.status} />
      </div>

      {errorMessage && (
        <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{errorMessage}</p>
      )}

      {booking.status === 'pending_payment' && booking.reservation_expires_at && (
        <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          Your equipment is held until {formatDateTime(booking.reservation_expires_at)}. The
          reservation is released automatically if the advance is not paid.
        </p>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <section className="card p-5">
            <h2 className="font-semibold">Equipment</h2>
            <ul className="mt-3 divide-y divide-[var(--color-line)] text-sm">
              {(booking.booking_items ?? []).map((item) => (
                <li key={item.id} className="flex justify-between gap-4 py-2.5">
                  <div>
                    <p className="font-medium">{item.product_name}</p>
                    <p className="hint">
                      {formatNaira(item.daily_price_kobo)} / day × {item.quantity} ×{' '}
                      {item.rental_days} day{item.rental_days === 1 ? '' : 's'}
                    </p>
                  </div>
                  <span className="font-medium">{formatNaira(item.line_total_kobo)}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="card p-5">
            <h2 className="font-semibold">Collection &amp; return</h2>
            <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
              <Field label="Collection date" value={formatDate(booking.collection_date)} />
              <Field label="Return date" value={formatDate(booking.return_date)} />
              <Field label="Collected at" value={formatDateTime(booking.collected_at)} />
              <Field label="Returned at" value={formatDateTime(booking.returned_at)} />
              <div className="sm:col-span-2">
                <dt className="text-[var(--color-muted)]">Pickup point</dt>
                <dd className="font-medium">{settings.pickup_address ?? 'Contact the business'}</dd>
              </div>
            </dl>
          </section>

          <section className="card p-5">
            <h2 className="font-semibold">Payments</h2>
            {payments.length === 0 ? (
              <p className="mt-2 text-sm text-[var(--color-muted)]">No payments recorded yet.</p>
            ) : (
              <ul className="mt-3 divide-y divide-[var(--color-line)] text-sm">
                {payments.map((payment) => (
                  <li key={payment.id} className="flex items-center justify-between gap-4 py-2.5">
                    <div>
                      <p className="font-medium capitalize">
                        {payment.kind} · {payment.method.replace('_', ' ')}
                      </p>
                      <p className="hint">{formatDateTime(payment.paid_at ?? payment.created_at)}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-medium">{formatNaira(payment.amount_kobo)}</p>
                      <p className="hint capitalize">{payment.status}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="card h-fit p-5 lg:sticky lg:top-24">
          <h2 className="font-semibold">Balance</h2>
          <dl className="mt-4 space-y-2 text-sm">
            <Row label="Rental total" value={formatNaira(booking.total_kobo)} />
            {booking.additional_charges_kobo > 0 && (
              <Row label="Additional charges" value={formatNaira(booking.additional_charges_kobo)} />
            )}
            {booking.discount_kobo > 0 && (
              <Row label="Discount" value={`− ${formatNaira(booking.discount_kobo)}`} />
            )}
            <Row
              label={`Advance required (${booking.advance_percent}%)`}
              value={formatNaira(booking.advance_due_kobo)}
            />
            <Row label="Paid" value={formatNaira(booking.amount_paid_kobo)} />
            {booking.amount_refunded_kobo > 0 && (
              <Row label="Refunded" value={formatNaira(booking.amount_refunded_kobo)} />
            )}
            <div className="flex justify-between border-t border-[var(--color-line)] pt-2 text-base font-semibold">
              <dt>Outstanding</dt>
              <dd>{formatNaira(Math.max(booking.balance_kobo, 0))}</dd>
            </div>
          </dl>

          {canPay && (
            <form action={payBalance} className="mt-5">
              <input type="hidden" name="reference" value={booking.reference} />
              <input type="hidden" name="token" value={token} />
              <button className="btn-primary w-full" type="submit">
                Pay {formatNaira(due)} now
              </button>
            </form>
          )}

          {booking.balance_kobo <= 0 && (
            <p className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
              This booking is fully paid.
            </p>
          )}

          <Link className="btn-secondary mt-3 w-full" href="/products">
            Rent something else
          </Link>
        </aside>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-[var(--color-muted)]">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[var(--color-muted)]">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}

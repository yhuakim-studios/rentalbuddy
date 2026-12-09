import Link from 'next/link';
import { verifyAndApplyPayment } from '@/lib/domain/bookings';
import { formatNaira } from '@/lib/money';
import { formatDate } from '@/lib/dates';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Payment confirmation' };

export default async function PaymentCallbackPage(props: PageProps<'/payment/callback'>) {
  const params = await props.searchParams;
  const reference =
    (typeof params.reference === 'string' && params.reference) ||
    (typeof params.trxref === 'string' && params.trxref) ||
    '';

  if (!reference) {
    return (
      <Shell title="Missing payment reference">
        <p>We could not tell which payment this was. Please check your booking status.</p>
        <Link className="btn-primary mt-6" href="/track">
          Track a booking
        </Link>
      </Shell>
    );
  }

  // Server-side verification with the provider. A browser redirect alone is
  // never treated as proof of payment.
  const outcome = await verifyAndApplyPayment(reference);
  const booking = outcome.booking;

  if (outcome.status !== 'success' || !booking) {
    return (
      <Shell title={outcome.status === 'pending' ? 'Payment not completed' : 'Payment failed'}>
        <p>{outcome.message}</p>
        {booking && (
          <p className="mt-2 text-sm text-[var(--color-muted)]">
            Booking <strong>{booking.reference}</strong> is still held until{' '}
            {booking.reservation_expires_at
              ? new Date(booking.reservation_expires_at).toLocaleString('en-NG')
              : 'further notice'}
            .
          </p>
        )}
        {booking && (
          <Link
            className="btn-primary mt-6"
            href={`/booking/${booking.reference}?token=${booking.access_token}`}
          >
            View booking & retry payment
          </Link>
        )}
      </Shell>
    );
  }

  return (
    <div className="container-page py-12">
      <div className="card mx-auto max-w-xl p-8 text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-50 text-2xl">
          ✓
        </div>
        <h1 className="mt-4 text-2xl font-bold">Payment received</h1>
        <p className="mt-2 text-[var(--color-muted)]">
          Booking <strong>{booking.reference}</strong> is{' '}
          {booking.status === 'confirmed' ? 'confirmed' : booking.status.replace(/_/g, ' ')}.
        </p>

        <dl className="mt-6 space-y-2 rounded-lg bg-[var(--color-canvas)] p-4 text-left text-sm">
          <Row label="Collection" value={formatDate(booking.collection_date)} />
          <Row label="Return" value={formatDate(booking.return_date)} />
          <Row label="Total rental" value={formatNaira(booking.total_kobo)} />
          <Row label="Paid so far" value={formatNaira(booking.amount_paid_kobo)} />
          <Row label="Balance on collection" value={formatNaira(Math.max(booking.balance_kobo, 0))} />
        </dl>

        <p className="mt-4 text-sm text-[var(--color-muted)]">
          Save this link — it is how you track your booking.
        </p>
        <Link
          className="btn-primary mt-4 w-full"
          href={`/booking/${booking.reference}?token=${booking.access_token}`}
        >
          View booking details
        </Link>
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

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="container-page py-12">
      <div className="card mx-auto max-w-xl p-8 text-center">
        <h1 className="text-2xl font-bold">{title}</h1>
        <div className="mt-3 text-[var(--color-muted)]">{children}</div>
      </div>
    </div>
  );
}

import Link from 'next/link';
import { requireMember } from '@/lib/domain/auth';
import { getOverview } from '@/lib/domain/dashboard';
import { StatusBadge } from '@/components/status-badge';
import { formatNaira } from '@/lib/money';
import { formatDate, formatDateTime } from '@/lib/dates';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Dashboard' };

export default async function DashboardPage() {
  const member = await requireMember();
  const overview = await getOverview(member.businessId);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Overview</h1>
        <p className="hint mt-1">Everything happening across your rental business today.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Equipment in stock" value={`${overview.totalUnits}`}
              detail={`${overview.productTypes} product types`} />
        <Stat label="Active bookings" value={`${overview.activeBookings}`}
              detail={`${overview.pendingReservations} unpaid reservation(s)`} />
        <Stat label="Outstanding payments" value={formatNaira(overview.outstandingKobo)}
              detail={`${overview.outstandingCount} booking(s) with a balance`} />
        <Stat label="Collected this month" value={formatNaira(overview.revenueThisMonthKobo)}
              detail={`${overview.unitsOutOfService} unit(s) out of service`} />
      </div>

      {overview.overdueReturns.length > 0 && (
        <section className="card border-red-200 bg-red-50 p-5">
          <h2 className="font-semibold text-red-900">Overdue returns</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {overview.overdueReturns.map((booking) => (
              <li key={booking.id} className="flex flex-wrap items-center justify-between gap-2">
                <Link className="font-medium hover:underline" href={`/dashboard/bookings/${booking.id}`}>
                  {booking.reference} · {booking.customer_name}
                </Link>
                <span className="text-red-800">Due {formatDate(booking.return_date)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <BookingList
          title="Upcoming collections (7 days)"
          bookings={overview.upcomingCollections}
          dateKey="collection_date"
          emptyLabel="No collections scheduled."
        />
        <BookingList
          title="Upcoming returns (7 days)"
          bookings={overview.upcomingReturns}
          dateKey="return_date"
          emptyLabel="Nothing due back this week."
        />
      </div>

      <section className="card p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Recent transactions</h2>
          <Link className="text-sm font-medium text-[var(--color-brand)]" href="/dashboard/payments">
            All payments
          </Link>
        </div>
        {overview.recentPayments.length === 0 ? (
          <p className="mt-3 text-sm text-[var(--color-muted)]">No payments yet.</p>
        ) : (
          <div className="table-wrap mt-3">
            <table className="table">
              <thead>
                <tr>
                  <th>Booking</th>
                  <th>Customer</th>
                  <th>Type</th>
                  <th>Method</th>
                  <th>When</th>
                  <th className="text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {overview.recentPayments.map((payment) => (
                  <tr key={payment.id}>
                    <td className="font-medium">{payment.bookings?.reference ?? '—'}</td>
                    <td>{payment.bookings?.customer_name ?? '—'}</td>
                    <td className="capitalize">{payment.kind}</td>
                    <td className="capitalize">{payment.method.replace('_', ' ')}</td>
                    <td className="whitespace-nowrap">{formatDateTime(payment.paid_at)}</td>
                    <td className="text-right font-medium">{formatNaira(payment.amount_kobo)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="card p-4">
      <p className="text-sm text-[var(--color-muted)]">{label}</p>
      <p className="mt-1 text-2xl font-bold tracking-tight">{value}</p>
      <p className="hint mt-1">{detail}</p>
    </div>
  );
}

function BookingList({
  title,
  bookings,
  dateKey,
  emptyLabel,
}: {
  title: string;
  bookings: { id: string; reference: string; customer_name: string; collection_date: string; return_date: string; status: Parameters<typeof StatusBadge>[0]['status'] }[];
  dateKey: 'collection_date' | 'return_date';
  emptyLabel: string;
}) {
  return (
    <section className="card p-5">
      <h2 className="font-semibold">{title}</h2>
      {bookings.length === 0 ? (
        <p className="mt-3 text-sm text-[var(--color-muted)]">{emptyLabel}</p>
      ) : (
        <ul className="mt-3 divide-y divide-[var(--color-line)] text-sm">
          {bookings.map((booking) => (
            <li key={booking.id} className="flex items-center justify-between gap-3 py-2.5">
              <div>
                <Link className="font-medium hover:underline" href={`/dashboard/bookings/${booking.id}`}>
                  {booking.reference}
                </Link>
                <p className="hint">{booking.customer_name}</p>
              </div>
              <div className="text-right">
                <p className="whitespace-nowrap">{formatDate(booking[dateKey])}</p>
                <StatusBadge status={booking.status} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

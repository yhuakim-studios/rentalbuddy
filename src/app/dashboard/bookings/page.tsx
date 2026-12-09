import Link from 'next/link';
import { requireMember } from '@/lib/domain/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { StatusBadge } from '@/components/status-badge';
import { BOOKING_STATUS_LABELS, type Booking, type BookingStatus } from '@/lib/domain/types';
import { formatNaira } from '@/lib/money';
import { formatDate } from '@/lib/dates';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Bookings' };

const FILTERS: (BookingStatus | 'all')[] = [
  'all',
  'pending_payment',
  'confirmed',
  'ready_for_collection',
  'collected',
  'returned',
  'completed',
  'cancelled',
  'expired',
];

export default async function BookingsPage(props: PageProps<'/dashboard/bookings'>) {
  const member = await requireMember();
  const params = await props.searchParams;
  const status = typeof params.status === 'string' ? params.status : 'all';
  const search = typeof params.q === 'string' ? params.q.trim() : '';

  let query = createAdminClient()
    .from('bookings')
    .select('*')
    .eq('business_id', member.businessId)
    .order('created_at', { ascending: false })
    .limit(200);

  if (status !== 'all' && FILTERS.includes(status as BookingStatus)) {
    query = query.eq('status', status);
  }
  if (search) {
    query = query.or(
      `reference.ilike.%${search}%,customer_name.ilike.%${search}%,customer_phone.ilike.%${search}%`,
    );
  }

  const { data } = await query;
  const bookings = (data ?? []) as Booking[];

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight">Bookings</h1>

      <form className="mt-4 flex flex-wrap gap-2" action="/dashboard/bookings">
        <input type="hidden" name="status" value={status} />
        <input
          className="field max-w-xs"
          name="q"
          defaultValue={search}
          placeholder="Search reference, name or phone"
        />
        <button className="btn-secondary" type="submit">
          Search
        </button>
      </form>

      <div className="mt-4 flex flex-wrap gap-2">
        {FILTERS.map((filter) => (
          <Link
            key={filter}
            href={`/dashboard/bookings?status=${filter}`}
            className={`badge border ${status === filter ? 'border-[var(--color-brand)] bg-[#e8f1ed] text-[var(--color-brand)]' : 'border-[var(--color-line)] bg-white'}`}
          >
            {filter === 'all' ? 'All' : BOOKING_STATUS_LABELS[filter]}
          </Link>
        ))}
      </div>

      <div className="card mt-5">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Reference</th>
                <th>Customer</th>
                <th>Dates</th>
                <th className="text-right">Total</th>
                <th className="text-right">Outstanding</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((booking) => (
                <tr key={booking.id}>
                  <td>
                    <Link
                      className="font-medium hover:underline"
                      href={`/dashboard/bookings/${booking.id}`}
                    >
                      {booking.reference}
                    </Link>
                  </td>
                  <td>
                    <p>{booking.customer_name}</p>
                    <p className="hint">{booking.customer_phone}</p>
                  </td>
                  <td className="whitespace-nowrap">
                    {formatDate(booking.collection_date)}
                    <span className="hint block">→ {formatDate(booking.return_date)}</span>
                  </td>
                  <td className="text-right">{formatNaira(booking.total_kobo)}</td>
                  <td className="text-right">
                    {booking.balance_kobo > 0 ? (
                      <span className="font-medium text-amber-700">
                        {formatNaira(booking.balance_kobo)}
                      </span>
                    ) : (
                      <span className="text-[var(--color-muted)]">Paid</span>
                    )}
                  </td>
                  <td>
                    <StatusBadge status={booking.status} />
                  </td>
                </tr>
              ))}
              {bookings.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[var(--color-muted)]">
                    No bookings match this view.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

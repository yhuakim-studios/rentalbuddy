import Link from 'next/link';
import { requireMember } from '@/lib/domain/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { formatNaira } from '@/lib/money';
import { formatDateTime } from '@/lib/dates';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Customers' };

export default async function CustomersPage() {
  const member = await requireMember();
  const db = createAdminClient();

  const [{ data: customers }, { data: bookings }] = await Promise.all([
    db
      .from('customers')
      .select('*')
      .eq('business_id', member.businessId)
      .order('created_at', { ascending: false })
      .limit(200),
    db
      .from('bookings')
      .select('id, customer_id, total_kobo, balance_kobo, status, created_at, reference')
      .eq('business_id', member.businessId),
  ]);

  const stats = new Map<string, { count: number; spend: number; outstanding: number; last: string }>();
  for (const booking of bookings ?? []) {
    if (!booking.customer_id) continue;
    const current = stats.get(booking.customer_id) ?? {
      count: 0,
      spend: 0,
      outstanding: 0,
      last: booking.created_at,
    };
    current.count += 1;
    if (!['cancelled', 'expired'].includes(booking.status)) {
      current.spend += Number(booking.total_kobo);
      current.outstanding += Math.max(Number(booking.balance_kobo), 0);
    }
    if (booking.created_at > current.last) current.last = booking.created_at;
    stats.set(booking.customer_id, current);
  }

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight">Customers</h1>
      <p className="hint mt-1">Built automatically from bookings — matched on phone number.</p>

      <div className="card mt-6">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Phone</th>
                <th>Email</th>
                <th className="text-right">Bookings</th>
                <th className="text-right">Lifetime value</th>
                <th className="text-right">Outstanding</th>
                <th>Last booking</th>
              </tr>
            </thead>
            <tbody>
              {(customers ?? []).map((customer) => {
                const stat = stats.get(customer.id);
                return (
                  <tr key={customer.id}>
                    <td className="font-medium">{customer.name}</td>
                    <td>
                      <Link className="hover:underline" href={`/dashboard/bookings?q=${customer.phone}`}>
                        {customer.phone}
                      </Link>
                    </td>
                    <td className="text-[var(--color-muted)]">{customer.email ?? '—'}</td>
                    <td className="text-right">{stat?.count ?? 0}</td>
                    <td className="text-right">{formatNaira(stat?.spend ?? 0)}</td>
                    <td className="text-right">
                      {stat && stat.outstanding > 0 ? (
                        <span className="font-medium text-amber-700">
                          {formatNaira(stat.outstanding)}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="whitespace-nowrap">
                      {stat ? formatDateTime(stat.last) : formatDateTime(customer.created_at)}
                    </td>
                  </tr>
                );
              })}
              {(customers ?? []).length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[var(--color-muted)]">
                    No customers yet.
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

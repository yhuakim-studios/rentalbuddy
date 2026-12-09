import Link from 'next/link';
import { requireMember } from '@/lib/domain/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { formatNaira } from '@/lib/money';
import { formatDateTime, formatDate } from '@/lib/dates';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Payments' };

export default async function PaymentsPage() {
  const member = await requireMember();
  const db = createAdminClient();

  const [{ data: payments }, { data: refunds }, { data: outstanding }] = await Promise.all([
    db
      .from('payments')
      .select('*, bookings(id, reference, customer_name)')
      .eq('business_id', member.businessId)
      .order('created_at', { ascending: false })
      .limit(150),
    db
      .from('refunds')
      .select('*, bookings(id, reference, customer_name)')
      .eq('business_id', member.businessId)
      .order('created_at', { ascending: false })
      .limit(50),
    db
      .from('bookings')
      .select('id, reference, customer_name, collection_date, balance_kobo, status')
      .eq('business_id', member.businessId)
      .gt('balance_kobo', 0)
      .in('status', ['confirmed', 'ready_for_collection', 'collected', 'returned'])
      .order('collection_date'),
  ]);

  const succeeded = (payments ?? []).filter((p) => p.status === 'success');
  const totalIn = succeeded.reduce((s, p) => s + Number(p.amount_kobo), 0);
  const totalOut = (refunds ?? []).reduce((s, r) => s + Number(r.amount_kobo), 0);
  const totalOutstanding = (outstanding ?? []).reduce((s, b) => s + Number(b.balance_kobo), 0);

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold tracking-tight">Payments</h1>

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Received (all time)" value={formatNaira(totalIn)} />
        <Stat label="Refunded" value={formatNaira(totalOut)} />
        <Stat label="Outstanding balances" value={formatNaira(totalOutstanding)} />
      </div>

      <section className="card p-5">
        <h2 className="font-semibold">Outstanding balances</h2>
        <div className="table-wrap mt-3">
          <table className="table">
            <thead>
              <tr>
                <th>Booking</th>
                <th>Customer</th>
                <th>Collection</th>
                <th className="text-right">Outstanding</th>
              </tr>
            </thead>
            <tbody>
              {(outstanding ?? []).map((booking) => (
                <tr key={booking.id}>
                  <td>
                    <Link className="font-medium hover:underline" href={`/dashboard/bookings/${booking.id}`}>
                      {booking.reference}
                    </Link>
                  </td>
                  <td>{booking.customer_name}</td>
                  <td>{formatDate(booking.collection_date)}</td>
                  <td className="text-right font-medium text-amber-700">
                    {formatNaira(booking.balance_kobo)}
                  </td>
                </tr>
              ))}
              {(outstanding ?? []).length === 0 && (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-[var(--color-muted)]">
                    Everything is settled.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card p-5">
        <h2 className="font-semibold">Transactions</h2>
        <div className="table-wrap mt-3">
          <table className="table">
            <thead>
              <tr>
                <th>When</th>
                <th>Booking</th>
                <th>Customer</th>
                <th>Type</th>
                <th>Method</th>
                <th>Status</th>
                <th>Reference</th>
                <th className="text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {(payments ?? []).map((payment) => (
                <tr key={payment.id}>
                  <td className="whitespace-nowrap">
                    {formatDateTime(payment.paid_at ?? payment.created_at)}
                  </td>
                  <td>
                    {payment.bookings ? (
                      <Link className="hover:underline" href={`/dashboard/bookings/${payment.bookings.id}`}>
                        {payment.bookings.reference}
                      </Link>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>{payment.bookings?.customer_name ?? '—'}</td>
                  <td className="capitalize">{payment.kind}</td>
                  <td className="capitalize">{payment.method.replace('_', ' ')}</td>
                  <td>
                    <span
                      className={`badge ${
                        payment.status === 'success'
                          ? 'bg-emerald-50 text-emerald-800'
                          : payment.status === 'pending'
                            ? 'bg-amber-50 text-amber-800'
                            : 'bg-red-50 text-red-700'
                      }`}
                    >
                      {payment.status}
                    </span>
                  </td>
                  <td className="font-mono text-xs text-[var(--color-muted)]">
                    {payment.provider_reference}
                  </td>
                  <td className="text-right font-medium">{formatNaira(payment.amount_kobo)}</td>
                </tr>
              ))}
              {(payments ?? []).length === 0 && (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-[var(--color-muted)]">
                    No payments yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {(refunds ?? []).length > 0 && (
        <section className="card p-5">
          <h2 className="font-semibold">Refunds</h2>
          <div className="table-wrap mt-3">
            <table className="table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Booking</th>
                  <th>Reason</th>
                  <th className="text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {(refunds ?? []).map((refund) => (
                  <tr key={refund.id}>
                    <td className="whitespace-nowrap">{formatDateTime(refund.created_at)}</td>
                    <td>{refund.bookings?.reference ?? '—'}</td>
                    <td>{refund.reason ?? '—'}</td>
                    <td className="text-right font-medium">{formatNaira(refund.amount_kobo)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card p-4">
      <p className="text-sm text-[var(--color-muted)]">{label}</p>
      <p className="mt-1 text-2xl font-bold tracking-tight">{value}</p>
    </div>
  );
}

import Link from 'next/link';
import { requireMember } from '@/lib/domain/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { resolveMaintenance } from '@/app/dashboard/actions/returns';
import { formatNaira } from '@/lib/money';
import { formatDate, formatDateTime, todayISO } from '@/lib/dates';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Returns & damages' };

export default async function ReturnsPage() {
  const member = await requireMember();
  const db = createAdminClient();
  const today = todayISO();

  const [{ data: awaiting }, { data: inspections }, { data: damages }, { data: maintenance }] =
    await Promise.all([
      db
        .from('bookings')
        .select('id, reference, customer_name, return_date, collected_at')
        .eq('business_id', member.businessId)
        .eq('status', 'collected')
        .order('return_date'),
      db
        .from('returns')
        .select('*, bookings(id, reference, customer_name)')
        .eq('business_id', member.businessId)
        .order('inspected_at', { ascending: false })
        .limit(30),
      db
        .from('damage_reports')
        .select('*, products(name), bookings(id, reference)')
        .eq('business_id', member.businessId)
        .order('created_at', { ascending: false })
        .limit(30),
      db
        .from('maintenance_records')
        .select('*, products(name)')
        .eq('business_id', member.businessId)
        .eq('status', 'open')
        .order('started_at'),
    ]);

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold tracking-tight">Returns &amp; damages</h1>

      <section className="card p-5">
        <h2 className="font-semibold">Awaiting return</h2>
        <div className="table-wrap mt-3">
          <table className="table">
            <thead>
              <tr>
                <th>Booking</th>
                <th>Customer</th>
                <th>Due back</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {(awaiting ?? []).map((booking) => (
                <tr key={booking.id}>
                  <td className="font-medium">{booking.reference}</td>
                  <td>{booking.customer_name}</td>
                  <td className={booking.return_date < today ? 'font-medium text-red-700' : ''}>
                    {formatDate(booking.return_date)}
                    {booking.return_date < today && <span className="hint block">Overdue</span>}
                  </td>
                  <td className="text-right">
                    <Link className="btn-primary px-3 py-1.5" href={`/dashboard/bookings/${booking.id}`}>
                      Inspect return
                    </Link>
                  </td>
                </tr>
              ))}
              {(awaiting ?? []).length === 0 && (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-[var(--color-muted)]">
                    Nothing is out with customers.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card p-5">
        <h2 className="font-semibold">Equipment under maintenance</h2>
        <div className="table-wrap mt-3">
          <table className="table">
            <thead>
              <tr>
                <th>Product</th>
                <th className="text-right">Units</th>
                <th>Reason</th>
                <th>Since</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {(maintenance ?? []).map((record) => (
                <tr key={record.id}>
                  <td className="font-medium">{record.products?.name ?? '—'}</td>
                  <td className="text-right">{record.quantity}</td>
                  <td>{record.reason ?? '—'}</td>
                  <td className="whitespace-nowrap">{formatDateTime(record.started_at)}</td>
                  <td className="text-right">
                    <form action={resolveMaintenance}>
                      <input type="hidden" name="recordId" value={record.id} />
                      <button className="btn-secondary px-3 py-1.5" type="submit">
                        Return to service
                      </button>
                    </form>
                  </td>
                </tr>
              ))}
              {(maintenance ?? []).length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-[var(--color-muted)]">
                    Nothing under maintenance.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="font-semibold">Recent inspections</h2>
          <ul className="mt-3 divide-y divide-[var(--color-line)] text-sm">
            {(inspections ?? []).map((inspection) => (
              <li key={inspection.id} className="flex justify-between gap-3 py-2.5">
                <div>
                  <Link
                    className="font-medium hover:underline"
                    href={`/dashboard/bookings/${inspection.bookings?.id}`}
                  >
                    {inspection.bookings?.reference ?? '—'}
                  </Link>
                  <p className="hint">{formatDateTime(inspection.inspected_at)}</p>
                </div>
                <span className="font-medium">
                  {formatNaira(inspection.additional_charges_kobo)}
                </span>
              </li>
            ))}
            {(inspections ?? []).length === 0 && (
              <li className="py-4 text-[var(--color-muted)]">No inspections recorded.</li>
            )}
          </ul>
        </section>

        <section className="card p-5">
          <h2 className="font-semibold">Damage reports</h2>
          <ul className="mt-3 divide-y divide-[var(--color-line)] text-sm">
            {(damages ?? []).map((damage) => (
              <li key={damage.id} className="py-2.5">
                <div className="flex justify-between gap-3">
                  <span className="font-medium">
                    {damage.products?.name ?? '—'} × {damage.quantity}
                  </span>
                  <span>{formatNaira(damage.charge_kobo)}</span>
                </div>
                <p className="hint">
                  {damage.bookings?.reference ?? 'No booking'} · {formatDateTime(damage.created_at)}
                </p>
                {damage.description && <p className="mt-1">{damage.description}</p>}
              </li>
            ))}
            {(damages ?? []).length === 0 && (
              <li className="py-4 text-[var(--color-muted)]">No damage reported.</li>
            )}
          </ul>
        </section>
      </div>
    </div>
  );
}

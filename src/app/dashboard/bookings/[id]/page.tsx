import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireMember } from '@/lib/domain/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { StatusBadge } from '@/components/status-badge';
import { ActionForm, SubmitButton } from '@/components/action-form';
import {
  setBookingStatus,
  recordCollection,
  recordManualPayment,
  recordRefund,
  updateBookingCharges,
} from '@/app/dashboard/actions/bookings';
import { recordReturn } from '@/app/dashboard/actions/returns';
import { BOOKING_TRANSITIONS, type Booking, type BookingStatus } from '@/lib/domain/types';
import { formatNaira, koboToNaira } from '@/lib/money';
import { formatDate, formatDateTime } from '@/lib/dates';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Booking' };

export default async function BookingDetailPage(props: PageProps<'/dashboard/bookings/[id]'>) {
  const member = await requireMember();
  const { id } = await props.params;
  const db = createAdminClient();

  const [{ data }, { data: payments }, { data: refunds }, { data: inspections }] =
    await Promise.all([
      db
        .from('bookings')
        .select('*, booking_items(*)')
        .eq('id', id)
        .eq('business_id', member.businessId)
        .maybeSingle(),
      db.from('payments').select('*').eq('booking_id', id).order('created_at', { ascending: false }),
      db.from('refunds').select('*').eq('booking_id', id).order('created_at', { ascending: false }),
      db
        .from('returns')
        .select('*, return_items(*)')
        .eq('booking_id', id)
        .order('inspected_at', { ascending: false }),
    ]);

  if (!data) notFound();
  const booking = data as Booking;
  const items = booking.booking_items ?? [];
  const transitions = BOOKING_TRANSITIONS[booking.status as BookingStatus] ?? [];
  const canInspect = booking.status === 'collected';
  const canCollect = ['confirmed', 'ready_for_collection'].includes(booking.status);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link className="text-sm text-[var(--color-muted)] hover:underline" href="/dashboard/bookings">
            ← Bookings
          </Link>
          <h1 className="mt-2 text-2xl font-bold tracking-tight">{booking.reference}</h1>
          <p className="hint mt-1">Created {formatDateTime(booking.created_at)}</p>
        </div>
        <StatusBadge status={booking.status} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <section className="card p-5">
            <h2 className="font-semibold">Customer</h2>
            <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
              <Field label="Name" value={booking.customer_name} />
              <Field label="Phone" value={booking.customer_phone} />
              <Field label="Email" value={booking.customer_email ?? '—'} />
              <Field label="Note" value={booking.customer_note ?? '—'} />
              <Field label="Collection" value={formatDate(booking.collection_date)} />
              <Field label="Return" value={formatDate(booking.return_date)} />
              <Field label="Collected" value={formatDateTime(booking.collected_at)} />
              <Field label="Returned" value={formatDateTime(booking.returned_at)} />
            </dl>
          </section>

          <section className="card p-5">
            <h2 className="font-semibold">Equipment</h2>
            <div className="table-wrap mt-3">
              <table className="table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th className="text-right">Qty</th>
                    <th className="text-right">Out</th>
                    <th className="text-right">Back</th>
                    <th className="text-right">Missing</th>
                    <th className="text-right">Damaged</th>
                    <th className="text-right">Line total</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <p className="font-medium">{item.product_name}</p>
                        <p className="hint">
                          {formatNaira(item.daily_price_kobo)} / day × {item.rental_days} day(s)
                        </p>
                      </td>
                      <td className="text-right">{item.quantity}</td>
                      <td className="text-right">{item.quantity_collected}</td>
                      <td className="text-right">{item.quantity_returned}</td>
                      <td className="text-right">{item.quantity_missing}</td>
                      <td className="text-right">{item.quantity_damaged}</td>
                      <td className="text-right font-medium">{formatNaira(item.line_total_kobo)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {canCollect && (
            <section className="card p-5">
              <h2 className="font-semibold">Confirm collection</h2>
              <p className="hint mt-1">Record exactly how many units leave the premises.</p>
              <ActionForm action={recordCollection} className="mt-4 space-y-3">
                <input type="hidden" name="bookingId" value={booking.id} />
                {items.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-3">
                    <label className="text-sm" htmlFor={`collected_${item.id}`}>
                      {item.product_name}{' '}
                      <span className="hint">(booked {item.quantity})</span>
                    </label>
                    <input
                      id={`collected_${item.id}`}
                      className="field w-24"
                      type="number"
                      name={`collected_${item.id}`}
                      min={0}
                      max={item.quantity}
                      defaultValue={item.quantity}
                    />
                  </div>
                ))}
                <SubmitButton>Mark as collected</SubmitButton>
              </ActionForm>
            </section>
          )}

          {canInspect && (
            <section className="card p-5">
              <h2 className="font-semibold">Return inspection</h2>
              <p className="hint mt-1">
                Missing units are removed from stock. Damaged units go to maintenance and stay
                unrentable until cleared.
              </p>
              <ActionForm action={recordReturn} className="mt-4 space-y-4">
                <input type="hidden" name="bookingId" value={booking.id} />
                {items.map((item) => {
                  const out = item.quantity_collected || item.quantity;
                  return (
                    <div key={item.id} className="rounded-lg border border-[var(--color-line)] p-3">
                      <p className="text-sm font-medium">
                        {item.product_name} <span className="hint">({out} handed over)</span>
                      </p>
                      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <NumField name={`returned_${item.id}`} label="Returned" max={out} defaultValue={out} />
                        <NumField name={`missing_${item.id}`} label="Missing" max={out} defaultValue={0} />
                        <NumField name={`damaged_${item.id}`} label="Damaged" max={out} defaultValue={0} />
                        <div>
                          <label className="hint" htmlFor={`charge_${item.id}`}>
                            Charge (₦)
                          </label>
                          <input
                            id={`charge_${item.id}`}
                            className="field"
                            type="number"
                            name={`charge_${item.id}`}
                            min={0}
                            defaultValue={0}
                          />
                        </div>
                      </div>
                      <input
                        className="field mt-2"
                        name={`note_${item.id}`}
                        placeholder="Notes on this item (optional)"
                      />
                    </div>
                  );
                })}
                <textarea className="field" name="notes" rows={2} placeholder="Overall inspection notes" />
                <SubmitButton>Save return inspection</SubmitButton>
              </ActionForm>
            </section>
          )}

          {(inspections ?? []).length > 0 && (
            <section className="card p-5">
              <h2 className="font-semibold">Past inspections</h2>
              <ul className="mt-3 space-y-3 text-sm">
                {(inspections ?? []).map((inspection) => (
                  <li key={inspection.id} className="rounded-lg bg-[var(--color-canvas)] p-3">
                    <p className="font-medium">{formatDateTime(inspection.inspected_at)}</p>
                    <p className="hint">
                      Additional charges {formatNaira(inspection.additional_charges_kobo)}
                    </p>
                    {inspection.notes && <p className="mt-1">{inspection.notes}</p>}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="space-y-6">
          <section className="card p-5">
            <h2 className="font-semibold">Money</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <Row label="Rental subtotal" value={formatNaira(booking.items_subtotal_kobo)} />
              <Row label="Additional charges" value={formatNaira(booking.additional_charges_kobo)} />
              <Row label="Discount" value={`− ${formatNaira(booking.discount_kobo)}`} />
              <Row
                label={`Advance required (${booking.advance_percent}%)`}
                value={formatNaira(booking.advance_due_kobo)}
              />
              <Row label="Paid" value={formatNaira(booking.amount_paid_kobo)} />
              <Row label="Refunded" value={formatNaira(booking.amount_refunded_kobo)} />
              <div className="flex justify-between border-t border-[var(--color-line)] pt-2 font-semibold">
                <dt>Outstanding</dt>
                <dd>{formatNaira(Math.max(booking.balance_kobo, 0))}</dd>
              </div>
            </dl>
          </section>

          {transitions.length > 0 && (
            <section className="card p-5">
              <h2 className="font-semibold">Status</h2>
              <ActionForm action={setBookingStatus} className="mt-3 space-y-2">
                <input type="hidden" name="bookingId" value={booking.id} />
                <select className="field" name="status" defaultValue={transitions[0]}>
                  {transitions.map((next) => (
                    <option key={next} value={next}>
                      {next.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>
                <SubmitButton className="btn-secondary w-full">Update status</SubmitButton>
              </ActionForm>
            </section>
          )}

          <section className="card p-5">
            <h2 className="font-semibold">Record a payment</h2>
            <p className="hint mt-1">Cash or transfer taken in person.</p>
            <ActionForm action={recordManualPayment} className="mt-3 space-y-2">
              <input type="hidden" name="bookingId" value={booking.id} />
              <input className="field" type="number" name="amount" min={1} placeholder="Amount (₦)" required />
              <select className="field" name="kind" defaultValue="balance">
                <option value="advance">Advance</option>
                <option value="balance">Balance</option>
                <option value="additional">Additional charges</option>
              </select>
              <select className="field" name="method" defaultValue="cash">
                <option value="cash">Cash</option>
                <option value="bank_transfer">Bank transfer</option>
                <option value="other">Other</option>
              </select>
              <input className="field" name="note" placeholder="Note (optional)" />
              <SubmitButton className="btn-secondary w-full">Record payment</SubmitButton>
            </ActionForm>
          </section>

          <section className="card p-5">
            <h2 className="font-semibold">Charges &amp; discount</h2>
            <ActionForm action={updateBookingCharges} className="mt-3 space-y-2">
              <input type="hidden" name="bookingId" value={booking.id} />
              <div>
                <label className="hint" htmlFor="additionalCharges">Additional charges (₦)</label>
                <input
                  id="additionalCharges"
                  className="field"
                  type="number"
                  name="additionalCharges"
                  min={0}
                  defaultValue={koboToNaira(booking.additional_charges_kobo)}
                />
              </div>
              <div>
                <label className="hint" htmlFor="discount">Discount (₦)</label>
                <input
                  id="discount"
                  className="field"
                  type="number"
                  name="discount"
                  min={0}
                  defaultValue={koboToNaira(booking.discount_kobo)}
                />
              </div>
              <SubmitButton className="btn-secondary w-full">Update</SubmitButton>
            </ActionForm>
          </section>

          <section className="card p-5">
            <h2 className="font-semibold">Record a refund</h2>
            <p className="hint mt-1">Refunds are paid out manually, then logged here.</p>
            <ActionForm action={recordRefund} className="mt-3 space-y-2">
              <input type="hidden" name="bookingId" value={booking.id} />
              <input className="field" type="number" name="amount" min={1} placeholder="Amount (₦)" required />
              <select className="field" name="method" defaultValue="cash">
                <option value="cash">Cash</option>
                <option value="bank_transfer">Bank transfer</option>
                <option value="other">Other</option>
              </select>
              <input className="field" name="reason" placeholder="Reason" />
              <SubmitButton className="btn-danger w-full">Record refund</SubmitButton>
            </ActionForm>
          </section>

          <section className="card p-5">
            <h2 className="font-semibold">Ledger</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {(payments ?? []).map((payment) => (
                <li key={payment.id} className="flex justify-between gap-3">
                  <span>
                    <span className="capitalize">{payment.kind}</span> ·{' '}
                    <span className="capitalize text-[var(--color-muted)]">{payment.status}</span>
                    <span className="hint block">{formatDateTime(payment.paid_at ?? payment.created_at)}</span>
                  </span>
                  <span className="font-medium">{formatNaira(payment.amount_kobo)}</span>
                </li>
              ))}
              {(refunds ?? []).map((refund) => (
                <li key={refund.id} className="flex justify-between gap-3 text-red-700">
                  <span>
                    Refund
                    <span className="hint block">{formatDateTime(refund.created_at)}</span>
                  </span>
                  <span className="font-medium">− {formatNaira(refund.amount_kobo)}</span>
                </li>
              ))}
              {(payments ?? []).length === 0 && (refunds ?? []).length === 0 && (
                <li className="text-[var(--color-muted)]">Nothing recorded yet.</li>
              )}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}

function NumField({
  name,
  label,
  max,
  defaultValue,
}: {
  name: string;
  label: string;
  max: number;
  defaultValue: number;
}) {
  return (
    <div>
      <label className="hint" htmlFor={name}>
        {label}
      </label>
      <input
        id={name}
        className="field"
        type="number"
        name={name}
        min={0}
        max={max}
        defaultValue={defaultValue}
      />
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

'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireMember } from '@/lib/domain/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { nairaToKobo } from '@/lib/money';
import { BOOKING_TRANSITIONS, type BookingStatus } from '@/lib/domain/types';
import type { FormState } from '@/lib/form-state';
function revalidateBooking(id: string) {
  revalidatePath('/dashboard');
  revalidatePath('/dashboard/bookings');
  revalidatePath(`/dashboard/bookings/${id}`);
  revalidatePath('/dashboard/payments');
  revalidatePath('/dashboard/returns');
}

async function loadBooking(bookingId: string, businessId: string) {
  const { data } = await createAdminClient()
    .from('bookings')
    .select('*, booking_items(*)')
    .eq('id', bookingId)
    .eq('business_id', businessId)
    .maybeSingle();
  return data;
}

const TIMESTAMP_FOR: Partial<Record<BookingStatus, string>> = {
  confirmed: 'confirmed_at',
  collected: 'collected_at',
  returned: 'returned_at',
  completed: 'completed_at',
  cancelled: 'cancelled_at',
};

export async function setBookingStatus(_prev: FormState, formData: FormData): Promise<FormState> {
  const member = await requireMember();
  const bookingId = String(formData.get('bookingId') ?? '');
  const status = String(formData.get('status') ?? '') as BookingStatus;

  const booking = await loadBooking(bookingId, member.businessId);
  if (!booking) return { error: 'Booking not found.', success: null };

  const allowed = BOOKING_TRANSITIONS[booking.status as BookingStatus] ?? [];
  if (!allowed.includes(status)) {
    return {
      error: `A ${booking.status.replace(/_/g, ' ')} booking cannot move to ${status.replace(/_/g, ' ')}.`,
      success: null,
    };
  }

  const patch: Record<string, unknown> = { status };
  const stamp = TIMESTAMP_FOR[status];
  if (stamp) patch[stamp] = new Date().toISOString();
  if (status === 'confirmed') patch.reservation_expires_at = null;

  // Confirming by hand still records who did it, but never invents a payment.
  if (status === 'collected') {
    const db = createAdminClient();
    for (const item of booking.booking_items ?? []) {
      if (item.quantity_collected === 0) {
        await db
          .from('booking_items')
          .update({ quantity_collected: item.quantity })
          .eq('id', item.id);
      }
    }
  }

  const { error } = await createAdminClient()
    .from('bookings')
    .update(patch)
    .eq('id', bookingId)
    .eq('business_id', member.businessId);
  if (error) return { error: error.message, success: null };

  revalidateBooking(bookingId);
  return { error: null, success: `Booking marked ${status.replace(/_/g, ' ')}.` };
}

/** Records the quantities physically handed over at collection. */
export async function recordCollection(_prev: FormState, formData: FormData): Promise<FormState> {
  const member = await requireMember();
  const bookingId = String(formData.get('bookingId') ?? '');
  const booking = await loadBooking(bookingId, member.businessId);
  if (!booking) return { error: 'Booking not found.', success: null };
  if (!['confirmed', 'ready_for_collection'].includes(booking.status)) {
    return { error: 'Only a confirmed booking can be collected.', success: null };
  }

  const db = createAdminClient();
  for (const item of booking.booking_items ?? []) {
    const raw = formData.get(`collected_${item.id}`);
    const qty = Math.max(0, Math.min(Math.trunc(Number(raw ?? item.quantity)), item.quantity));
    await db.from('booking_items').update({ quantity_collected: qty }).eq('id', item.id);
  }

  await db
    .from('bookings')
    .update({ status: 'collected', collected_at: new Date().toISOString() })
    .eq('id', bookingId);

  revalidateBooking(bookingId);
  return { error: null, success: 'Collection recorded.' };
}

const chargeSchema = z.object({
  amount: z.coerce.number().min(0).max(100_000_000),
  discount: z.coerce.number().min(0).max(100_000_000),
});

export async function updateBookingCharges(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const member = await requireMember();
  const bookingId = String(formData.get('bookingId') ?? '');
  const parsed = chargeSchema.safeParse({
    amount: formData.get('additionalCharges') ?? 0,
    discount: formData.get('discount') ?? 0,
  });
  if (!parsed.success) return { error: 'Enter valid amounts.', success: null };

  const { error } = await createAdminClient()
    .from('bookings')
    .update({
      additional_charges_kobo: nairaToKobo(parsed.data.amount),
      discount_kobo: nairaToKobo(parsed.data.discount),
    })
    .eq('id', bookingId)
    .eq('business_id', member.businessId);
  if (error) return { error: error.message, success: null };

  revalidateBooking(bookingId);
  return { error: null, success: 'Charges updated.' };
}

const manualPaymentSchema = z.object({
  amount: z.coerce.number().positive('Enter an amount greater than zero.'),
  method: z.enum(['cash', 'bank_transfer', 'other']),
  kind: z.enum(['advance', 'balance', 'additional']),
  note: z.string().trim().max(300).optional().default(''),
});

/** Cash / transfer taken in person. Paystack payments never come through here. */
export async function recordManualPayment(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const member = await requireMember();
  const bookingId = String(formData.get('bookingId') ?? '');
  const parsed = manualPaymentSchema.safeParse({
    amount: formData.get('amount'),
    method: formData.get('method'),
    kind: formData.get('kind'),
    note: formData.get('note') ?? '',
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message, success: null };

  const booking = await loadBooking(bookingId, member.businessId);
  if (!booking) return { error: 'Booking not found.', success: null };

  const db = createAdminClient();
  const { error } = await db.from('payments').insert({
    business_id: member.businessId,
    booking_id: bookingId,
    kind: parsed.data.kind,
    method: parsed.data.method,
    status: 'success',
    amount_kobo: nairaToKobo(parsed.data.amount),
    provider: 'manual',
    provider_reference: `MANUAL-${crypto.randomUUID()}`,
    note: parsed.data.note || null,
    paid_at: new Date().toISOString(),
    recorded_by: member.userId,
  });
  if (error) return { error: error.message, success: null };

  await db.rpc('recalculate_booking_payments', { p_booking_id: bookingId });

  revalidateBooking(bookingId);
  return { error: null, success: 'Payment recorded.' };
}

export async function recordRefund(_prev: FormState, formData: FormData): Promise<FormState> {
  const member = await requireMember();
  const bookingId = String(formData.get('bookingId') ?? '');
  const amount = Number(formData.get('amount') ?? 0);
  const reason = String(formData.get('reason') ?? '').slice(0, 300);
  const method = String(formData.get('method') ?? 'cash');

  if (!(amount > 0)) return { error: 'Enter a refund amount.', success: null };

  const booking = await loadBooking(bookingId, member.businessId);
  if (!booking) return { error: 'Booking not found.', success: null };

  const refundKobo = nairaToKobo(amount);
  if (refundKobo > booking.amount_paid_kobo - booking.amount_refunded_kobo) {
    return { error: 'Refund is larger than the amount still held for this booking.', success: null };
  }

  const db = createAdminClient();
  const { error } = await db.from('refunds').insert({
    business_id: member.businessId,
    booking_id: bookingId,
    amount_kobo: refundKobo,
    method: method as 'cash' | 'bank_transfer' | 'other',
    reason: reason || null,
    recorded_by: member.userId,
  });
  if (error) return { error: error.message, success: null };

  await db.rpc('recalculate_booking_payments', { p_booking_id: bookingId });

  revalidateBooking(bookingId);
  return { error: null, success: 'Refund recorded.' };
}

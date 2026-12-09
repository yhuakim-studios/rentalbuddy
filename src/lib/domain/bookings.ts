import 'server-only';
import { randomUUID } from 'node:crypto';
import { createAdminClient } from '@/lib/supabase/admin';
import { getActiveBusiness, getBusinessSettings } from './business';
import { getPaymentProvider } from '@/lib/payments';
import { env } from '@/lib/env';
import { AppError, describeBookingError } from './errors';
import type { Booking, Payment } from './types';

export interface CreateBookingInput {
  items: { productId: string; quantity: number }[];
  collectionDate: string;
  returnDate: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  customerNote?: string | null;
}

/**
 * Creates a reservation. Pricing, availability and the advance amount are all
 * decided inside Postgres under a row lock — nothing here is client supplied
 * except quantities, dates and contact details.
 */
export async function createBooking(input: CreateBookingInput): Promise<Booking> {
  const business = await getActiveBusiness();
  const { data, error } = await createAdminClient().rpc('create_booking', {
    p_business_id: business.id,
    p_items: input.items.map((i) => ({ product_id: i.productId, quantity: i.quantity })),
    p_collection_date: input.collectionDate,
    p_return_date: input.returnDate,
    p_customer_name: input.customerName,
    p_customer_phone: input.customerPhone,
    p_customer_email: input.customerEmail ?? null,
    p_customer_note: input.customerNote ?? null,
    p_advance_percent: null,
  });

  if (error) throw new AppError(describeBookingError(error.message), 409);
  return data as Booking;
}

export async function getBookingByReference(reference: string): Promise<Booking | null> {
  const business = await getActiveBusiness();
  const { data } = await createAdminClient()
    .from('bookings')
    .select('*, booking_items(*)')
    .eq('business_id', business.id)
    .eq('reference', reference.toUpperCase().trim())
    .maybeSingle();
  return (data as Booking) ?? null;
}

/** Guest access requires both the reference and the opaque token. */
export async function getBookingForGuest(
  reference: string,
  token: string,
): Promise<Booking | null> {
  const booking = await getBookingByReference(reference);
  if (!booking) return null;
  if (!token || booking.access_token !== token) return null;
  return booking;
}

/**
 * Guests may also look a booking up with reference + the phone number used on
 * it. Phone is compared on digits only so formatting differences do not matter.
 */
export async function getBookingByReferenceAndPhone(
  reference: string,
  phone: string,
): Promise<Booking | null> {
  const booking = await getBookingByReference(reference);
  if (!booking) return null;
  const digits = (value: string) => value.replace(/\D/g, '').slice(-10);
  if (!phone || digits(booking.customer_phone) !== digits(phone)) return null;
  return booking;
}

export async function listPayments(bookingId: string): Promise<Payment[]> {
  const { data } = await createAdminClient()
    .from('payments')
    .select('*')
    .eq('booking_id', bookingId)
    .order('created_at', { ascending: false });
  return (data ?? []) as Payment[];
}

/** Net of refunds — a refund puts money back on the customer's tab. */
export function netPaidKobo(booking: Booking): number {
  return booking.amount_paid_kobo - booking.amount_refunded_kobo;
}

export function amountDueNow(booking: Booking): number {
  const net = netPaidKobo(booking);
  if (net < booking.advance_due_kobo) return booking.advance_due_kobo - net;
  return Math.max(booking.balance_kobo, 0);
}

export function paymentKindFor(booking: Booking): 'advance' | 'balance' {
  return netPaidKobo(booking) < booking.advance_due_kobo ? 'advance' : 'balance';
}

/**
 * Starts a checkout for the amount currently owed. Reuses a live pending
 * payment row for the same amount instead of stacking duplicates.
 */
export async function startPayment(
  booking: Booking,
  requestedKobo?: number,
): Promise<{ authorizationUrl: string; reference: string; amountKobo: number }> {
  const db = createAdminClient();
  const settings = await getBusinessSettings();
  const provider = getPaymentProvider();

  const due = amountDueNow(booking);
  const amountKobo = Math.min(
    Math.max(requestedKobo && requestedKobo > 0 ? requestedKobo : due, 100),
    Math.max(due, 100),
  );

  if (due <= 0) throw new AppError('This booking is already fully paid.', 400);
  if (booking.status === 'cancelled' || booking.status === 'expired') {
    throw new AppError('This booking is no longer active.', 409);
  }

  const { data: existing } = await db
    .from('payments')
    .select('*')
    .eq('booking_id', booking.id)
    .eq('status', 'pending')
    .eq('amount_kobo', amountKobo)
    .not('authorization_url', 'is', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existing?.authorization_url) {
    return {
      authorizationUrl: existing.authorization_url as string,
      reference: existing.provider_reference as string,
      amountKobo,
    };
  }

  const reference = `${booking.reference}-${randomUUID().slice(0, 8)}`.toUpperCase();
  const callbackUrl = `${env.siteUrl}/payment/callback`;

  const { data: paymentRow, error: insertError } = await db
    .from('payments')
    .insert({
      business_id: booking.business_id,
      booking_id: booking.id,
      kind: paymentKindFor(booking),
      method: 'paystack',
      status: 'pending',
      amount_kobo: amountKobo,
      provider: provider.name,
      provider_reference: reference,
    })
    .select()
    .single();

  if (insertError) throw new AppError(insertError.message, 500);

  try {
    const init = await provider.initialize({
      reference,
      amountKobo,
      email: booking.customer_email || `${booking.reference.toLowerCase()}@renthub.invalid`,
      callbackUrl,
      metadata: {
        booking_id: booking.id,
        booking_reference: booking.reference,
        business_id: booking.business_id,
        customer_phone: booking.customer_phone,
      },
      subaccount: settings.paystack_subaccount,
    });

    await db
      .from('payments')
      .update({ authorization_url: init.authorizationUrl })
      .eq('id', paymentRow.id);

    return { authorizationUrl: init.authorizationUrl, reference, amountKobo };
  } catch (error) {
    await db.from('payments').update({ status: 'failed' }).eq('id', paymentRow.id);
    throw new AppError(
      error instanceof Error ? error.message : 'Could not start the payment.',
      502,
    );
  }
}

export interface VerificationOutcome {
  status: 'success' | 'failed' | 'pending' | 'unknown_reference';
  booking: Booking | null;
  message: string;
}

/**
 * The single source of truth for payment state. Both the browser callback and
 * the provider webhook funnel through here; it is idempotent, so a duplicate
 * webhook can never credit a booking twice.
 */
export async function verifyAndApplyPayment(reference: string): Promise<VerificationOutcome> {
  const db = createAdminClient();
  const provider = getPaymentProvider();

  const { data: payment } = await db
    .from('payments')
    .select('*')
    .eq('provider_reference', reference)
    .maybeSingle();

  if (!payment) {
    return { status: 'unknown_reference', booking: null, message: 'Unknown payment reference.' };
  }

  // Already applied — return current state without touching the ledger again.
  if (payment.status === 'success') {
    const { data: booking } = await db
      .from('bookings')
      .select('*, booking_items(*)')
      .eq('id', payment.booking_id)
      .single();
    return {
      status: 'success',
      booking: booking as Booking,
      message: 'Payment already confirmed.',
    };
  }

  const result = await provider.verify(reference);

  if (result.status !== 'success') {
    if (result.status === 'failed') {
      await db
        .from('payments')
        .update({ status: 'failed', provider_payload: result.raw as object })
        .eq('id', payment.id)
        .eq('status', 'pending');
    }
    const { data: booking } = await db
      .from('bookings')
      .select('*, booking_items(*)')
      .eq('id', payment.booking_id)
      .single();
    return {
      status: result.status,
      booking: booking as Booking,
      message:
        result.status === 'pending'
          ? 'Payment has not been completed yet.'
          : 'The payment was not successful.',
    };
  }

  if (result.amountKobo < Number(payment.amount_kobo)) {
    await db
      .from('payments')
      .update({
        status: 'failed',
        note: `Underpaid: expected ${payment.amount_kobo}, received ${result.amountKobo}`,
        provider_payload: result.raw as object,
      })
      .eq('id', payment.id)
      .eq('status', 'pending');
    return {
      status: 'failed',
      booking: null,
      message: 'The amount received did not match the amount due.',
    };
  }

  // Conditional update on status='pending' is the idempotency guard: a second
  // concurrent webhook updates zero rows and skips the recalculation.
  const { data: claimed } = await db
    .from('payments')
    .update({
      status: 'success',
      paid_at: new Date().toISOString(),
      amount_kobo: result.amountKobo,
      provider_payload: result.raw as object,
    })
    .eq('id', payment.id)
    .eq('status', 'pending')
    .select()
    .maybeSingle();

  if (claimed) {
    await db.rpc('recalculate_booking_payments', { p_booking_id: payment.booking_id });
  }

  const { data: booking } = await db
    .from('bookings')
    .select('*, booking_items(*)')
    .eq('id', payment.booking_id)
    .single();

  return { status: 'success', booking: booking as Booking, message: 'Payment confirmed.' };
}

export async function expireStaleReservations(): Promise<number> {
  const { data, error } = await createAdminClient().rpc('expire_stale_reservations');
  if (error) throw new AppError(error.message, 500);
  return Number(data ?? 0);
}

'use server';

import { redirect } from 'next/navigation';
import {
  getBookingByReferenceAndPhone,
  getBookingForGuest,
  startPayment,
} from '@/lib/domain/bookings';
import { AppError } from '@/lib/domain/errors';
import type { TrackState } from '@/lib/form-state';

export async function trackBooking(_prev: TrackState, formData: FormData): Promise<TrackState> {
  const reference = String(formData.get('reference') ?? '').trim();
  const phone = String(formData.get('phone') ?? '').trim();

  if (!reference || !phone) {
    return { error: 'Enter both your booking reference and phone number.' };
  }

  const booking = await getBookingByReferenceAndPhone(reference, phone);
  if (!booking) {
    return { error: 'We could not find a booking with those details.' };
  }

  redirect(`/booking/${booking.reference}?token=${booking.access_token}`);
}

export async function payBalance(formData: FormData) {
  const reference = String(formData.get('reference') ?? '');
  const token = String(formData.get('token') ?? '');

  const booking = await getBookingForGuest(reference, token);
  if (!booking) redirect('/track');

  let url: string;
  try {
    const payment = await startPayment(booking);
    url = payment.authorizationUrl;
  } catch (error) {
    const message = error instanceof AppError ? error.message : 'Could not start the payment.';
    redirect(`/booking/${reference}?token=${token}&error=${encodeURIComponent(message)}`);
  }
  redirect(url);
}

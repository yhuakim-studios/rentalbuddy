'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { buildCartView } from '@/lib/domain/cart-view';
import { clearCart } from '@/lib/domain/cart';
import { createBooking, startPayment } from '@/lib/domain/bookings';
import { AppError } from '@/lib/domain/errors';
import type { CheckoutState } from '@/lib/form-state';

const schema = z.object({
  customerName: z.string().trim().min(2, 'Please enter your full name.').max(120),
  customerPhone: z
    .string()
    .trim()
    .min(7, 'Please enter a valid phone number.')
    .max(20)
    .regex(/^[0-9+\-\s()]+$/, 'Please enter a valid phone number.'),
  customerEmail: z.union([z.literal(''), z.email('Please enter a valid email address.')]),
  customerNote: z.string().trim().max(500).optional().default(''),
  acceptTerms: z.literal('on', { message: 'Please accept the rental terms.' }),
});

export async function placeBooking(
  _prev: CheckoutState,
  formData: FormData,
): Promise<CheckoutState> {
  const parsed = schema.safeParse({
    customerName: formData.get('customerName') ?? '',
    customerPhone: formData.get('customerPhone') ?? '',
    customerEmail: formData.get('customerEmail') ?? '',
    customerNote: formData.get('customerNote') ?? '',
    acceptTerms: formData.get('acceptTerms') ?? '',
  });

  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? 'form');
      fieldErrors[key] ??= issue.message;
    }
    return { error: 'Please correct the highlighted fields.', fieldErrors };
  }

  // Re-price and re-check availability server-side right before committing.
  const view = await buildCartView();
  if (view.lines.length === 0) {
    return { error: 'Your booking is empty.', fieldErrors: {} };
  }
  if (!view.isBookable) {
    return { error: view.issues[0] ?? 'Some items are no longer available.', fieldErrors: {} };
  }

  let authorizationUrl: string;
  try {
    const booking = await createBooking({
      items: view.lines.map((l) => ({ productId: l.product.id, quantity: l.quantity })),
      collectionDate: view.collectionDate,
      returnDate: view.returnDate,
      customerName: parsed.data.customerName,
      customerPhone: parsed.data.customerPhone,
      customerEmail: parsed.data.customerEmail || null,
      customerNote: parsed.data.customerNote || null,
    });

    const payment = await startPayment(booking);
    authorizationUrl = payment.authorizationUrl;
    await clearCart();
  } catch (error) {
    if (error instanceof AppError) return { error: error.message, fieldErrors: {} };
    throw error;
  }

  redirect(authorizationUrl);
}

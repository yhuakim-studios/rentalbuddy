'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireMember } from '@/lib/domain/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import type { FormState } from '@/lib/form-state';


const schema = z
  .object({
    businessName: z.string().trim().min(2).max(120),
    phone: z.string().trim().max(30).optional().default(''),
    email: z.union([z.literal(''), z.email()]).optional().default(''),
    pickupAddress: z.string().trim().max(400).optional().default(''),
    terms: z.string().trim().max(2000).optional().default(''),
    advanceMin: z.coerce.number().min(0).max(100),
    advanceDefault: z.coerce.number().min(0).max(100),
    advanceMax: z.coerce.number().min(0).max(100),
    holdMinutes: z.coerce.number().int().min(5).max(1440),
    minRentalDays: z.coerce.number().int().min(1).max(365),
    paystackPublicKey: z.string().trim().max(200).optional().default(''),
    paystackSubaccount: z.string().trim().max(100).optional().default(''),
  })
  .refine((v) => v.advanceMin <= v.advanceDefault && v.advanceDefault <= v.advanceMax, {
    message: 'The default advance must sit between the minimum and maximum.',
  });

export async function updateSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  const member = await requireMember();
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message, success: null };
  }
  const v = parsed.data;
  const db = createAdminClient();

  const { error: businessError } = await db
    .from('businesses')
    .update({
      name: v.businessName,
      phone: v.phone || null,
      email: v.email || null,
      address: v.pickupAddress || null,
    })
    .eq('id', member.businessId);
  if (businessError) return { error: businessError.message, success: null };

  const { error } = await db
    .from('business_settings')
    .update({
      advance_percent_default: v.advanceDefault,
      advance_percent_min: v.advanceMin,
      advance_percent_max: v.advanceMax,
      reservation_hold_minutes: v.holdMinutes,
      min_rental_days: v.minRentalDays,
      pickup_address: v.pickupAddress || null,
      contact_phone: v.phone || null,
      terms: v.terms || null,
      paystack_public_key: v.paystackPublicKey || null,
      paystack_subaccount: v.paystackSubaccount || null,
    })
    .eq('business_id', member.businessId);
  if (error) return { error: error.message, success: null };

  revalidatePath('/', 'layout');
  return { error: null, success: 'Settings saved.' };
}

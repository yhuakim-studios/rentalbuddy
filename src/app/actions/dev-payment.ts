'use server';

import { redirect } from 'next/navigation';
import { env } from '@/lib/env';
import { createAdminClient } from '@/lib/supabase/admin';

/** Only usable while the dev payment provider is active. */
export async function confirmDevPayment(formData: FormData) {
  if (env.paymentProvider !== 'dev') {
    throw new Error('Development payments are disabled.');
  }
  const reference = String(formData.get('reference') ?? '');
  const outcome = String(formData.get('outcome') ?? 'cancel');
  if (!reference) redirect('/');

  if (outcome === 'success') {
    await createAdminClient()
      .from('payments')
      .update({ provider_payload: { dev_confirmed: true, confirmed_at: new Date().toISOString() } })
      .eq('provider_reference', reference)
      .eq('status', 'pending');
  }

  redirect(`/payment/callback?reference=${encodeURIComponent(reference)}`);
}

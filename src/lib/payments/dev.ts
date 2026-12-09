import 'server-only';
import type {
  InitializeArgs,
  InitializeResult,
  PaymentProvider,
  VerifyResult,
} from './provider';

/**
 * Local development stand-in used only when no Paystack secret is configured.
 * It never reports a payment as successful on its own: the operator must
 * explicitly confirm it on /dev/pay, which marks the payment row paid. This
 * module refuses to load in production.
 */
function assertNotProduction() {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEV_PAYMENTS !== 'true') {
    throw new Error(
      'The development payment provider is disabled in production. ' +
        'Set PAYSTACK_SECRET_KEY to accept real payments.',
    );
  }
}

export const devProvider: PaymentProvider = {
  name: 'dev',
  isLive: false,

  async initialize(args: InitializeArgs): Promise<InitializeResult> {
    assertNotProduction();
    const url = new URL('/dev/pay', args.callbackUrl);
    url.searchParams.set('reference', args.reference);
    url.searchParams.set('amount', String(args.amountKobo));
    url.searchParams.set('callback', args.callbackUrl);
    return { reference: args.reference, authorizationUrl: url.toString() };
  },

  /**
   * Verification is delegated to the stored payment row: /dev/pay flips it to
   * success only on an explicit operator click, so nothing here fabricates a
   * successful charge.
   */
  async verify(reference: string): Promise<VerifyResult> {
    assertNotProduction();
    const { createAdminClient } = await import('@/lib/supabase/admin');
    const { data } = await createAdminClient()
      .from('payments')
      .select('amount_kobo, status, provider_payload')
      .eq('provider_reference', reference)
      .maybeSingle();

    if (!data) {
      return { status: 'failed', amountKobo: 0, reference, raw: null };
    }
    const confirmed =
      (data.provider_payload as { dev_confirmed?: boolean } | null)?.dev_confirmed === true;
    return {
      status: confirmed ? 'success' : 'pending',
      amountKobo: Number(data.amount_kobo),
      reference,
      raw: data.provider_payload,
    };
  },

  verifyWebhook(): boolean {
    return false;
  },
};

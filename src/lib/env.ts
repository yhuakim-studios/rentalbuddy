/** Centralised, validated environment access. Fails loudly instead of at runtime. */

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Missing required environment variable ${name}. See .env.example and README.md.`,
    );
  }
  return value;
}

function optional(name: string, fallback = ''): string {
  return process.env[name] ?? fallback;
}

export const env = {
  get supabaseUrl() {
    return required('NEXT_PUBLIC_SUPABASE_URL');
  },
  /**
   * Supabase renamed the browser-safe key from "anon" to "publishable".
   * Either spelling works; the newer one wins when both are present.
   */
  get supabaseAnonKey() {
    const key =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!key) {
      throw new Error(
        'Missing NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or the older ' +
          'NEXT_PUBLIC_SUPABASE_ANON_KEY). See .env.example.',
      );
    }
    return key;
  },
  get supabaseServiceRoleKey() {
    return required('SUPABASE_SERVICE_ROLE_KEY');
  },
  get businessSlug() {
    return optional('RENTHUB_BUSINESS_SLUG', 'renthub');
  },
  get siteUrl() {
    return optional('NEXT_PUBLIC_SITE_URL', 'http://localhost:3000').replace(/\/$/, '');
  },
  /** 'paystack' for real charges, 'dev' for a local no-network stand-in. */
  get paymentProvider(): 'paystack' | 'dev' {
    const configured = optional('PAYMENT_PROVIDER').toLowerCase();
    if (configured === 'paystack' || configured === 'dev') return configured;
    return process.env.PAYSTACK_SECRET_KEY ? 'paystack' : 'dev';
  },
  get paystackSecretKey() {
    return required('PAYSTACK_SECRET_KEY');
  },
  get cronSecret() {
    return optional('CRON_SECRET');
  },
};

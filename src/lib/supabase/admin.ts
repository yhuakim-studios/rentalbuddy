import 'server-only';
import { createClient as createSupabaseClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from '@/lib/env';

let cached: SupabaseClient | null = null;

/**
 * Service-role client. Bypasses RLS, so it must never be imported into a
 * client component. Used for guest booking writes, payment verification and
 * anything else where the caller has no Supabase identity.
 */
export function createAdminClient(): SupabaseClient {
  if (cached) return cached;
  cached = createSupabaseClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cached;
}

import 'server-only';
import { cache } from 'react';
import { createAdminClient } from '@/lib/supabase/admin';
import { env } from '@/lib/env';
import type { Business, BusinessSettings } from './types';

/**
 * The active business. Today this resolves a single slug from the environment;
 * when RentHub serves several businesses this is the only place that changes
 * (host header, path segment or member context) — nothing downstream hardcodes
 * a business id.
 */
export const getActiveBusiness = cache(async (): Promise<Business> => {
  const { data, error } = await createAdminClient()
    .from('businesses')
    .select('*')
    .eq('slug', env.businessSlug)
    .maybeSingle();

  if (error) throw new Error(`Failed to load business: ${error.message}`);
  if (!data) {
    throw new Error(
      `No business with slug "${env.businessSlug}". Run supabase/seed.sql, or set RENTHUB_BUSINESS_SLUG.`,
    );
  }
  return data as Business;
});

export const getBusinessSettings = cache(async (): Promise<BusinessSettings> => {
  const business = await getActiveBusiness();
  const { data, error } = await createAdminClient()
    .from('business_settings')
    .select('*')
    .eq('business_id', business.id)
    .maybeSingle();

  if (error) throw new Error(`Failed to load settings: ${error.message}`);
  if (!data) throw new Error('Business settings row is missing. Run supabase/seed.sql.');
  return data as BusinessSettings;
});

/** Business the signed-in dashboard user belongs to, or null. */
export async function getMemberBusinessId(userId: string): Promise<string | null> {
  const { data } = await createAdminClient()
    .from('business_members')
    .select('business_id')
    .eq('user_id', userId)
    .limit(1)
    .maybeSingle();
  return data?.business_id ?? null;
}

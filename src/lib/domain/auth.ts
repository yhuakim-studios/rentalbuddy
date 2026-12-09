import 'server-only';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getActiveBusiness } from './business';

export interface Member {
  userId: string;
  email: string;
  fullName: string | null;
  businessId: string;
  role: 'owner' | 'manager' | 'staff';
}

export const getCurrentMember = cache(async (): Promise<Member | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: membership } = await createAdminClient()
    .from('business_members')
    .select('business_id, role')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle();

  if (!membership) return null;

  const { data: profile } = await createAdminClient()
    .from('profiles')
    .select('full_name')
    .eq('id', user.id)
    .maybeSingle();

  return {
    userId: user.id,
    email: user.email ?? '',
    fullName: profile?.full_name ?? null,
    businessId: membership.business_id as string,
    role: membership.role as Member['role'],
  };
});

/** Guard for every dashboard page and server action. */
export async function requireMember(): Promise<Member> {
  const member = await getCurrentMember();
  if (!member) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    redirect(user ? '/claim' : '/login');
  }
  return member;
}

export async function requireOwner(): Promise<Member> {
  const member = await requireMember();
  if (member.role !== 'owner') {
    throw new Error('Only the business owner can perform this action.');
  }
  return member;
}

/**
 * First-run bootstrap: the first signed-in user may claim an unowned business.
 * Once a business has any member this always fails.
 */
export async function claimBusiness(userId: string): Promise<'claimed' | 'taken' | 'already'> {
  const business = await getActiveBusiness();
  const db = createAdminClient();

  const { data: existing } = await db
    .from('business_members')
    .select('user_id')
    .eq('business_id', business.id);

  if (existing && existing.length > 0) {
    return existing.some((m) => m.user_id === userId) ? 'already' : 'taken';
  }

  const { error } = await db
    .from('business_members')
    .insert({ business_id: business.id, user_id: userId, role: 'owner' });

  return error ? 'taken' : 'claimed';
}

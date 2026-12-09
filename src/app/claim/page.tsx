import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentMember } from '@/lib/domain/auth';
import { getActiveBusiness } from '@/lib/domain/business';
import { claimBusinessAction, signOut } from '@/app/actions/auth';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Claim business' };

export default async function ClaimPage(props: PageProps<'/claim'>) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const member = await getCurrentMember();
  if (member) redirect('/dashboard');

  const params = await props.searchParams;
  const taken = params.status === 'taken';
  const business = await getActiveBusiness();

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--color-canvas)] p-4">
      <div className="card w-full max-w-md p-6">
        <h1 className="text-xl font-bold">Link your account to {business.name}</h1>
        {taken ? (
          <>
            <p className="mt-3 text-sm text-[var(--color-muted)]">
              This business already has an owner. Ask them to add{' '}
              <strong>{user.email}</strong> as a team member from Dashboard → Settings.
            </p>
            <form action={signOut} className="mt-5">
              <button className="btn-secondary w-full" type="submit">
                Sign out
              </button>
            </form>
          </>
        ) : (
          <>
            <p className="mt-3 text-sm text-[var(--color-muted)]">
              No one owns this business yet. Claiming it makes <strong>{user.email}</strong> the
              owner, with full access to inventory, bookings and payments.
            </p>
            <form action={claimBusinessAction} className="mt-5">
              <button className="btn-primary w-full" type="submit">
                Claim {business.name}
              </button>
            </form>
          </>
        )}
        <Link className="mt-4 block text-center text-sm text-[var(--color-muted)] hover:underline" href="/">
          Back to the store
        </Link>
      </div>
    </div>
  );
}

import Link from 'next/link';
import { LoginForm } from './login-form';

export const metadata = { title: 'Owner sign in' };

export default async function LoginPage(props: PageProps<'/login'>) {
  const params = await props.searchParams;
  const next = typeof params.next === 'string' ? params.next : '/dashboard';

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--color-canvas)] p-4">
      <div className="card w-full max-w-sm p-6">
        <Link href="/" className="mb-6 flex items-center gap-2 font-bold">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--color-brand)] text-sm text-white">
            RH
          </span>
          RentHub
        </Link>
        <h1 className="text-xl font-bold">Owner dashboard</h1>
        <p className="mt-1 mb-6 text-sm text-[var(--color-muted)]">
          Sign in to manage inventory, bookings and payments.
        </p>
        <LoginForm next={next} />
      </div>
    </div>
  );
}

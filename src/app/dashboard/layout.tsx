import Link from 'next/link';
import { requireMember } from '@/lib/domain/auth';
import { getActiveBusiness } from '@/lib/domain/business';
import { signOut } from '@/app/actions/auth';

const NAV = [
  { href: '/dashboard', label: 'Overview' },
  { href: '/dashboard/bookings', label: 'Bookings' },
  { href: '/dashboard/inventory', label: 'Inventory' },
  { href: '/dashboard/categories', label: 'Categories' },
  { href: '/dashboard/payments', label: 'Payments' },
  { href: '/dashboard/returns', label: 'Returns & damages' },
  { href: '/dashboard/customers', label: 'Customers' },
  { href: '/dashboard/settings', label: 'Settings' },
] as const;

export default async function DashboardLayout({ children }: LayoutProps<'/dashboard'>) {
  const [member, business] = await Promise.all([requireMember(), getActiveBusiness()]);

  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-canvas)]">
      <header className="border-b border-[var(--color-line)] bg-white">
        <div className="container-page flex h-14 items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link href="/dashboard" className="font-bold">
              {business.name}
            </Link>
            <span className="badge bg-[#e8f1ed] text-[var(--color-brand)]">Dashboard</span>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <Link className="hover:underline" href="/">
              View store
            </Link>
            <span className="hidden text-[var(--color-muted)] sm:inline">{member.email}</span>
            <form action={signOut}>
              <button className="btn-secondary px-3 py-1.5" type="submit">
                Sign out
              </button>
            </form>
          </div>
        </div>
        <nav className="container-page -mb-px flex gap-1 overflow-x-auto text-sm">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="whitespace-nowrap border-b-2 border-transparent px-3 py-2.5 font-medium text-[var(--color-muted)] hover:border-[var(--color-line)] hover:text-[var(--color-ink)]"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </header>
      <main className="container-page flex-1 py-8">{children}</main>
    </div>
  );
}

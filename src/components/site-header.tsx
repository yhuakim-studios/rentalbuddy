import Link from 'next/link';
import { readCart, cartItemCount } from '@/lib/domain/cart';
import { getActiveBusiness } from '@/lib/domain/business';

export async function SiteHeader() {
  const [cart, business] = await Promise.all([readCart(), getActiveBusiness()]);
  const count = cartItemCount(cart);

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--color-line)] bg-white/90 backdrop-blur">
      <div className="container-page flex h-16 items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2 font-bold tracking-tight">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--color-brand)] text-sm text-white">
            RH
          </span>
          <span className="hidden sm:inline">{business.name}</span>
        </Link>

        <nav className="flex items-center gap-1 text-sm font-medium sm:gap-4">
          <Link className="rounded-md px-2 py-1.5 hover:bg-[var(--color-canvas)]" href="/categories">
            Categories
          </Link>
          <Link className="rounded-md px-2 py-1.5 hover:bg-[var(--color-canvas)]" href="/products">
            All equipment
          </Link>
          <Link className="rounded-md px-2 py-1.5 hover:bg-[var(--color-canvas)]" href="/track">
            Track booking
          </Link>
          <Link className="btn-primary px-3 py-2" href="/cart">
            Cart
            {count > 0 && (
              <span className="rounded-full bg-white/25 px-1.5 text-xs">{count}</span>
            )}
          </Link>
        </nav>
      </div>
    </header>
  );
}

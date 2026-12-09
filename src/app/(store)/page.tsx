import Link from 'next/link';
import { listCategories, listProducts } from '@/lib/domain/catalogue';
import { getActiveBusiness, getBusinessSettings } from '@/lib/domain/business';
import { ProductCard } from '@/components/product-card';
import { DateRangeForm } from '@/components/date-range-form';
import { readCart, defaultDates } from '@/lib/domain/cart';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [business, settings, categories, products, cart] = await Promise.all([
    getActiveBusiness(),
    getBusinessSettings(),
    listCategories(),
    listProducts({ onlyAvailable: true }),
    readCart(),
  ]);

  const fallback = defaultDates();
  const collectionDate = cart.collectionDate ?? fallback.collectionDate;
  const returnDate = cart.returnDate ?? fallback.returnDate;
  const featured = products.slice(0, 8);

  return (
    <div>
      <section className="border-b border-[var(--color-line)] bg-white">
        <div className="container-page grid gap-10 py-12 lg:grid-cols-[1.1fr_1fr] lg:py-20">
          <div className="space-y-6">
            <p className="inline-flex rounded-full bg-[#e8f1ed] px-3 py-1 text-xs font-semibold uppercase tracking-wide text-[var(--color-brand)]">
              Pickup &amp; return · {business.address ? 'Local collection' : 'Collection only'}
            </p>
            <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
              Everything you need to serve a crowd — rented by the day.
            </h1>
            <p className="max-w-prose text-lg text-[var(--color-muted)]">
              Plates, pots, coolers, serving ware and more. Choose your dates, see exactly
              what is free, and reserve with a {settings.advance_percent_default}% advance.
              The balance is paid when you collect.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link className="btn-primary" href="/products">
                Browse equipment
              </Link>
              <Link className="btn-secondary" href="/categories">
                Shop by category
              </Link>
            </div>
          </div>

          <div className="card self-start p-5 shadow-sm">
            <h2 className="mb-1 text-lg font-semibold">When do you need it?</h2>
            <p className="mb-4 hint">
              Availability is checked live against existing bookings.
            </p>
            <DateRangeForm
              collectionDate={collectionDate}
              returnDate={returnDate}
              redirectTo="/products"
            />
            <ul className="mt-5 space-y-2 text-sm text-[var(--color-muted)]">
              <li>• No account needed to book.</li>
              <li>• Pay {settings.advance_percent_default}% now, the rest on collection.</li>
              <li>• Reservations are held for {settings.reservation_hold_minutes} minutes.</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="container-page py-12">
        <div className="mb-6 flex items-end justify-between gap-4">
          <h2 className="text-2xl font-bold tracking-tight">Categories</h2>
          <Link className="text-sm font-semibold text-[var(--color-brand)]" href="/categories">
            See all
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {categories.slice(0, 10).map((category) => (
            <Link
              key={category.id}
              href={`/products?category=${category.slug}`}
              className="card p-4 text-sm font-medium transition-colors hover:border-[var(--color-brand)]"
            >
              {category.name}
            </Link>
          ))}
        </div>
      </section>

      {featured.length > 0 && (
        <section className="container-page pb-16">
          <div className="mb-6 flex items-end justify-between gap-4">
            <h2 className="text-2xl font-bold tracking-tight">Popular equipment</h2>
            <Link className="text-sm font-semibold text-[var(--color-brand)]" href="/products">
              View all
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {featured.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      )}

      {featured.length === 0 && (
        <section className="container-page pb-16">
          <div className="card p-8 text-center">
            <h2 className="text-lg font-semibold">No equipment listed yet</h2>
            <p className="mt-2 text-sm text-[var(--color-muted)]">
              Sign in to the owner dashboard and add your first products.
            </p>
            <Link className="btn-primary mt-4" href="/dashboard/inventory">
              Go to inventory
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}

import Link from 'next/link';
import { listCategories, listProducts, availabilityFor } from '@/lib/domain/catalogue';
import { ProductCard } from '@/components/product-card';
import { DateRangeForm } from '@/components/date-range-form';
import { readCart, defaultDates } from '@/lib/domain/cart';
import { formatDate, rentalDays } from '@/lib/dates';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'All equipment' };

export default async function ProductsPage(props: PageProps<'/products'>) {
  const params = await props.searchParams;
  const categorySlug = typeof params.category === 'string' ? params.category : undefined;
  const search = typeof params.q === 'string' ? params.q : undefined;

  const [cart, categories, products] = await Promise.all([
    readCart(),
    listCategories(),
    listProducts({ categorySlug, search, onlyAvailable: true }),
  ]);

  const fallback = defaultDates();
  const collectionDate = cart.collectionDate ?? fallback.collectionDate;
  const returnDate = cart.returnDate ?? fallback.returnDate;

  const availability = await availabilityFor(
    products.map((p) => p.id),
    collectionDate,
    returnDate,
  );

  const activeCategory = categories.find((c) => c.slug === categorySlug);

  return (
    <div className="container-page py-10">
      <h1 className="text-3xl font-bold tracking-tight">
        {activeCategory ? activeCategory.name : 'All equipment'}
      </h1>

      <div className="card mt-6 p-4">
        <DateRangeForm
          collectionDate={collectionDate}
          returnDate={returnDate}
          redirectTo={categorySlug ? `/products?category=${categorySlug}` : '/products'}
          compact
        />
        <p className="mt-3 hint">
          Showing availability for {formatDate(collectionDate)} → {formatDate(returnDate)} (
          {rentalDays(collectionDate, returnDate)} day
          {rentalDays(collectionDate, returnDate) === 1 ? '' : 's'}).
        </p>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        <Link
          href="/products"
          className={`badge border ${!categorySlug ? 'border-[var(--color-brand)] bg-[#e8f1ed] text-[var(--color-brand)]' : 'border-[var(--color-line)] bg-white'}`}
        >
          All
        </Link>
        {categories.map((category) => (
          <Link
            key={category.id}
            href={`/products?category=${category.slug}`}
            className={`badge border ${categorySlug === category.slug ? 'border-[var(--color-brand)] bg-[#e8f1ed] text-[var(--color-brand)]' : 'border-[var(--color-line)] bg-white'}`}
          >
            {category.name}
          </Link>
        ))}
      </div>

      {products.length === 0 ? (
        <p className="mt-10 text-[var(--color-muted)]">
          Nothing listed here yet. Try another category.
        </p>
      ) : (
        <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {products.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              available={availability[product.id] ?? 0}
            />
          ))}
        </div>
      )}
    </div>
  );
}

import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getProductBySlug, availabilityFor, imageUrl } from '@/lib/domain/catalogue';
import { getBusinessSettings } from '@/lib/domain/business';
import { readCart, defaultDates } from '@/lib/domain/cart';
import { DateRangeForm } from '@/components/date-range-form';
import { addToCart } from '@/app/actions/cart';
import { formatNaira } from '@/lib/money';
import { formatDate, rentalDays } from '@/lib/dates';

export const dynamic = 'force-dynamic';

export async function generateMetadata(props: PageProps<'/products/[slug]'>) {
  const { slug } = await props.params;
  const product = await getProductBySlug(slug);
  return { title: product?.name ?? 'Equipment' };
}

export default async function ProductPage(props: PageProps<'/products/[slug]'>) {
  const { slug } = await props.params;
  const [product, cart, settings] = await Promise.all([
    getProductBySlug(slug),
    readCart(),
    getBusinessSettings(),
  ]);
  if (!product) notFound();

  const fallback = defaultDates();
  const collectionDate = cart.collectionDate ?? fallback.collectionDate;
  const returnDate = cart.returnDate ?? fallback.returnDate;
  const days = rentalDays(collectionDate, returnDate);

  const availability = await availabilityFor([product.id], collectionDate, returnDate);
  const available = availability[product.id] ?? 0;
  const inCart = cart.lines.find((l) => l.productId === product.id)?.quantity ?? 0;
  const remaining = Math.max(available - inCart, 0);

  const images = [...(product.product_images ?? [])].sort(
    (a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order,
  );

  return (
    <div className="container-page py-10">
      <nav className="mb-6 text-sm text-[var(--color-muted)]">
        <Link className="hover:underline" href="/products">
          Equipment
        </Link>
        {product.categories && (
          <>
            {' / '}
            <Link className="hover:underline" href={`/products?category=${product.categories.slug}`}>
              {product.categories.name}
            </Link>
          </>
        )}
      </nav>

      <div className="grid gap-10 lg:grid-cols-2">
        <div className="space-y-3">
          <div className="card aspect-4/3 overflow-hidden bg-[var(--color-canvas)]">
            {images[0] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={imageUrl(images[0].storage_path)}
                alt={images[0].alt_text ?? product.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-[var(--color-muted)]">
                No photo yet
              </div>
            )}
          </div>
          {images.length > 1 && (
            <div className="grid grid-cols-4 gap-2">
              {images.slice(1, 5).map((img) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={img.id}
                  src={imageUrl(img.storage_path)}
                  alt={img.alt_text ?? product.name}
                  className="aspect-square w-full rounded-lg border border-[var(--color-line)] object-cover"
                />
              ))}
            </div>
          )}
        </div>

        <div>
          <h1 className="text-3xl font-bold tracking-tight">{product.name}</h1>
          <p className="mt-3 text-2xl font-semibold">
            {formatNaira(product.daily_price_kobo)}{' '}
            <span className="text-base font-normal text-[var(--color-muted)]">per day</span>
          </p>

          {product.description && (
            <p className="mt-4 whitespace-pre-line text-[var(--color-muted)]">
              {product.description}
            </p>
          )}

          <div className="card mt-6 p-4">
            <DateRangeForm
              collectionDate={collectionDate}
              returnDate={returnDate}
              redirectTo={`/products/${product.slug}`}
              compact
            />
            <p className="mt-3 hint">
              {formatDate(collectionDate)} → {formatDate(returnDate)} · {days} day
              {days === 1 ? '' : 's'} · {formatNaira(product.daily_price_kobo * days)} per unit
            </p>
          </div>

          <div className="mt-6">
            {remaining > 0 ? (
              <form action={addToCart} className="flex flex-wrap items-end gap-3">
                <input type="hidden" name="productId" value={product.id} />
                <input type="hidden" name="redirectTo" value="/cart" />
                <div className="w-32">
                  <label className="label" htmlFor="quantity">
                    Quantity
                  </label>
                  <input
                    id="quantity"
                    className="field"
                    type="number"
                    name="quantity"
                    min={1}
                    max={remaining}
                    defaultValue={1}
                    required
                  />
                </div>
                <button className="btn-primary h-[42px]" type="submit">
                  Add to booking
                </button>
              </form>
            ) : (
              <div className="card bg-red-50 p-4 text-sm text-red-800">
                {inCart > 0
                  ? `All ${available} available unit(s) are already in your cart.`
                  : 'Fully booked for the dates you selected. Try different dates.'}
              </div>
            )}

            <p className="mt-3 hint">
              {available} unit{available === 1 ? '' : 's'} available for these dates
              {inCart > 0 ? ` · ${inCart} already in your cart` : ''}.
            </p>
          </div>

          <dl className="mt-8 grid grid-cols-2 gap-4 border-t border-[var(--color-line)] pt-6 text-sm">
            <div>
              <dt className="text-[var(--color-muted)]">Advance to reserve</dt>
              <dd className="font-semibold">{settings.advance_percent_default}%</dd>
            </div>
            <div>
              <dt className="text-[var(--color-muted)]">Minimum rental</dt>
              <dd className="font-semibold">
                {product.min_rental_days} day{product.min_rental_days === 1 ? '' : 's'}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-[var(--color-muted)]">Collection point</dt>
              <dd className="font-semibold">{settings.pickup_address ?? 'Contact us'}</dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}

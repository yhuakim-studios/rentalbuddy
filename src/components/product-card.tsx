import Link from 'next/link';
import { formatNaira } from '@/lib/money';
import { primaryImage } from '@/lib/domain/catalogue';
import type { Product } from '@/lib/domain/types';

export function ProductCard({
  product,
  available,
}: {
  product: Product;
  available?: number;
}) {
  const image = primaryImage(product);
  const soldOut = available !== undefined && available <= 0;

  return (
    <Link
      href={`/products/${product.slug}`}
      className="card group overflow-hidden transition-shadow hover:shadow-md"
    >
      <div className="relative aspect-4/3 overflow-hidden bg-[var(--color-canvas)]">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={image}
            alt={product.name}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-sm text-[var(--color-muted)]">
            No photo yet
          </div>
        )}
        {soldOut && (
          <span className="absolute left-2 top-2 badge bg-red-600 text-white">
            Unavailable for these dates
          </span>
        )}
      </div>
      <div className="space-y-1 p-4">
        {product.categories?.name && (
          <p className="text-xs uppercase tracking-wide text-[var(--color-muted)]">
            {product.categories.name}
          </p>
        )}
        <h3 className="font-semibold leading-snug">{product.name}</h3>
        <p className="text-sm text-[var(--color-muted)]">
          <span className="font-semibold text-[var(--color-ink)]">
            {formatNaira(product.daily_price_kobo)}
          </span>{' '}
          per day
        </p>
        {available !== undefined && !soldOut && (
          <p className="hint">{available} available for your dates</p>
        )}
      </div>
    </Link>
  );
}

import Link from 'next/link';
import { listCategories, countProductsByCategory } from '@/lib/domain/catalogue';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Equipment categories' };

export default async function CategoriesPage() {
  const [categories, counts] = await Promise.all([listCategories(), countProductsByCategory()]);

  return (
    <div className="container-page py-10">
      <h1 className="text-3xl font-bold tracking-tight">Equipment categories</h1>
      <p className="mt-2 text-[var(--color-muted)]">
        Browse by what you need for your event.
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {categories.map((category) => (
          <Link
            key={category.id}
            href={`/products?category=${category.slug}`}
            className="card p-5 transition-colors hover:border-[var(--color-brand)]"
          >
            <h2 className="font-semibold">{category.name}</h2>
            {category.description && (
              <p className="mt-1 text-sm text-[var(--color-muted)]">{category.description}</p>
            )}
            <p className="mt-3 hint">{counts[category.id] ?? 0} item type(s)</p>
          </Link>
        ))}
      </div>

      {categories.length === 0 && (
        <p className="mt-8 text-[var(--color-muted)]">No categories yet.</p>
      )}
    </div>
  );
}

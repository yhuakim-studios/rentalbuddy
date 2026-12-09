import Link from 'next/link';
import { requireMember } from '@/lib/domain/auth';
import { listCategories } from '@/lib/domain/catalogue';
import { saveProduct } from '@/app/dashboard/actions/catalogue';
import { ProductForm } from '@/components/product-form';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Add product' };

export default async function NewProductPage() {
  await requireMember();
  const categories = await listCategories();

  return (
    <div className="mx-auto max-w-2xl">
      <Link className="text-sm text-[var(--color-muted)] hover:underline" href="/dashboard/inventory">
        ← Inventory
      </Link>
      <h1 className="mt-2 text-2xl font-bold tracking-tight">Add a product</h1>
      <p className="hint mt-1">You can upload photos once the product is created.</p>
      <div className="card mt-6 p-5">
        <ProductForm action={saveProduct} categories={categories} />
      </div>
    </div>
  );
}

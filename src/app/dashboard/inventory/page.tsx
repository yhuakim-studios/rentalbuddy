import Link from 'next/link';
import { requireMember } from '@/lib/domain/auth';
import { listProducts, primaryImage } from '@/lib/domain/catalogue';
import { setProductAvailability, setProductArchived } from '@/app/dashboard/actions/catalogue';
import { formatNaira } from '@/lib/money';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Inventory' };

export default async function InventoryPage() {
  await requireMember();
  const products = await listProducts({ includeArchived: true });

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Inventory</h1>
          <p className="hint mt-1">
            {products.length} product type(s) ·{' '}
            {products.reduce((s, p) => s + p.total_quantity, 0)} unit(s) owned
          </p>
        </div>
        <Link className="btn-primary" href="/dashboard/inventory/new">
          Add product
        </Link>
      </div>

      <div className="card mt-6">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Category</th>
                <th className="text-right">Daily price</th>
                <th className="text-right">Owned</th>
                <th className="text-right">Rentable</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {products.map((product) => {
                const image = primaryImage(product);
                const rentable = product.total_quantity - product.quantity_out_of_service;
                return (
                  <tr key={product.id}>
                    <td>
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 shrink-0 overflow-hidden rounded bg-[var(--color-canvas)]">
                          {image && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={image} alt="" className="h-full w-full object-cover" />
                          )}
                        </div>
                        <Link
                          className="font-medium hover:underline"
                          href={`/dashboard/inventory/${product.id}`}
                        >
                          {product.name}
                        </Link>
                      </div>
                    </td>
                    <td>{product.categories?.name ?? '—'}</td>
                    <td className="text-right">{formatNaira(product.daily_price_kobo)}</td>
                    <td className="text-right">{product.total_quantity}</td>
                    <td className="text-right">
                      {rentable}
                      {product.quantity_out_of_service > 0 && (
                        <span className="hint block">
                          {product.quantity_out_of_service} out of service
                        </span>
                      )}
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          product.is_archived
                            ? 'bg-stone-100 text-stone-600'
                            : product.is_available
                              ? 'bg-emerald-50 text-emerald-800'
                              : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {product.is_archived
                          ? 'Archived'
                          : product.is_available
                            ? 'Live'
                            : 'Unavailable'}
                      </span>
                    </td>
                    <td>
                      <div className="flex justify-end gap-2">
                        {!product.is_archived && (
                          <form action={setProductAvailability}>
                            <input type="hidden" name="id" value={product.id} />
                            <input
                              type="hidden"
                              name="available"
                              value={product.is_available ? 'false' : 'true'}
                            />
                            <button className="btn-secondary px-3 py-1.5" type="submit">
                              {product.is_available ? 'Mark unavailable' : 'Mark available'}
                            </button>
                          </form>
                        )}
                        <form action={setProductArchived}>
                          <input type="hidden" name="id" value={product.id} />
                          <input
                            type="hidden"
                            name="archived"
                            value={product.is_archived ? 'false' : 'true'}
                          />
                          <button className="btn-secondary px-3 py-1.5" type="submit">
                            {product.is_archived ? 'Restore' : 'Archive'}
                          </button>
                        </form>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {products.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[var(--color-muted)]">
                    No products yet. Add your first one to open the store.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

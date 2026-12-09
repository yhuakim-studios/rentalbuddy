import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireMember } from '@/lib/domain/auth';
import { listCategories, imageUrl } from '@/lib/domain/catalogue';
import { createAdminClient } from '@/lib/supabase/admin';
import { ProductForm } from '@/components/product-form';
import { ActionForm, SubmitButton } from '@/components/action-form';
import {
  saveProduct,
  adjustStock,
  uploadProductImage,
  deleteProductImage,
  setPrimaryImage,
} from '@/app/dashboard/actions/catalogue';
import { startMaintenance } from '@/app/dashboard/actions/returns';
import { formatDateTime } from '@/lib/dates';
import type { Product } from '@/lib/domain/types';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Edit product' };

export default async function EditProductPage(props: PageProps<'/dashboard/inventory/[id]'>) {
  const member = await requireMember();
  const { id } = await props.params;
  const db = createAdminClient();

  const [{ data: product }, categories, { data: adjustments }, { data: maintenance }] =
    await Promise.all([
      db
        .from('products')
        .select('*, product_images(*)')
        .eq('id', id)
        .eq('business_id', member.businessId)
        .maybeSingle(),
      listCategories(true),
      db
        .from('inventory_adjustments')
        .select('*')
        .eq('product_id', id)
        .order('created_at', { ascending: false })
        .limit(15),
      db
        .from('maintenance_records')
        .select('*')
        .eq('product_id', id)
        .eq('status', 'open')
        .order('started_at', { ascending: false }),
    ]);

  if (!product) notFound();
  const typed = product as Product;
  const images = [...(typed.product_images ?? [])].sort(
    (a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order,
  );

  return (
    <div className="space-y-8">
      <div>
        <Link className="text-sm text-[var(--color-muted)] hover:underline" href="/dashboard/inventory">
          ← Inventory
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight">{typed.name}</h1>
        <p className="hint mt-1">
          {typed.total_quantity} owned · {typed.quantity_out_of_service} out of service ·{' '}
          {typed.total_quantity - typed.quantity_out_of_service} rentable
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <section className="card p-5">
          <h2 className="mb-4 font-semibold">Details</h2>
          <ProductForm action={saveProduct} categories={categories} product={typed} />
        </section>

        <div className="space-y-6">
          <section className="card p-5">
            <h2 className="font-semibold">Photos</h2>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {images.map((image) => (
                <div key={image.id} className="space-y-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imageUrl(image.storage_path)}
                    alt=""
                    className={`aspect-square w-full rounded-lg object-cover ${image.is_primary ? 'ring-2 ring-[var(--color-brand)]' : ''}`}
                  />
                  <div className="flex gap-1">
                    {!image.is_primary && (
                      <form action={setPrimaryImage} className="flex-1">
                        <input type="hidden" name="imageId" value={image.id} />
                        <input type="hidden" name="productId" value={typed.id} />
                        <button className="w-full rounded border border-[var(--color-line)] py-1 text-[10px]" type="submit">
                          Primary
                        </button>
                      </form>
                    )}
                    <form action={deleteProductImage} className="flex-1">
                      <input type="hidden" name="imageId" value={image.id} />
                      <button className="w-full rounded border border-red-200 py-1 text-[10px] text-red-700" type="submit">
                        Delete
                      </button>
                    </form>
                  </div>
                </div>
              ))}
            </div>
            <ActionForm action={uploadProductImage} className="mt-4 space-y-2">
              <input type="hidden" name="productId" value={typed.id} />
              <input
                type="file"
                name="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                className="field py-2"
                required
              />
              <SubmitButton className="btn-secondary w-full" pendingLabel="Uploading…">
                Upload photo
              </SubmitButton>
            </ActionForm>
          </section>

          <section className="card p-5">
            <h2 className="font-semibold">Adjust stock</h2>
            <p className="hint mt-1">Use positive numbers to add units, negative to remove.</p>
            <ActionForm action={adjustStock} className="mt-3 space-y-2">
              <input type="hidden" name="productId" value={typed.id} />
              <input
                className="field"
                type="number"
                name="quantityDelta"
                placeholder="e.g. 20 or -5"
                required
              />
              <input className="field" name="note" placeholder="Reason (optional)" />
              <SubmitButton className="btn-secondary w-full">Record adjustment</SubmitButton>
            </ActionForm>
          </section>

          <section className="card p-5">
            <h2 className="font-semibold">Maintenance</h2>
            {(maintenance ?? []).length > 0 && (
              <ul className="mt-2 space-y-1 text-sm text-[var(--color-muted)]">
                {(maintenance ?? []).map((record) => (
                  <li key={record.id}>
                    {record.quantity} unit(s) since {formatDateTime(record.started_at)}
                  </li>
                ))}
              </ul>
            )}
            <ActionForm action={startMaintenance} className="mt-3 space-y-2">
              <input type="hidden" name="productId" value={typed.id} />
              <input className="field" type="number" name="quantity" min={1} placeholder="Units" required />
              <input className="field" name="reason" placeholder="Reason" />
              <SubmitButton className="btn-secondary w-full">Mark for maintenance</SubmitButton>
            </ActionForm>
          </section>
        </div>
      </div>

      <section className="card p-5">
        <h2 className="font-semibold">Stock ledger</h2>
        <div className="table-wrap mt-3">
          <table className="table">
            <thead>
              <tr>
                <th>When</th>
                <th>Reason</th>
                <th className="text-right">Units</th>
                <th className="text-right">Out of service</th>
                <th>Note</th>
              </tr>
            </thead>
            <tbody>
              {(adjustments ?? []).map((row) => (
                <tr key={row.id}>
                  <td className="whitespace-nowrap">{formatDateTime(row.created_at)}</td>
                  <td className="capitalize">{row.reason.replace(/_/g, ' ')}</td>
                  <td className="text-right">{row.quantity_delta > 0 ? `+${row.quantity_delta}` : row.quantity_delta || '—'}</td>
                  <td className="text-right">{row.out_of_service_delta || '—'}</td>
                  <td className="text-[var(--color-muted)]">{row.note ?? '—'}</td>
                </tr>
              ))}
              {(adjustments ?? []).length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-[var(--color-muted)]">
                    No adjustments recorded.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

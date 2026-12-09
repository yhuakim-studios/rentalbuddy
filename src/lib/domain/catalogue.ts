import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { getActiveBusiness } from './business';
import type { Category, Product } from './types';

export function imageUrl(storagePath: string): string {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  return `${base}/storage/v1/object/public/product-images/${storagePath}`;
}

export function primaryImage(product: Product): string | null {
  const images = product.product_images ?? [];
  if (images.length === 0) return null;
  const sorted = [...images].sort(
    (a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order,
  );
  return imageUrl(sorted[0].storage_path);
}

export async function listCategories(includeArchived = false): Promise<Category[]> {
  const business = await getActiveBusiness();
  let query = createAdminClient()
    .from('categories')
    .select('*')
    .eq('business_id', business.id)
    .order('sort_order');
  if (!includeArchived) query = query.eq('is_archived', false);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as Category[];
}

export async function countProductsByCategory(): Promise<Record<string, number>> {
  const business = await getActiveBusiness();
  const { data } = await createAdminClient()
    .from('products')
    .select('category_id')
    .eq('business_id', business.id)
    .eq('is_archived', false);
  const counts: Record<string, number> = {};
  for (const row of data ?? []) {
    const id = (row as { category_id: string | null }).category_id;
    if (id) counts[id] = (counts[id] ?? 0) + 1;
  }
  return counts;
}

export interface ProductFilter {
  categorySlug?: string;
  search?: string;
  includeArchived?: boolean;
  onlyAvailable?: boolean;
}

export async function listProducts(filter: ProductFilter = {}): Promise<Product[]> {
  const business = await getActiveBusiness();
  const db = createAdminClient();

  let categoryId: string | undefined;
  if (filter.categorySlug) {
    const { data } = await db
      .from('categories')
      .select('id')
      .eq('business_id', business.id)
      .eq('slug', filter.categorySlug)
      .maybeSingle();
    if (!data) return [];
    categoryId = data.id as string;
  }

  let query = db
    .from('products')
    .select('*, product_images(*), categories(id, name, slug)')
    .eq('business_id', business.id)
    .order('name');

  if (!filter.includeArchived) query = query.eq('is_archived', false);
  if (filter.onlyAvailable) query = query.eq('is_available', true);
  if (categoryId) query = query.eq('category_id', categoryId);
  if (filter.search) query = query.ilike('name', `%${filter.search}%`);

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as Product[];
}

export async function getProductBySlug(slug: string): Promise<Product | null> {
  const business = await getActiveBusiness();
  const { data } = await createAdminClient()
    .from('products')
    .select('*, product_images(*), categories(id, name, slug)')
    .eq('business_id', business.id)
    .eq('slug', slug)
    .eq('is_archived', false)
    .maybeSingle();
  return (data as Product) ?? null;
}

export async function getProductsByIds(ids: string[]): Promise<Product[]> {
  if (ids.length === 0) return [];
  const business = await getActiveBusiness();
  const { data } = await createAdminClient()
    .from('products')
    .select('*, product_images(*)')
    .eq('business_id', business.id)
    .in('id', ids);
  return (data ?? []) as Product[];
}

/**
 * Server-authoritative availability. Always ask Postgres — the catalogue page,
 * the cart and checkout all route through here so no client ever computes it.
 */
export async function availabilityFor(
  productIds: string[],
  collectionDate: string,
  returnDate: string,
): Promise<Record<string, number>> {
  if (productIds.length === 0) return {};
  const business = await getActiveBusiness();
  const { data, error } = await createAdminClient().rpc('availability_for_products', {
    p_business_id: business.id,
    p_product_ids: productIds,
    p_start: collectionDate,
    p_end: returnDate,
  });
  if (error) throw new Error(error.message);
  const map: Record<string, number> = {};
  for (const row of (data ?? []) as { product_id: string; available: number }[]) {
    map[row.product_id] = row.available;
  }
  return map;
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireMember } from '@/lib/domain/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { slugify } from '@/lib/domain/catalogue';
import { nairaToKobo } from '@/lib/money';
import type { FormState } from '@/lib/form-state';

function revalidateCatalogue() {
  revalidatePath('/dashboard/inventory');
  revalidatePath('/dashboard/categories');
  revalidatePath('/products');
  revalidatePath('/categories');
  revalidatePath('/');
}

// ----------------------------------------------------------- categories ----

const categorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(400).optional().default(''),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
});

export async function saveCategory(_prev: FormState, formData: FormData): Promise<FormState> {
  const member = await requireMember();
  const id = String(formData.get('id') ?? '');

  const parsed = categorySchema.safeParse({
    name: formData.get('name'),
    description: formData.get('description') ?? '',
    sortOrder: formData.get('sortOrder') ?? 0,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message, success: null };

  const db = createAdminClient();
  const payload = {
    business_id: member.businessId,
    name: parsed.data.name,
    slug: slugify(parsed.data.name),
    description: parsed.data.description || null,
    sort_order: parsed.data.sortOrder,
  };

  const { error } = id
    ? await db.from('categories').update(payload).eq('id', id).eq('business_id', member.businessId)
    : await db.from('categories').insert(payload);

  if (error) {
    return {
      error: error.code === '23505' ? 'A category with that name already exists.' : error.message,
      success: null,
    };
  }

  revalidateCatalogue();
  return { error: null, success: id ? 'Category updated.' : 'Category added.' };
}

export async function setCategoryArchived(formData: FormData) {
  const member = await requireMember();
  const id = String(formData.get('id') ?? '');
  const archived = String(formData.get('archived') ?? 'true') === 'true';

  await createAdminClient()
    .from('categories')
    .update({ is_archived: archived })
    .eq('id', id)
    .eq('business_id', member.businessId);

  revalidateCatalogue();
}

// ------------------------------------------------------------- products ----

const productSchema = z.object({
  name: z.string().trim().min(2).max(120),
  categoryId: z.string().trim().optional().default(''),
  description: z.string().trim().max(2000).optional().default(''),
  dailyPrice: z.coerce.number().min(0).max(100_000_000),
  totalQuantity: z.coerce.number().int().min(0).max(1_000_000),
  minRentalDays: z.coerce.number().int().min(1).max(365).default(1),
  isAvailable: z.boolean().default(true),
});

export async function saveProduct(_prev: FormState, formData: FormData): Promise<FormState> {
  const member = await requireMember();
  const id = String(formData.get('id') ?? '');

  const parsed = productSchema.safeParse({
    name: formData.get('name'),
    categoryId: formData.get('categoryId') ?? '',
    description: formData.get('description') ?? '',
    dailyPrice: formData.get('dailyPrice'),
    totalQuantity: formData.get('totalQuantity'),
    minRentalDays: formData.get('minRentalDays') ?? 1,
    isAvailable: formData.get('isAvailable') === 'on',
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message ?? 'Check the form fields.', success: null };
  }

  const db = createAdminClient();
  const payload = {
    business_id: member.businessId,
    name: parsed.data.name,
    slug: slugify(parsed.data.name),
    category_id: parsed.data.categoryId || null,
    description: parsed.data.description || null,
    daily_price_kobo: nairaToKobo(parsed.data.dailyPrice),
    total_quantity: parsed.data.totalQuantity,
    min_rental_days: parsed.data.minRentalDays,
    is_available: parsed.data.isAvailable,
  };

  if (id) {
    const { error } = await db
      .from('products')
      .update(payload)
      .eq('id', id)
      .eq('business_id', member.businessId);
    if (error) return { error: error.message, success: null };
    revalidateCatalogue();
    revalidatePath(`/dashboard/inventory/${id}`);
    return { error: null, success: 'Product saved.' };
  }

  const { data, error } = await db.from('products').insert(payload).select('id').single();
  if (error) {
    return {
      error: error.code === '23505' ? 'A product with that name already exists.' : error.message,
      success: null,
    };
  }

  await db.from('inventory_adjustments').insert({
    business_id: member.businessId,
    product_id: data.id,
    reason: 'stock_added',
    quantity_delta: parsed.data.totalQuantity,
    note: 'Initial stock',
    created_by: member.userId,
  });

  revalidateCatalogue();
  redirect(`/dashboard/inventory/${data.id}`);
}

export async function setProductArchived(formData: FormData) {
  const member = await requireMember();
  await createAdminClient()
    .from('products')
    .update({ is_archived: String(formData.get('archived')) === 'true' })
    .eq('id', String(formData.get('id') ?? ''))
    .eq('business_id', member.businessId);
  revalidateCatalogue();
}

export async function setProductAvailability(formData: FormData) {
  const member = await requireMember();
  await createAdminClient()
    .from('products')
    .update({ is_available: String(formData.get('available')) === 'true' })
    .eq('id', String(formData.get('id') ?? ''))
    .eq('business_id', member.businessId);
  revalidateCatalogue();
}

/** Stock corrections are always written through the adjustment ledger. */
export async function adjustStock(_prev: FormState, formData: FormData): Promise<FormState> {
  const member = await requireMember();
  const productId = String(formData.get('productId') ?? '');
  const delta = Math.trunc(Number(formData.get('quantityDelta') ?? 0));
  const note = String(formData.get('note') ?? '').slice(0, 300);

  if (!productId || !Number.isFinite(delta) || delta === 0) {
    return { error: 'Enter a non-zero quantity.', success: null };
  }

  const db = createAdminClient();
  const { data: product } = await db
    .from('products')
    .select('total_quantity, quantity_out_of_service')
    .eq('id', productId)
    .eq('business_id', member.businessId)
    .maybeSingle();
  if (!product) return { error: 'Product not found.', success: null };

  const next = product.total_quantity + delta;
  if (next < 0) return { error: 'Stock cannot go below zero.', success: null };
  if (next < product.quantity_out_of_service) {
    return { error: 'Stock cannot be lower than the out-of-service count.', success: null };
  }

  await db.from('products').update({ total_quantity: next }).eq('id', productId);
  await db.from('inventory_adjustments').insert({
    business_id: member.businessId,
    product_id: productId,
    reason: delta > 0 ? 'stock_added' : 'stock_removed',
    quantity_delta: delta,
    note: note || null,
    created_by: member.userId,
  });

  revalidateCatalogue();
  revalidatePath(`/dashboard/inventory/${productId}`);
  return { error: null, success: `Stock updated to ${next}.` };
}

// --------------------------------------------------------------- images ----

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];

export async function uploadProductImage(_prev: FormState, formData: FormData): Promise<FormState> {
  const member = await requireMember();
  const productId = String(formData.get('productId') ?? '');
  const file = formData.get('file');

  if (!(file instanceof File) || file.size === 0) {
    return { error: 'Choose an image file.', success: null };
  }
  if (!ALLOWED_TYPES.includes(file.type)) {
    return { error: 'Images must be JPEG, PNG, WebP or AVIF.', success: null };
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return { error: 'Images must be 5 MB or smaller.', success: null };
  }

  const db = createAdminClient();
  const { data: product } = await db
    .from('products')
    .select('id')
    .eq('id', productId)
    .eq('business_id', member.businessId)
    .maybeSingle();
  if (!product) return { error: 'Product not found.', success: null };

  const extension = file.type.split('/')[1].replace('jpeg', 'jpg');
  const path = `${member.businessId}/${productId}/${crypto.randomUUID()}.${extension}`;

  const { error: uploadError } = await db.storage
    .from('product-images')
    .upload(path, await file.arrayBuffer(), { contentType: file.type, upsert: false });
  if (uploadError) return { error: uploadError.message, success: null };

  const { count } = await db
    .from('product_images')
    .select('id', { count: 'exact', head: true })
    .eq('product_id', productId);

  await db.from('product_images').insert({
    business_id: member.businessId,
    product_id: productId,
    storage_path: path,
    sort_order: count ?? 0,
    is_primary: (count ?? 0) === 0,
  });

  revalidateCatalogue();
  revalidatePath(`/dashboard/inventory/${productId}`);
  return { error: null, success: 'Image uploaded.' };
}

export async function deleteProductImage(formData: FormData) {
  const member = await requireMember();
  const imageId = String(formData.get('imageId') ?? '');
  const db = createAdminClient();

  const { data: image } = await db
    .from('product_images')
    .select('id, storage_path, product_id')
    .eq('id', imageId)
    .eq('business_id', member.businessId)
    .maybeSingle();
  if (!image) return;

  await db.storage.from('product-images').remove([image.storage_path]);
  await db.from('product_images').delete().eq('id', imageId);

  revalidateCatalogue();
  revalidatePath(`/dashboard/inventory/${image.product_id}`);
}

export async function setPrimaryImage(formData: FormData) {
  const member = await requireMember();
  const imageId = String(formData.get('imageId') ?? '');
  const productId = String(formData.get('productId') ?? '');
  const db = createAdminClient();

  await db
    .from('product_images')
    .update({ is_primary: false })
    .eq('product_id', productId)
    .eq('business_id', member.businessId);
  await db.from('product_images').update({ is_primary: true }).eq('id', imageId);

  revalidateCatalogue();
  revalidatePath(`/dashboard/inventory/${productId}`);
}

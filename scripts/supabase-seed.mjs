/**
 * Seeds a Supabase project using only the service role key — no database
 * password needed. Inserts go through PostgREST and the bucket through the
 * Storage API; both accept the service role key.
 *
 *   node --env-file=.env.local scripts/supabase-seed.mjs [--sample]
 *
 * Idempotent: every write is an upsert on a natural key, so re-running changes
 * nothing. Row data comes from supabase/seed-data.mjs, the same source the
 * .sql files are generated from.
 *
 * What this CANNOT do: DDL. The RLS policies in
 * supabase/migrations/20260101000300_storage.sql still need SQL access. They
 * only govern direct browser uploads, which this app does not do — it uploads
 * through a server action using the service role.
 */
import { createClient } from '@supabase/supabase-js';
import {
  BUSINESS,
  SETTINGS,
  CATEGORIES,
  SAMPLE_PRODUCTS,
  BUSINESS_ID,
} from '../supabase/seed-data.mjs';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.');
  process.exit(1);
}

const withSample = process.argv.includes('--sample');
const db = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function fail(step, error) {
  console.error(`\n${step} failed: ${error.message}`);
  if (/does not exist|schema cache/i.test(error.message)) {
    console.error('The schema is not applied. Run the migrations in supabase/migrations first.');
  }
  process.exit(1);
}

// -- business ---------------------------------------------------------------
{
  const { error } = await db.from('businesses').upsert(BUSINESS, { onConflict: 'id' });
  if (error) fail('business', error);
  console.log(`business          ${BUSINESS.name}`);
}

// -- settings ---------------------------------------------------------------
{
  const { error } = await db
    .from('business_settings')
    .upsert(SETTINGS, { onConflict: 'business_id' });
  if (error) fail('business_settings', error);
  console.log(
    `settings          advance ${SETTINGS.advance_percent_min}–${SETTINGS.advance_percent_max}% ` +
      `(default ${SETTINGS.advance_percent_default}%), ${SETTINGS.reservation_hold_minutes}min hold`,
  );
}

// -- categories -------------------------------------------------------------
{
  const rows = CATEGORIES.map((c) => ({ ...c, business_id: BUSINESS_ID }));
  const { error } = await db.from('categories').upsert(rows, { onConflict: 'business_id,slug' });
  if (error) fail('categories', error);
  console.log(`categories        ${rows.length}`);
}

// -- sample products --------------------------------------------------------
if (withSample) {
  const { data: categories, error: catError } = await db
    .from('categories')
    .select('id, slug')
    .eq('business_id', BUSINESS_ID);
  if (catError) fail('category lookup', catError);
  const idBySlug = new Map(categories.map((c) => [c.slug, c.id]));

  const rows = SAMPLE_PRODUCTS.map((p) => ({
    business_id: BUSINESS_ID,
    category_id: idBySlug.get(p.categorySlug) ?? null,
    name: p.name,
    slug: p.slug,
    description: p.description,
    daily_price_kobo: p.daily_price_kobo,
    total_quantity: p.total_quantity,
    min_rental_days: p.min_rental_days,
  }));

  const { data: inserted, error } = await db
    .from('products')
    .upsert(rows, { onConflict: 'business_id,slug' })
    .select('id, total_quantity');
  if (error) fail('products', error);
  console.log(
    `products          ${rows.length} (${rows.reduce((s, r) => s + r.total_quantity, 0)} units)`,
  );

  // Opening stock in the adjustment ledger, only for products that have none.
  const { data: existing } = await db
    .from('inventory_adjustments')
    .select('product_id')
    .eq('business_id', BUSINESS_ID);
  const seen = new Set((existing ?? []).map((a) => a.product_id));
  const ledger = (inserted ?? [])
    .filter((p) => !seen.has(p.id))
    .map((p) => ({
      business_id: BUSINESS_ID,
      product_id: p.id,
      reason: 'stock_added',
      quantity_delta: p.total_quantity,
      note: 'Sample catalogue opening stock',
    }));
  if (ledger.length > 0) {
    const { error: ledgerError } = await db.from('inventory_adjustments').insert(ledger);
    if (ledgerError) fail('inventory_adjustments', ledgerError);
  }
  console.log(`stock ledger      ${ledger.length} opening entries`);
}

// -- storage bucket ---------------------------------------------------------
{
  const { data: buckets } = await db.storage.listBuckets();
  if (buckets?.some((b) => b.id === 'product-images')) {
    console.log('storage bucket    product-images (already present)');
  } else {
    const { error } = await db.storage.createBucket('product-images', {
      public: true,
      fileSizeLimit: 5 * 1024 * 1024,
      allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/avif'],
    });
    if (error) fail('storage bucket', error);
    console.log('storage bucket    product-images created (public, 5MB, images only)');
  }
}

console.log('\nSeed complete.');

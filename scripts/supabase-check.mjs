/**
 * Read-only check of the configured Supabase project: is the schema applied,
 * and what is in it? Prints no key material.
 *
 *   node --env-file=.env.local scripts/supabase-check.mjs
 *
 * Table discovery goes through PostgREST's OpenAPI document rather than a
 * HEAD-request probe. A HEAD request carries no response body, so a missing
 * table comes back as a bodyless 404 that supabase-js surfaces as
 * `{ count: null, error: null }` — indistinguishable from an empty table, and
 * exactly the false pass this script existed to catch.
 */
import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.');
  process.exit(1);
}

console.log(`project: ${new URL(url).hostname}\n`);

const EXPECTED = [
  'businesses', 'business_settings', 'business_members', 'profiles',
  'categories', 'products', 'product_images', 'inventory_adjustments',
  'customers', 'bookings', 'booking_items', 'payments', 'refunds',
  'returns', 'return_items', 'damage_reports', 'maintenance_records',
];

const spec = await fetch(`${url}/rest/v1/`, {
  headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
}).then((r) => r.json());

const exposed = new Set(
  Object.keys(spec?.paths ?? {})
    .filter((p) => p !== '/')
    .map((p) => p.replace(/^\//, '')),
);

const missing = EXPECTED.filter((t) => !exposed.has(t));

if (missing.length === EXPECTED.length) {
  console.log('Schema is NOT applied — PostgREST sees none of the expected tables.');
  console.log('Apply supabase/migrations/*.sql (DDL needs SQL access, not the service key).');
  process.exit(2);
}

const db = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

for (const table of EXPECTED) {
  if (!exposed.has(table)) {
    console.log(`  ${table.padEnd(24)} MISSING`);
    continue;
  }
  // Deliberately not head:true — see the note at the top of this file.
  const { count, error } = await db.from(table).select('id', { count: 'exact' }).limit(0);
  console.log(`  ${table.padEnd(24)} ${error ? error.message : `${String(count ?? 0).padStart(5)} rows`}`);
}

if (missing.length > 0) {
  console.log(`\n${missing.length} table(s) missing — schema only partly applied.`);
  process.exit(2);
}

// Prove the availability engine is reachable through the API.
const { data: business } = await db.from('businesses').select('id').limit(1).maybeSingle();
const { data: product } = await db
  .from('products')
  .select('id, name')
  .eq('is_archived', false)
  .limit(1)
  .maybeSingle();

if (business && product) {
  const iso = (offsetDays) =>
    new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);
  const { data, error } = await db.rpc('availability_for_products', {
    p_business_id: business.id,
    p_product_ids: [product.id],
    p_start: iso(1),
    p_end: iso(3),
  });
  console.log(
    error
      ? `\navailability rpc: FAILED — ${error.message}`
      : `\navailability rpc: ok — ${product.name}: ${data?.[0]?.available ?? 0} free ${iso(1)} → ${iso(3)}`,
  );
} else {
  console.log('\navailability rpc: not checked (no business or product rows yet)');
}

const { data: buckets } = await db.storage.listBuckets();
const bucket = buckets?.find((b) => b.id === 'product-images');
console.log(`storage bucket:   ${bucket ? `ok — product-images (public: ${bucket.public})` : 'MISSING'}`);

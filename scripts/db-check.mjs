/**
 * Quick read-only sanity check of a loaded database: what the storefront would
 * show, and what the availability engine reports for a sample date range.
 *
 *   DATABASE_URL="postgresql://..." node scripts/db-check.mjs
 */
import pg from 'pg';

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

const { rows: catalogue } = await client.query(`
  select c.name as category, p.name, p.daily_price_kobo, p.total_quantity,
         public.available_quantity(p.id, current_date + 1, current_date + 3) as available
  from products p
  join categories c on c.id = p.category_id
  where not p.is_archived
  order by c.sort_order, p.name
`);

const naira = (kobo) =>
  new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 })
    .format(kobo / 100);

let category = '';
for (const row of catalogue) {
  if (row.category !== category) {
    category = row.category;
    console.log(`\n${category}`);
  }
  console.log(
    `  ${row.name.padEnd(34)} ${naira(row.daily_price_kobo).padStart(10)}/day   ` +
      `${String(row.total_quantity).padStart(4)} owned   ${String(row.available).padStart(4)} free`,
  );
}

console.log(`\n${catalogue.length} products listed.`);
await client.end();

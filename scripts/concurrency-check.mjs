/**
 * Simultaneous-booking check. PGlite is single-connection, so this is the one
 * test that needs a real Postgres: it opens N connections and has all of them
 * try to book the last remaining unit at the same instant. Exactly one must
 * win; the rest must fail with INSUFFICIENT_STOCK.
 *
 *   DATABASE_URL="postgresql://postgres:...@db.<ref>.supabase.co:5432/postgres" \
 *     node scripts/concurrency-check.mjs
 *
 * It creates a throwaway business, then deletes it again.
 */
import pg from 'pg';

const CONNECTION_STRING = process.env.DATABASE_URL;
if (!CONNECTION_STRING) {
  console.error('Set DATABASE_URL to a direct Postgres connection string.');
  process.exit(1);
}

const ATTEMPTS = Number(process.env.ATTEMPTS ?? 8);
const STOCK = 1;

const setup = new pg.Client({ connectionString: CONNECTION_STRING });
await setup.connect();

const slug = `concurrency-${Date.now()}`;
const {
  rows: [business],
} = await setup.query(
  `insert into businesses (name, slug) values ('Concurrency probe', $1) returning id`,
  [slug],
);
await setup.query(`insert into business_settings (business_id) values ($1)`, [business.id]);
const {
  rows: [product],
} = await setup.query(
  `insert into products (business_id, name, slug, daily_price_kobo, total_quantity)
   values ($1, 'Probe item', 'probe-item', 100000, $2) returning id`,
  [business.id, STOCK],
);

const collection = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

async function attempt(index) {
  const client = new pg.Client({ connectionString: CONNECTION_STRING });
  await client.connect();
  try {
    await client.query('begin');
    await client.query(
      `select create_booking($1, $2::jsonb, $3, $3, $4, $5)`,
      [
        business.id,
        JSON.stringify([{ product_id: product.id, quantity: STOCK }]),
        collection,
        `Racer ${index}`,
        `0800000${String(index).padStart(4, '0')}`,
      ],
    );
    await client.query('commit');
    return { index, ok: true };
  } catch (error) {
    await client.query('rollback').catch(() => {});
    return { index, ok: false, message: error.message };
  } finally {
    await client.end();
  }
}

const results = await Promise.all(
  Array.from({ length: ATTEMPTS }, (_, i) => attempt(i + 1)),
);

const winners = results.filter((r) => r.ok);
const stockErrors = results.filter((r) => !r.ok && r.message.includes('INSUFFICIENT_STOCK'));
const other = results.filter((r) => !r.ok && !r.message.includes('INSUFFICIENT_STOCK'));

await setup.query('delete from businesses where id = $1', [business.id]);
await setup.end();

console.log(`attempts            ${ATTEMPTS}`);
console.log(`succeeded           ${winners.length}`);
console.log(`rejected (no stock) ${stockErrors.length}`);
for (const failure of other) console.log(`unexpected error    ${failure.message}`);

if (winners.length === 1 && other.length === 0) {
  console.log('\nPASS — exactly one booking won the last unit.');
} else {
  console.error('\nFAIL — overbooking or unexpected failure.');
  process.exit(1);
}

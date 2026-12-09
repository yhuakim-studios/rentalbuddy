/**
 * Runs the booking-engine SQL suite against an in-process Postgres (PGlite),
 * so the availability and pricing logic is exercised for real without needing
 * Docker or a hosted database.
 *
 * The same file also runs unchanged against a real Supabase database:
 *   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/booking_engine.sql
 */
import { readFileSync } from 'node:fs';

/**
 * With DATABASE_URL set, the suite runs against that database inside a
 * transaction that is rolled back, so existing data is untouched. Without it,
 * the migrations are applied to a throwaway in-process Postgres.
 */
const DATABASE_URL = process.env.DATABASE_URL;
let db;

if (DATABASE_URL) {
  const { default: pg } = await import('pg');
  const client = new pg.Client({ connectionString: DATABASE_URL });
  await client.connect();
  await client.query('begin');
  db = {
    exec: (sql) => client.query(sql),
    query: (sql) => client.query(sql),
    close: async () => {
      await client.query('rollback');
      await client.end();
    },
  };
  console.log(`running against ${DATABASE_URL.replace(/:[^:@/]*@/, ':***@')} (will roll back)`);
} else {
  const { PGlite } = await import('@electric-sql/pglite');
  const { pgcrypto } = await import('@electric-sql/pglite/contrib/pgcrypto');
  db = await PGlite.create({ extensions: { pgcrypto } });

  // Supabase-provided objects the schema depends on. A real database already
  // has these; here we create the minimum the migrations touch.
  await db.exec(`
    create schema if not exists auth;
    create table if not exists auth.users (id uuid primary key, raw_user_meta_data jsonb);
  `);

  for (const file of [
    'supabase/migrations/20260101000000_init.sql',
    'supabase/migrations/20260101000100_availability.sql',
  ]) {
    process.stdout.write(`applying ${file}\n`);
    await db.exec(readFileSync(file, 'utf8'));
  }
}

const suite = readFileSync('supabase/tests/booking_engine.sql', 'utf8')
  .split('\n')
  .filter((line) => !line.startsWith('\\')) // psql meta-commands
  .join('\n')
  .replace(/^\s*begin;\s*$/m, '')
  .replace(/^\s*rollback;\s*$/m, '');

let failure = null;
try {
  await db.exec(suite);
} catch (error) {
  failure = String(error.message ?? error);
}

const { rows } = await db.query('select label from test_log');
for (const row of rows) console.log(`  ok  ${row.label}`);

if (failure) {
  console.error(`\n${failure}`);
  await db.close();
  process.exit(1);
}

console.log(`\n${rows.length} assertions passed.`);
await db.close();

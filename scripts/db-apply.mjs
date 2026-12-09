/**
 * Applies the RentHub schema and seeds to a Postgres database.
 *
 *   DATABASE_URL="postgresql://postgres:postgres@localhost:5434/postgres" \
 *     node scripts/db-apply.mjs [--sample] [--reset]
 *
 *   --sample  also load supabase/seed-sample-products.sql
 *   --reset   drop the public schema first (destructive, local use only)
 *
 * Against a plain Postgres (no Supabase), the auth and storage schemas do not
 * exist. This script creates a minimal `auth.users` stand-in so the profile
 * trigger can be installed, and skips the storage-bucket migration. On a real
 * Supabase database those objects already exist and nothing is stubbed.
 */
import { readFileSync } from 'node:fs';
import pg from 'pg';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('Set DATABASE_URL first.');
  process.exit(1);
}

const withSample = process.argv.includes('--sample');
const reset = process.argv.includes('--reset');

const client = new pg.Client({ connectionString });
await client.connect();

// `auth.schema_migrations` only exists on a real Supabase database, so it is a
// reliable marker: a stubbed local database never grows one.
const { rows: [{ is_supabase, has_storage }] } = await client.query(`
  select to_regclass('auth.schema_migrations') is not null as is_supabase,
         exists (select 1 from pg_namespace where nspname = 'storage') as has_storage
`);

if (reset) {
  console.log('• dropping and recreating schema public');
  await client.query('drop schema if exists public cascade');
  await client.query('drop schema if exists app cascade');
  await client.query('create schema public');
  if (!is_supabase) await client.query('drop schema if exists auth cascade');
}

if (!is_supabase) {
  console.log('• creating Supabase stand-ins: roles, auth.users, auth.uid()');
  await client.query(`
    -- Supabase ships these roles; RLS policies target them by name.
    do $$
    begin
      if not exists (select 1 from pg_roles where rolname = 'anon') then
        create role anon nologin noinherit;
      end if;
      if not exists (select 1 from pg_roles where rolname = 'authenticated') then
        create role authenticated nologin noinherit;
      end if;
      if not exists (select 1 from pg_roles where rolname = 'service_role') then
        create role service_role nologin noinherit bypassrls;
      end if;
    end $$;

    create schema if not exists auth;
    create table if not exists auth.users (
      id uuid primary key default gen_random_uuid(),
      email text,
      raw_user_meta_data jsonb
    );
    -- auth.uid() is provided by Supabase; stub it so policies compile.
    create or replace function auth.uid() returns uuid
      language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
      $$;
  `);
}

const steps = [
  ['schema', 'supabase/migrations/20260101000000_init.sql'],
  ['availability engine', 'supabase/migrations/20260101000100_availability.sql'],
  ['row level security', 'supabase/migrations/20260101000200_rls.sql'],
];
if (has_storage) {
  steps.push(['storage policies', 'supabase/migrations/20260101000300_storage.sql']);
} else {
  console.log('• skipping storage migration (no storage schema on this database)');
}
steps.push(['seed', 'supabase/seed.sql']);
if (withSample) steps.push(['sample products', 'supabase/seed-sample-products.sql']);

for (const [label, file] of steps) {
  process.stdout.write(`• applying ${label.padEnd(20)} ${file}\n`);
  await client.query(readFileSync(file, 'utf8'));
}

const summary = await client.query(`
  select (select count(*) from businesses)                           as businesses,
         (select count(*) from categories where not is_archived)     as categories,
         (select count(*) from products   where not is_archived)     as products,
         (select coalesce(sum(total_quantity), 0) from products)     as units
`);
const s = summary.rows[0];
console.log(
  `\nDone — ${s.businesses} business, ${s.categories} categories, ` +
    `${s.products} products, ${s.units} units of stock.`,
);

await client.end();

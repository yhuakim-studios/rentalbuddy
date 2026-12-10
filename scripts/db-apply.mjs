/**
 * Applies the RentHub schema and seeds to a Postgres database.
 *
 * Migrations are DDL, so they need a SQL channel. The service role key is NOT
 * one — it only reaches PostgREST, Storage and GoTrue. Two channels work:
 *
 *   1. A direct connection string (local Postgres, or Supabase's database URI):
 *        DATABASE_URL="postgresql://..." node scripts/db-apply.mjs --sample
 *
 *   2. A Supabase personal access token (sbp_...), which drives the Management
 *      API's SQL endpoint — no database password involved:
 *        SUPABASE_ACCESS_TOKEN=sbp_... SUPABASE_PROJECT_REF=abcd \
 *          node scripts/db-apply.mjs --sample
 *      The project ref is inferred from NEXT_PUBLIC_SUPABASE_URL when unset.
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

const connectionString = process.env.DATABASE_URL;
const accessToken = process.env.SUPABASE_ACCESS_TOKEN;
const projectRef =
  process.env.SUPABASE_PROJECT_REF ??
  (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').match(/https:\/\/([^.]+)\.supabase\./)?.[1];

if (!connectionString && !(accessToken && projectRef)) {
  console.error(
    'Need a SQL channel: set DATABASE_URL, or SUPABASE_ACCESS_TOKEN (sbp_...) ' +
      'with a project ref.\nThe service role key cannot run DDL.',
  );
  process.exit(1);
}

/** Management API transport: same `query` surface as a pg client. */
function managementClient() {
  const endpoint = `https://api.supabase.com/v1/projects/${projectRef}/database/query`;
  return {
    async connect() {
      const probe = await fetch(`https://api.supabase.com/v1/projects/${projectRef}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!probe.ok) {
        throw new Error(
          `Management API rejected the token for project ${projectRef} (${probe.status}). ` +
            'Check the token and that it has access to this project.',
        );
      }
    },
    async query(sql) {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query: typeof sql === 'string' ? sql : sql.text }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.message ?? `Management API error ${res.status}`);
      }
      return { rows: Array.isArray(body) ? body : [] };
    },
    async end() {},
  };
}

async function makeClient() {
  if (connectionString) {
    const { default: pg } = await import('pg');
    console.log('channel: direct Postgres connection');
    return new pg.Client({ connectionString });
  }
  console.log(`channel: Supabase Management API (project ${projectRef})`);
  return managementClient();
}

const withSample = process.argv.includes('--sample');
const reset = process.argv.includes('--reset');

const client = await makeClient();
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

/**
 * Supabase's direct database host (db.<ref>.supabase.co) is IPv6-only. On an
 * IPv4-only network it is unreachable, and the documented route is the
 * connection pooler, which is dual-stack.
 *
 * This tries a short list of likely pooler hostnames with the credentials
 * already in DATABASE_URL and reports the first that authenticates. Nothing is
 * written; it runs `select 1`.
 *
 *   node --env-file=.env.local scripts/find-pooler.mjs [region ...]
 */
import pg from 'pg';

const raw = process.env.DATABASE_URL;
if (!raw) {
  console.error('DATABASE_URL must be set (the direct URI is fine — only the password is reused).');
  process.exit(1);
}

const direct = new URL(raw);
const ref = direct.hostname.match(/^db\.([a-z0-9]+)\.supabase\./)?.[1];
if (!ref) {
  console.error(`Could not read a project ref from ${direct.hostname}.`);
  process.exit(1);
}

const regions = process.argv.slice(2).length
  ? process.argv.slice(2)
  : ['eu-west-1', 'eu-west-2', 'eu-central-1', 'eu-west-3'];

// Session mode (5432) rather than transaction mode (6543): migrations need a
// stable session for advisory locks and multi-statement DDL.
const candidates = regions.flatMap((region) =>
  ['aws-0', 'aws-1'].map((cluster) => ({
    region,
    host: `${cluster}-${region}.pooler.supabase.com`,
  })),
);

for (const { region, host } of candidates) {
  const url = new URL(direct.toString());
  url.hostname = host;
  url.port = '5432';
  url.username = `postgres.${ref}`;

  const client = new pg.Client({
    connectionString: url.toString(),
    connectionTimeoutMillis: 8000,
    ssl: { rejectUnauthorized: false },
  });

  try {
    await client.connect();
    await client.query('select 1');
    await client.end();
    console.log(`\nFOUND  ${host}  (region ${region})`);
    console.log('\nSet this in .env.local as DATABASE_URL (password unchanged):');
    console.log(`  postgresql://postgres.${ref}:<password>@${host}:5432/postgres`);
    process.exit(0);
  } catch (error) {
    await client.end().catch(() => {});
    const msg = error.message.split('\n')[0];
    console.log(`  ${host.padEnd(42)} ${msg}`);
  }
}

console.error('\nNo pooler host matched. Copy the "Session pooler" URI from');
console.error('Supabase → Project Settings → Database → Connection string.');
process.exit(1);

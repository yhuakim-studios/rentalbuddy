# RentHub

Equipment rental booking and management for a catering & household equipment business.
Customers browse, pick dates, reserve and pay an advance; the owner runs inventory,
bookings, collections, returns, damages and payments from a dashboard.

Built as a **modular monolith**: Next.js (App Router) + TypeScript + Tailwind, with
Supabase (Postgres, Auth, Storage) and Paystack. Single business today, multi-business
ready — every owned row carries a `business_id` and nothing hardcodes an id.

---

## How it fits together

```
src/
  app/
    (store)/            Customer storefront: home, categories, products, cart,
                        checkout, payment callback, booking tracking
    dashboard/          Owner dashboard (auth-guarded) + its server actions
    api/                Paystack webhook, availability lookup, reservation sweeper
    actions/            Shared server actions (cart, checkout, auth, tracking)
  lib/
    domain/             Business logic: availability, pricing, bookings, returns
    payments/           Provider abstraction (Paystack + a local dev provider)
    supabase/           Browser / server / service-role clients, session refresh
supabase/
  migrations/           Schema, availability engine, RLS, storage policies
  seed.sql              The business, its settings and the ten categories
  tests/                SQL test suite for the booking engine
scripts/                SQL test runner (PGlite) and the concurrency probe
```

### Rules that are enforced in Postgres, not in the browser

Anything a customer could tamper with is decided server-side:

| Rule | Where |
| --- | --- |
| Availability for a date range | `available_quantity()` / `reserved_quantity()` |
| Line pricing and the subtotal | `create_booking()` |
| Advance percentage and amount | `create_booking()`, clamped to the configured band |
| No overbooking under concurrency | `create_booking()` locks product rows `FOR UPDATE` |
| Booking confirmation | `recalculate_booking_payments()`, after verified payment |

The browser never computes a price or an availability figure that is trusted.

**Availability is peak-per-day, not a sum.** With 100 plates, a 60-plate booking for
10–12 Dec leaves 40 for any overlapping window. Two bookings in *different* parts of a
longer window share the same units, so a 1–10 Jan request is checked against the busiest
single day — never the sum of everything that touches the range.

Availability subtracts, in this order: units that do not exist (`total_quantity`), units
that are damaged, missing or in maintenance (`quantity_out_of_service`), confirmed and
collected bookings, and **live unpaid reservations**. A reservation stops holding stock
the moment its hold window lapses, with no job needing to run first.

### Rental days are inclusive

Collect on the 10th and return on the 12th and you are billed three days. Collect and
return the same day and you are billed one.

### Money

Every amount is an integer number of **kobo** (`bigint`). No floats anywhere.
`balance_kobo` is a generated column: `total + additional charges − discount − paid + refunded`.

### Payments

1. The server creates a `payments` row with a unique reference and asks the provider for
   a checkout URL.
2. The customer pays on the provider's page.
3. **Both** the browser callback and the webhook call the same
   `verifyAndApplyPayment()`, which re-fetches the transaction from Paystack. A browser
   redirect is never treated as proof of payment.
4. Applying a payment is a conditional update on `status = 'pending'`, so a duplicate
   webhook updates zero rows and cannot credit a booking twice.
5. The webhook signature is checked against the raw body with a constant-time compare
   before the payload is parsed.

A booking becomes `confirmed` only once verified payments reach the advance due.

---

## Setup

### 1. Supabase project

Create a project at [supabase.com](https://supabase.com), then apply everything with
one command. Take the connection string from **Project Settings → Database → Connection
string → URI**:

```bash
DATABASE_URL="postgresql://postgres:<password>@db.<ref>.supabase.co:5432/postgres" \
  npm run db:apply -- --sample
```

`--sample` also loads a 20-product demo catalogue so the storefront has something to show.
Drop it if you would rather start empty. `npm run db:check` prints what is loaded,
including live availability per product.

**If that fails with `ENOTFOUND db.<ref>.supabase.co`:** the direct database host
is IPv6-only, and most home and office networks are IPv4-only. Use the **Session
pooler** string instead (same panel, Session pooler tab) — it is dual-stack:

```
postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres
```

`node --env-file=.env.local scripts/find-pooler.mjs` will work out the right host from
the credentials you already have. Use port 5432 (session mode), not 6543, for
migrations.

No database password at all? A Supabase personal access token also works, through the
Management API:

```bash
SUPABASE_ACCESS_TOKEN=sbp_... npm run db:apply -- --sample
```

And the data-only half needs nothing but the service role key, once the schema exists:

```bash
npm run db:seed -- --sample    # rows + storage bucket, no DDL
npm run db:status              # what is actually applied
```

You can also paste the files into the dashboard SQL editor by hand, in this order:

1. `supabase/migrations/20260101000000_init.sql` — tables, enums, constraints, indexes
2. `supabase/migrations/20260101000100_availability.sql` — availability + `create_booking`
3. `supabase/migrations/20260101000200_rls.sql` — Row Level Security
4. `supabase/migrations/20260101000300_storage.sql` — the `product-images` bucket
5. `supabase/seed.sql` — the business, its settings and the ten categories
6. `supabase/seed-sample-products.sql` — optional demo catalogue

### Running the schema on a plain local Postgres

`npm run db:apply` also works against a bare Postgres (Postgres.app, a local server, a
container) for schema work and testing:

```bash
DATABASE_URL="postgresql://postgres:postgres@localhost:5434/postgres" \
  npm run db:apply -- --sample --reset
```

It detects that the database is not Supabase and creates the stand-ins the migrations
need (the `anon` / `authenticated` / `service_role` roles, `auth.users`, `auth.uid()`),
skipping the storage-bucket migration. `--reset` drops and recreates `public` first.

**The Next.js app cannot read such a database.** `@supabase/supabase-js` speaks HTTP to
PostgREST, GoTrue and Storage — it has no Postgres connection-string mode. A local
Postgres is useful for running migrations and the SQL suite against real Postgres; to
run the app itself, point it at a Supabase project.

### 2. Environment

```bash
cp .env.example .env.local
```

| Variable | Required | What it is |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | yes | Supabase → Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | Publishable/anon key. Safe in the browser. |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | **Server only.** Bypasses RLS — never prefix `NEXT_PUBLIC_`. |
| `RENTHUB_BUSINESS_SLUG` | yes | Which business this deployment serves. Default `renthub`. |
| `NEXT_PUBLIC_SITE_URL` | yes | Public origin, used for Paystack callbacks. No trailing slash. |
| `PAYMENT_PROVIDER` | no | `paystack` or `dev`. Omit to auto-select. |
| `PAYSTACK_SECRET_KEY` | for real payments | Paystack → Settings → API Keys |
| `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` | no | Public key, if you add inline checkout later. |
| `CRON_SECRET` | production | Bearer token for `/api/cron/expire-reservations`. |

### 3. Run

```bash
npm install
npm run dev
```

Open <http://localhost:3000>, then:

1. Go to `/login`, create an account.
2. You will land on `/claim` — the first signed-in user claims the unowned business and
   becomes its owner. After that, claiming is refused and the owner adds team members.
3. Add products under **Dashboard → Inventory**. The storefront is empty until you do.

### 4. Paystack

- Set `PAYSTACK_SECRET_KEY` (test keys are fine to start).
- In the Paystack dashboard set the webhook URL to
  `https://your-domain/api/webhooks/paystack`.
- To settle into a specific account later, put the subaccount code in
  **Dashboard → Settings**; it is sent with each transaction.

Without a secret key the app runs a **development payment provider**: checkout goes to
`/dev/pay`, which records a payment only on an explicit click and refuses to run in
production. It never reports success on its own.

---

## Tests

```bash
npm test              # unit tests + the booking-engine SQL suite
npm run test:unit     # pricing, dates, money, error mapping (Vitest)
npm run test:sql      # runs the SQL suite in-process via PGlite
```

`npm run test:sql` applies the real migrations to an in-process Postgres and runs
`supabase/tests/booking_engine.sql` — 31 assertions covering inclusive day counting,
subtotals, the 30% advance, overlapping-date availability, peak-per-day availability,
rejecting overbooking, reservation expiry freeing stock, out-of-service units, input
validation, idempotent payment application, refunds, and the fact that one kobo short of
the advance leaves a booking unconfirmed.

The same file runs unchanged against a real database:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/booking_engine.sql
```

The same suite also runs against any real Postgres, inside a transaction that is rolled
back so existing data is untouched:

```bash
DATABASE_URL="postgresql://..." npm run test:sql
```

Simultaneous bookings need more than one connection, so that check is separate:

```bash
DATABASE_URL="postgresql://..." npm run test:concurrency
```

It opens eight connections (set `ATTEMPTS` for more), has them all race for the last
remaining unit, and asserts exactly one wins while the rest are rejected with
`INSUFFICIENT_STOCK`.

---

## Deployment (Vercel)

1. Push the repository and import it in Vercel.
2. Add every variable from the table above under **Settings → Environment Variables**.
   Set `NEXT_PUBLIC_SITE_URL` to the production domain.
3. Deploy. `vercel.json` registers a schedule that calls
   `/api/cron/expire-reservations` every 10 minutes to tidy lapsed holds — set
   `CRON_SECRET` so the route is not publicly callable. (Stock is already freed the
   moment a hold lapses; the job only updates statuses.)
4. Point the Paystack webhook at `https://your-domain/api/webhooks/paystack`.

---

## Security notes

- Row Level Security is on for every table. Anonymous users may read only the live
  catalogue; everything else is restricted to members of the owning business via
  `app.is_business_member()`.
- Guest booking writes never go through the Data API — they run in server routes holding
  the service role key, which is never sent to the browser.
- A guest tracks a booking with its reference plus either the opaque `access_token` in
  their confirmation link or the phone number used to book.
- Uploads are limited to 5 MB and to JPEG/PNG/WebP/AVIF, and are namespaced
  `<business_id>/<product_id>/…` so storage policies can derive the owner from the path.

## Not in scope for the MVP

Delivery, drivers and delivery charges; vendor self-registration; a public marketplace;
vendor subscriptions; automated refunds (refunds are paid out by hand and logged).

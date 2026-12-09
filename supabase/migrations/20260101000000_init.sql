-- ============================================================================
-- RentHub initial schema
-- Multi-business ready: every business-owned row carries business_id.
-- Money is stored as integer minor units (kobo) to avoid float drift.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------- enums ----
create type booking_status as enum (
  'pending_payment',
  'confirmed',
  'ready_for_collection',
  'collected',
  'returned',
  'completed',
  'cancelled',
  'expired'
);

create type payment_kind as enum ('advance', 'balance', 'additional');
create type payment_method as enum ('paystack', 'cash', 'bank_transfer', 'other');
create type payment_status as enum ('pending', 'success', 'failed', 'abandoned');
create type member_role as enum ('owner', 'manager', 'staff');
create type adjustment_reason as enum (
  'stock_added', 'stock_removed', 'damage', 'missing',
  'maintenance_start', 'maintenance_end', 'correction'
);
create type maintenance_status as enum ('open', 'resolved');

-- ----------------------------------------------------------- businesses ----
create table businesses (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  slug          text not null unique,
  phone         text,
  email         text,
  address       text,
  currency      text not null default 'NGN',
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text,
  phone       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table business_members (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references businesses (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  role         member_role not null default 'staff',
  created_at   timestamptz not null default now(),
  unique (business_id, user_id)
);
create index on business_members (user_id);

create table business_settings (
  business_id             uuid primary key references businesses (id) on delete cascade,
  advance_percent_default numeric(5,2) not null default 30 check (advance_percent_default between 0 and 100),
  advance_percent_min     numeric(5,2) not null default 20 check (advance_percent_min between 0 and 100),
  advance_percent_max     numeric(5,2) not null default 40 check (advance_percent_max between 0 and 100),
  reservation_hold_minutes integer not null default 45 check (reservation_hold_minutes between 5 and 1440),
  min_rental_days         integer not null default 1 check (min_rental_days >= 1),
  pickup_address          text,
  contact_phone           text,
  terms                   text,
  payment_provider        text not null default 'paystack',
  paystack_public_key     text,
  paystack_subaccount     text,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  constraint advance_range_valid check (advance_percent_min <= advance_percent_default
                                    and advance_percent_default <= advance_percent_max)
);

-- ------------------------------------------------------------- catalogue ---
create table categories (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references businesses (id) on delete cascade,
  name         text not null,
  slug         text not null,
  description  text,
  sort_order   integer not null default 0,
  is_archived  boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (business_id, slug)
);
create index on categories (business_id, is_archived);

create table products (
  id                       uuid primary key default gen_random_uuid(),
  business_id              uuid not null references businesses (id) on delete cascade,
  category_id              uuid references categories (id) on delete set null,
  name                     text not null,
  slug                     text not null,
  description              text,
  daily_price_kobo         bigint not null check (daily_price_kobo >= 0),
  total_quantity           integer not null default 0 check (total_quantity >= 0),
  -- units currently unrentable: damaged, missing or under maintenance
  quantity_out_of_service  integer not null default 0 check (quantity_out_of_service >= 0),
  min_rental_days          integer not null default 1 check (min_rental_days >= 1),
  is_available             boolean not null default true,
  is_archived              boolean not null default false,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  unique (business_id, slug),
  constraint out_of_service_within_stock check (quantity_out_of_service <= total_quantity)
);
create index on products (business_id, category_id);
create index on products (business_id, is_archived, is_available);

create table product_images (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references businesses (id) on delete cascade,
  product_id   uuid not null references products (id) on delete cascade,
  storage_path text not null,
  alt_text     text,
  sort_order   integer not null default 0,
  is_primary   boolean not null default false,
  created_at   timestamptz not null default now()
);
create index on product_images (product_id, sort_order);

create table inventory_adjustments (
  id                       uuid primary key default gen_random_uuid(),
  business_id              uuid not null references businesses (id) on delete cascade,
  product_id               uuid not null references products (id) on delete cascade,
  reason                   adjustment_reason not null,
  quantity_delta           integer not null default 0,
  out_of_service_delta     integer not null default 0,
  note                     text,
  booking_id               uuid,
  created_by               uuid references auth.users (id) on delete set null,
  created_at               timestamptz not null default now()
);
create index on inventory_adjustments (business_id, product_id, created_at desc);

-- ------------------------------------------------------------- customers ---
create table customers (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references businesses (id) on delete cascade,
  name         text not null,
  phone        text not null,
  email        text,
  address      text,
  notes        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (business_id, phone)
);

-- -------------------------------------------------------------- bookings ---
create table bookings (
  id                      uuid primary key default gen_random_uuid(),
  business_id             uuid not null references businesses (id) on delete cascade,
  reference               text not null unique,
  -- opaque token so a guest can track a booking without an account
  access_token            text not null unique default encode(gen_random_bytes(16), 'hex'),
  customer_id             uuid references customers (id) on delete set null,
  customer_name           text not null,
  customer_phone          text not null,
  customer_email          text,
  customer_note           text,
  collection_date         date not null,
  return_date             date not null,
  rental_days             integer not null check (rental_days >= 1),
  status                  booking_status not null default 'pending_payment',
  items_subtotal_kobo     bigint not null default 0 check (items_subtotal_kobo >= 0),
  additional_charges_kobo bigint not null default 0 check (additional_charges_kobo >= 0),
  discount_kobo           bigint not null default 0 check (discount_kobo >= 0),
  total_kobo              bigint not null default 0 check (total_kobo >= 0),
  advance_percent         numeric(5,2) not null,
  advance_due_kobo        bigint not null default 0 check (advance_due_kobo >= 0),
  amount_paid_kobo        bigint not null default 0 check (amount_paid_kobo >= 0),
  amount_refunded_kobo    bigint not null default 0 check (amount_refunded_kobo >= 0),
  -- Outstanding = agreed price + extras - discount - net cash received.
  -- Refunds add back to what is owed, so the ledger always balances.
  balance_kobo            bigint generated always as
                            (total_kobo + additional_charges_kobo - discount_kobo
                             - amount_paid_kobo + amount_refunded_kobo) stored,
  reservation_expires_at  timestamptz,
  confirmed_at            timestamptz,
  collected_at            timestamptz,
  returned_at             timestamptz,
  completed_at            timestamptz,
  cancelled_at            timestamptz,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  constraint return_after_collection check (return_date >= collection_date)
);
create index on bookings (business_id, status);
create index on bookings (business_id, collection_date);
create index on bookings (business_id, return_date);
create index on bookings (reservation_expires_at) where status = 'pending_payment';

create table booking_items (
  id                  uuid primary key default gen_random_uuid(),
  business_id         uuid not null references businesses (id) on delete cascade,
  booking_id          uuid not null references bookings (id) on delete cascade,
  product_id          uuid not null references products (id) on delete restrict,
  -- price/name snapshot: later catalogue edits must not alter agreed bookings
  product_name        text not null,
  daily_price_kobo    bigint not null check (daily_price_kobo >= 0),
  quantity            integer not null check (quantity > 0),
  rental_days         integer not null check (rental_days >= 1),
  line_total_kobo     bigint not null check (line_total_kobo >= 0),
  quantity_collected  integer not null default 0 check (quantity_collected >= 0),
  quantity_returned   integer not null default 0 check (quantity_returned >= 0),
  quantity_missing    integer not null default 0 check (quantity_missing >= 0),
  quantity_damaged    integer not null default 0 check (quantity_damaged >= 0),
  created_at          timestamptz not null default now(),
  unique (booking_id, product_id)
);
create index on booking_items (product_id);
create index on booking_items (booking_id);

-- -------------------------------------------------------------- payments ---
create table payments (
  id                  uuid primary key default gen_random_uuid(),
  business_id         uuid not null references businesses (id) on delete cascade,
  booking_id          uuid not null references bookings (id) on delete cascade,
  kind                payment_kind not null default 'advance',
  method              payment_method not null default 'paystack',
  status              payment_status not null default 'pending',
  amount_kobo         bigint not null check (amount_kobo > 0),
  provider            text,
  provider_reference  text unique,
  authorization_url   text,
  provider_payload    jsonb,
  note                text,
  paid_at             timestamptz,
  recorded_by         uuid references auth.users (id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index on payments (business_id, status);
create index on payments (booking_id);

create table refunds (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null references businesses (id) on delete cascade,
  booking_id    uuid not null references bookings (id) on delete cascade,
  amount_kobo   bigint not null check (amount_kobo > 0),
  method        payment_method not null default 'cash',
  reason        text,
  recorded_by   uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default now()
);
create index on refunds (booking_id);

-- ------------------------------------------------------- returns/damages ---
create table returns (
  id                      uuid primary key default gen_random_uuid(),
  business_id             uuid not null references businesses (id) on delete cascade,
  booking_id              uuid not null references bookings (id) on delete cascade,
  inspected_by            uuid references auth.users (id) on delete set null,
  inspected_at            timestamptz not null default now(),
  additional_charges_kobo bigint not null default 0 check (additional_charges_kobo >= 0),
  notes                   text,
  created_at              timestamptz not null default now()
);
create index on returns (booking_id);

create table return_items (
  id                 uuid primary key default gen_random_uuid(),
  business_id        uuid not null references businesses (id) on delete cascade,
  return_id          uuid not null references returns (id) on delete cascade,
  booking_item_id    uuid not null references booking_items (id) on delete cascade,
  product_id         uuid not null references products (id) on delete restrict,
  quantity_returned  integer not null default 0 check (quantity_returned >= 0),
  quantity_missing   integer not null default 0 check (quantity_missing >= 0),
  quantity_damaged   integer not null default 0 check (quantity_damaged >= 0),
  charge_kobo        bigint not null default 0 check (charge_kobo >= 0),
  notes              text,
  created_at         timestamptz not null default now()
);
create index on return_items (return_id);

create table damage_reports (
  id             uuid primary key default gen_random_uuid(),
  business_id    uuid not null references businesses (id) on delete cascade,
  booking_id     uuid references bookings (id) on delete set null,
  return_item_id uuid references return_items (id) on delete set null,
  product_id     uuid not null references products (id) on delete cascade,
  quantity       integer not null check (quantity > 0),
  description    text,
  charge_kobo    bigint not null default 0 check (charge_kobo >= 0),
  created_by     uuid references auth.users (id) on delete set null,
  created_at     timestamptz not null default now()
);
create index on damage_reports (business_id, created_at desc);

create table maintenance_records (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references businesses (id) on delete cascade,
  product_id   uuid not null references products (id) on delete cascade,
  quantity     integer not null check (quantity > 0),
  status       maintenance_status not null default 'open',
  reason       text,
  started_at   timestamptz not null default now(),
  resolved_at  timestamptz,
  created_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index on maintenance_records (business_id, status);

-- ------------------------------------------------------ updated_at hooks ---
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['businesses','profiles','business_settings','categories',
                           'products','customers','bookings','payments']
  loop
    execute format(
      'create trigger %I_touch before update on public.%I
         for each row execute function public.touch_updated_at()', t, t);
  end loop;
end $$;

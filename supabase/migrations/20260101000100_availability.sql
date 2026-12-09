-- ============================================================================
-- Availability engine + atomic booking creation.
-- All of this runs inside Postgres so availability can never be decided by a
-- client, and so two simultaneous bookings cannot both win the last unit.
-- ============================================================================

-- Statuses that hold physical stock. 'pending_payment' only holds stock while
-- its temporary reservation is still alive.
create or replace function public.booking_holds_stock(
  p_status booking_status,
  p_expires timestamptz
) returns boolean
-- STABLE, not IMMUTABLE: it reads now().
language sql stable as $$
  select p_status in ('confirmed', 'ready_for_collection', 'collected')
      or (p_status = 'pending_payment' and p_expires is not null and p_expires > now());
$$;

-- Peak quantity of one product committed on any single day of [p_start, p_end].
-- Peak-per-day (not the sum of overlapping bookings) is the correct measure:
-- two bookings that merely touch the window can share the same units.
create or replace function public.reserved_quantity(
  p_product_id uuid,
  p_start date,
  p_end date,
  p_exclude_booking_id uuid default null
) returns integer
language sql stable as $$
  select coalesce(max(used), 0)::integer
  from (
    select sum(bi.quantity) as used
    from generate_series(p_start::timestamp, p_end::timestamp, interval '1 day') as d(day)
    join bookings b
      on b.collection_date <= d.day::date
     and b.return_date     >= d.day::date
    join booking_items bi
      on bi.booking_id = b.id
     and bi.product_id = p_product_id
    where (p_exclude_booking_id is null or b.id <> p_exclude_booking_id)
      and public.booking_holds_stock(b.status, b.reservation_expires_at)
    group by d.day
  ) per_day;
$$;

-- Units that physically exist and are rentable right now (damaged / missing /
-- under-maintenance units are excluded via quantity_out_of_service).
create or replace function public.product_effective_stock(p_product products)
returns integer
language sql immutable as $$
  select greatest(p_product.total_quantity - p_product.quantity_out_of_service, 0);
$$;

create or replace function public.available_quantity(
  p_product_id uuid,
  p_start date,
  p_end date,
  p_exclude_booking_id uuid default null
) returns integer
language plpgsql stable as $$
declare
  p products;
begin
  select * into p from products where id = p_product_id;
  if not found or p.is_archived or not p.is_available then
    return 0;
  end if;
  return greatest(
    public.product_effective_stock(p)
      - public.reserved_quantity(p_product_id, p_start, p_end, p_exclude_booking_id),
    0);
end;
$$;

-- Bulk availability for a catalogue listing.
create or replace function public.availability_for_products(
  p_business_id uuid,
  p_product_ids uuid[],
  p_start date,
  p_end date
) returns table (product_id uuid, available integer)
language sql stable as $$
  select p.id,
         case
           when p.is_archived or not p.is_available then 0
           else greatest(public.product_effective_stock(p)
                  - public.reserved_quantity(p.id, p_start, p_end, null), 0)
         end
  from products p
  where p.business_id = p_business_id
    and p.id = any (p_product_ids);
$$;

-- Release reservations whose hold window has lapsed.
create or replace function public.expire_stale_reservations()
returns integer
language plpgsql as $$
declare
  n integer;
begin
  with expired as (
    update bookings
       set status = 'expired', updated_at = now()
     where status = 'pending_payment'
       and reservation_expires_at is not null
       and reservation_expires_at <= now()
       and amount_paid_kobo = 0
    returning 1
  )
  select count(*) into n from expired;
  return n;
end;
$$;

create or replace function public.generate_booking_reference()
returns text language sql volatile as $$
  select 'RH-' || to_char(now(), 'YYMMDD') || '-'
       || upper(encode(gen_random_bytes(3), 'hex'));
$$;

-- ---------------------------------------------------------------------------
-- create_booking: the only supported way to make a booking.
-- Locks every requested product row (ordered, to avoid deadlock), re-checks
-- availability under that lock, then writes the booking and its priced items.
-- p_items: [{"product_id": uuid, "quantity": int}, ...]
-- ---------------------------------------------------------------------------
create or replace function public.create_booking(
  p_business_id     uuid,
  p_items           jsonb,
  p_collection_date date,
  p_return_date     date,
  p_customer_name   text,
  p_customer_phone  text,
  p_customer_email  text default null,
  p_customer_note   text default null,
  p_advance_percent numeric default null
) returns bookings
language plpgsql as $$
declare
  s             business_settings;
  item          jsonb;
  prod          products;
  ids           uuid[];
  days          integer;
  avail         integer;
  subtotal      bigint := 0;
  line_total    bigint;
  pct           numeric;
  advance       bigint;
  cust_id       uuid;
  new_booking   bookings;
begin
  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'EMPTY_CART' using errcode = 'P0001';
  end if;

  select * into s from business_settings where business_id = p_business_id;
  if not found then
    raise exception 'BUSINESS_NOT_CONFIGURED' using errcode = 'P0001';
  end if;

  if p_return_date < p_collection_date then
    raise exception 'INVALID_DATE_RANGE' using errcode = 'P0001';
  end if;
  if p_collection_date < current_date then
    raise exception 'COLLECTION_DATE_IN_PAST' using errcode = 'P0001';
  end if;

  -- Inclusive day count: collect and return on the same day bills one day.
  days := (p_return_date - p_collection_date) + 1;
  if days < s.min_rental_days then
    raise exception 'MIN_RENTAL_DAYS:%', s.min_rental_days using errcode = 'P0001';
  end if;

  select array_agg(distinct (e ->> 'product_id')::uuid order by (e ->> 'product_id')::uuid)
    into ids
  from jsonb_array_elements(p_items) e;

  if array_length(ids, 1) <> jsonb_array_length(p_items) then
    raise exception 'DUPLICATE_PRODUCT_IN_CART' using errcode = 'P0001';
  end if;

  -- Serialise concurrent bookings of the same products.
  perform 1 from products
   where id = any (ids) and business_id = p_business_id
   order by id
     for update;

  for item in select * from jsonb_array_elements(p_items) loop
    select * into prod
      from products
     where id = (item ->> 'product_id')::uuid
       and business_id = p_business_id;

    if not found then
      raise exception 'PRODUCT_NOT_FOUND:%', item ->> 'product_id' using errcode = 'P0001';
    end if;
    if prod.is_archived or not prod.is_available then
      raise exception 'PRODUCT_UNAVAILABLE:%', prod.name using errcode = 'P0001';
    end if;
    if (item ->> 'quantity')::integer <= 0 then
      raise exception 'INVALID_QUANTITY:%', prod.name using errcode = 'P0001';
    end if;
    if days < prod.min_rental_days then
      raise exception 'MIN_RENTAL_DAYS:%', prod.min_rental_days using errcode = 'P0001';
    end if;

    avail := public.available_quantity(prod.id, p_collection_date, p_return_date, null);
    if (item ->> 'quantity')::integer > avail then
      raise exception 'INSUFFICIENT_STOCK:%:%:%', prod.name, avail, (item ->> 'quantity')::integer
        using errcode = 'P0001';
    end if;

    subtotal := subtotal + (prod.daily_price_kobo * (item ->> 'quantity')::integer * days);
  end loop;

  pct := coalesce(p_advance_percent, s.advance_percent_default);
  pct := least(greatest(pct, s.advance_percent_min), s.advance_percent_max);
  advance := ceil(subtotal * pct / 100.0)::bigint;

  -- Customer record is keyed on phone within the business.
  insert into customers (business_id, name, phone, email)
  values (p_business_id, p_customer_name, p_customer_phone, nullif(p_customer_email, ''))
  on conflict (business_id, phone)
    do update set name = excluded.name,
                  email = coalesce(excluded.email, customers.email),
                  updated_at = now()
  returning id into cust_id;

  insert into bookings (
    business_id, reference, customer_id, customer_name, customer_phone,
    customer_email, customer_note, collection_date, return_date, rental_days,
    status, items_subtotal_kobo, total_kobo, advance_percent, advance_due_kobo,
    reservation_expires_at
  ) values (
    p_business_id, public.generate_booking_reference(), cust_id, p_customer_name,
    p_customer_phone, nullif(p_customer_email, ''), nullif(p_customer_note, ''),
    p_collection_date, p_return_date, days,
    'pending_payment', subtotal, subtotal, pct, advance,
    now() + make_interval(mins => s.reservation_hold_minutes)
  ) returning * into new_booking;

  insert into booking_items (
    business_id, booking_id, product_id, product_name, daily_price_kobo,
    quantity, rental_days, line_total_kobo
  )
  select p_business_id,
         new_booking.id,
         pr.id,
         pr.name,
         pr.daily_price_kobo,
         (e ->> 'quantity')::integer,
         days,
         pr.daily_price_kobo * (e ->> 'quantity')::integer * days
  from jsonb_array_elements(p_items) e
  join products pr on pr.id = (e ->> 'product_id')::uuid;

  return new_booking;
end;
$$;

-- Recompute paid totals from the payment ledger. Idempotent.
create or replace function public.recalculate_booking_payments(p_booking_id uuid)
returns bookings
language plpgsql as $$
declare
  paid     bigint;
  refunded bigint;
  b        bookings;
begin
  select coalesce(sum(amount_kobo), 0) into paid
    from payments where booking_id = p_booking_id and status = 'success';
  select coalesce(sum(amount_kobo), 0) into refunded
    from refunds where booking_id = p_booking_id;

  update bookings
     set amount_paid_kobo = paid,
         amount_refunded_kobo = refunded,
         updated_at = now()
   where id = p_booking_id
  returning * into b;

  -- Advance satisfied => the reservation becomes a real booking.
  if b.status = 'pending_payment'
     and (b.amount_paid_kobo - b.amount_refunded_kobo) >= b.advance_due_kobo
     and b.advance_due_kobo > 0 then
    update bookings
       set status = 'confirmed',
           confirmed_at = coalesce(confirmed_at, now()),
           reservation_expires_at = null
     where id = p_booking_id
    returning * into b;
  end if;

  return b;
end;
$$;

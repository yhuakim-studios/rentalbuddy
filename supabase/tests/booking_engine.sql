-- ============================================================================
-- Booking engine test suite.
-- Run against a disposable database (local Supabase, or a branch):
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/booking_engine.sql
-- Everything happens inside one transaction that is rolled back at the end, so
-- it leaves no data behind. Any failed assertion aborts with an exception.
-- ============================================================================

begin;

create temp table test_log (label text);

create or replace function assert_eq(actual anyelement, expected anyelement, label text)
returns void language plpgsql as $$
begin
  if actual is distinct from expected then
    raise exception 'FAIL % — expected %, got %', label, expected, actual;
  end if;
  insert into test_log values (label);
  raise notice 'ok   %', label;
end;
$$;

create or replace function assert_raises(sql text, fragment text, label text)
returns void language plpgsql as $$
begin
  begin
    execute sql;
  exception when others then
    if position(fragment in sqlerrm) = 0 then
      raise exception 'FAIL % — expected error containing "%", got "%"', label, fragment, sqlerrm;
    end if;
    insert into test_log values (label);
    raise notice 'ok   %', label;
    return;
  end;
  raise exception 'FAIL % — expected an error containing "%", none raised', label, fragment;
end;
$$;

-- ----------------------------------------------------------------- setup ---
do $$
declare
  biz uuid := gen_random_uuid();
  cat uuid;
  plates uuid;
  coolers uuid;
begin
  insert into businesses (id, name, slug) values (biz, 'Test Rentals', 'test-' || substr(biz::text, 1, 8));
  insert into business_settings (business_id, advance_percent_default, advance_percent_min,
                                 advance_percent_max, reservation_hold_minutes)
       values (biz, 30, 20, 40, 45);
  insert into categories (business_id, name, slug) values (biz, 'Plates', 'plates') returning id into cat;

  insert into products (business_id, category_id, name, slug, daily_price_kobo, total_quantity)
       values (biz, cat, 'Dinner plates', 'dinner-plates', 10000, 100) returning id into plates;
  insert into products (business_id, category_id, name, slug, daily_price_kobo, total_quantity)
       values (biz, cat, 'Cooler', 'cooler', 250000, 4) returning id into coolers;

  create temp table ctx (biz uuid, plates uuid, coolers uuid);
  insert into ctx values (biz, plates, coolers);
end $$;

-- ------------------------------------------------- 1. baseline availability -
do $$
declare c record; begin
  select * into c from ctx;
  perform assert_eq(available_quantity(c.plates, '2027-12-10', '2027-12-12'), 100,
                    'all stock is available with no bookings');
end $$;

-- ------------------------------------- 2. a confirmed booking holds stock ---
do $$
declare c record; b bookings; begin
  select * into c from ctx;
  b := create_booking(c.biz,
        jsonb_build_array(jsonb_build_object('product_id', c.plates, 'quantity', 60)),
        '2027-12-10', '2027-12-12', 'Ada', '08011111111');
  update bookings set status = 'confirmed', reservation_expires_at = null where id = b.id;

  perform assert_eq(b.rental_days, 3, 'inclusive day count (10th to 12th is 3 days)');
  perform assert_eq(b.items_subtotal_kobo, (10000 * 60 * 3)::bigint, 'subtotal is price x qty x days');
  perform assert_eq(b.advance_due_kobo, ceil(10000 * 60 * 3 * 0.30)::bigint, 'advance is 30%');
  perform assert_eq(available_quantity(c.plates, '2027-12-10', '2027-12-12'), 40,
                    '60 of 100 plates booked leaves 40 for overlapping dates');
  perform assert_eq(available_quantity(c.plates, '2027-12-12', '2027-12-14'), 40,
                    'a partly overlapping window is also reduced');
  perform assert_eq(available_quantity(c.plates, '2027-12-13', '2027-12-15'), 100,
                    'a non-overlapping window is untouched');
end $$;

-- ---------------------------------------- 3. overbooking is rejected --------
do $$
declare c record; begin
  select * into c from ctx;
  perform assert_raises(
    format('select create_booking(%L, %L::jsonb, %L, %L, %L, %L)',
           c.biz,
           jsonb_build_array(jsonb_build_object('product_id', c.plates, 'quantity', 41))::text,
           '2027-12-11', '2027-12-11', 'Bola', '08022222222'),
    'INSUFFICIENT_STOCK',
    'booking 41 when 40 remain is rejected');
end $$;

-- ------------------------------- 4. booking exactly the remainder succeeds --
do $$
declare c record; b bookings; begin
  select * into c from ctx;
  b := create_booking(c.biz,
        jsonb_build_array(jsonb_build_object('product_id', c.plates, 'quantity', 40)),
        '2027-12-11', '2027-12-11', 'Bola', '08022222222');
  perform assert_eq(available_quantity(c.plates, '2027-12-11', '2027-12-11'), 0,
                    'the last 40 units can be taken, leaving zero');
  -- this one stays pending_payment: it is a live temporary reservation
  perform assert_eq(b.status, 'pending_payment'::booking_status,
                    'a new booking starts as pending payment');
  perform assert_eq((b.reservation_expires_at > now()), true,
                    'a hold window is set on the reservation');
end $$;

-- ------------------------- 5. expired reservations release their stock ------
do $$
declare c record; expired_count integer; begin
  select * into c from ctx;
  update bookings set reservation_expires_at = now() - interval '1 minute'
   where status = 'pending_payment' and business_id = c.biz;

  perform assert_eq(available_quantity(c.plates, '2027-12-11', '2027-12-11'), 40,
                    'a lapsed hold frees its units immediately');
  expired_count := expire_stale_reservations();
  perform assert_eq((expired_count >= 1), true, 'the sweeper marks lapsed holds expired');
  perform assert_eq(
    (select count(*)::integer from bookings
      where business_id = c.biz and status = 'expired'), expired_count,
    'expired bookings are recorded with the expired status');
end $$;

-- ----------------- 6. peak-per-day, not the sum of overlapping bookings -----
do $$
declare c record; b1 bookings; b2 bookings; begin
  select * into c from ctx;
  -- Jan 1-5: 60 units. Jan 6-10: 30 units. A Jan 1-10 request for 40 must be
  -- allowed: the busiest single day only ever reaches 100.
  b1 := create_booking(c.biz, jsonb_build_array(jsonb_build_object('product_id', c.plates, 'quantity', 60)),
                       '2028-01-01', '2028-01-05', 'Chi', '08033333333');
  b2 := create_booking(c.biz, jsonb_build_array(jsonb_build_object('product_id', c.plates, 'quantity', 30)),
                       '2028-01-06', '2028-01-10', 'Chi', '08033333333');
  update bookings set status = 'confirmed' where id in (b1.id, b2.id);

  perform assert_eq(available_quantity(c.plates, '2028-01-01', '2028-01-10'), 40,
                    'availability across a span is the peak day, not the sum');
  perform assert_eq(available_quantity(c.plates, '2028-01-06', '2028-01-10'), 70,
                    'a quieter sub-window has more available');
end $$;

-- ------------------------- 7. damaged / maintenance units are unrentable ----
do $$
declare c record; begin
  select * into c from ctx;
  update products set quantity_out_of_service = 2 where id = c.coolers;
  perform assert_eq(available_quantity(c.coolers, '2027-12-10', '2027-12-12'), 2,
                    'out-of-service units are excluded from availability');

  update products set is_available = false where id = c.coolers;
  perform assert_eq(available_quantity(c.coolers, '2027-12-10', '2027-12-12'), 0,
                    'an item marked unavailable cannot be booked at all');
  perform assert_raises(
    format('select create_booking(%L, %L::jsonb, %L, %L, %L, %L)',
           c.biz,
           jsonb_build_array(jsonb_build_object('product_id', c.coolers, 'quantity', 1))::text,
           '2027-12-10', '2027-12-12', 'Dami', '08044444444'),
    'PRODUCT_UNAVAILABLE',
    'booking an unavailable product is rejected');
  update products set is_available = true, quantity_out_of_service = 0 where id = c.coolers;
end $$;

-- ------------------------------------------- 8. input validation guards -----
do $$
declare c record; begin
  select * into c from ctx;
  perform assert_raises(
    format('select create_booking(%L, %L::jsonb, %L, %L, %L, %L)', c.biz,
           jsonb_build_array(jsonb_build_object('product_id', c.plates, 'quantity', 1))::text,
           '2027-12-12', '2027-12-10', 'X', '0800'),
    'INVALID_DATE_RANGE', 'a return date before collection is rejected');

  perform assert_raises(
    format('select create_booking(%L, %L::jsonb, %L, %L, %L, %L)', c.biz,
           jsonb_build_array(jsonb_build_object('product_id', c.plates, 'quantity', 1))::text,
           (current_date - 1)::text, (current_date + 1)::text, 'X', '0800'),
    'COLLECTION_DATE_IN_PAST', 'a collection date in the past is rejected');

  perform assert_raises(
    format('select create_booking(%L, %L::jsonb, %L, %L, %L, %L)', c.biz,
           '[]'::text, '2027-12-10', '2027-12-12', 'X', '0800'),
    'EMPTY_CART', 'an empty cart is rejected');

  perform assert_raises(
    format('select create_booking(%L, %L::jsonb, %L, %L, %L, %L)', c.biz,
           jsonb_build_array(jsonb_build_object('product_id', c.plates, 'quantity', 0))::text,
           '2027-12-10', '2027-12-12', 'X', '0800'),
    'INVALID_QUANTITY', 'a zero quantity is rejected');

  perform assert_raises(
    format('select create_booking(%L, %L::jsonb, %L, %L, %L, %L)', c.biz,
           jsonb_build_array(jsonb_build_object('product_id', c.plates, 'quantity', 1),
                             jsonb_build_object('product_id', c.plates, 'quantity', 2))::text,
           '2027-12-10', '2027-12-12', 'X', '0800'),
    'DUPLICATE_PRODUCT_IN_CART', 'the same product twice in one cart is rejected');
end $$;

-- --------------------------- 9. payment confirms, idempotently --------------
do $$
declare c record; b bookings; after bookings; begin
  select * into c from ctx;
  b := create_booking(c.biz, jsonb_build_array(jsonb_build_object('product_id', c.coolers, 'quantity', 1)),
                      '2028-03-01', '2028-03-02', 'Eze', '08055555555');

  insert into payments (business_id, booking_id, kind, method, status, amount_kobo,
                        provider_reference, paid_at)
       values (c.biz, b.id, 'advance', 'paystack', 'success', b.advance_due_kobo,
               'TEST-' || b.id, now());

  after := recalculate_booking_payments(b.id);
  perform assert_eq(after.status, 'confirmed'::booking_status,
                    'a verified advance confirms the booking');
  perform assert_eq(after.amount_paid_kobo, b.advance_due_kobo, 'paid total matches the ledger');
  perform assert_eq(after.balance_kobo, b.total_kobo - b.advance_due_kobo,
                    'the remaining balance is the rest of the rental price');
  perform assert_eq(after.reservation_expires_at, null::timestamptz,
                    'a confirmed booking no longer expires');

  -- replaying the recalculation must not double-credit anything
  after := recalculate_booking_payments(b.id);
  perform assert_eq(after.amount_paid_kobo, b.advance_due_kobo,
                    'recalculation is idempotent');

  insert into refunds (business_id, booking_id, amount_kobo, reason)
       values (c.biz, b.id, 1000, 'test refund');
  after := recalculate_booking_payments(b.id);
  perform assert_eq(after.balance_kobo, b.total_kobo - b.advance_due_kobo + 1000,
                    'a refund puts money back on the customer balance');
end $$;

-- -------------------- 10. a partial advance does NOT confirm a booking ------
do $$
declare c record; b bookings; after bookings; begin
  select * into c from ctx;
  b := create_booking(c.biz, jsonb_build_array(jsonb_build_object('product_id', c.coolers, 'quantity', 1)),
                      '2028-04-01', '2028-04-02', 'Funke', '08066666666');
  insert into payments (business_id, booking_id, kind, method, status, amount_kobo,
                        provider_reference, paid_at)
       values (c.biz, b.id, 'advance', 'paystack', 'success', b.advance_due_kobo - 1,
               'TEST-SHORT-' || b.id, now());
  after := recalculate_booking_payments(b.id);
  perform assert_eq(after.status, 'pending_payment'::booking_status,
                    'one kobo short of the advance leaves the booking unconfirmed');
end $$;

\echo '------------------------------------------------------------'
\echo 'All booking engine assertions passed.'
\echo '------------------------------------------------------------'

rollback;

-- ============================================================================
-- Row Level Security.
-- Public (anon) may read the live catalogue only. Everything else is scoped to
-- members of the owning business. Guest booking writes never touch the Data
-- API: they go through server routes holding the service role key.
-- ============================================================================

create schema if not exists app;
revoke all on schema app from public;
grant usage on schema app to authenticated;

-- Membership lookup used inside policies. SECURITY DEFINER is required to read
-- business_members without recursing through that table's own policies; it is
-- kept out of the exposed `public` schema and only answers for the caller.
create or replace function app.is_business_member(p_business_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from business_members m
     where m.business_id = p_business_id
       and m.user_id = (select auth.uid())
  );
$$;

revoke all on function app.is_business_member(uuid) from public;
grant execute on function app.is_business_member(uuid) to authenticated;

create or replace function app.current_business_ids()
returns setof uuid
language sql
security definer
stable
set search_path = public, pg_temp
as $$
  select business_id from business_members where user_id = (select auth.uid());
$$;
revoke all on function app.current_business_ids() from public;
grant execute on function app.current_business_ids() to authenticated;

-- ----------------------------------------------------------- enable RLS ----
do $$
declare t text;
begin
  foreach t in array array[
    'businesses','profiles','business_members','business_settings','categories',
    'products','product_images','inventory_adjustments','customers','bookings',
    'booking_items','payments','refunds','returns','return_items',
    'damage_reports','maintenance_records']
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- --------------------------------------------------------- public reads ----
create policy "public reads active businesses" on businesses
  for select to anon, authenticated using (is_active);

create policy "public reads live categories" on categories
  for select to anon, authenticated using (not is_archived);

create policy "public reads live products" on products
  for select to anon, authenticated using (not is_archived);

create policy "public reads product images" on product_images
  for select to anon, authenticated using (true);

-- ------------------------------------------------------------- profiles ----
create policy "own profile read" on profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "own profile insert" on profiles
  for insert to authenticated with check ((select auth.uid()) = id);
create policy "own profile update" on profiles
  for update to authenticated using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- ------------------------------------------------------------- members -----
create policy "read own memberships" on business_members
  for select to authenticated using (user_id = (select auth.uid()));

create policy "owners manage memberships" on business_members
  for all to authenticated
  using (exists (select 1 from business_members m
                  where m.business_id = business_members.business_id
                    and m.user_id = (select auth.uid())
                    and m.role = 'owner'))
  with check (exists (select 1 from business_members m
                  where m.business_id = business_members.business_id
                    and m.user_id = (select auth.uid())
                    and m.role = 'owner'));

-- ------------------------------------------------- business-scoped tables --
-- One identical member-only policy per business-owned table.
do $$
declare t text;
begin
  foreach t in array array[
    'business_settings','categories','products','product_images',
    'inventory_adjustments','customers','bookings','booking_items','payments',
    'refunds','returns','return_items','damage_reports','maintenance_records']
  loop
    execute format($f$
      create policy "members manage %1$s" on public.%1$I
        for all to authenticated
        using (app.is_business_member(business_id))
        with check (app.is_business_member(business_id))
    $f$, t);
  end loop;
end $$;

create policy "members update own business" on businesses
  for update to authenticated
  using (app.is_business_member(id))
  with check (app.is_business_member(id));

-- -------------------------------------------- new user profile bootstrap ---
create or replace function app.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (new.id,
          new.raw_user_meta_data ->> 'full_name',
          new.raw_user_meta_data ->> 'phone')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function app.handle_new_user();

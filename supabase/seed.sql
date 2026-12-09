-- ============================================================================
-- Seed: the first (and for now only) business, its settings and categories.
-- Safe to re-run.
-- ============================================================================

insert into businesses (id, name, slug, phone, email, address, currency)
values ('00000000-0000-4000-8000-000000000001',
        'RentHub Rentals', 'renthub', '+2348000000000',
        'hello@renthub.local', 'Pickup point — set this in Dashboard → Settings', 'NGN')
on conflict (id) do nothing;

insert into business_settings (business_id, advance_percent_default, advance_percent_min,
                               advance_percent_max, reservation_hold_minutes,
                               pickup_address, contact_phone)
values ('00000000-0000-4000-8000-000000000001', 30, 20, 40, 45,
        'Pickup point — set this in Dashboard → Settings', '+2348000000000')
on conflict (business_id) do nothing;

insert into categories (business_id, name, slug, sort_order) values
  ('00000000-0000-4000-8000-000000000001', 'Plates',                       'plates',              1),
  ('00000000-0000-4000-8000-000000000001', 'Eating spoons',                'eating-spoons',       2),
  ('00000000-0000-4000-8000-000000000001', 'Serving spoons',               'serving-spoons',      3),
  ('00000000-0000-4000-8000-000000000001', 'Cooking pots',                 'cooking-pots',        4),
  ('00000000-0000-4000-8000-000000000001', 'Traditional/local pots',       'traditional-pots',    5),
  ('00000000-0000-4000-8000-000000000001', 'Wooden spoons and utensils',   'wooden-utensils',     6),
  ('00000000-0000-4000-8000-000000000001', 'Baskets',                      'baskets',             7),
  ('00000000-0000-4000-8000-000000000001', 'Bowls',                        'bowls',               8),
  ('00000000-0000-4000-8000-000000000001', 'Food flasks',                  'food-flasks',         9),
  ('00000000-0000-4000-8000-000000000001', 'Coolers',                      'coolers',            10)
on conflict (business_id, slug) do nothing;

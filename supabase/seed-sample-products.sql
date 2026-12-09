-- ============================================================================
-- Optional sample catalogue: two products in each of the ten categories, so
-- the storefront has something to show before real stock is entered.
--
-- Safe to re-run. Delete these rows once you have your own listings:
--   delete from products where business_id = '00000000-0000-4000-8000-000000000001';
--
-- Photos are not seeded — upload them per product in Dashboard → Inventory.
-- ============================================================================

insert into products (business_id, category_id, name, slug, description,
                      daily_price_kobo, total_quantity, min_rental_days)
select '00000000-0000-4000-8000-000000000001',
       c.id, v.name, v.slug, v.description, v.price_kobo, v.quantity, 1
from (values
  -- category slug          name                              product slug             description                                                                  kobo/day  units
  ('plates',            'Ceramic dinner plates (10")',    'ceramic-dinner-plates',  'Classic white ceramic dinner plates. Chip-checked after every hire.',          15000,  400),
  ('plates',            'Ceramic side plates (7")',       'ceramic-side-plates',    'Smaller plates for starters, small chops and desserts.',                       10000,  300),

  ('eating-spoons',     'Stainless eating spoons',        'stainless-eating-spoons','Polished stainless table spoons, counted and bagged in fifties.',               5000,  600),
  ('eating-spoons',     'Stainless table forks',          'stainless-table-forks',  'Matching table forks for plated service.',                                      5000,  400),

  ('serving-spoons',    'Large serving spoons',           'large-serving-spoons',   'Deep stainless serving spoons for rice, stew and sides.',                      20000,  120),
  ('serving-spoons',    'Serving tongs',                  'serving-tongs',          'Spring tongs for salads, grills and bread baskets.',                           20000,   80),

  ('cooking-pots',      'Aluminium cooking pot — 50L',    'cooking-pot-50l',        'Heavy-gauge 50 litre pot with lid. Cooks for roughly 100 guests.',            250000,   12),
  ('cooking-pots',      'Aluminium cooking pot — 100L',   'cooking-pot-100l',       'Large 100 litre pot with lid, for jollof and party rice at scale.',          400000,    6),

  ('traditional-pots',  'Clay cooking pot (medium)',      'clay-pot-medium',        'Traditional clay pot for slow-cooked soups and pepper soup service.',        180000,   20),
  ('traditional-pots',  'Cast iron local pot (large)',    'local-iron-pot-large',   'Seasoned cast iron pot for open-fire and traditional cooking.',              300000,    8),

  ('wooden-utensils',   'Wooden serving spoon set',       'wooden-serving-spoon-set','Set of three hardwood serving spoons, food-safe oiled finish.',               30000,   60),
  ('wooden-utensils',   'Wooden mortar and pestle',       'wooden-mortar-pestle',   'Full-size mortar and pestle for pounded yam and fresh pepper.',              120000,   10),

  ('baskets',           'Woven serving basket (large)',   'woven-serving-basket',   'Hand-woven raffia basket for bread, snacks and table display.',               70000,   40),
  ('baskets',           'Bread basket (small)',           'bread-basket-small',     'Lined basket for dinner rolls and small chops.',                              25000,   60),

  ('bowls',             'Ceramic serving bowls (large)',  'ceramic-serving-bowls',  'Wide ceramic bowls for salads, sides and buffet service.',                     35000,  150),
  ('bowls',             'Soup bowls',                     'soup-bowls',             'Deep bowls for pepper soup, egusi and light soups.',                          12000,  250),

  ('food-flasks',       'Insulated food flask — 10L',     'food-flask-10l',         'Keeps rice and stew hot for up to six hours. Sealed carry handles.',          150000,   25),
  ('food-flasks',       'Insulated food flask — 20L',     'food-flask-20l',         'Twenty litre insulated flask for long events and outdoor catering.',          220000,   15),

  ('coolers',           'Drinks cooler — 50L',            'drinks-cooler-50l',      'Fifty litre cooler with drain tap. Holds roughly 70 chilled bottles.',        200000,   18),
  ('coolers',           'Drinks cooler — 120L',           'drinks-cooler-120l',     'Large wheeled cooler for bulk drinks and ice at outdoor events.',            350000,   10)
) as v(category_slug, name, slug, description, price_kobo, quantity)
join categories c
  on c.business_id = '00000000-0000-4000-8000-000000000001'
 and c.slug = v.category_slug
on conflict (business_id, slug) do nothing;

-- Opening stock for each sample product, recorded through the ledger so the
-- inventory history is consistent with how the dashboard writes adjustments.
insert into inventory_adjustments (business_id, product_id, reason, quantity_delta, note)
select p.business_id, p.id, 'stock_added', p.total_quantity, 'Sample catalogue opening stock'
from products p
where p.business_id = '00000000-0000-4000-8000-000000000001'
  and not exists (
    select 1 from inventory_adjustments a where a.product_id = p.id
  );

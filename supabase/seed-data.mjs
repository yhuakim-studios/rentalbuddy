/**
 * Single source of truth for seed data.
 *
 * Two things consume this:
 *   - scripts/seed-sql-gen.mjs  → regenerates the .sql files (pasteable into
 *     the dashboard SQL editor, or applied with npm run db:apply)
 *   - scripts/supabase-seed.mjs → applies the same rows over the REST API,
 *     which needs only the service role key
 *
 * Edit the data here, then run `npm run seed:gen` to refresh the SQL.
 */

export const BUSINESS_ID = '00000000-0000-4000-8000-000000000001';

export const BUSINESS = {
  id: BUSINESS_ID,
  name: 'RentHub Rentals',
  slug: 'renthub',
  phone: '+2348000000000',
  email: 'hello@renthub.local',
  address: 'Pickup point — set this in Dashboard → Settings',
  currency: 'NGN',
};

export const SETTINGS = {
  business_id: BUSINESS_ID,
  advance_percent_default: 30,
  advance_percent_min: 20,
  advance_percent_max: 40,
  reservation_hold_minutes: 45,
  pickup_address: 'Pickup point — set this in Dashboard → Settings',
  contact_phone: '+2348000000000',
};

export const CATEGORIES = [
  { name: 'Plates', slug: 'plates', sort_order: 1 },
  { name: 'Eating spoons', slug: 'eating-spoons', sort_order: 2 },
  { name: 'Serving spoons', slug: 'serving-spoons', sort_order: 3 },
  { name: 'Cooking pots', slug: 'cooking-pots', sort_order: 4 },
  { name: 'Traditional/local pots', slug: 'traditional-pots', sort_order: 5 },
  { name: 'Wooden spoons and utensils', slug: 'wooden-utensils', sort_order: 6 },
  { name: 'Baskets', slug: 'baskets', sort_order: 7 },
  { name: 'Bowls', slug: 'bowls', sort_order: 8 },
  { name: 'Food flasks', slug: 'food-flasks', sort_order: 9 },
  { name: 'Coolers', slug: 'coolers', sort_order: 10 },
];

/** Optional demo catalogue: two products in each category. Prices in kobo. */
export const SAMPLE_PRODUCTS = [
  ['plates', 'Ceramic dinner plates (10")', 'ceramic-dinner-plates',
   'Classic white ceramic dinner plates. Chip-checked after every hire.', 15000, 400],
  ['plates', 'Ceramic side plates (7")', 'ceramic-side-plates',
   'Smaller plates for starters, small chops and desserts.', 10000, 300],

  ['eating-spoons', 'Stainless eating spoons', 'stainless-eating-spoons',
   'Polished stainless table spoons, counted and bagged in fifties.', 5000, 600],
  ['eating-spoons', 'Stainless table forks', 'stainless-table-forks',
   'Matching table forks for plated service.', 5000, 400],

  ['serving-spoons', 'Large serving spoons', 'large-serving-spoons',
   'Deep stainless serving spoons for rice, stew and sides.', 20000, 120],
  ['serving-spoons', 'Serving tongs', 'serving-tongs',
   'Spring tongs for salads, grills and bread baskets.', 20000, 80],

  ['cooking-pots', 'Aluminium cooking pot — 50L', 'cooking-pot-50l',
   'Heavy-gauge 50 litre pot with lid. Cooks for roughly 100 guests.', 250000, 12],
  ['cooking-pots', 'Aluminium cooking pot — 100L', 'cooking-pot-100l',
   'Large 100 litre pot with lid, for jollof and party rice at scale.', 400000, 6],

  ['traditional-pots', 'Clay cooking pot (medium)', 'clay-pot-medium',
   'Traditional clay pot for slow-cooked soups and pepper soup service.', 180000, 20],
  ['traditional-pots', 'Cast iron local pot (large)', 'local-iron-pot-large',
   'Seasoned cast iron pot for open-fire and traditional cooking.', 300000, 8],

  ['wooden-utensils', 'Wooden serving spoon set', 'wooden-serving-spoon-set',
   'Set of three hardwood serving spoons, food-safe oiled finish.', 30000, 60],
  ['wooden-utensils', 'Wooden mortar and pestle', 'wooden-mortar-pestle',
   'Full-size mortar and pestle for pounded yam and fresh pepper.', 120000, 10],

  ['baskets', 'Woven serving basket (large)', 'woven-serving-basket',
   'Hand-woven raffia basket for bread, snacks and table display.', 70000, 40],
  ['baskets', 'Bread basket (small)', 'bread-basket-small',
   'Lined basket for dinner rolls and small chops.', 25000, 60],

  ['bowls', 'Ceramic serving bowls (large)', 'ceramic-serving-bowls',
   'Wide ceramic bowls for salads, sides and buffet service.', 35000, 150],
  ['bowls', 'Soup bowls', 'soup-bowls',
   'Deep bowls for pepper soup, egusi and light soups.', 12000, 250],

  ['food-flasks', 'Insulated food flask — 10L', 'food-flask-10l',
   'Keeps rice and stew hot for up to six hours. Sealed carry handles.', 150000, 25],
  ['food-flasks', 'Insulated food flask — 20L', 'food-flask-20l',
   'Twenty litre insulated flask for long events and outdoor catering.', 220000, 15],

  ['coolers', 'Drinks cooler — 50L', 'drinks-cooler-50l',
   'Fifty litre cooler with drain tap. Holds roughly 70 chilled bottles.', 200000, 18],
  ['coolers', 'Drinks cooler — 120L', 'drinks-cooler-120l',
   'Large wheeled cooler for bulk drinks and ice at outdoor events.', 350000, 10],
].map(([categorySlug, name, slug, description, dailyPriceKobo, quantity]) => ({
  categorySlug,
  name,
  slug,
  description,
  daily_price_kobo: dailyPriceKobo,
  total_quantity: quantity,
  min_rental_days: 1,
}));

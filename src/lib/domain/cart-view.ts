import 'server-only';
import { getProductsByIds, availabilityFor, primaryImage } from './catalogue';
import { getBusinessSettings } from './business';
import { readCart, defaultDates, type Cart } from './cart';
import { buildQuote, type Quote } from './pricing';
import { rentalDays } from '@/lib/dates';
import type { Product } from './types';

export interface CartViewLine {
  product: Product;
  imageUrl: string | null;
  quantity: number;
  available: number;
  lineTotalKobo: number;
  issue: string | null;
}

export interface CartView {
  cart: Cart;
  collectionDate: string;
  returnDate: string;
  rentalDays: number;
  lines: CartViewLine[];
  quote: Quote;
  issues: string[];
  isBookable: boolean;
  advancePercent: number;
}

/**
 * Everything the cart, checkout and quote endpoints need — always recomputed
 * from the database, never from values held in the browser.
 */
export async function buildCartView(): Promise<CartView> {
  const [cart, settings] = await Promise.all([readCart(), getBusinessSettings()]);
  const fallback = defaultDates();
  const collectionDate = cart.collectionDate ?? fallback.collectionDate;
  const returnDate = cart.returnDate ?? fallback.returnDate;
  const days = Math.max(rentalDays(collectionDate, returnDate), 1);

  const products = await getProductsByIds(cart.lines.map((l) => l.productId));
  const byId = new Map(products.map((p) => [p.id, p]));
  const availability = await availabilityFor(
    products.map((p) => p.id),
    collectionDate,
    returnDate,
  );

  const lines: CartViewLine[] = [];
  const issues: string[] = [];

  for (const line of cart.lines) {
    const product = byId.get(line.productId);
    if (!product) {
      issues.push('An item in your cart is no longer listed and was ignored.');
      continue;
    }
    const available = availability[product.id] ?? 0;
    let issue: string | null = null;
    if (!product.is_available || product.is_archived) {
      issue = 'This item is not currently available for hire.';
    } else if (line.quantity > available) {
      issue = `Only ${available} available for these dates.`;
    } else if (days < product.min_rental_days) {
      issue = `Minimum rental for this item is ${product.min_rental_days} day(s).`;
    }
    if (issue) issues.push(`${product.name}: ${issue}`);

    lines.push({
      product,
      imageUrl: primaryImage(product),
      quantity: line.quantity,
      available,
      lineTotalKobo: product.daily_price_kobo * line.quantity * days,
      issue,
    });
  }

  const quote = buildQuote({
    items: lines.map((l) => ({
      productId: l.product.id,
      name: l.product.name,
      dailyPriceKobo: l.product.daily_price_kobo,
      quantity: l.quantity,
    })),
    collectionDate,
    returnDate,
    advancePercent: settings.advance_percent_default,
    advanceMin: settings.advance_percent_min,
    advanceMax: settings.advance_percent_max,
  });

  return {
    cart,
    collectionDate,
    returnDate,
    rentalDays: days,
    lines,
    quote,
    issues,
    isBookable: lines.length > 0 && issues.length === 0,
    advancePercent: quote.advancePercent,
  };
}

import 'server-only';
import { cookies } from 'next/headers';
import { isValidDateString, rentalDays, todayISO, addDays } from '@/lib/dates';

export const CART_COOKIE = 'renthub_cart';
const MAX_LINES = 40;
const MAX_QTY_PER_LINE = 10_000;

export interface CartLine {
  productId: string;
  quantity: number;
}

export interface Cart {
  lines: CartLine[];
  collectionDate: string | null;
  returnDate: string | null;
}

export const EMPTY_CART: Cart = { lines: [], collectionDate: null, returnDate: null };

function sanitise(raw: unknown): Cart {
  if (!raw || typeof raw !== 'object') return EMPTY_CART;
  const value = raw as Partial<Cart>;
  const lines: CartLine[] = [];
  for (const line of Array.isArray(value.lines) ? value.lines : []) {
    if (!line || typeof line !== 'object') continue;
    const { productId, quantity } = line as CartLine;
    if (typeof productId !== 'string' || !/^[0-9a-f-]{36}$/i.test(productId)) continue;
    const qty = Math.floor(Number(quantity));
    if (!Number.isFinite(qty) || qty <= 0 || qty > MAX_QTY_PER_LINE) continue;
    if (lines.some((l) => l.productId === productId)) continue;
    lines.push({ productId, quantity: qty });
    if (lines.length >= MAX_LINES) break;
  }
  const collectionDate = isValidDateString(value.collectionDate) ? value.collectionDate : null;
  const returnDate = isValidDateString(value.returnDate) ? value.returnDate : null;
  const datesValid =
    collectionDate && returnDate && rentalDays(collectionDate, returnDate) >= 1
      ? true
      : false;
  return {
    lines,
    collectionDate: datesValid ? collectionDate : null,
    returnDate: datesValid ? returnDate : null,
  };
}

export async function readCart(): Promise<Cart> {
  const raw = (await cookies()).get(CART_COOKIE)?.value;
  if (!raw) return EMPTY_CART;
  try {
    return sanitise(JSON.parse(raw));
  } catch {
    return EMPTY_CART;
  }
}

export async function writeCart(cart: Cart): Promise<void> {
  const clean = sanitise(cart);
  const store = await cookies();
  if (clean.lines.length === 0 && !clean.collectionDate) {
    store.delete(CART_COOKIE);
    return;
  }
  store.set(CART_COOKIE, JSON.stringify(clean), {
    httpOnly: false,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearCart(): Promise<void> {
  (await cookies()).delete(CART_COOKIE);
}

/** Dates the booking flow falls back to when the customer has not chosen yet. */
export function defaultDates(): { collectionDate: string; returnDate: string } {
  const collectionDate = addDays(todayISO(), 1);
  return { collectionDate, returnDate: addDays(collectionDate, 1) };
}

export function cartItemCount(cart: Cart): number {
  return cart.lines.reduce((sum, l) => sum + l.quantity, 0);
}

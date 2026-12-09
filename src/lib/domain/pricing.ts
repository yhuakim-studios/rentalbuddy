import { rentalDays } from '@/lib/dates';

export interface PricedLine {
  productId: string;
  name: string;
  dailyPriceKobo: number;
  quantity: number;
  lineTotalKobo: number;
}

export interface Quote {
  rentalDays: number;
  lines: PricedLine[];
  subtotalKobo: number;
  advancePercent: number;
  advanceDueKobo: number;
  balanceKobo: number;
}

/**
 * Clamp an advance percentage into the business's configured band.
 * Mirrors the identical clamp inside create_booking() in Postgres — the
 * database remains the authority; this exists so the UI can preview it.
 */
export function clampAdvancePercent(
  percent: number,
  min: number,
  max: number,
): number {
  if (!Number.isFinite(percent)) return min;
  return Math.min(Math.max(percent, min), max);
}

export function advanceDueKobo(subtotalKobo: number, percent: number): number {
  return Math.ceil((subtotalKobo * percent) / 100);
}

export interface QuoteInput {
  items: { productId: string; name: string; dailyPriceKobo: number; quantity: number }[];
  collectionDate: string;
  returnDate: string;
  advancePercent: number;
  advanceMin: number;
  advanceMax: number;
}

export function buildQuote(input: QuoteInput): Quote {
  const days = Math.max(rentalDays(input.collectionDate, input.returnDate), 1);
  const lines = input.items.map((item) => ({
    productId: item.productId,
    name: item.name,
    dailyPriceKobo: item.dailyPriceKobo,
    quantity: item.quantity,
    lineTotalKobo: item.dailyPriceKobo * item.quantity * days,
  }));
  const subtotalKobo = lines.reduce((sum, l) => sum + l.lineTotalKobo, 0);
  const percent = clampAdvancePercent(input.advancePercent, input.advanceMin, input.advanceMax);
  const advance = advanceDueKobo(subtotalKobo, percent);
  return {
    rentalDays: days,
    lines,
    subtotalKobo,
    advancePercent: percent,
    advanceDueKobo: advance,
    balanceKobo: subtotalKobo - advance,
  };
}

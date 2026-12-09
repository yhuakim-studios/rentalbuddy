import { describe, expect, it } from 'vitest';
import { buildQuote, clampAdvancePercent, advanceDueKobo } from '@/lib/domain/pricing';
import { rentalDays, addDays, isValidDateString } from '@/lib/dates';
import { nairaToKobo, formatNaira } from '@/lib/money';
import { describeBookingError } from '@/lib/domain/errors';

describe('rental day counting', () => {
  it('bills one day when collection and return are the same day', () => {
    expect(rentalDays('2026-12-10', '2026-12-10')).toBe(1);
  });

  it('counts both end dates', () => {
    expect(rentalDays('2026-12-10', '2026-12-12')).toBe(3);
  });

  it('crosses month and year boundaries', () => {
    expect(rentalDays('2026-12-30', '2027-01-02')).toBe(4);
  });

  it('adds days without timezone drift', () => {
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01'); // 2026 is not a leap year
  });

  it('rejects malformed and impossible dates', () => {
    expect(isValidDateString('2026-13-01')).toBe(false);
    expect(isValidDateString('2026-02-30')).toBe(false);
    expect(isValidDateString('10/12/2026')).toBe(false);
    expect(isValidDateString('2026-12-10')).toBe(true);
  });
});

describe('advance payment rules', () => {
  it('clamps below the minimum up', () => {
    expect(clampAdvancePercent(5, 20, 40)).toBe(20);
  });

  it('clamps above the maximum down', () => {
    expect(clampAdvancePercent(90, 20, 40)).toBe(40);
  });

  it('leaves a value inside the band alone', () => {
    expect(clampAdvancePercent(30, 20, 40)).toBe(30);
  });

  it('matches the brief: 30% of NGN 20,000 is NGN 6,000', () => {
    const subtotal = nairaToKobo(20_000);
    expect(advanceDueKobo(subtotal, 30)).toBe(nairaToKobo(6_000));
    expect(subtotal - advanceDueKobo(subtotal, 30)).toBe(nairaToKobo(14_000));
  });

  it('rounds the advance up so the business is never short a kobo', () => {
    expect(advanceDueKobo(1_001, 30)).toBe(301);
  });
});

describe('quote building', () => {
  const quote = buildQuote({
    items: [
      { productId: 'a', name: 'Plates', dailyPriceKobo: nairaToKobo(100), quantity: 60 },
      { productId: 'b', name: 'Coolers', dailyPriceKobo: nairaToKobo(2_500), quantity: 2 },
    ],
    collectionDate: '2026-12-10',
    returnDate: '2026-12-12',
    advancePercent: 30,
    advanceMin: 20,
    advanceMax: 40,
  });

  it('prices every line as price x quantity x days', () => {
    expect(quote.rentalDays).toBe(3);
    expect(quote.lines[0].lineTotalKobo).toBe(nairaToKobo(100 * 60 * 3));
    expect(quote.lines[1].lineTotalKobo).toBe(nairaToKobo(2_500 * 2 * 3));
  });

  it('totals the subtotal, advance and balance consistently', () => {
    expect(quote.subtotalKobo).toBe(nairaToKobo(18_000 + 15_000));
    expect(quote.advanceDueKobo + quote.balanceKobo).toBe(quote.subtotalKobo);
  });

  it('never loses money to floating point', () => {
    const cents = buildQuote({
      items: [{ productId: 'a', name: 'x', dailyPriceKobo: 333, quantity: 3 }],
      collectionDate: '2026-12-10',
      returnDate: '2026-12-10',
      advancePercent: 33,
      advanceMin: 0,
      advanceMax: 100,
    });
    expect(Number.isInteger(cents.subtotalKobo)).toBe(true);
    expect(Number.isInteger(cents.advanceDueKobo)).toBe(true);
  });
});

describe('money formatting', () => {
  it('converts naira input to kobo', () => {
    expect(nairaToKobo('20000')).toBe(2_000_000);
    expect(nairaToKobo(-5)).toBe(0);
  });

  it('formats kobo as naira', () => {
    expect(formatNaira(2_000_000)).toContain('20,000');
  });
});

describe('booking error messages', () => {
  it('explains an out-of-stock failure with the real numbers', () => {
    expect(describeBookingError('INSUFFICIENT_STOCK:Plates:40:60')).toBe(
      'Only 40 of "Plates" are available for those dates (you asked for 60).',
    );
  });

  it('explains a past collection date', () => {
    expect(describeBookingError('COLLECTION_DATE_IN_PAST')).toMatch(/cannot be in the past/);
  });

  it('falls back to a safe message for anything unrecognised', () => {
    expect(describeBookingError('some pg internal error')).toMatch(/could not create that booking/i);
  });
});

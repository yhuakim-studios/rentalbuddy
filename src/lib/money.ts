/**
 * All money is handled as integer minor units (kobo). Never floats.
 */
export const MINOR_UNITS_PER_MAJOR = 100;

export function formatNaira(kobo: number): string {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  }).format(Math.round(kobo) / MINOR_UNITS_PER_MAJOR);
}

export function nairaToKobo(naira: number | string): number {
  const n = typeof naira === 'string' ? Number(naira) : naira;
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * MINOR_UNITS_PER_MAJOR);
}

export function koboToNaira(kobo: number): number {
  return Math.round(kobo) / MINOR_UNITS_PER_MAJOR;
}

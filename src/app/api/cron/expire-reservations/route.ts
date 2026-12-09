import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { env } from '@/lib/env';
import { expireStaleReservations } from '@/lib/domain/bookings';

export const dynamic = 'force-dynamic';

function authorised(request: Request): boolean {
  const secret = env.cronSecret;
  if (!secret) return process.env.NODE_ENV !== 'production';
  const header = request.headers.get('authorization') ?? '';
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(header);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Releases inventory held by unpaid reservations past their hold window. */
export async function GET(request: Request) {
  if (!authorised(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const expired = await expireStaleReservations();
  return NextResponse.json({ expired });
}

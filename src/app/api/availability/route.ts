import { NextResponse } from 'next/server';
import { z } from 'zod';
import { availabilityFor } from '@/lib/domain/catalogue';
import { DATE_RE } from '@/lib/dates';

export const dynamic = 'force-dynamic';

const schema = z.object({
  productIds: z.array(z.uuid()).min(1).max(100),
  collectionDate: z.string().regex(DATE_RE),
  returnDate: z.string().regex(DATE_RE),
});

/** Read-only availability lookup. The authority is always Postgres. */
export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
  const { productIds, collectionDate, returnDate } = parsed.data;
  if (returnDate < collectionDate) {
    return NextResponse.json({ error: 'Invalid date range' }, { status: 400 });
  }

  const availability = await availabilityFor(productIds, collectionDate, returnDate);
  return NextResponse.json({ availability });
}

import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { todayISO, addDays } from '@/lib/dates';
import type { Booking, Payment } from './types';

export interface Overview {
  productTypes: number;
  totalUnits: number;
  unitsOutOfService: number;
  activeBookings: number;
  pendingReservations: number;
  upcomingCollections: Booking[];
  upcomingReturns: Booking[];
  overdueReturns: Booking[];
  outstandingKobo: number;
  outstandingCount: number;
  revenueThisMonthKobo: number;
  recentPayments: (Payment & { bookings: { reference: string; customer_name: string } | null })[];
  openMaintenance: number;
}

const ACTIVE_STATUSES = ['confirmed', 'ready_for_collection', 'collected'] as const;

export async function getOverview(businessId: string): Promise<Overview> {
  const db = createAdminClient();
  const today = todayISO();
  const horizon = addDays(today, 7);
  const monthStart = `${today.slice(0, 7)}-01`;

  const [
    products,
    active,
    pending,
    collections,
    returns,
    overdue,
    outstanding,
    monthPayments,
    recent,
    maintenance,
  ] = await Promise.all([
    db.from('products').select('total_quantity, quantity_out_of_service')
      .eq('business_id', businessId).eq('is_archived', false),
    db.from('bookings').select('id', { count: 'exact', head: true })
      .eq('business_id', businessId).in('status', ACTIVE_STATUSES as unknown as string[]),
    db.from('bookings').select('id', { count: 'exact', head: true })
      .eq('business_id', businessId).eq('status', 'pending_payment')
      .gt('reservation_expires_at', new Date().toISOString()),
    db.from('bookings').select('*')
      .eq('business_id', businessId).in('status', ['confirmed', 'ready_for_collection'])
      .gte('collection_date', today).lte('collection_date', horizon)
      .order('collection_date').limit(10),
    db.from('bookings').select('*')
      .eq('business_id', businessId).eq('status', 'collected')
      .gte('return_date', today).lte('return_date', horizon)
      .order('return_date').limit(10),
    db.from('bookings').select('*')
      .eq('business_id', businessId).eq('status', 'collected')
      .lt('return_date', today).order('return_date').limit(10),
    db.from('bookings').select('balance_kobo')
      .eq('business_id', businessId)
      .in('status', [...ACTIVE_STATUSES, 'returned'] as unknown as string[])
      .gt('balance_kobo', 0),
    db.from('payments').select('amount_kobo')
      .eq('business_id', businessId).eq('status', 'success').gte('paid_at', monthStart),
    db.from('payments').select('*, bookings(reference, customer_name)')
      .eq('business_id', businessId).eq('status', 'success')
      .order('paid_at', { ascending: false }).limit(8),
    db.from('maintenance_records').select('id', { count: 'exact', head: true })
      .eq('business_id', businessId).eq('status', 'open'),
  ]);

  const productRows = products.data ?? [];

  return {
    productTypes: productRows.length,
    totalUnits: productRows.reduce((s, p) => s + p.total_quantity, 0),
    unitsOutOfService: productRows.reduce((s, p) => s + p.quantity_out_of_service, 0),
    activeBookings: active.count ?? 0,
    pendingReservations: pending.count ?? 0,
    upcomingCollections: (collections.data ?? []) as Booking[],
    upcomingReturns: (returns.data ?? []) as Booking[],
    overdueReturns: (overdue.data ?? []) as Booking[],
    outstandingKobo: (outstanding.data ?? []).reduce((s, b) => s + Number(b.balance_kobo), 0),
    outstandingCount: (outstanding.data ?? []).length,
    revenueThisMonthKobo: (monthPayments.data ?? []).reduce((s, p) => s + Number(p.amount_kobo), 0),
    recentPayments: (recent.data ?? []) as Overview['recentPayments'],
    openMaintenance: maintenance.count ?? 0,
  };
}

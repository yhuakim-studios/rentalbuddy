'use server';

import { revalidatePath } from 'next/cache';
import { requireMember } from '@/lib/domain/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { nairaToKobo } from '@/lib/money';
import type { BookingItem } from '@/lib/domain/types';
import type { FormState } from '@/lib/form-state';

interface InspectionLine {
  item: BookingItem;
  id: string;
  out: number;
  returned: number;
  missing: number;
  damaged: number;
  chargeKobo: number;
  note: string;
}


/**
 * Return inspection. For each line the owner records what came back, what is
 * missing and what is damaged. Missing and damaged units are taken out of
 * rentable stock through the adjustment ledger, charges are added to the
 * booking, and a damage report is filed — all linked to the original booking.
 */
export async function recordReturn(_prev: FormState, formData: FormData): Promise<FormState> {
  const member = await requireMember();
  const bookingId = String(formData.get('bookingId') ?? '');
  const db = createAdminClient();

  const { data: booking } = await db
    .from('bookings')
    .select('*, booking_items(*)')
    .eq('id', bookingId)
    .eq('business_id', member.businessId)
    .maybeSingle();

  if (!booking) return { error: 'Booking not found.', success: null };
  if (!['collected', 'returned'].includes(booking.status)) {
    return { error: 'Only collected equipment can be returned.', success: null };
  }

  const items = (booking.booking_items ?? []) as BookingItem[];
  const lines: InspectionLine[] = items.map((item) => {
    const id = item.id;
    const out = item.quantity_collected || item.quantity;
    const num = (key: string) => {
      const value = Math.trunc(Number(formData.get(`${key}_${id}`) ?? 0));
      return Number.isFinite(value) && value > 0 ? value : 0;
    };
    return {
      item,
      id,
      out,
      returned: num('returned'),
      missing: num('missing'),
      damaged: num('damaged'),
      chargeKobo: nairaToKobo(Number(formData.get(`charge_${id}`) ?? 0)),
      note: String(formData.get(`note_${id}`) ?? '').slice(0, 300),
    };
  });

  for (const line of lines) {
    if (line.returned + line.missing > line.out) {
      return {
        error: `${line.item.product_name}: returned plus missing (${line.returned + line.missing}) exceeds the ${line.out} handed over.`,
        success: null,
      };
    }
    if (line.damaged > line.returned) {
      return {
        error: `${line.item.product_name}: damaged units cannot exceed the units returned.`,
        success: null,
      };
    }
  }

  const totalCharges = lines.reduce((sum, l) => sum + l.chargeKobo, 0);

  const { data: inspection, error: returnError } = await db
    .from('returns')
    .insert({
      business_id: member.businessId,
      booking_id: bookingId,
      inspected_by: member.userId,
      additional_charges_kobo: totalCharges,
      notes: String(formData.get('notes') ?? '').slice(0, 1000) || null,
    })
    .select()
    .single();
  if (returnError) return { error: returnError.message, success: null };

  for (const line of lines) {
    const { data: returnItem } = await db
      .from('return_items')
      .insert({
        business_id: member.businessId,
        return_id: inspection.id,
        booking_item_id: line.id,
        product_id: line.item.product_id,
        quantity_returned: line.returned,
        quantity_missing: line.missing,
        quantity_damaged: line.damaged,
        charge_kobo: line.chargeKobo,
        notes: line.note || null,
      })
      .select()
      .single();

    await db
      .from('booking_items')
      .update({
        quantity_returned: line.returned,
        quantity_missing: line.missing,
        quantity_damaged: line.damaged,
      })
      .eq('id', line.id);

    const productId = line.item.product_id;
    const { data: product } = await db
      .from('products')
      .select('total_quantity, quantity_out_of_service')
      .eq('id', productId)
      .single();
    if (!product) continue;

    // Missing units leave the inventory entirely; damaged units stay owned but
    // become unrentable until maintenance clears them.
    if (line.missing > 0) {
      await db
        .from('products')
        .update({ total_quantity: Math.max(product.total_quantity - line.missing, 0) })
        .eq('id', productId);
      await db.from('inventory_adjustments').insert({
        business_id: member.businessId,
        product_id: productId,
        reason: 'missing',
        quantity_delta: -line.missing,
        booking_id: bookingId,
        note: `Missing after booking ${booking.reference}`,
        created_by: member.userId,
      });
    }

    if (line.damaged > 0) {
      const { data: fresh } = await db
        .from('products')
        .select('total_quantity, quantity_out_of_service')
        .eq('id', productId)
        .single();
      const nextOut = Math.min(
        (fresh?.quantity_out_of_service ?? 0) + line.damaged,
        fresh?.total_quantity ?? 0,
      );
      await db.from('products').update({ quantity_out_of_service: nextOut }).eq('id', productId);
      await db.from('inventory_adjustments').insert({
        business_id: member.businessId,
        product_id: productId,
        reason: 'damage',
        out_of_service_delta: line.damaged,
        booking_id: bookingId,
        note: `Damaged during booking ${booking.reference}`,
        created_by: member.userId,
      });
      await db.from('damage_reports').insert({
        business_id: member.businessId,
        booking_id: bookingId,
        return_item_id: returnItem?.id ?? null,
        product_id: productId,
        quantity: line.damaged,
        description: line.note || `Damaged during booking ${booking.reference}`,
        charge_kobo: line.chargeKobo,
        created_by: member.userId,
      });
      await db.from('maintenance_records').insert({
        business_id: member.businessId,
        product_id: productId,
        quantity: line.damaged,
        status: 'open',
        reason: `Damage from booking ${booking.reference}`,
        created_by: member.userId,
      });
    }
  }

  await db
    .from('bookings')
    .update({
      status: 'returned',
      returned_at: new Date().toISOString(),
      additional_charges_kobo: booking.additional_charges_kobo + totalCharges,
    })
    .eq('id', bookingId);

  revalidatePath('/dashboard');
  revalidatePath('/dashboard/returns');
  revalidatePath('/dashboard/inventory');
  revalidatePath(`/dashboard/bookings/${bookingId}`);
  return { error: null, success: 'Return inspection saved.' };
}

/** Puts units back into service once repaired. */
export async function resolveMaintenance(formData: FormData) {
  const member = await requireMember();
  const recordId = String(formData.get('recordId') ?? '');
  const db = createAdminClient();

  const { data: record } = await db
    .from('maintenance_records')
    .select('*')
    .eq('id', recordId)
    .eq('business_id', member.businessId)
    .eq('status', 'open')
    .maybeSingle();
  if (!record) return;

  const { data: product } = await db
    .from('products')
    .select('quantity_out_of_service')
    .eq('id', record.product_id)
    .single();

  await db
    .from('products')
    .update({
      quantity_out_of_service: Math.max(
        (product?.quantity_out_of_service ?? 0) - record.quantity,
        0,
      ),
    })
    .eq('id', record.product_id);

  await db
    .from('maintenance_records')
    .update({ status: 'resolved', resolved_at: new Date().toISOString() })
    .eq('id', recordId);

  await db.from('inventory_adjustments').insert({
    business_id: member.businessId,
    product_id: record.product_id,
    reason: 'maintenance_end',
    out_of_service_delta: -record.quantity,
    note: 'Returned to service',
    created_by: member.userId,
  });

  revalidatePath('/dashboard/returns');
  revalidatePath('/dashboard/inventory');
}

/** Takes units out of service for repair or cleaning. */
export async function startMaintenance(_prev: FormState, formData: FormData): Promise<FormState> {
  const member = await requireMember();
  const productId = String(formData.get('productId') ?? '');
  const quantity = Math.trunc(Number(formData.get('quantity') ?? 0));
  const reason = String(formData.get('reason') ?? '').slice(0, 300);

  if (!(quantity > 0)) return { error: 'Enter a quantity.', success: null };

  const db = createAdminClient();
  const { data: product } = await db
    .from('products')
    .select('total_quantity, quantity_out_of_service')
    .eq('id', productId)
    .eq('business_id', member.businessId)
    .maybeSingle();
  if (!product) return { error: 'Product not found.', success: null };

  const nextOut = product.quantity_out_of_service + quantity;
  if (nextOut > product.total_quantity) {
    return { error: 'That is more units than you own.', success: null };
  }

  await db.from('products').update({ quantity_out_of_service: nextOut }).eq('id', productId);
  await db.from('maintenance_records').insert({
    business_id: member.businessId,
    product_id: productId,
    quantity,
    reason: reason || null,
    created_by: member.userId,
  });
  await db.from('inventory_adjustments').insert({
    business_id: member.businessId,
    product_id: productId,
    reason: 'maintenance_start',
    out_of_service_delta: quantity,
    note: reason || null,
    created_by: member.userId,
  });

  revalidatePath('/dashboard/returns');
  revalidatePath('/dashboard/inventory');
  revalidatePath(`/dashboard/inventory/${productId}`);
  return { error: null, success: `${quantity} unit(s) marked for maintenance.` };
}

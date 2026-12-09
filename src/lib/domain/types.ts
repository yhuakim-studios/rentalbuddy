export type BookingStatus =
  | 'pending_payment'
  | 'confirmed'
  | 'ready_for_collection'
  | 'collected'
  | 'returned'
  | 'completed'
  | 'cancelled'
  | 'expired';

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  pending_payment: 'Pending payment',
  confirmed: 'Confirmed',
  ready_for_collection: 'Ready for collection',
  collected: 'Collected',
  returned: 'Returned',
  completed: 'Completed',
  cancelled: 'Cancelled',
  expired: 'Expired',
};

/** Allowed manual transitions from the dashboard. */
export const BOOKING_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  pending_payment: ['confirmed', 'cancelled'],
  confirmed: ['ready_for_collection', 'cancelled'],
  ready_for_collection: ['collected', 'cancelled'],
  collected: ['returned'],
  returned: ['completed'],
  completed: [],
  cancelled: [],
  expired: [],
};

export interface Business {
  id: string;
  name: string;
  slug: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  currency: string;
  is_active: boolean;
}

export interface BusinessSettings {
  business_id: string;
  advance_percent_default: number;
  advance_percent_min: number;
  advance_percent_max: number;
  reservation_hold_minutes: number;
  min_rental_days: number;
  pickup_address: string | null;
  contact_phone: string | null;
  terms: string | null;
  payment_provider: string;
  paystack_public_key: string | null;
  paystack_subaccount: string | null;
}

export interface Category {
  id: string;
  business_id: string;
  name: string;
  slug: string;
  description: string | null;
  sort_order: number;
  is_archived: boolean;
}

export interface Product {
  id: string;
  business_id: string;
  category_id: string | null;
  name: string;
  slug: string;
  description: string | null;
  daily_price_kobo: number;
  total_quantity: number;
  quantity_out_of_service: number;
  min_rental_days: number;
  is_available: boolean;
  is_archived: boolean;
  product_images?: ProductImage[];
  categories?: Pick<Category, 'id' | 'name' | 'slug'> | null;
}

export interface ProductImage {
  id: string;
  product_id: string;
  storage_path: string;
  alt_text: string | null;
  sort_order: number;
  is_primary: boolean;
}

export interface BookingItem {
  id: string;
  booking_id: string;
  product_id: string;
  product_name: string;
  daily_price_kobo: number;
  quantity: number;
  rental_days: number;
  line_total_kobo: number;
  quantity_collected: number;
  quantity_returned: number;
  quantity_missing: number;
  quantity_damaged: number;
}

export interface Booking {
  id: string;
  business_id: string;
  reference: string;
  access_token: string;
  customer_id: string | null;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  customer_note: string | null;
  collection_date: string;
  return_date: string;
  rental_days: number;
  status: BookingStatus;
  items_subtotal_kobo: number;
  additional_charges_kobo: number;
  discount_kobo: number;
  total_kobo: number;
  advance_percent: number;
  advance_due_kobo: number;
  amount_paid_kobo: number;
  amount_refunded_kobo: number;
  balance_kobo: number;
  reservation_expires_at: string | null;
  confirmed_at: string | null;
  collected_at: string | null;
  returned_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  booking_items?: BookingItem[];
}

export interface Payment {
  id: string;
  booking_id: string;
  kind: 'advance' | 'balance' | 'additional';
  method: 'paystack' | 'cash' | 'bank_transfer' | 'other';
  status: 'pending' | 'success' | 'failed' | 'abandoned';
  amount_kobo: number;
  provider_reference: string | null;
  authorization_url: string | null;
  note: string | null;
  paid_at: string | null;
  created_at: string;
}

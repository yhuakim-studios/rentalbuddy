import { BOOKING_STATUS_LABELS, type BookingStatus } from '@/lib/domain/types';

const TONE: Record<BookingStatus, string> = {
  pending_payment: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
  confirmed: 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200',
  ready_for_collection: 'bg-sky-50 text-sky-800 ring-1 ring-sky-200',
  collected: 'bg-indigo-50 text-indigo-800 ring-1 ring-indigo-200',
  returned: 'bg-violet-50 text-violet-800 ring-1 ring-violet-200',
  completed: 'bg-slate-100 text-slate-700 ring-1 ring-slate-200',
  cancelled: 'bg-red-50 text-red-700 ring-1 ring-red-200',
  expired: 'bg-stone-100 text-stone-600 ring-1 ring-stone-200',
};

export function StatusBadge({ status }: { status: BookingStatus }) {
  return <span className={`badge ${TONE[status]}`}>{BOOKING_STATUS_LABELS[status]}</span>;
}

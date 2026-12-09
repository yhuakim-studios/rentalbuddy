import Link from 'next/link';
import { getActiveBusiness, getBusinessSettings } from '@/lib/domain/business';

export async function SiteFooter() {
  const [business, settings] = await Promise.all([getActiveBusiness(), getBusinessSettings()]);

  return (
    <footer className="mt-16 border-t border-[var(--color-line)] bg-white">
      <div className="container-page grid gap-8 py-10 text-sm sm:grid-cols-3">
        <div>
          <p className="font-semibold">{business.name}</p>
          <p className="mt-2 text-[var(--color-muted)]">
            Catering and household equipment for hire. Collection and return at our pickup point.
          </p>
        </div>
        <div>
          <p className="font-semibold">Pickup point</p>
          <p className="mt-2 text-[var(--color-muted)]">
            {settings.pickup_address ?? business.address ?? 'Contact us for directions.'}
          </p>
          {settings.contact_phone && (
            <p className="mt-1 text-[var(--color-muted)]">{settings.contact_phone}</p>
          )}
        </div>
        <div>
          <p className="font-semibold">Quick links</p>
          <ul className="mt-2 space-y-1 text-[var(--color-muted)]">
            <li><Link className="hover:underline" href="/products">Browse equipment</Link></li>
            <li><Link className="hover:underline" href="/track">Track a booking</Link></li>
            <li><Link className="hover:underline" href="/login">Owner sign in</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-[var(--color-line)] py-4 text-center text-xs text-[var(--color-muted)]">
        © {new Date().getFullYear()} {business.name}. Prices shown are per day.
      </div>
    </footer>
  );
}

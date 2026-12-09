import { requireMember } from '@/lib/domain/auth';
import { getActiveBusiness, getBusinessSettings } from '@/lib/domain/business';
import { updateSettings } from '@/app/dashboard/actions/settings';
import { ActionForm, SubmitButton } from '@/components/action-form';
import { env } from '@/lib/env';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Settings' };

export default async function SettingsPage() {
  const member = await requireMember();
  const [business, settings] = await Promise.all([getActiveBusiness(), getBusinessSettings()]);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Business settings</h1>
        <p className="hint mt-1">
          Signed in as {member.email} ({member.role}).
        </p>
      </div>

      <div className="card p-5">
        <ActionForm action={updateSettings} className="space-y-5">
          <fieldset className="space-y-4">
            <legend className="font-semibold">Business</legend>
            <div>
              <label className="label" htmlFor="businessName">Business name</label>
              <input id="businessName" name="businessName" className="field" defaultValue={business.name} required />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="phone">Contact phone</label>
                <input id="phone" name="phone" className="field" defaultValue={settings.contact_phone ?? business.phone ?? ''} />
              </div>
              <div>
                <label className="label" htmlFor="email">Contact email</label>
                <input id="email" name="email" type="email" className="field" defaultValue={business.email ?? ''} />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="pickupAddress">Pickup address</label>
              <textarea
                id="pickupAddress"
                name="pickupAddress"
                className="field"
                rows={2}
                defaultValue={settings.pickup_address ?? business.address ?? ''}
              />
            </div>
            <div>
              <label className="label" htmlFor="terms">Rental terms shown at checkout</label>
              <textarea id="terms" name="terms" className="field" rows={3} defaultValue={settings.terms ?? ''} />
            </div>
          </fieldset>

          <fieldset className="space-y-4 border-t border-[var(--color-line)] pt-5">
            <legend className="font-semibold">Advance payment</legend>
            <p className="hint">
              The advance is part of the rental price, not a refundable deposit. A booking is only
              confirmed once the advance is verified.
            </p>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="label" htmlFor="advanceMin">Minimum %</label>
                <input id="advanceMin" name="advanceMin" type="number" min={0} max={100} className="field"
                       defaultValue={settings.advance_percent_min} />
              </div>
              <div>
                <label className="label" htmlFor="advanceDefault">Default %</label>
                <input id="advanceDefault" name="advanceDefault" type="number" min={0} max={100} className="field"
                       defaultValue={settings.advance_percent_default} />
              </div>
              <div>
                <label className="label" htmlFor="advanceMax">Maximum %</label>
                <input id="advanceMax" name="advanceMax" type="number" min={0} max={100} className="field"
                       defaultValue={settings.advance_percent_max} />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="holdMinutes">Reservation hold (minutes)</label>
                <input id="holdMinutes" name="holdMinutes" type="number" min={5} max={1440} className="field"
                       defaultValue={settings.reservation_hold_minutes} />
                <p className="hint mt-1">Unpaid reservations release their stock after this.</p>
              </div>
              <div>
                <label className="label" htmlFor="minRentalDays">Minimum rental days</label>
                <input id="minRentalDays" name="minRentalDays" type="number" min={1} max={365} className="field"
                       defaultValue={settings.min_rental_days} />
              </div>
            </div>
          </fieldset>

          <fieldset className="space-y-4 border-t border-[var(--color-line)] pt-5">
            <legend className="font-semibold">Payments</legend>
            <p className="hint">
              Active provider: <strong>{env.paymentProvider}</strong>. The Paystack secret key lives
              only in the server environment and is never stored here.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="paystackPublicKey">Paystack public key</label>
                <input id="paystackPublicKey" name="paystackPublicKey" className="field"
                       defaultValue={settings.paystack_public_key ?? ''} placeholder="pk_live_…" />
              </div>
              <div>
                <label className="label" htmlFor="paystackSubaccount">Paystack subaccount code</label>
                <input id="paystackSubaccount" name="paystackSubaccount" className="field"
                       defaultValue={settings.paystack_subaccount ?? ''} placeholder="ACCT_…" />
                <p className="hint mt-1">Used when settling to a per-business account.</p>
              </div>
            </div>
          </fieldset>

          <SubmitButton>Save settings</SubmitButton>
        </ActionForm>
      </div>
    </div>
  );
}

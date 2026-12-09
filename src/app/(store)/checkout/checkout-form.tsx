'use client';

import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import { placeBooking } from '@/app/actions/checkout';
import { INITIAL_CHECKOUT_STATE } from '@/lib/form-state';

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button className="btn-primary w-full" type="submit" disabled={pending}>
      {pending ? 'Creating your reservation…' : label}
    </button>
  );
}

export function CheckoutForm({ advanceLabel }: { advanceLabel: string }) {
  const [state, formAction] = useActionState(placeBooking, INITIAL_CHECKOUT_STATE);

  return (
    <form action={formAction} className="space-y-4">
      {state.error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
        >
          {state.error}
        </div>
      )}

      <div>
        <label className="label" htmlFor="customerName">
          Full name
        </label>
        <input id="customerName" name="customerName" className="field" required autoComplete="name" />
        {state.fieldErrors.customerName && (
          <p className="mt-1 text-sm text-red-700">{state.fieldErrors.customerName}</p>
        )}
      </div>

      <div>
        <label className="label" htmlFor="customerPhone">
          Phone number
        </label>
        <input
          id="customerPhone"
          name="customerPhone"
          className="field"
          inputMode="tel"
          autoComplete="tel"
          placeholder="08012345678"
          required
        />
        <p className="hint mt-1">We use this to reach you about collection and return.</p>
        {state.fieldErrors.customerPhone && (
          <p className="mt-1 text-sm text-red-700">{state.fieldErrors.customerPhone}</p>
        )}
      </div>

      <div>
        <label className="label" htmlFor="customerEmail">
          Email <span className="font-normal text-[var(--color-muted)]">(for your receipt)</span>
        </label>
        <input
          id="customerEmail"
          name="customerEmail"
          type="email"
          className="field"
          autoComplete="email"
        />
        {state.fieldErrors.customerEmail && (
          <p className="mt-1 text-sm text-red-700">{state.fieldErrors.customerEmail}</p>
        )}
      </div>

      <div>
        <label className="label" htmlFor="customerNote">
          Notes for the owner <span className="font-normal text-[var(--color-muted)]">(optional)</span>
        </label>
        <textarea id="customerNote" name="customerNote" className="field" rows={3} />
      </div>

      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="acceptTerms" className="mt-1" />
        <span>
          I agree to collect and return the equipment at the agreed location and dates, and to pay
          for missing or damaged items.
        </span>
      </label>
      {state.fieldErrors.acceptTerms && (
        <p className="text-sm text-red-700">{state.fieldErrors.acceptTerms}</p>
      )}

      <SubmitButton label={`Reserve & pay ${advanceLabel}`} />
    </form>
  );
}

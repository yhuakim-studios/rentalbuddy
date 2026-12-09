'use client';

import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import { trackBooking } from '@/app/actions/booking';
import { INITIAL_TRACK_STATE } from '@/lib/form-state';

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button className="btn-primary w-full" type="submit" disabled={pending}>
      {pending ? 'Looking up…' : 'Find my booking'}
    </button>
  );
}

export function TrackForm() {
  const [state, action] = useActionState(trackBooking, INITIAL_TRACK_STATE);
  return (
    <form action={action} className="space-y-4">
      {state.error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          {state.error}
        </p>
      )}
      <div>
        <label className="label" htmlFor="reference">
          Booking reference
        </label>
        <input id="reference" name="reference" className="field" placeholder="RH-260101-A1B2C3" required />
      </div>
      <div>
        <label className="label" htmlFor="phone">
          Phone number used
        </label>
        <input id="phone" name="phone" className="field" inputMode="tel" required />
      </div>
      <Submit />
    </form>
  );
}

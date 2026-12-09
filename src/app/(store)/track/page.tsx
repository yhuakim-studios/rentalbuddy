import { TrackForm } from './track-form';

export const metadata = { title: 'Track a booking' };

export default function TrackPage() {
  return (
    <div className="container-page py-12">
      <div className="card mx-auto max-w-md p-6">
        <h1 className="text-2xl font-bold">Track your booking</h1>
        <p className="mt-2 text-sm text-[var(--color-muted)]">
          Enter the reference from your confirmation and the phone number you booked with.
        </p>
        <div className="mt-6">
          <TrackForm />
        </div>
      </div>
    </div>
  );
}

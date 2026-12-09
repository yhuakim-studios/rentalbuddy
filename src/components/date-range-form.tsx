import { setRentalDates } from '@/app/actions/cart';
import { addDays, todayISO } from '@/lib/dates';

interface Props {
  collectionDate: string;
  returnDate: string;
  redirectTo?: string;
  compact?: boolean;
}

/** Progressive-enhancement date picker: a plain form, works without JS. */
export function DateRangeForm({ collectionDate, returnDate, redirectTo, compact }: Props) {
  const min = todayISO();
  return (
    <form
      action={setRentalDates}
      className={compact ? 'flex flex-wrap items-end gap-3' : 'grid gap-4 sm:grid-cols-[1fr_1fr_auto]'}
    >
      <input type="hidden" name="redirectTo" value={redirectTo ?? ''} />
      <div className={compact ? 'min-w-[9.5rem] flex-1' : ''}>
        <label className="label" htmlFor="collectionDate">
          Collection date
        </label>
        <input
          id="collectionDate"
          className="field"
          type="date"
          name="collectionDate"
          min={min}
          defaultValue={collectionDate}
          required
        />
      </div>
      <div className={compact ? 'min-w-[9.5rem] flex-1' : ''}>
        <label className="label" htmlFor="returnDate">
          Return date
        </label>
        <input
          id="returnDate"
          className="field"
          type="date"
          name="returnDate"
          min={addDays(min, 0)}
          defaultValue={returnDate}
          required
        />
      </div>
      <button className="btn-primary h-[42px]" type="submit">
        Check availability
      </button>
    </form>
  );
}

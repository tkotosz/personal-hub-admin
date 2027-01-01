import { counted } from '@tkotosz/adventure-kit/words';
import { useState } from 'react';
import type { TripYear } from '../api.ts';
import { christmasText, daysOffIn, leftText, roughKilometers } from './year.ts';

/** The year in one sentence: its trips, how far, the days off and what is left of them. How many there are is asked for here, once a year. */
export function YearSum({ year, today, busy, onAllowance }: { year: TripYear; today: string; busy: boolean; onAllowance: (days: number) => Promise<boolean> }) {
  const [isAsking, setIsAsking] = useState(false);
  const { trips, daysOffAllowance: allowance } = year;
  const off = daysOffIn(year);
  const far = roughKilometers(trips);
  // nobody asks any more how many there were
  const isPast = `${year.year}-12-31` < today;
  const christmas = christmasText(year.year, off);
  return (
    <div className="year-sum">
      <p>
        {trips.length === 0 ? (
          'No trips yet, '
        ) : (
          <>
            <b>{counted(trips.length, 'trip', 'trips')}</b>,{' '}
            {far !== null && (
              <>
                about <b>{far}</b>,{' '}
              </>
            )}
          </>
        )}
        {allowance === null ? (
          <><b>{counted(off.length, 'day', 'days')}</b> off</>
        ) : (
          <>
            <b>
              {off.length} of{' '}
              <button aria-label={`${counted(allowance, 'day', 'days')} off in ${year.year}, change it`} onClick={() => setIsAsking(!isAsking)}>
                {allowance}
              </button>
            </b>{' '}
            days off
          </>
        )}
        .
      </p>
      {allowance !== null && !isPast && (
        <small>
          {leftText(allowance, off.length)} {christmas}
        </small>
      )}
      {((allowance === null && !isPast) || isAsking) && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void onAllowance(Number(new FormData(e.currentTarget).get('days'))).then((isKept) => isKept && setIsAsking(false));
          }}
        >
          <label>
            How many days off do you have in {year.year}? <input name="days" type="number" inputMode="numeric" min={0} max={366} required defaultValue={allowance ?? undefined} />
          </label>
          <button className="btn small" disabled={busy}>
            Save
          </button>
        </form>
      )}
    </div>
  );
}

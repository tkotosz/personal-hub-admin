import { useState } from 'react';
import { Removal } from '../../trips/Removal.tsx';
import { TripForm, type TripWords } from '../../trips/TripForm.tsx';
import type { TripPlan, TripPlanChanges } from '../api.ts';

export type PlanWords = Omit<TripWords, 'text'> & Required<Pick<TripPlanChanges, 'summary' | 'areDatesSettled' | 'isOnSite'>>;
type Props = { plan: TripPlan; busy: boolean; onSave: (words: PlanWords) => void; onRemove: () => void };

/** What the owner changes of a plan by hand: its name, its dates and its sentence, and two switches. The rest is done by talking to Claude. */
export function PlanForm({ plan: { trip, head, timeZone }, busy, onSave, onRemove }: Props) {
  const [areDatesSettled, setAreDatesSettled] = useState(head.areDatesSettled);
  const [isOnSite, setIsOnSite] = useState(head.isOnSite);
  return (
    <>
      <p className="muted">Days, times and everything else: tell Claude.</p>
      <TripForm
        first={{ name: trip.name, from: trip.from, to: trip.to, timeZone, text: head.summary ?? '' }}
        hasText
        textLabel="In one sentence"
        busy={busy}
        action="Save"
        onSave={({ text, ...words }) => onSave({ ...words, name: words.name.trim(), summary: text.trim() || null, areDatesSettled, isOnSite })}
        more={
          <fieldset className="trip-parts">
            <label>
              <input type="checkbox" checked={areDatesSettled} onChange={(e) => setAreDatesSettled(e.target.checked)} /> The dates are settled
            </label>
            <label>
              <input type="checkbox" checked={isOnSite} onChange={(e) => setIsOnSite(e.target.checked)} /> On my site until it begins: its name, sentence, month and length, and nothing else
            </label>
          </fieldset>
        }
      >
        <Removal what="trip" busy={busy} onRemove={onRemove} />
      </TripForm>
    </>
  );
}

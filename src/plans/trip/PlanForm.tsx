import { useState } from 'react';
import { Removal } from '../../trips/Removal.tsx';
import { TripForm, type TripWords } from '../../trips/TripForm.tsx';
import type { TripPlan, TripPlanChanges } from '../api.ts';

/** `text`: about the trip, null when it has none. */
export type PlanWords = Omit<TripWords, 'text'> & { text: string | null } & Required<Pick<TripPlanChanges, 'summary' | 'areDatesSettled' | 'isOnSite'>>;
type Props = { plan: TripPlan; text: string | null; busy: boolean; onSave: (words: PlanWords) => void; onRemove: () => void };

/** What the owner changes of a plan by hand: its name, its dates, its sentence and the text it has, and two switches. The rest is done by talking to Claude. */
export function PlanForm({ plan: { trip, head, timeZone }, text, busy, onSave, onRemove }: Props) {
  const [areDatesSettled, setAreDatesSettled] = useState(head.areDatesSettled);
  const [isOnSite, setIsOnSite] = useState(head.isOnSite);
  /** Null until it is changed: the trip may come after its plan. */
  const [written, setWritten] = useState<string | null>(null);
  return (
    <>
      <p className="muted">Days, times and everything else: tell Claude.</p>
      <TripForm
        first={{ name: trip.name, from: trip.from, to: trip.to, timeZone, text: head.summary ?? '' }}
        hasText
        textLabel="In one sentence"
        textLength={200}
        busy={busy}
        action="Save"
        onSave={({ text: sentence, ...words }) => onSave({ ...words, name: words.name.trim(), text: text && (written ?? text).trim(), summary: sentence.trim() || null, areDatesSettled, isOnSite })}
        more={
          <>
            {text !== null && (
              <label>
                About the trip
                <textarea rows={5} maxLength={5000} value={written ?? text} onChange={(e) => setWritten(e.target.value)} />
              </label>
            )}
            <fieldset className="trip-parts">
              <label>
                <input type="checkbox" checked={areDatesSettled} onChange={(e) => setAreDatesSettled(e.target.checked)} /> The dates are settled
              </label>
              <label>
                <input type="checkbox" checked={isOnSite} onChange={(e) => setIsOnSite(e.target.checked)} /> On my site until it begins: its name, sentence, month and length, and nothing else
              </label>
            </fieldset>
          </>
        }
      >
        <Removal what="trip" busy={busy} onRemove={onRemove} />
      </TripForm>
    </>
  );
}

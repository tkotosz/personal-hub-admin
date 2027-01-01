import { today } from '@tkotosz/adventure-kit/words';
import { useState } from 'react';
import { createTrip } from '../../trips/api.ts';
import { ownTimeZone, TripForm, type TripWords } from '../../trips/TripForm.tsx';
import { ErrorNote, Sheet } from '../../ui/parts.tsx';
import { useApi } from '../../useApi.ts';

type Props = {
  token: string;
  /** What the trip is made of: its note, links and line stay with it. Null for a trip from nothing. */
  idea: { id: string; name: string } | null;
  onClose: () => void;
  navigate: (to: string) => void;
  onSessionExpired: () => void;
};

/** Makes a trip from a name and two dates, and opens it. The dates of a dream are only a possibility until the owner says otherwise. */
export function NewTripSheet({ token, idea, onClose, navigate, onSessionExpired }: Props) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [areDatesSettled, setAreDatesSettled] = useState(idea === null);
  const make = async ({ name, from, to, timeZone }: TripWords) => {
    const answer = await run(() => createTrip(token, { name, from, to, timeZone, ideaIds: idea === null ? [] : [idea.id], areDatesSettled }));
    if (succeeded(answer) && answer?.trip) navigate(`/trips/${answer.trip.id}`);
  };
  return (
    <Sheet title={idea === null ? 'New trip' : `Plan ${idea.name}`} onClose={onClose}>
      {idea !== null && <p className="muted">The note, the links and the line of the idea stay with the trip.</p>}
      <TripForm
        first={{ name: idea?.name ?? '', from: today(), to: today(), timeZone: ownTimeZone(), text: '' }}
        hasText={false}
        busy={busy}
        action="Make the trip"
        onSave={(words) => void make(words)}
        more={
          <label className="check">
            <input type="checkbox" checked={areDatesSettled} onChange={(e) => setAreDatesSettled(e.target.checked)} />
            The dates are settled
          </label>
        }
      />
      <ErrorNote message={error} />
    </Sheet>
  );
}

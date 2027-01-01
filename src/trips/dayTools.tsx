import type { TripTools } from '@tkotosz/adventure-kit/trip';
import { Link } from '../ui/Link.tsx';
import type { Trip, TripActivity, TripDay } from './api.ts';
import { photosText } from './words.ts';

type What = {
  /** The day whose photos are being saved, as its date. */
  saving: string | null;
  onEdit: (day: TripDay) => void;
  onPick: (day: TripDay) => void;
  navigate: (to: string) => void;
  /** What was planned for the day, and where that stands; null when nothing was. */
  planned: (day: TripDay) => { text: string; to: string } | null;
};

/** What only the owner has in a day of the trip: what can be changed, and the way to its activities. */
export function dayTools({ saving, onEdit, onPick, navigate, planned }: What): Pick<TripTools<Trip>, 'noNote' | 'activity' | 'underDay'> {
  const link = ({ id }: TripActivity, text: string) => (
    <Link className="" to={`/activities?activity=${encodeURIComponent(id)}`} navigate={navigate}>
      {text}
    </Link>
  );
  return {
    noNote: (day) => (
      <button type="button" className="trip-add-note" onClick={() => onEdit(day)}>
        Write something about this day
      </button>
    ),
    activity: link,
    underDay: (day) => (
      <div className="trip-tools">
        <Planned plan={planned(day)} navigate={navigate} />
        {day.photoCount > 0 ? (
          <button type="button" disabled={saving === day.day} onClick={() => onPick(day)}>
            {saving === day.day ? 'Saving the photos…' : photosText(day)}
          </button>
        ) : (
          <span>{photosText(day)}</span>
        )}
        <button type="button" onClick={() => onEdit(day)}>Edit the day</button>
        {day.activities.length === 1 && link(day.activities[0], 'Open the activity')}
      </div>
    ),
  };
}

function Planned({ plan, navigate }: { plan: ReturnType<What['planned']>; navigate: What['navigate'] }) {
  if (plan === null) return null;
  return (
    <Link className="trip-planned" to={plan.to} navigate={navigate}>
      Planned: {plan.text}
    </Link>
  );
}

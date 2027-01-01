import type { TrailTools } from '@tkotosz/adventure-kit/trail';
import { shownText } from '../trips/words.ts';
import { Link } from '../ui/Link.tsx';
import type { Trail, TrailOuting } from './api.ts';
import { tripAddress } from './Planned.tsx';

type What = {
  busy: boolean;
  /** The activity whose photos are being saved. */
  saving: string | null;
  navigate: (to: string) => void;
  onEdit: (outing: TrailOuting) => void;
  onPick: (outing: TrailOuting) => void;
};

/** What only the owner has below an outing of the trail: what can be changed, and the way to its activity. */
export function outingTools({ busy, saving, navigate, onEdit, onPick }: What): Pick<TrailTools<Trail>, 'outingKey' | 'underOuting'> {
  return {
    outingKey: ({ activity }) => activity.id,
    underOuting: (outing) => (
      <div className="trip-tools">
        {outing.photoCount > 0 && (
          <button type="button" disabled={busy} onClick={() => onPick(outing)}>
            {saving === outing.activity.id ? 'Saving the photos…' : shownText(outing.photos.length, outing.photoCount)}
          </button>
        )}
        <button type="button" onClick={() => onEdit(outing)}>{outing.note === null ? 'Write something' : 'Edit'}</button>
        <Link className="" to={`/activities?activity=${encodeURIComponent(outing.activity.id)}`} navigate={navigate}>
          Open the activity
        </Link>
        {outing.tripId !== null && (
          <Link className="" to={tripAddress(outing.tripId)} navigate={navigate}>
            What was planned
          </Link>
        )}
      </div>
    ),
  };
}

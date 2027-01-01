import { ICONS } from '@tkotosz/adventure-kit/ui';
import { useState } from 'react';
import type { Shown, TripShare } from './api.ts';

type Props = {
  name: string;
  share: TripShare | null;
  /** Whether the owner sees a plan of it, which guests don't. */
  hasPlan: boolean;
  busy: boolean;
  /** Shares the trip, or changes what guests of a shared one see. */
  onShare: (shown: Shown) => void;
  onStop: () => void;
};

/** How a trip is shared: what guests see, its link, and the end of it. */
export function ShareForm({ name, share, hasPlan, busy, onShare, onStop }: Props) {
  /** What was chosen last: not shared yet, or on its way. */
  const [chosen, setChosen] = useState<Shown>({ withPhotos: true, withNotes: true });
  const [isAsked, setIsAsked] = useState(false);
  const shown: Shown = share === null || busy ? chosen : share;
  const change = (part: Partial<Shown>) => {
    const next = { withPhotos: shown.withPhotos, withNotes: shown.withNotes, ...part };
    setChosen(next);
    if (share !== null) onShare(next);
  };
  return (
    <div className="form">
      <p className="muted">
        {share === null
          ? `Everyone with the link will see ${hasPlan ? 'what was done' : 'this page'}, without a login: the days with their routes, numbers, weather, towns and summits. They can’t change anything.`
          : `Everyone with this link sees ${hasPlan ? 'what was done on the trip' : 'the trip'}. What you change here reaches them a few seconds later.`}
        {hasPlan && ' Nothing of the plan is in it: a day is empty until something was done on it.'}
      </p>
      {share !== null && <TripLink name={name} url={share.url} />}
      <fieldset className="trip-parts" disabled={busy}>
        <label>
          <input type="checkbox" checked={shown.withPhotos} onChange={(e) => change({ withPhotos: e.target.checked })} /> The photos, their captions and where they were taken
        </label>
        <label>
          <input type="checkbox" checked={shown.withNotes} onChange={(e) => change({ withNotes: e.target.checked })} /> The text about the trip and your notes of the days
        </label>
      </fieldset>
      {share === null ? (
        <div className="opts">
          <button type="button" className="btn primary" disabled={busy} onClick={() => onShare(chosen)}>
            {busy ? 'Making the link…' : 'Make the link'}
          </button>
        </div>
      ) : isAsked ? (
        <div className="confirm">
          The link stops working at once, for good. Shared again, the trip gets another one.
          <button type="button" className="btn danger" disabled={busy} onClick={onStop}>
            Stop sharing
          </button>
          <button type="button" className="btn" onClick={() => setIsAsked(false)}>
            Keep sharing
          </button>
        </div>
      ) : (
        <div className="opts">
          <button type="button" className="btn danger" onClick={() => setIsAsked(true)}>
            Stop sharing…
          </button>
        </div>
      )}
    </div>
  );
}

function TripLink({ name, url }: { name: string; url: string }) {
  const [said, setSaid] = useState<string | null>(null);
  const copy = () => navigator.clipboard.writeText(url).then(() => setSaid('Copied.'), () => setSaid('Could not copy: select the link and copy it.'));
  return (
    <>
      <div className="opts">
        <input readOnly value={url} aria-label="The link" onFocus={(e) => e.target.select()} />
        <button type="button" className="btn primary" onClick={() => void copy()}>
          Copy
        </button>
        {/* on a phone: the apps to send it with */}
        {'share' in navigator && (
          <button type="button" className="btn" onClick={() => void navigator.share({ title: name, url }).catch(() => undefined)}>
            {ICONS.share} Send
          </button>
        )}
        <a className="btn" href={url} target="_blank" rel="noreferrer">
          Open
        </a>
      </div>
      {said !== null && <p className="muted" role="status">{said}</p>}
    </>
  );
}

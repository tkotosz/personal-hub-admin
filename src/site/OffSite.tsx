import { useState } from 'react';
import { ErrorNote } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { keepActivityOffSite } from './api.ts';
import './site.css';

/** Keeps one activity off the map of the owner's site, or puts it back. */
export function OffSite({ activityId, isOff, token, onSessionExpired, onChanged }: { activityId: string; isOff: boolean; token: string; onSessionExpired: () => void; onChanged: (isOff: boolean) => void }) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  /** What was asked for last, shown while it is on its way. */
  const [asked, setAsked] = useState(isOff);
  const change = async (next: boolean) => {
    setAsked(next);
    const answer = await run(() => keepActivityOffSite(token, activityId, next));
    if (succeeded(answer)) onChanged(answer?.activity?.isOffSite ?? next);
  };
  return (
    <div className="card">
      <label className="site-off">
        <input type="checkbox" checked={busy ? asked : isOff} disabled={busy} onChange={(e) => void change(e.target.checked)} />
        <span>
          <b>Not on my site’s map</b>
          <small>
            Its line, the places only it reached and the photos taken during it are left out: the line at once, the rest some minutes later. A trip or a trail that is on your site still draws it.
          </small>
        </span>
      </label>
      <ErrorNote message={error} />
    </div>
  );
}

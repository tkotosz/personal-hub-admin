import { useState } from 'react';
import { useAvailable } from '../available.ts';
import { useKept } from '../explore/useKept.ts';
import { ErrorNote, Facts, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { FIELD, loadSitePlaces, loadSiteRoutes, showSitePlaces, showSiteRoutes } from './api.ts';
import { numbersOf, partlyText, PARTS, problemText, STATE_WORDS, stateOf, switchParts, toSwitch, type MapPart, type SiteMap as BothHalves, type SitePlaces, type SiteRoutes } from './map.ts';
import './site.css';

/** On the map's first page: whether the owner's site has their map, and the switch for it. */
export function SiteMap({ token, onSessionExpired }: { token: string; onSessionExpired: () => void }) {
  const { queries } = useAvailable();
  const routes = useKept<SiteRoutes>('site routes', () => loadSiteRoutes(token), onSessionExpired, queries.has(FIELD.routes));
  const places = useKept<SitePlaces>('site places', () => loadSitePlaces(token), onSessionExpired, queries.has(FIELD.places));
  const [isOpen, setIsOpen] = useState(false);
  const { busy, run } = useApi(onSessionExpired);
  const [failed, setFailed] = useState<{ isShown: boolean; problems: Partial<Record<MapPart, string>> } | null>(null);

  const asked = { routes, places };
  const running = PARTS.filter((part) => queries.has(FIELD[part]));
  if (running.length === 0) return null;
  const isLoading = running.some((part) => asked[part].value === undefined && asked[part].error === null);
  // what could not be asked again may be another by now
  const map: BothHalves = {
    ...(running.includes('routes') && { routes: routes.error === null ? (routes.value ?? null) : null }),
    ...(running.includes('places') && { places: places.error === null ? (places.value ?? null) : null }),
  };
  const state = stateOf(map);

  const show = (isShown: boolean) =>
    run(async () => {
      setFailed(null);
      const parts = toSwitch(map, isShown);
      /** Shown together: in between it would look as if only a half had worked. */
      const answered: (() => void)[] = [];
      const problems = await switchParts(parts, async (part) => {
        if (part === 'routes') {
          const answer = await showSiteRoutes(token, isShown);
          answered.push(() => routes.keep(() => answer.siteRoutes));
          return answer;
        }
        const answer = await showSitePlaces(token, isShown);
        answered.push(() => places.keep(() => answer.sitePlaces));
        return answer;
      });
      for (const show of answered) show();
      if (Object.keys(problems).length > 0) setFailed({ isShown, problems });
      // one without an answer may have been switched all the same, and of one not known before there is nothing to change
      await Promise.all(parts.filter((part) => problems[part] !== undefined || map[part] === null).map((part) => asked[part].reload()));
    });

  return (
    <>
      <h3>My site</h3>
      <div className="card list" role="region" aria-label="My site">
        <button className="r link" onClick={() => setIsOpen(true)}>
          <div className="t">
            <b>Show my map</b>
            <span>Where you have been, for everyone to see</span>
          </div>
          <div className="end">{isLoading ? 'Loading…' : STATE_WORDS[state]}</div>
        </button>
      </div>
      {isOpen && (
        <Sheet title="Show my map" onClose={() => setIsOpen(false)}>
          <p className="muted">{state === 'on' ? 'Everyone can see on your site where you have been:' : 'With this on, everyone can see on your site where you have been:'}</p>
          <ul className="site-says">
            <li>Every route, whole, from where it starts to where it ends. It says nothing of what it was or when.</li>
            <li>The countries, regions and towns you were in, and the summits you reached.</li>
            <li>Never anything of the last 24 hours, virtual rides, or activities you keep off it, each on its own page.</li>
            <li>An activity deleted or cut in Garmin or Strava stays as the hub has it: only “Not on my site’s map”, on its own page, takes it off.</li>
            <li>It is made anew each night.</li>
          </ul>
          <Facts facts={numbersOf(map)} />
          {running.map((part) => failed?.problems[part] !== undefined && <ErrorNote key={part} message={problemText(part, failed.isShown, failed.problems[part])} />)}
          {running.map((part) => asked[part].error !== null && <ErrorNote key={part} message={`Whether the ${part} are on your site is not known now: ${asked[part].error}`} onRetry={() => void asked[part].reload()} />)}
          {state === 'partly' && <p>{partlyText(map)}</p>}
          {isLoading && <p className="muted">Loading…</p>}
          <div className="opts">
            {!isLoading && (state === 'off' || state === 'partly') && (
              <button className="btn primary" disabled={busy} onClick={() => void show(true)}>
                {busy ? 'One moment…' : state === 'partly' ? 'Show the rest too' : 'Show my map'}
              </button>
            )}
            {!isLoading && state !== 'off' && (
              <button className="btn danger" disabled={busy} onClick={() => void show(false)}>
                {state === 'on' ? 'Take it off' : 'Take all of it off'}
              </button>
            )}
          </div>
          {!isLoading && state !== 'off' && <p className="muted">Taken off, all of it is gone at once.</p>}
        </Sheet>
      )}
    </>
  );
}

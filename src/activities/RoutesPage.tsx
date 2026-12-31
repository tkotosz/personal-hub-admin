import type { Focus, OnMap } from '@tkotosz/adventure-kit/map';
import { count, km, sportName } from '@tkotosz/adventure-kit/words';
import { useMemo, useState } from 'react';
import { MOST_PICKED } from '../mapPage/addresses.ts';
import { useOnMap } from '../mapPage/onMap.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { Link } from '../ui/Link.tsx';
import { ErrorNote, PageHead } from '../ui/parts.tsx';
import { FilterBar } from './FilterBar.tsx';
import { addressWith, isVirtual, matching } from './filters.ts';
import { hasRoute, routesOf, useOverview, type Overview } from './overview.ts';
import { addressPicking, pickedIn } from './picked.ts';
import { useFilters } from './useFilters.ts';

const NO_ACTIVITIES: Overview[] = [];

/** How many are listed at once. */
const AT_ONCE = 50;

/**
 * The routes of the activities on the map (`/map/routes`) and in a list, with the filters of `/activities` in the address. A tap
 * on routes lists only the activities that went there (`&picked=<id>,<id>`). Virtual ones are left out until their sport is
 * picked: nobody was on their roads.
 */
export function RoutesPage({ token, path, search, navigate, onSessionExpired }: PageProps) {
  const { activities, error, reload } = useOverview(token, true, onSessionExpired);
  const [filters, change] = useFilters(path, search, navigate);
  const matched = useMemo(() => matching(activities ?? NO_ACTIVITIES, filters, new Date()), [activities, filters]);
  const shown = useMemo(() => matched.filter((a) => hasRoute(a) && (!isVirtual(a.sport) || filters.sports?.includes(a.sport))), [matched, filters]);
  const asked = search.get('picked');
  const isPicking = pickedIn(asked).length > 0;
  const picked = useMemo(() => {
    const ids = pickedIn(asked);
    return shown.filter((a) => ids.includes(a.id));
  }, [shown, asked]);
  const pick = (ids: string[]) => navigate(addressPicking(path, filters, ids));

  const isLoaded = activities !== undefined;
  const routes = useMemo(() => routesOf(shown), [shown]);
  const content = useMemo<OnMap | null>(() => (isLoaded ? { routes: { routes, marked: picked.map((a) => a.id) } } : null), [isLoaded, routes, picked]);
  // The key is that of the filters alone: picking here leaves the map where it is, and opened with some picked it goes to those.
  const focus = useMemo<Focus | null>(() => {
    const ids = new Set(picked.map((a) => a.id));
    const points = routes.filter((r) => ids.size === 0 || ids.has(r.id)).flatMap((r) => r.lines.flat());
    return points.length === 0 ? null : { key: `routes ${JSON.stringify(filters)}`, points };
  }, [routes, picked, filters]);
  useOnMap(content, focus, (tap) => {
    if (tap.on === 'nothing') {
      if (isPicking) pick([]);
      return;
    }
    const ids = shown.filter((a) => tap.ids.includes(a.id)).map((a) => a.id).slice(0, MOST_PICKED);
    if (ids.join() !== picked.map((a) => a.id).join()) pick(ids);
  });

  return (
    <>
      <PageHead title="Routes" sub={isLoaded ? summary(matched, shown) : undefined} />
      <FilterBar activities={activities ?? NO_ACTIVITIES} filters={filters} onChange={change}>
        <Link className="btn" to={addressWith('/activities', filters)} navigate={navigate}>
          List
        </Link>
      </FilterBar>
      <ErrorNote message={error} onRetry={() => void reload()} />
      {!isLoaded && error === null && <p className="muted empty">Loading the routes…</p>}
      {isLoaded && isPicking && (
        <div className="routes-picked">
          {picked.length === 0 ? <span className="muted">What was picked is not there with these filters.</span> : <b>{pickedText(picked.length)}</b>}
          <button className="btn quiet" onClick={() => pick([])}>
            Close
          </button>
        </div>
      )}
      {isLoaded && !isPicking && shown.length === 0 && <p className="muted empty">No routes to show with these filters.</p>}
      <Activities key={search.toString()} label={isPicking ? 'Activities here' : 'Activities on the map'} activities={isPicking ? picked : shown} navigate={navigate} />
    </>
  );
}

/** With as many as an address holds there may be more: the newest are listed. */
function pickedText(many: number): string {
  if (many === 1) return '1 activity here';
  return many < MOST_PICKED ? `${count(many)} activities here` : `The newest ${count(many)} activities here`;
}

/** `612 routes · 21 345 km`, and why the others found are not on the map. */
function summary(matched: Overview[], shown: Overview[]): string {
  const onMap = new Set(shown);
  const others = matched.filter((a) => !onMap.has(a));
  const parts: [number, string][] = [
    [others.filter((a) => a.route === null).length, 'still to be read'],
    [others.filter((a) => a.route?.length === 0).length, 'without a route'],
    [others.filter(hasRoute).length, 'virtual, shown when you pick their sport'],
  ];
  return [
    `${count(shown.length)} ${shown.length === 1 ? 'route' : 'routes'}`,
    km(shown.reduce((sum, a) => sum + a.distanceMeters, 0)),
    ...parts.filter(([many]) => many > 0).map(([many, why]) => `${count(many)} ${why}`),
  ].join(' · ');
}

/** The activities, newest first; each opens. How many are listed is kept in the browser's history: back from one, the list is as long as it was. */
function Activities({ label, activities, navigate }: { label: string; activities: Overview[]; navigate: (to: string) => void }) {
  const [listed, setListed] = useState<number>(() => history.state?.listed ?? AT_ONCE);
  if (activities.length === 0) return null;
  const showMore = () => {
    history.replaceState({ ...history.state, listed: listed + AT_ONCE }, '');
    setListed(listed + AT_ONCE);
  };
  return (
    <>
      <div className="card list" role="region" aria-label={label}>
        {activities.slice(0, listed).map((a) => (
          <Link key={a.id} className="r link" to={`/activities?activity=${encodeURIComponent(a.id)}`} navigate={navigate}>
            <div className="t">
              <b>{a.name}</b>
              <span>
                {sportName(a.sport)} · {km(a.distanceMeters)}
              </span>
            </div>
            <div className="end">{new Date(a.startedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
          </Link>
        ))}
      </div>
      {activities.length > listed && (
        <button className="btn more" onClick={showMore}>
          Show more
        </button>
      )}
    </>
  );
}

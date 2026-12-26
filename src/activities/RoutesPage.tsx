import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PageProps } from '../shell/Shell.tsx';
import { count, km, sportName } from '../ui/format.ts';
import { MapBox, type LoadMap } from '../ui/MapBox.tsx';
import { ErrorNote } from '../ui/parts.tsx';
import { FilterBar } from './FilterBar.tsx';
import { addressWith, isVirtual, matching } from './filters.ts';
import { useOverview, type Overview } from './overview.ts';
import { decoded } from './polyline.ts';
import type { Route, RoutesMap, View } from './trackMap.ts';
import { useFilters } from './useFilters.ts';

const NO_ACTIVITIES: Overview[] = [];

/** How the map was left, for coming back to it from an activity: with the same filters it is shown so again. */
let left: { filters: string; view: View | null; picked: string[] } | null = null;

const hasRoute = (a: Overview) => (a.route ?? []).length > 0;

/**
 * The routes of the activities on a map that fills the page (`/activities/map`), with the filters of the list in
 * its address. A tap on a route says which activities went there. Virtual ones are left out until their
 * sport is picked: their roads are in a game.
 */
export function RoutesPage({ token, path, search, navigate, onSessionExpired }: PageProps) {
  const { activities, error, reload } = useOverview(token, true, onSessionExpired);
  const [filters, change] = useFilters(path, search, navigate);
  const key = JSON.stringify(filters);
  const matched = useMemo(() => matching(activities ?? NO_ACTIVITIES, filters, new Date()), [activities, filters]);
  const onMap = useMemo(() => matched.filter((a) => hasRoute(a) && (!isVirtual(a.sport) || filters.sports?.includes(a.sport))), [matched, filters]);
  const [picked, setPicked] = useState(() => (left?.filters === key ? left.picked : []));
  // another filter may take a picked route off the map
  const pickedOnes = useMemo(() => onMap.filter((a) => picked.includes(a.id)), [onMap, picked]);

  const list = addressWith('/activities', filters);
  return (
    <div className="routes-page">
      <div className="routes-head">
        <h1>Routes</h1>
        {activities !== undefined && <span className="muted">{summary(matched, onMap)}</span>}
      </div>
      <FilterBar activities={activities ?? NO_ACTIVITIES} filters={filters} onChange={change}>
        <a
          className="btn"
          href={list}
          onClick={(e) => {
            e.preventDefault();
            navigate(list);
          }}
        >
          List
        </a>
      </FilterBar>
      <ErrorNote message={error} onRetry={() => void reload()} />
      <div className="routes-map">
        {activities?.some(hasRoute) && <Routes activities={onMap} filters={key} picked={pickedOnes} onPick={setPicked} />}
        {activities !== undefined && onMap.length === 0 && <p className="routes-none">No routes to show with these filters.</p>}
        {activities === undefined && error === null && <p className="routes-none">Loading the routes…</p>}
        {pickedOnes.length > 0 && <Picked activities={pickedOnes} navigate={navigate} onClose={() => setPicked([])} />}
      </div>
    </div>
  );
}

/** `612 routes · 21 345 km`, and why the others found are not on the map. */
function summary(matched: Overview[], onMap: Overview[]): string {
  const shown = new Set(onMap);
  const others = matched.filter((a) => !shown.has(a));
  const parts: [number, string][] = [
    [others.filter((a) => a.route === null).length, 'still to be read'],
    [others.filter((a) => a.route?.length === 0).length, 'without a route'],
    [others.filter(hasRoute).length, 'virtual, shown when you pick their sport'],
  ];
  return [
    `${count(onMap.length)} ${onMap.length === 1 ? 'route' : 'routes'}`,
    km(onMap.reduce((sum, a) => sum + a.distanceMeters, 0)),
    ...parts.filter(([many]) => many > 0).map(([many, why]) => `${count(many)} ${why}`),
  ].join(' · ');
}

/** The map: loaded once, its routes changed as the filters do. */
function Routes({ activities, filters, picked, onPick }: { activities: Overview[]; filters: string; picked: Overview[]; onPick: (ids: string[]) => void }) {
  const routes = useMemo(() => activities.map(({ id, route }): Route => ({ id, lines: (route ?? []).map(decoded) })), [activities]);
  const ids = useMemo(() => picked.map((a) => a.id), [picked]);
  const map = useRef<RoutesMap | null>(null);
  // As they are when the map is there, and when it goes.
  const latest = useRef({ routes, filters, ids });
  latest.current = { routes, filters, ids };
  const drawn = useRef({ routes, filters });

  const load = useCallback<LoadMap>(
    async () => {
      const { showRoutes } = await import('./trackMap.ts');
      return (container, onFailed) => {
        const now = latest.current;
        const shown = showRoutes(container, now.routes, left?.filters === now.filters ? left.view : null, onPick, onFailed);
        shown.mark(now.ids);
        drawn.current = now;
        map.current = shown;
        return () => {
          left = { filters: latest.current.filters, view: shown.view(), picked: latest.current.ids };
          map.current = null;
          shown.remove();
        };
      };
    },
    [onPick],
  );
  useEffect(() => {
    if (map.current === null || drawn.current.routes === routes) return;
    // The same filters again: newer activities, not another look.
    map.current.draw(routes, drawn.current.filters !== filters);
    drawn.current = { routes, filters };
  }, [routes, filters]);
  useEffect(() => {
    map.current?.mark(ids);
  }, [ids]);

  return <MapBox load={load} height="100%" label="Map of the routes" fallback={<p className="routes-none">The map can't be shown now.</p>} />;
}

/** The activities whose route was tapped, newest first; each opens. */
function Picked({ activities, navigate, onClose }: { activities: Overview[]; navigate: (to: string) => void; onClose: () => void }) {
  return (
    <div className="card list routes-picked" role="region" aria-label="Activities here">
      <div className="routes-picked-head">
        <b>{activities.length === 1 ? '1 activity here' : `${count(activities.length)} activities here`}</b>
        <button className="btn quiet" onClick={onClose}>
          Close
        </button>
      </div>
      {activities.map((a) => {
        const to = `/activities?activity=${encodeURIComponent(a.id)}`;
        return (
          <a
            key={a.id}
            className="r link"
            href={to}
            onClick={(e) => {
              e.preventDefault();
              navigate(to);
            }}
          >
            <div className="t">
              <b>{a.name}</b>
              <span>
                {sportName(a.sport)} · {km(a.distanceMeters)}
              </span>
            </div>
            <div className="end">{new Date(a.startedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
          </a>
        );
      })}
    </div>
  );
}

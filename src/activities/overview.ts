import { useCallback, useEffect, useState } from 'react';
import { graphql } from '../api.ts';
import { useApi } from '../useApi.ts';

export type Point = { latitude: number; longitude: number };

/** An activity as the list, its filters and the map need it: every one is loaded at once, so there is little of each. */
export type Overview = {
  id: string;
  name: string;
  /** Garmin's key: cycling, running, virtual_ride, … */
  sport: string;
  startedAt: string;
  durationSeconds: number;
  distanceMeters: number;
  /** Where it started and ended; null without positions (indoors). */
  ends: { start: Point; end: Point } | null;
  /** Where it went, as encoded lines (`polyline.ts`): null until the service has read its file, empty without positions. Only on the map. */
  route?: string[] | null;
};

const FIELDS = 'id name sport startedAt durationSeconds distanceMeters ends { start { latitude longitude } end { latitude longitude } }';

/** Every activity, newest first. */
export async function loadOverview(token: string, withRoutes: boolean): Promise<Overview[]> {
  const query = withRoutes ? `query ActivityRoutes { activityOverview { ${FIELDS} route } }` : `query ActivityOverview { activityOverview { ${FIELDS} } }`;
  return (await graphql<{ activityOverview: Overview[] }>(token, query)).activityOverview;
}

/** The last answers, for as long as the app is open: coming back to the list or the map shows it at once, where it was left. */
let kept: { list?: Overview[]; routes?: Overview[] } = {};

/** Every activity, asked for again each time the page opens; what was there before is shown meanwhile. */
export function useOverview(token: string, withRoutes: boolean, onSessionExpired: () => void) {
  const { error, run } = useApi(onSessionExpired);
  const [activities, setActivities] = useState(withRoutes ? kept.routes : (kept.list ?? kept.routes));
  const reload = useCallback(
    () =>
      run(async () => {
        const loaded = await loadOverview(token, withRoutes);
        kept = { ...kept, [withRoutes ? 'routes' : 'list']: loaded };
        setActivities(loaded);
      }),
    [run, token, withRoutes],
  );
  useEffect(() => void reload(), [reload]);
  return { activities, error, reload };
}

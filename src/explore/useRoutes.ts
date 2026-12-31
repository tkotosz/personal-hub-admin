import { useMemo } from 'react';
import { isVirtual, matching, type Filters } from '../activities/filters.ts';
import { routesOf, useOverview } from '../activities/overview.ts';
import type { OnMap } from '../map/types.ts';
import { useMapContext } from '../mapPage/onMap.ts';

/** Said, not left out: then the map would have the routes without these filters. */
const NO_ROUTES: OnMap['routes'] = { routes: [] };

/**
 * The routes of the activities on the map, while they are on in the Layers menu: only to be seen, a tap opens the area under them.
 * They follow the page's filters, except for games, whose roads are not where the owner was. None when only photos are shown.
 */
export function useRoutes(filters: Filters, token: string, onSessionExpired: () => void) {
  const { isOn, around } = useMapContext();
  const isShown = isOn('routes');
  const canShow = isShown && filters.source !== 'photos';
  // The map loads them; here they are only asked for again when that failed.
  const again = useOverview(token, true, onSessionExpired, false);
  const activities = around.activities ?? again.activities;
  const layer = useMemo<OnMap['routes']>(() => {
    if (!isShown) return undefined;
    if (!canShow || activities === undefined) return NO_ROUTES;
    return { routes: routesOf(matching(activities, filters, new Date()).filter((a) => !isVirtual(a.sport))), isQuiet: true, isBackground: true };
  }, [isShown, canShow, activities, filters]);
  const error = canShow && activities === undefined ? (again.error ?? around.problems.routes ?? null) : null;
  return { layer, error, reload: again.reload };
}

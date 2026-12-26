import { useMemo, useState } from 'react';
import { isVirtual, matching, type Filters } from '../activities/filters.ts';
import { routesOf, useOverview } from '../activities/overview.ts';
import type { Route } from '../activities/trackMap.ts';
import { useAvailable } from '../available.ts';
import { ErrorNote } from '../ui/parts.tsx';
import { MapSwitch } from './ExploreMap.tsx';

const NO_ROUTES: Route[] = [];

/**
 * The routes of the activities for a map, with the button that shows them. Off at first, as they are a lot of data: asked for only
 * once they are switched on. They follow the page's filters, except for games, whose roads are not where the owner was.
 * No button when only photos are shown, or when the activities service does not run.
 */
export function useRoutes(filters: Filters, token: string, onSessionExpired: () => void) {
  const canShow = useAvailable().queries.has('activityOverview') && filters.source !== 'photos';
  const [isOn, setIsOn] = useState(false);
  const isShown = canShow && isOn;
  const { activities, error, reload } = useOverview(token, true, onSessionExpired, isShown);
  const routes = useMemo(
    () => (!isShown || activities === undefined ? NO_ROUTES : routesOf(matching(activities, filters, new Date()).filter((a) => !isVirtual(a.sport)))),
    [isShown, activities, filters],
  );
  return {
    routes,
    button: canShow ? (
      <MapSwitch isOn={isOn} isBusy={isOn && activities === undefined && error === null} onChange={setIsOn}>
        Routes
      </MapSwitch>
    ) : undefined,
    problem: isShown && <ErrorNote message={error && `The routes: ${error}`} onRetry={() => void reload()} />,
  };
}

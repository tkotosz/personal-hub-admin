import { useMemo } from 'react';
import { isVirtual } from '../activities/filters.ts';
import { routesOf, useOverview, type Overview } from '../activities/overview.ts';
import { loadTowns, loadTownsShapes, loadWorld, loadWorldShapes, type Country, type PlacedTown } from '../explore/api.ts';
import { useBorders, useKept } from '../explore/useKept.ts';
import type { OnMap } from '../map/types.ts';
import { loadSpots, type Spot } from '../spots/api.ts';
import { pinsOf } from '../spots/pins.ts';
import { loadSummits, type VisitedSummit } from '../summits/api.ts';
import { beenAreas } from './been.ts';
import type { LayerId } from './layers.ts';

/** What the hub knows for the map, whatever the view: each asked for only once it is wanted, and undefined until it is there. */
export type Around = {
  countries: Country[] | undefined;
  towns: PlacedTown[] | undefined;
  activities: Overview[] | undefined;
  summits: VisitedSummit[] | undefined;
  spots: Spot[] | undefined;
  /** What went wrong, for each layer it did for. */
  problems: Partial<Record<LayerId, string>>;
  /** Asks for the activities with their routes again. */
  reloadRoutes: () => void;
  /** Each as a layer of the map. */
  layers: { places: OnMap['areas']; routes: OnMap['routes']; summits: OnMap['summits']; visit: OnMap['pins'] };
};

/** Loads what is `wanted` and makes the map's layers of it, all of them quiet: they are beside what the view is about. */
export function useAround(token: string, wanted: Record<LayerId, boolean>, onSessionExpired: () => void): Around {
  const world = useKept('world {}', () => loadWorld(token, {}), onSessionExpired, wanted.places);
  const worldCodes = useMemo(() => world.value?.map((c) => c.code), [world.value]);
  const worldBorders = useBorders('world', () => loadWorldShapes(token), worldCodes, onSessionExpired, wanted.places);
  const towns = useKept('towns {}', () => loadTowns(token, {}), onSessionExpired, wanted.places);
  const townIds = useMemo(() => towns.value?.map((t) => t.id), [towns.value]);
  const townBorders = useBorders('towns', () => loadTownsShapes(token), townIds, onSessionExpired, wanted.places);
  const overview = useOverview(token, true, onSessionExpired, wanted.routes);
  const summits = useKept('summits', () => loadSummits(token), onSessionExpired, wanted.summits);
  const spots = useKept('spots', () => loadSpots(token), onSessionExpired, wanted.visit);

  const places = useMemo<OnMap['areas']>(
    () => (world.value && worldBorders.borders ? { ...beenAreas(world.value, worldBorders.borders, towns.value ?? [], townBorders.borders), isQuiet: true } : undefined),
    [world.value, worldBorders.borders, towns.value, townBorders.borders],
  );
  const { activities } = overview;
  const routes = useMemo<OnMap['routes']>(
    () => (activities && wanted.routes ? { routes: routesOf(activities.filter((a) => !isVirtual(a.sport))), isQuiet: true } : undefined),
    [activities, wanted.routes],
  );
  const reached = summits.value?.summits;
  const peaks = useMemo<OnMap['summits']>(() => reached && { peaks: reached.map((s) => ({ ...s, isReached: true })), isQuiet: true }, [reached]);
  const pins = useMemo<OnMap['pins']>(() => spots.value && { pins: pinsOf(spots.value.filter((s) => !s.been)) }, [spots.value]);

  const { reload: reloadRoutes } = overview;
  const [countries, towned, pinned] = [world.value, towns.value, spots.value];
  const placesProblem = world.error ?? worldBorders.error ?? towns.error ?? townBorders.error;
  // the same object while nothing of it changed: the page in the list is drawn again with another one
  return useMemo(() => {
    const problems = { places: placesProblem, routes: overview.error, summits: summits.error, visit: spots.error };
    return {
      countries,
      towns: towned,
      activities,
      summits: reached,
      spots: pinned,
      problems: Object.fromEntries(Object.entries(problems).filter(([, problem]) => problem !== null)) as Around['problems'],
      reloadRoutes: () => void reloadRoutes(),
      layers: { places, routes, summits: peaks, visit: pins },
    };
  }, [countries, towned, activities, reached, pinned, placesProblem, overview.error, summits.error, spots.error, reloadRoutes, places, routes, peaks, pins]);
}

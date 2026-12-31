/** The addresses of the Map page's views. Only addresses are here: the pages and the rules for old links both need them. */
export type ViewId = 'all' | 'places' | 'routes' | 'summits' | 'visit';

export const MAP_PATHS: Record<ViewId, string> = {
  all: '/map',
  places: '/map/places',
  routes: '/map/routes',
  summits: '/map/summits',
  visit: '/map/visit',
};

/** The view of an address; the places have pages under theirs. Null for an address that is not on the map. */
export function viewOf(path: string): ViewId | null {
  if (path.startsWith(`${MAP_PATHS.places}/`)) return 'places';
  return (Object.keys(MAP_PATHS) as ViewId[]).find((view) => MAP_PATHS[view] === path) ?? null;
}

export const isOnMap = (path: string): boolean => path === '/map' || path.startsWith('/map/');

/** Activities whose routes were tapped, in the address of the routes: Back leads to what was there before. */
export const pickedPath = (ids: string[]): string => `${MAP_PATHS.routes}?${new URLSearchParams({ picked: ids.join() })}`;

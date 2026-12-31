import { movedTown } from '../explore/places.ts';
import { MAP_PATHS } from './addresses.ts';

/** Pages that were on their own before the one map. */
const MOVED: Record<string, string> = { '/summits': MAP_PATHS.summits, '/activities/map': MAP_PATHS.routes, '/places': MAP_PATHS.visit };

/**
 * The address of today for one from before the one map; null for any other. Notifications, memories and other services keep
 * links to them, so they lead there for good.
 */
export function movedTo(path: string, search: URLSearchParams): string | null {
  if (path === '/towns') return movedTown(search);
  const [explore, rest] = /^\/explore(\/.*)?$/.exec(path) ?? [];
  const now = explore === undefined ? MOVED[path] : `${MAP_PATHS.places}${rest === '/' ? '' : (rest ?? '')}`;
  if (now === undefined) return null;
  return search.size === 0 ? now : `${now}?${search}`;
}

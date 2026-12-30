import { useKept } from '../explore/useKept.ts';
import { loadNear } from './api.ts';
import type { Within } from './spots.ts';

/**
 * What is near a spot; without an id nothing is asked. While another distance is being asked for, `near` is what was found
 * `within` the one before.
 */
export function useNear(token: string, id: string | null, within: Within, onSessionExpired: () => void) {
  const ask = async () => ({ id, within, near: id === null ? [] : await loadNear(token, id, within * 1000) });
  const { value, error, reload } = useKept(`near ${id} ${within}`, ask, onSessionExpired);
  // never what is near another spot
  const found = id !== null && value?.id === id ? value : undefined;
  return { near: found?.near, within: found?.within, error, reload };
}

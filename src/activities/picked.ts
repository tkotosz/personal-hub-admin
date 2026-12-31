import { MOST_PICKED } from '../mapPage/addresses.ts';
import { addressWith, type Filters } from './filters.ts';

// The activities whose routes were tapped are in the address of the routes, beside the filters: `?sport=hiking&picked=a1,a2`.
// Another filter makes an address without them.

/** The ids of a `picked`; none when the address has none. */
export const pickedIn = (picked: string | null): string[] => (picked ?? '').split(',').filter((id) => id !== '');

/** The address of the routes with these filters and these picked, the first `MOST_PICKED` of them; without any, only the filters. */
export function addressPicking(path: string, filters: Filters, ids: string[], storage: Pick<Storage, 'setItem'> = sessionStorage): string {
  const address = addressWith(path, filters, storage);
  if (ids.length === 0) return address;
  return `${address}${address === path ? '?' : '&'}picked=${ids.slice(0, MOST_PICKED).map(encodeURIComponent).join(',')}`;
}

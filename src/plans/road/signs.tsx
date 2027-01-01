import type { PlanDayKind, PlanPointKind } from '../api.ts';

/** The signs of the page for the road, as outlines: inline, so that they are in the file to take along, too. */
const SIGNS = {
  water: 'M12 3.5s6 6.3 6 10.6a6 6 0 0 1-12 0C6 9.8 12 3.5 12 3.5z',
  bread: 'M4 11c0-3 3-5 8-5s8 2 8 5c0 1.5-1 2.5-2 2.5V18H6v-4.5c-1 0-2-1-2-2.5zM9.5 9.5v3M14.5 9.5v3',
  shop: 'M4 9h16l-1.5 10h-13zM8 9l3-5M16 9l-3-5M9.5 12.5v3M14.5 12.5v3',
  food: 'M7 4v7M5 4v4a2 2 0 0 0 4 0V4M7 11v9M16 4c-2 2-2 6 0 8v8M16 4v8',
  camp: 'M12 5 3.5 19h17zM12 12l-3.5 7M12 12l3.5 7',
  bed: 'M3 18V7M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5M7 11.5h.01',
  sight: 'm12 4 2.3 5 5.4.6-4 3.7 1.1 5.4-4.8-2.7-4.8 2.7 1.1-5.4-4-3.7 5.4-.6z',
  view: 'M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  swim: 'M3 11c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0M3 16c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0',
  tool: 'M14.5 6.5a4 4 0 0 0 5 5L12 19a2.5 2.5 0 0 1-3.5-3.5l7.5-7.5z',
  ferry: 'M4 14h16l-2.5 5h-11zM7 14V9h8l2 5M10 9V5.5',
  tunnel: 'M4 19v-6a8 8 0 0 1 16 0v6zM12 19v-3M12 13v-1',
  stamp: 'M8 15h8l-2-4a3 3 0 1 0-4 0zM6 19h12',
  shelter: 'M3 10l9-5 9 5M6 10v9M18 10v9',
  parking: 'M6 4h12v16H6zM10 16V8h2.5a2.3 2.3 0 0 1 0 4.6H10',
  warning: 'M12 4 3 19h18zM12 10v4M12 16.5v.01',
  phone: 'M6 3.5h3l1.5 4.5-2 1.5a11 11 0 0 0 6 6l1.5-2 4.5 1.5v3a2 2 0 0 1-2 2C11 20 4 13 4 5.5a2 2 0 0 1 2-2z',
  left: 'm14 6-6 6 6 6',
  right: 'm10 6 6 6-6 6',
  clock: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5V12l3 2',
  fork: 'M12 20v-7L6 7M12 13l6-6M6 11V7h4M14 7h4v4',
  train: 'M7 4h10a1.5 1.5 0 0 1 1.5 1.5v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9A1.5 1.5 0 0 1 7 4zM5.5 11h13M8.5 14h.01M15.5 14h.01M8 16.5 6 20M16 16.5l2 3.5',
  rest: 'M4 13h16M5 13a7 7 0 0 1 14 0M12 13v6M8 19h8M12 6V4',
  work: 'M5 6h14v10H5zM3 19h18',
};
export type SignName = keyof typeof SIGNS;

export const Sign = ({ of }: { of: SignName }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={SIGNS[of]} />
  </svg>
);

/** In the order they are listed. */
export const POINTS: Record<PlanPointKind, { sign: SignName; name: string }> = {
  WATER: { sign: 'water', name: 'Water' }, BAKERY: { sign: 'bread', name: 'Bakeries' }, SHOP: { sign: 'shop', name: 'Shops' }, FOOD: { sign: 'food', name: 'Food' }, CAMP: { sign: 'camp', name: 'Campsites' },
  SHELTER: { sign: 'shelter', name: 'Shelters' }, SWIM: { sign: 'swim', name: 'Swimming' }, SIGHT: { sign: 'sight', name: 'Sights' }, VIEW: { sign: 'view', name: 'Views' }, BIKE: { sign: 'tool', name: 'Bike help' },
  FERRY: { sign: 'ferry', name: 'Ferries' }, TUNNEL: { sign: 'tunnel', name: 'Tunnels' }, STAMP: { sign: 'stamp', name: 'Stamps' }, PARKING: { sign: 'parking', name: 'Parking' }, WARNING: { sign: 'warning', name: 'Careful' },
};
/** Of a day without kilometers. */
export const DAY_SIGNS: Partial<Record<PlanDayKind, SignName>> = { TRAVEL: 'train', REST: 'rest', WORK: 'work' };

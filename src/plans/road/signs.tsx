import type { PlanPointKind } from '../api.ts';

/** The signs of the page for the road, as outlines. */
const SIGNS = {
  water: 'M12 3.5s6 6.3 6 10.6a6 6 0 0 1-12 0C6 9.8 12 3.5 12 3.5z',
  bread: 'M4 11c0-3 3-5 8-5s8 2 8 5c0 1.5-1 2.5-2 2.5V18H6v-4.5c-1 0-2-1-2-2.5zM9.5 9.5v3M14.5 9.5v3',
  shop: 'M4 9h16l-1.5 10h-13zM8 9l3-5M16 9l-3-5M9.5 12.5v3M14.5 12.5v3',
  food: 'M7 4v7M5 4v4a2 2 0 0 0 4 0V4M7 11v9M16 4c-2 2-2 6 0 8v8M16 4v8',
  camp: 'M12 5 3.5 19h17zM12 12l-3.5 7M12 12l3.5 7',
  bed: 'M3 18V7M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5M7 11.5h.01',
  swim: 'M3 11c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0M3 16c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0',
  shelter: 'M3 10l9-5 9 5M6 10v9M18 10v9',
  warning: 'M12 4 3 19h18zM12 10v4M12 16.5v.01',
  phone: 'M6 3.5h3l1.5 4.5-2 1.5a11 11 0 0 0 6 6l1.5-2 4.5 1.5v3a2 2 0 0 1-2 2C11 20 4 13 4 5.5a2 2 0 0 1 2-2z',
  left: 'm14 6-6 6 6 6',
  right: 'm10 6 6 6-6 6',
  clock: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5V12l3 2',
  fork: 'M12 20v-7L6 7M12 13l6-6M6 11V7h4M14 7h4v4',
};
export type SignName = keyof typeof SIGNS;

export const Sign = ({ of }: { of: SignName }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={SIGNS[of]} />
  </svg>
);

/** Of what the page tells is ahead. */
export const AHEAD_SIGNS: Partial<Record<PlanPointKind, SignName>> = { WATER: 'water', BAKERY: 'bread', SHOP: 'shop', FOOD: 'food', SWIM: 'swim', CAMP: 'camp', SHELTER: 'shelter' };

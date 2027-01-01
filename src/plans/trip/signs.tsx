import type { PlanDayKind, PlanPointKind } from '../api.ts';

/** The signs of the plan's pages: outlines in a box of 24. */
const SIGNS = {
  WATER: 'M12 3.5s6 6.3 6 10.6a6 6 0 0 1-12 0C6 9.8 12 3.5 12 3.5z',
  BAKERY: 'M4 11c0-3 3-5 8-5s8 2 8 5c0 1.5-1 2.5-2 2.5V18H6v-4.5c-1 0-2-1-2-2.5zM9.5 9.5v3M14.5 9.5v3',
  SHOP: 'M4 9h16l-1.5 10h-13zM8 9l3-5M16 9l-3-5M9.5 12.5v3M14.5 12.5v3',
  CAMP: 'M12 5 3.5 19h17zM12 12l-3.5 7M12 12l3.5 7',
  SIGHT: 'm12 4 2.3 5 5.4.6-4 3.7 1.1 5.4-4.8-2.7-4.8 2.7 1.1-5.4-4-3.7 5.4-.6z',
  SWIM: 'M3 11c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0M3 16c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0',
  BIKE: 'M14.5 6.5a4 4 0 0 0 5 5L12 19a2.5 2.5 0 0 1-3.5-3.5l7.5-7.5z',
  FERRY: 'M4 14h16l-2.5 5h-11zM7 14V9h8l2 5M10 9V5.5',
  TUNNEL: 'M4 19v-6a8 8 0 0 1 16 0v6zM12 19v-3M12 13v-1',
  STAMP: 'M8 15h8l-2-4a3 3 0 1 0-4 0zM6 19h12',
  SHELTER: 'M3 10l9-5 9 5M6 10v9M18 10v9',
  WARNING: 'M12 4 3 19h18zM12 10v4M12 16.5v.01',
  PARKING: 'M5 4h14v16H5zM10 16V8h3a2.5 2.5 0 0 1 0 5h-3',
  FOOD: 'M7 4v6a2 2 0 0 0 4 0V4M9 4v16M17 20V4c-2.5 1-3 4-3 8h3',
  VIEW: 'M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  bed: 'M3 18V7M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5M7 11.5h.01',
  phone: 'M6 3.5h3l1.5 4.5-2 1.5a11 11 0 0 0 6 6l1.5-2 4.5 1.5v3a2 2 0 0 1-2 2C11 20 4 13 4 5.5a2 2 0 0 1 2-2z',
  left: 'm14 6-6 6 6 6',
  right: 'm10 6 6 6-6 6',
  down: 'M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14',
  TRAVEL: 'M7 4h10a1.5 1.5 0 0 1 1.5 1.5v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9A1.5 1.5 0 0 1 7 4zM5.5 11h13M8.5 14h.01M15.5 14h.01M8 16.5 6 20M16 16.5l2 3.5',
  REST: 'M4 13h16M5 13a7 7 0 0 1 14 0M12 13v6M8 19h8M12 6V4',
  WORK: 'M5 6h14v10H5zM3 19h18',
};
export type SignName = keyof typeof SIGNS;

const around = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
export const Sign = ({ name }: { name: SignName }) => (
  <svg {...around} aria-hidden="true">
    <path d={SIGNS[name]} />
  </svg>
);
/** The same for the map, whose marks are no React elements. */
export function signElement(name: SignName): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [key, value] of Object.entries({ viewBox: around.viewBox, fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(key, value);
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', SIGNS[name]);
  svg.append(path);
  return svg as SVGSVGElement;
}

/** Of a day without kilometers; a ride or a hike without them has none. */
export const DAY_SIGNS: Partial<Record<PlanDayKind, SignName>> = { TRAVEL: 'TRAVEL', REST: 'REST', WORK: 'WORK' };

/** What is along the way, in the order it is offered. */
export const POINT_KINDS: Record<PlanPointKind, { label: string; color: string }> = {
  WARNING: { label: 'Careful', color: '#ff8a7a' },
  WATER: { label: 'Water', color: '#5cb3ff' },
  BAKERY: { label: 'Bakeries', color: '#ffc34d' },
  SHOP: { label: 'Shops', color: '#e39b6b' },
  FOOD: { label: 'Places to eat', color: '#f3a6c8' },
  CAMP: { label: 'Campsites', color: '#62d96f' },
  SHELTER: { label: 'Shelters', color: '#b3b8c4' },
  SIGHT: { label: 'Sights', color: '#f58ac0' },
  VIEW: { label: 'Views', color: '#9fd8a8' },
  SWIM: { label: 'Swimming', color: '#48d3c6' },
  BIKE: { label: 'Bike help', color: '#b3b8c4' },
  FERRY: { label: 'Ferries', color: '#ffffff' },
  TUNNEL: { label: 'Tunnels', color: '#c5a8ff' },
  STAMP: { label: 'Stamps', color: '#fb923c' },
  PARKING: { label: 'Parking', color: '#7aa2ff' },
};
const ON_THE_WAY: PlanPointKind[] = ['WARNING', 'WATER', 'BAKERY', 'CAMP', 'FERRY', 'TUNNEL', 'STAMP', 'PARKING'];
const BY_BIKE: ReadonlySet<PlanPointKind> = new Set(ON_THE_WAY);
/** There is less along a day on foot, and one goes there for the views. */
const ON_FOOT: ReadonlySet<PlanPointKind> = new Set([...ON_THE_WAY, 'FOOD', 'SHELTER', 'VIEW']);
/** Those shown until the owner chooses others: what one needs on the way. */
export const shownFirst = (kind: PlanDayKind | undefined): ReadonlySet<PlanPointKind> => (kind === 'HIKE' ? ON_FOOT : BY_BIKE);

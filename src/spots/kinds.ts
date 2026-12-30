/** What kinds of places there are, as the explore service names them. */
export type SpotKind =
  | 'WATERFALL' | 'WATER' | 'BEACH' | 'MOUNTAIN' | 'VIEWPOINT' | 'GORGE' | 'CAVE' | 'NATURE'
  | 'TOWN' | 'CASTLE' | 'SIGHT' | 'FOOD' | 'STAY' | 'ACTIVITY' | 'ROUTE' | 'OTHER';

/** What is alike shares a color: 16 colors could not be told apart on a map. A route's is also the color of its line. */
const [WATER, LAND, BUILT, DOING, WAY, OTHER] = ['#5cc8ff', '#56d364', '#fbbf24', '#f58fc4', '#b18cff', '#c3c8d2'];

/**
 * The kinds in the order they are offered: a name, the color of what it is like, and a sign, the outline of an SVG path in a
 * box of 24 (a list draws it as SVG, the map on a canvas). The water, tree, mountain, eye, house, castle, landmark,
 * utensils, bed, ticket, route and pin are Lucide's (https://lucide.dev, ISC license, © Lucide Icons and Contributors).
 */
export const KINDS: Record<SpotKind, { label: string; color: string; sign: string }> = {
  WATERFALL: { label: 'Waterfall', color: WATER, sign: 'M3 3h18M7 3v10M12 3v12M17 3v10M2 19q2.5 2 5 0t5 0 5 0 5 0' },
  WATER: { label: 'Lake, river, sea', color: WATER, sign: 'M2 12q2.5 2 5 0t5 0 5 0 5 0M2 19q2.5 2 5 0t5 0 5 0 5 0M2 5q2.5 2 5 0t5 0 5 0 5 0' },
  BEACH: { label: 'Beach', color: WATER, sign: 'M13 8c0-2.76-2.46-5-5.5-5S2 5.24 2 8h2l1-1 1 1h4M13 7.14A5.82 5.82 0 0 1 16.5 6c3.04 0 5.5 2.24 5.5 5h-3l-1-1-1 1h-3M5.89 9.71c-2.15 2.15-2.3 5.47-.35 7.43l4.24-4.25.7-.7.71-.71 2.12-2.12c-1.95-1.96-5.27-1.8-7.42.35M11 15.5c.5 2.5-.17 4.5-1 6.5h4c2-5.5-.5-12-1-14' },
  MOUNTAIN: { label: 'Mountain', color: LAND, sign: 'm8 3 4 8 5-5 5 15H2L8 3z' },
  VIEWPOINT: { label: 'Viewpoint', color: LAND, sign: 'M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6' },
  GORGE: { label: 'Gorge', color: LAND, sign: 'M2 4h5l2 8 3 8 3-8 2-8h5' },
  CAVE: { label: 'Cave', color: LAND, sign: 'M2 20 5 9l5-5h5l5 6 2 10zM8 20v-4a4 4 0 0 1 8 0v4' },
  NATURE: { label: 'Nature', color: LAND, sign: 'm17 14 3 3.3a1 1 0 0 1-.7 1.7H4.7a1 1 0 0 1-.7-1.7L7 14h-.3a1 1 0 0 1-.7-1.7L9 9h-.2A1 1 0 0 1 8 7.3L12 3l4 4.3a1 1 0 0 1-.8 1.7H15l3 3.3a1 1 0 0 1-.7 1.7zM12 22v-3' },
  TOWN: { label: 'Town', color: BUILT, sign: 'M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' },
  CASTLE: { label: 'Castle', color: BUILT, sign: 'M10 5V3M14 5V3M15 21v-3a3 3 0 0 0-6 0v3M18 3v8M18 5H6M22 11H2M22 9v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9M6 3v8' },
  SIGHT: { label: 'Sight', color: BUILT, sign: 'M10 18v-7M11.119 2.205a2 2 0 0 1 1.762 0l7.84 3.846A.5.5 0 0 1 20.5 7h-17a.5.5 0 0 1-.22-.949zM14 18v-7M18 18v-7M3 22h18M6 18v-7' },
  FOOD: { label: 'Food', color: DOING, sign: 'M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2zm0 0v7' },
  STAY: { label: 'Place to stay', color: DOING, sign: 'M2 4v16M2 8h18a2 2 0 0 1 2 2v10M2 17h20M6 8v9' },
  ACTIVITY: { label: 'Something to do', color: DOING, sign: 'M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2ZM13 5v2M13 17v2M13 11v2' },
  ROUTE: { label: 'Route', color: WAY, sign: 'M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15M6 16a3 3 0 1 0 0 6 3 3 0 0 0 0-6M18 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6' },
  OTHER: { label: 'Other', color: OTHER, sign: 'M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0M12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6' },
};

export const KIND_KEYS = Object.keys(KINDS) as SpotKind[];

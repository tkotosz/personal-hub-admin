import { decoded } from '@tkotosz/adventure-kit/map';
import { encoded, type Place } from './polyline.ts';

/**
 * Made-up places to visit, in the invented world of Explore: names that exist nowhere, in real countries. One was seen in two
 * videos, one has a long name, one was visited, one has no note, one is at sea and so in no country, one has no link. Two are
 * starred, one of them a route. What is changed is kept per session; the session `spots-none` has none.
 *
 * Some are routes, most of them in France: a long one, one that crosses it, one that starts near its end, a rough one that
 * crosses it too, one that was gone already; one in Japan still waits for its line. What is near is measured as the
 * service does.
 */
type Route = { isExact: boolean; meters: number; lines: string[] };
type Reference = { id: string; url: string; title: string | null; site: string; addedAt: string };
type Spot = {
  id: string; name: string; kind: string; latitude: number; longitude: number; countryCode: string | null; countryName: string | null;
  note: string | null; been: boolean; isStarred: boolean; references: Reference[]; route: Route | null; savedAt: string; mapId: string | null;
};
type Context = { session: string };
type Point = [latitude: number, longitude: number];
type Change = { id: string; name?: string; kind?: string; note?: string; been?: boolean; isStarred?: boolean; removeReferences: string[] };

const link = (id: string, site: string, title: string | null, day: string): Reference => ({
  id, site, title, addedAt: `${day}T18:30:00Z`,
  url: { youtube: `https://www.youtube.com/watch?v=made-up-${id}`, tiktok: `https://www.tiktok.com/@example/video/${id}`, instagram: `https://www.instagram.com/reel/made-up-${id}/` }[site] ?? `https://${site}/${id}`,
});

const STARRED = ['lanterns', 'copper'];
const spot = (id: string, name: string, kind: string, [latitude, longitude]: [number, number], country: [string, string] | null, note: string | null, references: Reference[], savedOn: string, been = false, route: Route | null = null): Spot => ({
  id, name, kind, latitude, longitude, countryCode: country?.[0] ?? null, countryName: country?.[1] ?? null, note, been, references, route, savedAt: `${savedOn}T18:30:00Z`, mapId: null, isStarred: STARRED.includes(id),
});

// ---- lines, on a flat map in meters: exact enough for made-up ones ----

const METERS_PER_DEGREE = 111_195;
const eastwardAt = (latitude: number) => METERS_PER_DEGREE * Math.cos((latitude * Math.PI) / 180);
const metersBetween = ([a, b]: Point, [c, d]: Point) => Math.hypot((c - a) * METERS_PER_DEGREE, (d - b) * eastwardAt((a + c) / 2));
const lengthOf = (line: Point[]) => line.reduce((sum, point, i) => sum + (i === 0 ? 0 : metersBetween(line[i - 1], point)), 0);
const places = (line: Point[]): Place[] => line.map(([latitude, longitude]) => ({ latitude, longitude }));
const routeOf = (isExact: boolean, lines: Point[][]): Route => ({ isExact, meters: lines.reduce((sum, line) => sum + lengthOf(line), 0), lines: lines.map((line) => encoded(places(line))) });
const pointsOf = (line: string) => decoded(line).map(([longitude, latitude]): Point => [latitude, longitude]);

/** A road from one place to another, `sway` degrees to either side of the straight way. */
function winding(from: Point, to: Point, sway: number, points: number): Point[] {
  const [up, across] = [to[0] - from[0], to[1] - from[1]];
  const long = Math.hypot(up, across);
  return Array.from({ length: points + 1 }, (_, i): Point => {
    const at = i / points;
    const aside = sway * Math.sin(Math.PI * at) * (Math.sin(at * 9) + 0.45 * Math.sin(at * 31) + 0.12 * Math.sin(at * 140));
    return [from[0] + up * at - (across / long) * aside, from[1] + across * at + (up / long) * aside];
  });
}
/** A spot at the start of its line. */
const ride = (id: string, name: string, line: Point[], isExact: boolean, note: string | null, references: Reference[], savedOn: string, been = false): Spot =>
  spot(id, name, 'ROUTE', line[0], ['FR', 'France'], note, references, savedOn, been, routeOf(isExact, [line]));

const SPOTS: Spot[] = [
  spot('silverthread', 'Silverthread Falls', 'WATERFALL', [45.1, 5.9], ['FR', 'France'], 'The path goes behind the water. Best in May, when the snow melts.', [
    link('r2', 'youtube', 'Ten waterfalls you can walk behind, and the one nobody told us about', '2026-12-20'), link('r1', 'tiktok', 'POV: you found it', '2026-12-18'),
  ], '2026-12-18'),
  spot('lanterns', "The Old Lighthouse Keeper's Footpath above the Bay of a Thousand Lanterns", 'VIEWPOINT', [34.3, 135.2], ['JP', 'Japan'], 'At dusk, when the boats light their lamps.', [link('r3', 'instagram', null, '2026-12-14')], '2026-12-14'),
  spot('kettle', 'Kettle Gorge', 'GORGE', [44.2, 6.4], ['FR', 'France'], null, [link('r4', 'youtube', 'A day in Kettle Gorge', '2026-12-11')], '2026-12-11'),
  spot('bell', 'Sunken Bell Reef', 'ACTIVITY', [38.5, -31.5], null, 'Diving, only from a boat.', [link('r5', 'travel.example.com', 'The reef with the bell', '2026-12-02')], '2026-12-02'),
  spot('steam', 'Gufudalur Hot River', 'WATER', [64.6, -18.9], ['IS', 'Iceland'], 'Warm all year. The upper pools are quieter.', [link('r6', 'tiktok', 'Free hot river!!', '2026-06-01')], '2026-06-01', true),
  spot('moss', 'Moss Cathedral', 'CAVE', [-41.2, 172.8], ['NZ', 'New Zealand'], 'Take a lamp.', [link('r7', 'youtube', 'Inside Moss Cathedral', '2026-05-20')], '2026-05-20'),
  spot('soup', 'The Soup Stairs', 'FOOD', [35.1, 135.9], ['JP', 'Japan'], 'Twelve seats, no booking.', [], '2026-05-02'),
  spot('fog', 'Château du Brouillard', 'CASTLE', [47.4, 0.8], ['FR', 'France'], 'Open from April.', [link('r8', 'www.example.com', null, '2026-04-11')], '2026-04-11'),
  ride('copper', 'The Copper Kettle Road', winding([46.95, 1.9], [45.02, 5.78], 0.2, 900), true, 'Five days, or three long ones.\nThe file is from https://rides.example.com/copper-kettle, the huts are on https://huts.example.com/map?road=copper (most open in May).', [
    link('r9', 'youtube', 'Five days on the Copper Kettle Road', '2026-03-28'),
  ], '2026-03-28'),
  ride('mills', 'Seven Mills Ride', [[46.95, 1.35], [46.35, 1.9], [46.2, 2.75], [46.75, 3.35], [46.3, 4.2], [46.62, 4.9]], false, 'The video names the towns, not the way between them.', [link('r10', 'youtube', 'Seven mills, one long weekend', '2026-03-20')], '2026-03-20'),
  ride('goose', 'Goose Feather Trail', winding([46.4, 3.42], [46.02, 3.6], 0.03, 120), true, null, [link('r11', 'instagram', null, '2026-03-12')], '2026-03-12'),
  ride('canal', 'Sleepy Canal Path', winding([45.045, 5.8], [45.24, 6.02], 0.02, 90), true, 'Flat all the way.', [], '2026-03-05'),
  ride('whistle', 'Whistling Ridge', winding([45.95, 4.75], [46.2, 5.2], 0.05, 150), true, 'Windy.', [link('r12', 'tiktok', 'the ridge that whistles', '2025-08-02')], '2025-08-02', true),
  spot('paper', 'Paper Boat Coast Path', 'ROUTE', [34.6, 136.4], ['JP', 'Japan'], 'The line is still to be found.', [link('r13', 'youtube', 'Walking the Paper Boat Coast', '2026-02-14')], '2026-02-14'),
];

/** Where the pieces from `a` to `b` and from `c` to `d` are nearest: how far apart, and which share of each lies before that. */
function between(a: Point, b: Point, c: Point, d: Point): [meters: number, share: number, shareOther: number] {
  const flat = ([latitude, longitude]: Point) => [(longitude - a[1]) * eastwardAt(a[0]), (latitude - a[0]) * METERS_PER_DEGREE];
  const [[bx, by], [cx, cy], [dx, dy]] = [flat(b), flat(c), flat(d)];
  const [ex, ey] = [dx - cx, dy - cy];
  const cross = bx * ey - by * ex;
  if (cross !== 0) {
    const [share, shareOther] = [(cx * ey - cy * ex) / cross, (cx * by - cy * bx) / cross];
    if (share >= 0 && share <= 1 && shareOther >= 0 && shareOther <= 1) return [0, share, shareOther];
  }
  const on = (x: number, y: number, long: number, high: number) => (long === 0 && high === 0 ? 0 : Math.max(0, Math.min(1, (x * long + y * high) / (long * long + high * high))));
  const [toC, toD, toA, toB] = [on(cx, cy, bx, by), on(dx, dy, bx, by), on(-cx, -cy, ex, ey), on(bx - cx, by - cy, ex, ey)];
  const ends: [number, number, number][] = [
    [Math.hypot(cx - toC * bx, cy - toC * by), toC, 0],
    [Math.hypot(dx - toD * bx, dy - toD * by), toD, 1],
    [Math.hypot(cx + toA * ex, cy + toA * ey), 0, toA],
    [Math.hypot(cx + toB * ex - bx, cy + toB * ey - by), 1, toB],
  ];
  return ends.sort((one, other) => one[0] - other[0])[0];
}

type Piece = { from: Point; to: Point; start: number; meters: number };
/** A spot to measure from: the pieces of its route, or its point as one without a length. */
function piecesOf({ latitude, longitude, route }: Spot): Piece[] {
  if (route === null) return [{ from: [latitude, longitude], to: [latitude, longitude], start: 0, meters: 0 }];
  let start = 0;
  return route.lines.map(pointsOf).flatMap((line) =>
    line.slice(1).map((to, i) => {
      const piece = { from: line[i], to, start, meters: metersBetween(line[i], to) };
      start += piece.meters;
      return piece;
    }),
  );
}

/** Where the two are nearest, the first such place along the one; what is 50 meters away meets. */
function nearest(one: Spot, pieces: Piece[], other: Spot) {
  const others = piecesOf(other);
  let best = { meters: Infinity, along: 0, alongOther: 0 };
  for (const a of pieces) {
    for (const b of others) {
      const [meters, share, shareOther] = between(a.from, a.to, b.from, b.to);
      if (meters < best.meters && best.meters > 0) best = { meters: meters <= 50 ? 0 : meters, along: a.start + share * a.meters, alongOther: b.start + shareOther * b.meters };
    }
  }
  return { spot: other, meters: best.meters, alongMeters: one.route && best.along, alongSpotMeters: other.route && best.alongOther };
}

/** Places the lakes of `lakes.ts` are. Left out of the list of ideas, which is tested by what is in it; changed as any other. */
const LAKE_SPOTS: Spot[] = [
  spot('lantern-lake', 'Lantern Lake', 'WATER', [45.02, 5.95], ['FR', 'France'], null, [], '2025-02-01'),
  spot('geese-reservoir', 'Three Geese Reservoir', 'WATER', [45.18, 6.62], ['FR', 'France'], 'Gravel on the north side. The café at the dam is closed on Mondays.', [link('r14', 'rides.example.com', 'Around the reservoir with a stop at the dam', '2026-09-01')], '2026-09-01'),
  spot('quince-pond', 'Quince Pond', 'WATER', [45.36, 5.72], ['FR', 'France'], null, [link('r15', 'youtube', 'A small lap for a short evening', '2026-08-15')], '2026-08-15'),
];
const isOfLake = ({ id }: Spot) => LAKE_SPOTS.some((one) => one.id === id);

const kept = new Map<string, Spot[]>();
export function spotsOf(session: string): Spot[] {
  const own = kept.get(session) ?? (session === 'spots-none' ? [] : [...SPOTS, ...LAKE_SPOTS]);
  kept.set(session, own);
  return own;
}
export const lakeSpot = (session: string, id: string): Spot | null => spotsOf(session).find((s) => s.id === id) ?? null;
const notFound = [{ path: ['id'], code: 'NOT_FOUND', message: 'There is no such place.' }];

export const spotQueries = {
  spots: (_: unknown, { been, countryCode, kind, starred }: { been?: boolean; countryCode?: string; kind?: string; starred?: boolean }, { session }: Context) =>
    spotsOf(session).filter((s) => !isOfLake(s) && (been === undefined || s.been === been) && (!countryCode || s.countryCode === countryCode) && (!kind || s.kind === kind) && (starred === undefined || s.isStarred === starred)),
  spot: (_: unknown, { id }: { id: string }, { session }: Context) => spotsOf(session).find((s) => s.id === id) ?? null,
  spotsNear: (_: unknown, { id, withinMeters }: { id: string; withinMeters: number }, { session }: Context) => {
    const one = spotsOf(session).find((s) => s.id === id);
    if (one === undefined) return [];
    const pieces = piecesOf(one);
    return spotsOf(session).filter((s) => s.id !== id && !isOfLake(s)).map((s) => nearest(one, pieces, s)).filter((n) => n.meters <= withinMeters).sort((a, b) => a.meters - b.meters);
  },
};

type NewRoute = { id: string; lines?: string[]; gpxUrl?: string; mapIds?: string[]; stops?: Place[] };
const refused = (code: string, message: string) => ({ spot: null, userErrors: [{ path: ['input'], code, message }] });

export const spotMutations = {
  // The app sends only lines; a file or a map elsewhere is never reached from here.
  setSpotRoute: (_: unknown, { input: { id, lines, gpxUrl, mapIds, stops } }: { input: NewRoute }, { session }: Context) => {
    const before = spotsOf(session).find((s) => s.id === id);
    if (before === undefined) return { spot: null, userErrors: notFound };
    if ([lines, gpxUrl, mapIds, stops].filter((from) => from != null).length !== 1) return refused('INVALID', 'Give exactly one of lines, gpxUrl, mapIds and stops.');
    if (gpxUrl != null || mapIds != null) return refused('UNAVAILABLE', 'The route could not be fetched now: try again later.');
    const points = (stops ? [stops.map((s): Point => [s.latitude, s.longitude])] : (lines ?? []).map(pointsOf)).filter((line) => lengthOf(line) > 0);
    if (points.length === 0) return refused('NO_LINE', 'There is no line in this: a route has two points at least.');
    const [latitude, longitude] = points[0][0];
    const spot = { ...before, latitude, longitude, route: routeOf(!stops, points) };
    kept.set(session, spotsOf(session).map((s) => (s.id === id ? spot : s)));
    return { spot, userErrors: [] };
  },
  removeSpotRoute: (_: unknown, { id }: { id: string }, { session }: Context) => {
    const before = spotsOf(session).find((s) => s.id === id);
    if (before === undefined) return { spot: null, userErrors: notFound };
    const spot = { ...before, route: null };
    kept.set(session, spotsOf(session).map((s) => (s.id === id ? spot : s)));
    return { spot, userErrors: [] };
  },
  changeSpot: (_: unknown, { input: { id, removeReferences, ...changes } }: { input: Change }, { session }: Context) => {
    const before = spotsOf(session).find((s) => s.id === id);
    if (before === undefined) return { spot: null, userErrors: notFound };
    if (changes.name?.trim() === '') return { spot: null, userErrors: [{ path: ['input', 'name'], code: 'INVALID_NAME', message: 'Give the place a name.' }] };
    const spot = { ...before, ...changes, note: (changes.note ?? before.note) || null, references: before.references.filter((r) => !removeReferences.includes(r.id)) };
    kept.set(session, spotsOf(session).map((s) => (s.id === id ? spot : s)));
    return { spot, userErrors: [] };
  },
  removeSpot: (_: unknown, { id }: { id: string }, { session }: Context) => {
    if (!spotsOf(session).some((s) => s.id === id)) return { removedId: null, userErrors: notFound };
    kept.set(session, spotsOf(session).filter((s) => s.id !== id));
    return { removedId: id, userErrors: [] };
  },
};

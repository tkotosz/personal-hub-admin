import { isVideo } from './clips.ts';
import { encoded, type Place } from './polyline.ts';
import { isKeptOff, SITE_HOST, siteFields, takeOff, type ForSite } from './site.ts';
import { lakeSpot } from './spots.ts';
import { thumbnailPathOf } from './thumbnails.ts';
import { water, type Point, type Water } from './water.ts';

/**
 * Made-up lakes near Northtown, in the invented world of Explore: eight on the list, four of them ridden around. Mirror Lake nine times over
 * the years: once in five days, once with a star, once as a part of a longer ride, once by hand, and one ride that was no lap. Fog Mere
 * only as a part of a longer ride. Of the open ones Marmalade Lake has no way to suggest, and only Three Geese Reservoir and Quince Pond
 * have a place to visit. That of Lantern Lake is still an idea, though it was ridden around.
 * What is changed is kept per session; `trips-none` has no lakes, `site-none` no site. Two rides around Mirror Lake are in no lap:
 * `ride-mirror-night` and `ride-mirror-rain` are for `addLap`.
 */
type Context = { session: string };
type Problem = { path: string[]; code: string; message: string };
type Ride = { id: string; name: string; day: string; kilometers: number; hours: number; climb: number | null };
type Lap = {
  id: string; rides: Ride[]; title: string | null; isLap: boolean; isByHand: boolean; notFastestBecause: string | null;
  /** How long the whole ride was, when the lap is a part of it. */
  rideKilometers: number | null;
  photoCount: number; photos: number[];
};
type Lake = {
  id: string; name: string; loopKilometers: number; timeZone: string; text: string | null; hasPage: boolean; spotId: string | null; water: Water; hasWay: boolean; laps: Lap[];
};
type List = { title: string; text: string | null; isOnSite: boolean; lakes: Lake[] };

const ride = (id: string, name: string, day: string, kilometers: number, hours: number, climb: number | null): Ride => ({ id: `ride-${id}`, name, day, kilometers, hours, climb });
const lap = (rides: Ride[], more: Partial<Lap> = {}): Lap =>
  ({ id: rides[0].id.replace('ride', 'lap'), rides, title: null, isLap: true, isByHand: false, notFastestBecause: null, rideKilometers: null, photoCount: 0, photos: [], ...more });
const lake = (id: string, name: string, shape: Parameters<typeof water>[0], laps: Lap[], more: Partial<Lake> = {}): Lake =>
  ({ id, name, loopKilometers: shape.loopKilometers, timeZone: 'Europe/Paris', text: null, hasPage: false, spotId: null, water: water(shape), hasWay: true, laps, ...more });

/** No trip or trail has the id of one: the site is told only the id. */
const LAKES: Lake[] = [
  lake('mirror-lake', 'Mirror Lake', { at: [45.62, 5.42], loopKilometers: 96, stretch: 3.1, turn: 24, bays: 1 }, [
    lap([
      ride('mirror-1a', 'Off around the lake', '2021-06-14', 22.4, 2.1, 90), ride('mirror-1b', 'To the ferry', '2021-06-15', 18.9, 1.7, 60), ride('mirror-1c', 'Ice cream at the pier', '2021-06-16', 14.2, 1.4, 45),
      ride('mirror-1d', 'The steep side', '2021-06-17', 20.6, 2.2, 210), ride('mirror-1e', 'Back to the tent', '2021-06-18', 23.3, 2.0, 80),
    ], { title: 'The first time around', photoCount: 64, photos: [3, 20, 41] }),
    lap([ride('mirror-2', 'Around it in a day', '2022-05-21', 98.3, 6.4, 480)], { photoCount: 30, photos: [4, 17] }),
    lap([ride('mirror-3', 'Lap with a headwind', '2023-06-10', 97.1, 5.9, 470)]),
    lap([ride('mirror-4', 'Before the storm', '2023-09-02', 96.8, 5.35, 465)], { photoCount: 12 }),
    lap([ride('mirror-5', 'The quick one', '2024-04-27', 92.6, 4.45, 430)], { notFastestBecause: 'I forgot to resume after the pier: about 4 km are not recorded.' }),
    lap([ride('mirror-6', 'Warm water, cold wind', '2024-08-11', 97.5, 5.2, 470)]),
    lap([ride('mirror-7', 'Around Mirror Lake', '2025-06-07', 96.9, 4.72, 468)], { photoCount: 24, photos: [2, 9, 15] }),
    lap([ride('mirror-8', 'To Northtown the long way', '2025-09-13', 95.2, 5.6, 455)], { rideKilometers: 182.4 }),
    lap([ride('mirror-9', 'Last warm day', '2026-10-04', 99.4, 5.05, 490)], { isByHand: true, photoCount: 8 }),
    lap([ride('mirror-10', 'Almost around', '2024-10-05', 83.1, 4.9, 390)], { isLap: false }),
  ], { text: 'The first time took five days. Now it fits between two meals.', hasPage: true }),
  lake('lantern-lake', 'Lantern Lake', { at: [45.02, 5.95], loopKilometers: 74, stretch: 2, turn: -38, bays: 2.2 }, [
    lap([ride('lantern-1', 'All the lanterns', '2025-08-23', 75.6, 4.3, 610)], { photoCount: 18 }),
  ], { spotId: 'lantern-lake' }),
  lake('umbrella-water', 'Umbrella Water', { at: [45.55, 6.35], loopKilometers: 52, stretch: 2.6, turn: 70, bays: 4.1, isCut: true }, []),
  lake('kettle-pond', 'Kettle Pond', { at: [45.3, 5.05], loopKilometers: 31, stretch: 1.7, turn: 10, bays: 3.3 }, [
    lap([ride('kettle-1', 'Once around the pond', '2024-05-19', 31.8, 1.75, 140)]),
    lap([ride('kettle-2', 'Two kettles', '2026-04-12', 30.9, 1.6, 150)], { rideKilometers: 88.5 }),
  ]),
  lake('geese-reservoir', 'Three Geese Reservoir', { at: [45.18, 6.62], loopKilometers: 24, stretch: 2.2, turn: -15, bays: 5.2 }, [], { spotId: 'geese-reservoir' }),
  lake('fog-mere', 'Fog Mere', { at: [44.86, 5.3], loopKilometers: 14, stretch: 1.5, turn: 50, bays: 0.4 }, [
    lap([ride('fog-1', 'Through the fog and home', '2025-11-02', 14.3, 0.8, null)], { rideKilometers: 128.2 }),
  ]),
  lake('marmalade-lake', 'Marmalade Lake', { at: [44.78, 6.12], loopKilometers: 9, stretch: 1.3, turn: 0, bays: 2.9 }, [], { hasWay: false }),
  lake('quince-pond', 'Quince Pond', { at: [45.36, 5.72], loopKilometers: 6, stretch: 1.6, turn: -60, bays: 1.8 }, [], { spotId: 'quince-pond' }),
];
/** Rides around Mirror Lake the hub did not find. */
const OTHERS: Ride[] = [ride('mirror-night', 'Around it by night', '2025-07-19', 97, 5.5, 470), ride('mirror-rain', 'In the rain', '2022-10-09', 71.5, 4.4, 300)];
const LIST: List = { title: 'Eight lakes worth riding around', text: 'All of them less than a day from Northtown.', isOnSite: false, lakes: LAKES };

const kept = new Map<string, List>();
function listOf(session: string): List {
  const own = kept.get(session) ?? (session === 'trips-none' ? { ...LIST, lakes: [] } : LIST);
  kept.set(session, own);
  return own;
}

const places = (line: Point[]): Place[] => line.map(([latitude, longitude]) => ({ latitude, longitude }));
/** In summer the clocks of these lakes are two hours ahead. */
const midnight = (day: string): number => Date.parse(day) - (day.slice(5) > '03-29' && day.slice(5) < '10-26' ? 2 : 1) * 3_600_000;
const startOf = ({ rides }: Lap) => new Date(midnight(rides[0].day)).toISOString();
const endOf = ({ rides }: Lap) => new Date(midnight(rides.at(-1)!.day) + 86_400_000).toISOString();
const photoId = ({ rides }: Lap, i: number) => `${rides[0].day}-${i}`;
const takenAt = (of: Lap, i: number) => new Date(Date.parse(startOf(of)) + (8 + (i * 10) / of.photoCount) * 3_600_000).toISOString();

/** A ride begins where the last one ended. */
function linesOf(lake: Lake, { rides }: Lap): Point[][] {
  const all = rides.reduce((sum, { kilometers }) => sum + kilometers, 0);
  let from = 0;
  return rides.map(({ kilometers }) => {
    const to = from + kilometers / all;
    const line = lake.water.way(from, to, kilometers);
    from = to;
    return line;
  });
}
const sumOf = (rides: Ride[], of: (ride: Ride) => number) => rides.reduce((sum, one) => sum + of(one), 0);
const secondsOf = ({ rides }: Lap) => Math.round(sumOf(rides, ({ hours }) => hours * 3600));
const climbOf = ({ rides }: Lap) => (rides.some(({ climb }) => climb === null) ? null : sumOf(rides, ({ climb }) => climb!));
const mayBeFastest = (one: Lap) => one.rides[0].day === one.rides.at(-1)!.day && one.rideKilometers === null && one.notFastestBecause === null;
const byDay = (laps: Lap[]) => laps.toSorted((a, b) => a.rides[0].day.localeCompare(b.rides[0].day));

function shown(session: string, lake: Lake) {
  const laps = byDay(lake.laps.filter((one) => one.isLap));
  const single = laps.filter(mayBeFastest);
  const fastest = single.toSorted((a, b) => secondsOf(a) - secondsOf(b))[0];
  const last = laps.at(-1);
  const drawn = single.at(-1) ?? last;
  const shownLap = (one: Lap) => {
    const route = linesOf(lake, one);
    const line = route.flat();
    return {
      id: one.id, name: one.title ?? one.rides[0].name, title: one.title, from: one.rides[0].day, to: one.rides.at(-1)!.day, dayCount: new Set(one.rides.map(({ day }) => day)).size, startsAt: startOf(one), endsAt: endOf(one),
      activityIds: one.rides.map(({ id }) => id), distanceMeters: 1000 * sumOf(one.rides, ({ kilometers }) => kilometers), durationSeconds: secondsOf(one), elevationGainMeters: climbOf(one),
      rideMeters: one.rideKilometers === null ? null : Math.round(one.rideKilometers * 1000), route: route.map((part) => encoded(places(part))), isFastest: one === fastest, notFastestBecause: one.notFastestBecause, isByHand: one.isByHand,
      isOffSite: one.rides.some(({ id }) => isKeptOff(session, id)), photoCount: one.photoCount,
      photos: one.photos.map((i) => {
        const [latitude, longitude] = line[Math.floor((i / one.photoCount) * line.length)];
        const isUpright = i % 5 === 1;
        return {
          id: photoId(one, i), takenAt: takenAt(one, i), isVideo: isVideo(photoId(one, i)), caption: null, position: { latitude, longitude }, alongMeters: null, width: isUpright ? 1067 : 1600, height: isUpright ? 1600 : 1067,
          thumbnailPath: thumbnailPathOf(photoId(one, i)), large: { id: `trip-picture-${i}` },
        };
      }),
    };
  };
  const way = drawn === undefined ? (lake.hasWay ? [lake.water.way(0, 1)] : []) : linesOf(lake, drawn);
  return {
    id: lake.id, name: lake.name, loopMeters: lake.loopKilometers * 1000, timeZone: lake.timeZone, text: lake.text, hasPage: lake.hasPage, spot: lake.spotId === null ? null : lakeSpot(session, lake.spotId),
    outline: lake.water.outline.map((ring) => encoded(places(ring))), way: way.map((line) => encoded(places(line))), laps: laps.map(shownLap), leftOut: byDay(lake.laps.filter((one) => !one.isLap)).map(shownLap),
    sums: {
      count: laps.length, distanceMeters: 1000 * laps.reduce((sum, one) => sum + sumOf(one.rides, ({ kilometers }) => kilometers), 0), durationSeconds: laps.reduce((sum, one) => sum + secondsOf(one), 0),
      fastestSeconds: fastest === undefined ? null : secondsOf(fastest), elevationGainMeters: last === undefined ? null : climbOf(fastest ?? last), firstFrom: laps[0]?.rides[0].day ?? null, firstTo: laps[0]?.rides.at(-1)!.day ?? null,
      lastTo: last?.rides.at(-1)!.day ?? null, rideMeters: last !== undefined && laps.every((one) => one.rideKilometers !== null) ? Math.round(last.rideKilometers! * 1000) : null,
    },
    ...siteFields(session, { id: lake.id, name: `Around ${lake.name}`, firstDay: null }),
  };
}

const shownList = (session: string) => {
  const { lakes, ...list } = listOf(session);
  return { ...list, siteUrl: session === 'site-none' ? null : `https://${SITE_HOST}/lakes`, lakes: lakes.toSorted((a, b) => b.loopKilometers - a.loopKilometers).map((one) => shown(session, one)) };
};

const problem = (code: string, field: string): Problem => ({ path: ['input', field], code, message: `Made-up ${code}` });
const keep = (session: string, lakes: Lake[]) => void kept.set(session, { ...listOf(session), lakes });
/** Puts what `to` makes of the lake in its place, unless there is a problem. */
function change({ session }: Context, id: string, field: string, to: (lake: Lake) => Lake | Problem) {
  const lake = listOf(session).lakes.find((one) => one.id === id);
  const changed = lake === undefined ? problem('NOT_FOUND', field) : to(lake);
  if ('code' in changed) return { lake: null, userErrors: [changed] };
  keep(session, listOf(session).lakes.map((one) => (one.id === id ? changed : one)));
  if (!changed.hasPage) takeOff(session, id);
  return { lake: shown(session, changed), userErrors: [] };
}
const isInLap = (lake: Lake, activityIds: string[]) => lake.laps.some((one) => one.isLap && one.rides.some(({ id }) => activityIds.includes(id)));
const changeOneLap = (context: Context, lakeId: string, lapId: string, to: (one: Lap, lake: Lake) => Lap | Problem) =>
  change(context, lakeId, 'lakeId', (lake) => {
    const before = lake.laps.find((one) => one.id === lapId);
    const changed = before === undefined ? problem('NOT_FOUND', 'lapId') : to(before, lake);
    return 'code' in changed ? changed : { ...lake, laps: lake.laps.map((one) => (one.id === lapId ? changed : one)) };
  });

/** For the picker: every photo from the start of a lap on, the latest first; null for other moments. */
export function photosOfLap(from: string | undefined) {
  const one = LAKES.flatMap((lake) => lake.laps).find((each) => startOf(each) === from);
  if (one === undefined) return null;
  return Array.from({ length: one.photoCount }, (_, i) => ({
    id: photoId(one, i), link: `https://photos.google.com/photo/example-${photoId(one, i)}`, fileName: `LAKE_${i}.jpg`, kind: isVideo(photoId(one, i)) ? 'VIDEO' : 'PHOTO', takenAt: takenAt(one, i),
    description: null, durationSeconds: isVideo(photoId(one, i)) ? 6 : null, thumbnailPath: thumbnailPathOf(photoId(one, i)),
  })).reverse();
}

/** For the owner's site: the lake with this id, null when there is none. */
export function lakeForSite(session: string, id: string): (ForSite & { suggested: string }) | null {
  const lake = listOf(session).lakes.find((one) => one.id === id);
  if (lake === undefined) return null;
  const { laps, siteSlug } = shown(session, lake);
  return { id, kind: 'lake', hasPage: lake.hasPage, hasSomething: laps.some((one) => !one.isOffSite), settle: () => {}, suggested: siteSlug };
}

export const lakeQueries = {
  lakes: (_: unknown, _arguments: unknown, { session }: Context) => shownList(session),
  lake: (_: unknown, { id }: { id: string }, { session }: Context) => {
    const lake = listOf(session).lakes.find((one) => one.id === id);
    return lake === undefined ? null : shown(session, lake);
  },
};

type Input<T> = { input: T };
type LakeChanges = { id?: string; name?: string; loopMeters?: number; timeZone?: string; text?: string; fileId?: string; spotId?: string; hasPage?: boolean };

export const lakeMutations = {
  /** Whatever the file: the water of a new lake, and of one that is there when it gets a file, is that of Umbrella Water. Only claude calls it. */
  saveLake: (_: unknown, { input: { id, name, loopMeters, timeZone, text, fileId, spotId, hasPage } }: Input<LakeChanges>, context: Context) => {
    const changes = (lake: Lake): Lake => ({
      ...lake, name: name ?? lake.name, loopKilometers: loopMeters === undefined ? lake.loopKilometers : loopMeters / 1000, timeZone: timeZone ?? lake.timeZone, text: text === undefined ? lake.text : text.trim() || null,
      spotId: spotId ?? lake.spotId, hasPage: hasPage ?? lake.hasPage, water: fileId === undefined ? lake.water : LAKES[2].water,
    });
    if ((text ?? '').length > 200) return { lake: null, userErrors: [problem('TOO_LONG', 'text')] };
    if (id !== undefined) return change(context, id, 'id', changes);
    const missing = Object.entries({ name, loopMeters, timeZone, fileId }).find(([, value]) => value === undefined);
    if (missing !== undefined) return { lake: null, userErrors: [problem('MISSING', missing[0])] };
    const made = changes({ ...LAKES[2], id: crypto.randomUUID() });
    keep(context.session, [...listOf(context.session).lakes, made]);
    return { lake: shown(context.session, made), userErrors: [] };
  },
  removeLake: (_: unknown, { id }: { id: string }, { session }: Context) => {
    const { lakes } = listOf(session);
    if (!lakes.some((one) => one.id === id)) return { removedId: null, userErrors: [{ ...problem('NOT_FOUND', 'id'), path: ['id'] }] };
    keep(session, lakes.filter((one) => one.id !== id));
    takeOff(session, id);
    return { removedId: id, userErrors: [] };
  },
  addLap: (_: unknown, { input: { lakeId, activityIds } }: Input<{ lakeId: string; activityIds: string[] }>, context: Context) =>
    change(context, lakeId, 'lakeId', (lake) => {
      const leftOut = lake.laps.find((one) => !one.isLap && one.rides.map(({ id }) => id).join() === activityIds.join());
      if (leftOut !== undefined) return { ...lake, laps: lake.laps.map((one) => (one === leftOut ? { ...one, isLap: true } : one)) };
      if (isInLap(lake, activityIds)) return problem('ALREADY_IN_LAP', 'activityIds');
      const rides = activityIds.flatMap((id) => [...OTHERS, ...lake.laps.flatMap((one) => one.rides)].find((one) => one.id === id) ?? []);
      if (rides.length === 0 || rides.length < activityIds.length) return problem('NOT_FOUND', 'activityIds');
      return { ...lake, laps: [...lake.laps, lap(rides, { isByHand: true })] };
    }),
  changeLap: (_: unknown, { input: { lakeId, lapId, isLap, title, notFastestBecause } }: Input<{ lakeId: string; lapId: string; isLap?: boolean; title?: string; notFastestBecause?: string }>, context: Context) =>
    changeOneLap(context, lakeId, lapId, (one, lake) => {
      if ((notFastestBecause ?? '').length > 200) return problem('TOO_LONG', 'notFastestBecause');
      // since it was left out, its rides may have become another one
      if (isLap === true && !one.isLap && isInLap(lake, one.rides.map(({ id }) => id))) return problem('ALREADY_IN_LAP', 'isLap');
      return {
        ...one, isLap: isLap ?? one.isLap, title: title === undefined ? one.title : title.trim() || null, notFastestBecause: notFastestBecause === undefined ? one.notFastestBecause : notFastestBecause.trim() || null,
      };
    }),
  chooseLapPhotos: (_: unknown, { input: { lakeId, lapId, photoIds } }: Input<{ lakeId: string; lapId: string; photoIds: string[] }>, context: Context) =>
    changeOneLap(context, lakeId, lapId, (one) => {
      const photos = Array.from({ length: one.photoCount }, (_, i) => i).filter((i) => photoIds.includes(photoId(one, i)));
      return photos.length < new Set(photoIds).size ? problem('NOT_OF_LAP', 'photoIds') : { ...one, photos };
    }),
  saveLakeList: (_: unknown, { input: { title, text, isOnSite } }: Input<{ title: string; text?: string; isOnSite: boolean }>, { session }: Context) => {
    const refused = title.trim() === '' ? problem('INVALID', 'title') : title.length > 120 ? problem('TOO_LONG', 'title') : isOnSite && session === 'site-none' ? problem('NO_SITE', 'isOnSite') : null;
    if (refused !== null) return { lakes: null, userErrors: [refused] };
    kept.set(session, { ...listOf(session), title: title.trim(), text: (text ?? '').trim() || null, isOnSite });
    return { lakes: shownList(session), userErrors: [] };
  },
};

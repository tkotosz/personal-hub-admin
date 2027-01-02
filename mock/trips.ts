import { createHash } from 'node:crypto';
import { clipOf, isVideo } from './clips.ts';
import { encoded, type Place } from './polyline.ts';
import { isOnSite, siteFields, type ForSite } from './site.ts';
import { thumbnailPathOf, thumbnails } from './thumbnails.ts';

/**
 * Made-up trips in the invented world of Explore. One has a day of every kind: a ride through many towns, a hike to a
 * summit, a day without an activity, one with two activities and a third left out, and one without photos. Another has
 * only its dates. Another is a ride of one day, flat for 168 km and then up a hill. Those of 2027 are the year of `plans.ts`, where what is planned for them is: one is over, with its activities,
 * one under way, five are to come; one of 2026 was an outing on the Lantern Way of `trails.ts`. A day's 120 photos are what the page's picker gets from the photos service. What is changed is kept per
 * session; the session `trips-none` has none.
 */
export type Context = { session: string; origin: string };
type Shown = { withPhotos: boolean; withNotes: boolean };
type Photo = { id: string; takenAt: string; isVideo: boolean; caption: string | null; position: Place | null; alongMeters: number | null; width: number; height: number; thumbnailPath: string | null; large: { id: string } | null };
type Activity = { id: string; sport: string; name: string; startedAt: string; endedAt: string; durationSeconds: number; distanceMeters: number; elevationGainMeters: number; elevationLossMeters: number | null; route: string[]; heights: number[]; places: Place[] };
type Town = { name: string; country: string; isFirst: boolean };
type Summit = { name: string; isPass: boolean; elevationMeters: number | null; latitude: number; longitude: number; isFirst: boolean };
type Day = { ownTitle: string | null; note: string | null; activities: Activity[]; leftOut: string[]; towns: Town[]; summits: Summit[]; photoCount: number; photos: string[]; arePhotosChosen?: boolean; mainPhotoId?: string | null; /** In meters from the start, by the photo's id; given only on a trip of one day. */ along?: Record<string, number>; degrees: number; sky: string };
export type Trip = { id: string; name: string; from: string; to: string; timeZone: string; text: string | null; coverPhotoId: string | null; captions: Record<string, string>; days: Record<string, Day>; share: (Shown & { address: string }) | null };
type Problem = { path: string[]; code: string; message: string };

const DAY = 86_400_000;
export const next = (day: string, days = 1) => new Date(Date.parse(day) + days * DAY).toISOString().slice(0, 10);
/** When it is in the mock, on the third day of the trip that is under way: a page that looks at the clock is tested with the browser's set to it. */
const NOW = new Date('2027-05-06T06:10:00Z');
/** By the clocks of the trip. */
export function stateOf({ from, to, timeZone }: { from: string; to: string; timeZone: string }) {
  const today = NOW.toLocaleDateString('sv-SE', { timeZone });
  return from > today ? 'PLANNED' : to < today ? 'FINISHED' : 'ONGOING';
}
/** In April and May the made-up trip's clocks are two hours ahead. */
const midnight = (day: string) => new Date(Date.parse(day) - 2 * 3_600_000).toISOString();
const at = (day: string, hour: number) => new Date(Date.parse(midnight(day)) + hour * 3_600_000).toISOString();

export function winding([a, b]: [number, number], [c, d]: [number, number], sway: number): Place[] {
  return Array.from({ length: 121 }, (_, i) => {
    const share = i / 120;
    const aside = sway * Math.sin(Math.PI * share) * (Math.sin(share * 9) + 0.4 * Math.sin(share * 31));
    return { latitude: a + (c - a) * share - aside * Math.sign(d - b || 1), longitude: b + (d - b) * share + aside };
  });
}
const heights = (from: number, to: number, top: number) => Array.from({ length: 100 }, (_, i) => Math.round(from + (to - from) * (i / 99) + top * Math.sin((Math.PI * i) / 99) ** 2 + 25 * Math.sin(i / 5)));
const activity = (id: string, sport: string, name: string, startedAt: string, hours: number, km: number, climb: number, places: Place[], up: number[]): Activity =>
  ({ id, sport, name, startedAt, endedAt: new Date(Date.parse(startedAt) + (hours + 0.5) * 3_600_000).toISOString(), durationSeconds: hours * 3600, distanceMeters: km * 1000, elevationGainMeters: climb, elevationLossMeters: up.length === 0 ? null : Math.max(0, climb - (up.at(-1)! - up[0])), route: places.length === 0 ? [] : [encoded(places)], heights: up, places });
/** Of several together; null when one with a climb does not say it. */
const lossOf = (activities: Activity[]) => {
  const known = activities.flatMap(({ elevationLossMeters }) => elevationLossMeters ?? []);
  return known.length === 0 || activities.some((a) => a.elevationGainMeters > 0 && a.elevationLossMeters === null) ? null : known.reduce((all, loss) => all + loss, 0);
};
const quiet: Day = { ownTitle: null, note: null, activities: [], leftOut: [], towns: [], summits: [], photoCount: 0, photos: [], degrees: 14, sky: 'CLEAR' };
const towns = (...names: string[]): Town[] => names.map((name) => ({ name, country: 'FR', isFirst: true }));

const [START, MILL, HARBOR, FERRY, END] = [[45.1, 5.2], [45.32, 5.62], [45.5, 5.98], [45.36, 6.32], [45.08, 6.5]] as [number, number][];
const FIRST = '2026-05-01';
const day = (number: number) => next(FIRST, number - 1);
const picked = (number: number, ...numbers: number[]) => numbers.map((n) => `${day(number)}-${n}`);

const KETTLE: Trip = {
  id: 'kettle', name: 'The Copper Kettle Way', from: day(1), to: day(5), timeZone: 'Europe/Paris', coverPhotoId: `${day(2)}-40`,
  text: 'From the old mill to the sea, with one hill in between that was higher than it looked.\nThe huts are on https://huts.example.com/kettle.',
  share: null, captions: { [`${day(1)}-12`]: 'The kettle at the crossroads', [`${day(2)}-40`]: 'Fog below, sun above' },
  days: {
    [day(1)]: { ...quiet, ownTitle: 'Along the canal', note: 'Flat all morning. The bakery in Lower Whistle opens at six, and it is worth it.', degrees: 13, sky: 'PARTLY_CLOUDY', photoCount: 120, photos: picked(1, 3, 12, 31, 55, 78, 101),
      activities: [activity('k1', 'cycling', 'Morning ride', at(day(1), 8.5), 5.25, 62.4, 410, winding(START, MILL, 0.03), heights(210, 380, 120))],
      towns: towns('Lower Whistle', 'Upper Whistle', 'Saint-Bouton', 'Little Lantern', 'Oldbridge', 'Three Geese', 'Marmalade', 'Fernhollow', 'Quince', 'Paper Mill', 'Dovetail', 'Umbrella Row', 'Tin Bridge', 'Anchor Green', 'Copperton') },
    [day(2)]: { ...quiet, degrees: 9, sky: 'FOG', note: 'Nothing to see for two hours, then everything.', photoCount: 120, photos: picked(2, 8, 40, 66, 90),
      activities: [activity('k2', 'hiking', 'Up Kettle Hill', at(day(2), 7), 6.5, 14.8, 980, winding(MILL, [45.36, 5.74], 0.02), heights(380, 520, 820))],
      summits: [{ name: 'Kettle Hill', isPass: false, elevationMeters: 1345, latitude: 45.345, longitude: 5.68, isFirst: true }, { name: 'Goose Saddle', isPass: true, elevationMeters: null, latitude: 45.33, longitude: 5.65, isFirst: false }] },
    [day(3)]: { ...quiet, photoCount: 120, photos: picked(3, 30) },
    [day(4)]: { ...quiet, degrees: 17, sky: 'CLEAR', photoCount: 120, photos: picked(4, 5, 60, 80),
      activities: [
        activity('k4', 'cycling', 'Down to the harbor', at(day(4), 9), 4, 48.2, 260, winding(MILL, HARBOR, 0.03), heights(380, 40, 60)),
        activity('k4b', 'open_water_swimming', 'A swim before dinner', at(day(4), 17), 0.5, 0.9, 0, [], []),
        activity('k4c', 'walking', 'Evening walk', at(day(4), 20), 1, 3.6, 20, winding(HARBOR, [45.52, 6.0], 0.004), heights(40, 45, 5)),
      ],
      leftOut: ['k4b'], towns: [{ name: 'Copperton', country: 'FR', isFirst: false }, ...towns('Harbor of Lanterns')], summits: [{ name: 'Fog Pass', isPass: true, elevationMeters: 612, latitude: 45.42, longitude: 5.8, isFirst: true }] },
    [day(5)]: { ...quiet, degrees: 19, sky: 'SHOWERS', activities: [activity('k5', 'cycling', 'The last one', at(day(5), 8), 7, 81.3, 640, [...winding(HARBOR, FERRY, 0.03), ...winding(FERRY, END, 0.02)], heights(40, 15, 300))] },
  },
};
/** Up Kettle Hill in a Day: how far it had come, by the hour. Two breaks on the flat, and the hill from half past three. */
const RIDDEN: [hour: number, km: number][] = [[5.8, 0], [9, 62], [9.5, 62], [12.9, 125], [14, 125], [15.5, 168], [19.2, 187]];
const ONE = '2026-06-13';
const [ONE_START, FOOT, SUMMIT] = [[44.55, 4.55], [45.25, 5.58], [45.345, 5.68]] as [number, number][];
const upTheHill = [...winding(ONE_START, FOOT, 0.06), ...winding(FOOT, SUMMIT, 0.012)];
const kmAt = (hour: number): number => {
  const after = RIDDEN.findIndex(([h]) => h >= hour);
  if (after < 1) return after === 0 ? 0 : 187;
  const [[h, from], [next, to]] = [RIDDEN[after - 1], RIDDEN[after]];
  return from + ((to - from) * (hour - h)) / (next - h);
};
/** The first 121 places are the flat part. */
const placeAfter = (km: number): Place => upTheHill[Math.round(km <= 168 ? (km / 168) * 120 : 121 + ((km - 168) / 19) * 120)];
const flatThenUp = Array.from({ length: 496 }, (_, i) => {
  const km = (i / 495) * 187;
  return Math.round(km <= 168 ? 104 + 9 * Math.sin(km / 11) + 4 * Math.sin(km / 2.3) + (km / 168) * 4 : 110 + 1231 * ((km - 168) / 19) ** 1.1 + 14 * Math.sin(km * 1.7) * Math.min(1, (187 - km) / 2));
});
const ON_THE_WAY = [3, 24, 25, 51, 53, 54, 59, 78, 84, 96, 97, 99, 110, 113, 115, 117, 119];
const ONE_DAY: Trip = {
  id: 'kettle-hill-day', name: 'Up Kettle Hill in a Day', from: ONE, to: ONE, timeZone: 'Europe/Paris', coverPhotoId: `${ONE}-113`,
  text: 'Out of the door in the dark, along the river until there was no more river, and then up.',
  share: null, captions: { [`${ONE}-51`]: 'Soup at the ferry', [`${ONE}-113`]: 'All of it, from above' },
  days: {
    [ONE]: { ...quiet, note: 'The last nineteen kilometers took as long as the sixty before them.', degrees: 24, photoCount: 120, photos: ON_THE_WAY.map((i) => `${ONE}-${i}`), mainPhotoId: `${ONE}-113`,
      along: Object.fromEntries(Array.from({ length: 120 }, (_, i) => [`${ONE}-${i}`, kmAt(8 + i / 10) * 1000])),
      activities: [{ ...activity('o1', 'cycling', 'To the top and not back', at(ONE, 5.8), 28 / 3, 187, 1480, upTheHill, flatThenUp), endedAt: at(ONE, 19.2) }],
      towns: towns('Lower Whistle', 'Little Lantern', 'Oldbridge', 'Three Geese', 'Marmalade', 'Fernhollow', 'Quince', 'Paper Mill', 'Dovetail', 'Umbrella Row', 'Tin Bridge', 'Anchor Green', 'Copperton', 'Hillfoot'),
      summits: [{ name: 'Kettle Hill', isPass: false, elevationMeters: 1345, latitude: SUMMIT[0], longitude: SUMMIT[1], isFirst: false }] },
  },
};
const PLAIN: Trip = { id: 'plain', name: 'A weekend with the Lighthouse Keepers of the Bay of a Thousand Lanterns', from: '2025-12-31', to: '2026-01-01', timeZone: 'Europe/Paris', text: null, coverPhotoId: null, captions: {}, days: {}, share: null };
const inYear = (id: string, name: string, from: string, to: string, days: Record<string, Day> = {}): Trip => ({ id, name, from, to, timeZone: 'Europe/Paris', text: null, coverPhotoId: null, captions: {}, days, share: null });
const YEAR: Trip[] = [
  inYear('owl-rock', 'Past Owl Rock', '2026-03-07', '2026-03-08', {
    '2026-03-08': { ...quiet, activities: [activity('w3', 'hiking', 'Two stages in a day', '2026-03-08T05:40:00.000Z', 11, 38.1, 905, winding([45.2, 5.38], [45.36, 5.75], 0.02), heights(320, 410, 160))], degrees: 6, sky: 'FOG' },
  }),
  inYear('geese', 'Three Geese Weekend', '2027-04-02', '2027-04-04', {
    '2027-04-03': { ...quiet, note: 'Wind from behind all day.', photoCount: 120, activities: [activity('g2', 'cycling', 'To the Three Geese', at('2027-04-03', 9), 4.5, 52.8, 530, winding(MILL, HARBOR, 0.03), heights(210, 40, 160))], towns: towns('Three Geese'), degrees: 12 },
    '2027-04-04': { ...quiet, activities: [activity('g3', 'cycling', 'Home before the rain', at('2027-04-04', 8.5), 5, 58.1, 610, winding(HARBOR, FERRY, 0.03), heights(40, 15, 220))], degrees: 10, sky: 'SHOWERS' },
  }),
  inYear('lantern-coast', 'The Lantern Coast', '2027-05-04', '2027-05-09', {
    '2027-05-04': { ...quiet, activities: [activity('l1', 'cycling', 'Along the canal', at('2027-05-04', 16), 1.25, 19.4, 30, winding([45.02, 5.02], [45.1, 5.2], 0.012), heights(205, 208, 10))], degrees: 15 },
    '2027-05-05': { ...quiet, note: 'The bakery was closed, the hill was not.', activities: [activity('l2', 'cycling', 'To Copperton', at('2027-05-05', 8), 5.5, 52.7, 640, winding([45.1, 5.2], MILL, 0.035), heights(210, 380, 300))], degrees: 12, sky: 'PARTLY_CLOUDY' },
  }),
  inYear('quince', 'Down the Quince River', '2027-07-31', '2027-08-08'),
  inYear('kettle-hill', 'Over Kettle Hill', '2027-08-21', '2027-08-22'),
  inYear('marmalade', 'Marmalade Hills', '2027-10-08', '2027-10-11'),
  inYear('tin-bridge', 'To Tin Bridge and back', '2027-11-13', '2027-11-14'),
  inYear('fog', 'New Year in the Fog', '2027-12-29', '2028-01-02'),
];

const allPhotos = (on: string, of: Day | undefined): string[] => Array.from({ length: of?.photoCount ?? 0 }, (_, i) => `${on}-${i}`);
/** The day's photos are spread from 8:00 to 20:00; every ninth is a video, every fifth is upright, one has no thumbnail. */
const takenAt = (on: string, i: number) => at(on, 8 + i / 10);

/** For the picker: every photo of a day, the latest first, as the photos service gives them; null for other moments. */
export function photosOfTripDay(from: string | undefined) {
  const days = { ...KETTLE.days, ...ONE_DAY.days };
  const on = Object.keys(days).find((one) => midnight(one) === from);
  if (on === undefined) return null;
  return allPhotos(on, days[on]).map((id, i) => ({
    id, link: `https://photos.google.com/photo/example-${id}`, fileName: `TRIP_${i}.jpg`, kind: isVideo(id) ? 'VIDEO' : 'PHOTO', takenAt: takenAt(on, i),
    description: null, durationSeconds: isVideo(id) ? 6 : null, thumbnailPath: i === 7 ? null : thumbnailPathOf(id),
  })).reverse();
}

const madeLarge = new Set<string>();
/**
 * The files of a photo of a trip or an outing, by its id: the tenth is a HEIC file, which browsers can't draw and which has no large picture
 * until it is asked for; what is said to be the eleventh's is no picture. Those of a video are in `clips.ts`. Null for other photos.
 */
export function filesOfPhoto(session: string, id: string) {
  const i = Number(/^(?:\d{4}-\d\d-\d\d|w\d)-(\d+)$/.exec(id)?.[1] ?? NaN);
  if (Number.isNaN(i)) return null;
  const isHeic = i === 10;
  if (isVideo(id)) return { ...clipOf(session, id), large: { id: `trip-picture-${i}` } };
  return {
    original: { id: i === 11 ? 'damaged' : `trip-picture-${i}`, mediaType: isHeic ? 'image/heic' : 'image/jpeg' },
    large: isHeic && !madeLarge.has(`${session} ${id}`) ? null : { id: `trip-picture-${i}` },
  };
}
export const makeLarge = (session: string, ids: string[]): void => ids.forEach((id) => void madeLarge.add(`${session} ${id}`));

const PICTURE = /^\/ids\/trip-picture-(\d+)$/;
/** A large picture: hills in one of a few colors. */
export function tripPicture(path: string): string | null {
  const number = PICTURE.exec(path)?.[1];
  if (number === undefined) return null;
  const hue = (Number(number) * 47) % 360;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1067" viewBox="0 0 1600 1067"><rect width="1600" height="1067" fill="hsl(${hue} 45% 72%)"/><circle cx="${300 + Number(number) * 9}" cy="260" r="90" fill="hsl(${hue + 40} 80% 88%)"/><path d="M0 700 420 380 760 690 1100 300 1600 760V1067H0Z" fill="hsl(${hue + 20} 30% 42%)"/><path d="M0 860 500 640 980 880 1600 700V1067H0Z" fill="hsl(${hue + 30} 32% 26%)"/></svg>`;
}

function photo(trip: Trip, id: string, places: Place[]): Photo {
  const i = Number(id.slice(11));
  const isUpright = i % 5 === 1;
  const along = (trip.from === trip.to && i !== 78 && trip.days[trip.from]?.along?.[id]) || null;
  return {
    id, takenAt: takenAt(id.slice(0, 10), i), isVideo: isVideo(id), caption: trip.captions[id] ?? null,
    // those of a day without a route are at the harbor; one says nothing about where it was
    alongMeters: along,
    position: i === 78 ? null : along !== null ? placeAfter(along / 1000) : (places[i % places.length] ?? { latitude: MILL[0] + 0.01, longitude: MILL[1] + 0.01 }),
    width: isUpright ? 1067 : 1600, height: isUpright ? 1600 : 1067, thumbnailPath: thumbnailPathOf(id), large: i === 66 ? null : { id: `trip-picture-${i}` },
  };
}

function shownDay(trip: Trip, on: string, number: number) {
  const kept = trip.days[on] ?? quiet;
  const activities = kept.activities.filter((a) => !kept.leftOut.includes(a.id));
  const longest = activities.toSorted((a, b) => b.distanceMeters - a.distanceMeters)[0];
  const sum = (of: (a: Activity) => number) => activities.reduce((all, a) => all + of(a), 0);
  return {
    number, day: on, startsAt: midnight(on), endsAt: midnight(next(on)), title: kept.ownTitle ?? longest?.name ?? null, ownTitle: kept.ownTitle, note: kept.note,
    activities, leftOut: kept.activities.filter((a) => kept.leftOut.includes(a.id)), sport: longest?.sport ?? null,
    distanceMeters: sum((a) => a.distanceMeters), durationSeconds: sum((a) => a.durationSeconds), elevationGainMeters: sum((a) => a.elevationGainMeters), elevationLossMeters: lossOf(activities),
    weather: longest === undefined ? null : { temperatureCelsius: kept.degrees, lowestCelsius: kept.degrees - 3, highestCelsius: kept.degrees + 3, feelsLikeCelsius: kept.degrees, sky: kept.sky, daylight: true, wind: { metersPerSecond: 3, gustsMetersPerSecond: kept.sky === 'SHOWERS' ? 13 : 6, directionDegrees: 270 } },
    towns: kept.towns, summits: kept.summits, photos: kept.photos.map((id) => photo(trip, id, kept.activities.flatMap((a) => a.places))), photoCount: kept.photoCount, arePhotosChosen: kept.arePhotosChosen ?? false,
    mainPhotoId: kept.photos.find((id) => id === kept.mainPhotoId) ?? null,
  };
}

const SHARED_AT = '2026-06-01T08:00:00.000Z';

function shown(trip: Trip, { session, origin }: Context) {
  const days: ReturnType<typeof shownDay>[] = [];
  for (let on = trip.from; on <= trip.to; on = next(on)) days.push(shownDay(trip, on, days.length + 1));
  const photos = days.flatMap((d) => d.photos);
  const sum = (of: (d: (typeof days)[number]) => number) => days.reduce((all, d) => all + of(d), 0);
  return {
    id: trip.id, name: trip.name, from: trip.from, to: trip.to, timeZone: trip.timeZone, text: trip.text, days,
    cover: photos.find((p) => p.id === trip.coverPhotoId) ?? photos[Math.floor(photos.length / 2)] ?? null,
    distanceMeters: sum((d) => d.distanceMeters), durationSeconds: sum((d) => d.durationSeconds), elevationGainMeters: sum((d) => d.elevationGainMeters), elevationLossMeters: lossOf(days.flatMap((d) => d.activities)),
    isShared: trip.share !== null, ...siteFields(session, { ...trip, firstDay: trip.from }), share: trip.share && { ...trip.share, url: `${origin}/trip/${trip.share.address}`, sharedAt: SHARED_AT },
    newTownCount: sum((d) => d.towns.filter((t) => t.isFirst).length), newSummitCount: sum((d) => d.summits.filter((s) => s.isFirst).length),
  };
}

const kept = new Map<string, Trip[]>();
export function tripsOf(session: string): Trip[] {
  const own = kept.get(session) ?? (session === 'trips-none' ? [] : [...YEAR, KETTLE, ONE_DAY, PLAIN]);
  kept.set(session, own);
  return own;
}
/** The trips as the list of adventures has them. */
export const tripAdventures = (session: string) => tripsOf(session).map((trip) => {
  const { id, name, from, to, cover, isShared } = shown(trip, { session, origin: '' });
  return { id, name, trail: null, from: from as string | null, to: to as string | null, state: stateOf(trip), cover, isShared, isOnSite: isOnSite(session, id) };
});
/** For the owner's site: the trip with this id, null when there is none. Only a day that has been over for 24 hours can be there. */
export function tripForSite(session: string, id: string): (ForSite & { suggested: string }) | null {
  const trip = tripsOf(session).find((t) => t.id === id);
  if (trip === undefined) return null;
  return {
    id, kind: 'trip', hasSomething: Date.parse(midnight(next(trip.from))) + DAY <= Date.now(), suggested: siteFields(session, { ...trip, firstDay: trip.from }).siteSlug,
    settle: (seen) => {
      const settled = (d: Day): Day => {
        const photos = d.arePhotosChosen ? [] : d.photos.filter((photo) => seen.includes(photo));
        return photos.length === 0 ? d : { ...d, photos, arePhotosChosen: true };
      };
      const days = Object.fromEntries(Object.entries(trip.days).map(([on, d]) => [on, settled(d)]));
      kept.set(session, tripsOf(session).map((t) => (t.id === id ? { ...t, days } : t)));
    },
  };
}
/** Puts what `to` makes of the trip in its place, unless there is a problem. */
function change(context: Context, id: string, to: (trip: Trip) => Trip | Problem) {
  const { session } = context;
  const trips = tripsOf(session);
  const trip = trips.find((t) => t.id === id);
  const changed = trip === undefined ? { path: ['id'], code: 'NOT_FOUND', message: 'There is no such trip.' } : to(trip);
  if (!('id' in changed)) return { trip: null, userErrors: [changed] };
  kept.set(session, trips.map((t) => (t.id === id ? changed : t)));
  return { trip: shown(changed, context), userErrors: [] };
}
const changeDay = (trip: Trip, on: string, to: (day: Day) => Day): Trip => ({ ...trip, days: { ...trip.days, [on]: to(trip.days[on] ?? quiet) } });
const textOr = (text: string | undefined, before: string | null) => (text === undefined ? before : text.trim() || null);
const wrongDates = ({ from, to }: { from: string; to: string }): Problem | null => (to < from ? { path: ['to'], code: 'BEFORE_START', message: 'The last day is before the first one.' } : null);

type Input<T> = { input: T };
type Changes = { id: string; name?: string; from?: string; to?: string; timeZone?: string; text?: string; coverPhotoId?: string };

export type NewTrip = { name: string; from: string; to: string; timeZone: string; ideaIds: string[]; areDatesSettled: boolean };

export const tripQueries = {
  trips: (_: unknown, _arguments: unknown, context: Context) => tripsOf(context.session).map((t) => shown(t, context)).sort((a, b) => b.from.localeCompare(a.from)),
  trip: (_: unknown, { id }: { id: string }, context: Context) => {
    const trip = tripsOf(context.session).find((t) => t.id === id);
    return trip === undefined ? null : shown(trip, context);
  },
};

export const tripMutations = {
  createTrip: (_: unknown, { input: { name, from, to, timeZone } }: Input<NewTrip>, context: Context) => {
    const wrong = wrongDates({ from, to });
    if (wrong !== null) return { trip: null, userErrors: [wrong] };
    const trip: Trip = { name, from, to, timeZone, id: crypto.randomUUID(), text: null, coverPhotoId: null, captions: {}, days: {}, share: null };
    kept.set(context.session, [trip, ...tripsOf(context.session)]);
    return { trip: shown(trip, context), userErrors: [] };
  },
  /** What it does to the plan is in `plans.ts`. */
  changeTrip: (_: unknown, { input: { id, text, ...changes } }: Input<Changes>, context: Context) =>
    change(context, id, (trip) => wrongDates({ ...trip, ...changes }) ?? { ...trip, ...changes, text: textOr(text, trip.text) }),
  changeTripDay: (_: unknown, { input }: Input<{ tripId: string; day: string; title?: string; note?: string }>, context: Context) =>
    change(context, input.tripId, (trip) => changeDay(trip, input.day, (d) => ({ ...d, ownTitle: textOr(input.title, d.ownTitle), note: textOr(input.note, d.note) }))),
  chooseTripPhotos: (_: unknown, { input }: Input<{ tripId: string; day: string; photoIds: string[] }>, context: Context) =>
    change(context, input.tripId, (trip) => changeDay(trip, input.day, (d) => ({ ...d, photos: allPhotos(input.day, d).filter((id) => input.photoIds.includes(id)), arePhotosChosen: true }))),
  /** It stays what it is while it is off the page; suggested photos stay suggestions. */
  chooseMainPhoto: (_: unknown, { input: { tripId, day: on, photoId } }: Input<{ tripId: string; day: string; photoId?: string | null }>, context: Context) =>
    change(context, tripId, (trip) => {
      if (on < trip.from || on > trip.to) return { path: ['day'], code: 'NOT_IN_TRIP', message: 'The trip does not have this day.' };
      if (photoId != null && !trip.days[on]?.photos.includes(photoId)) return { path: ['photoId'], code: 'NOT_OF_DAY', message: 'This photo is not among those shown of this day.' };
      return changeDay(trip, on, (d) => ({ ...d, mainPhotoId: photoId }));
    }),
  captionTripPhoto: (_: unknown, { input }: Input<{ tripId: string; photoId: string; caption: string }>, context: Context) =>
    change(context, input.tripId, (trip) => {
      const { [input.photoId]: _before, ...others } = trip.captions;
      return { ...trip, captions: input.caption.trim() === '' ? others : { ...others, [input.photoId]: input.caption.trim() } };
    }),
  leaveOutTripActivity: (_: unknown, { input }: Input<{ tripId: string; activityId: string; leftOut: boolean }>, context: Context) =>
    change(context, input.tripId, (trip) => {
      const [on] = Object.entries(trip.days).find(([, d]) => d.activities.some((a) => a.id === input.activityId))!;
      return changeDay(trip, on, (d) => ({ ...d, leftOut: input.leftOut ? [...d.leftOut, input.activityId] : d.leftOut.filter((id) => id !== input.activityId) }));
    }),
  shareTrip: (_: unknown, { input: { tripId, ...shownToGuests } }: Input<Shown & { tripId: string }>, context: Context) =>
    change(context, tripId, (trip) => ({ ...trip, share: { ...shownToGuests, address: trip.share?.address ?? newAddress() } })),
  stopSharingTrip: (_: unknown, { tripId }: { tripId: string }, context: Context) => change(context, tripId, (trip) => ({ ...trip, share: null })),
  removeTrip: (_: unknown, { id }: { id: string }, { session }: Context) => {
    kept.set(session, tripsOf(session).filter((t) => t.id !== id));
    return { removedId: id, userErrors: [] };
  },
};

const newAddress = () => Buffer.from(crypto.getRandomValues(new Uint8Array(17))).toString('base64url').slice(0, 22);
const GUESTS = /^\/trip\/([\w-]{22})(?:\/day\/\d{1,3}|\/(data|sights)|\/photos\/([0-9a-f]{32})(\/clip)?|\/files\/([0-9a-f]{32}))?$/;
/** A photo's name for guests is not its id. */
const nameFor = (address: string, id: string) => createHash('sha256').update(address + id).digest('hex').slice(0, 32);

/** What guests get of a plan (`plans.ts`): null when it has none, or what was done took its place. `files`: their names there. */
export type PlanForGuests = (session: string, trip: Trip, nameOf: (id: string) => string) => { content: unknown; files: string[]; sights: unknown } | null;

/** What a guest without a login is given at an address below /trip/, whoever's session the trip is in; null: another address. */
export function guestAnswer(path: string, planFor: PlanForGuests): { page: true } | { json: unknown } | { picture: string } | 'clip' | 'file' | 'none' | null {
  const [, address, data, name, isClip, file] = GUESTS.exec(path) ?? [];
  if (address === undefined) return null;
  if (data === undefined && name === undefined && file === undefined) return { page: true };
  const [session, trip] = [...kept].flatMap(([of, trips]) => trips.map((t) => [of, t] as const)).find(([, t]) => t.share?.address === address) ?? [];
  if (session === undefined || !trip?.share) return 'none';
  const plan = planFor(session, trip, (id) => nameFor(address, id));
  if (file !== undefined) return plan?.files.includes(file) ? 'file' : 'none';
  if (data === 'sights') return plan === null ? 'none' : { json: plan.sights };
  const { withPhotos, withNotes } = trip.share;
  const { days, cover, id: _id, isShared: _isShared, share: _share, site: _site, siteSlug: _slug, durationSeconds: _seconds, ...head } = shown(trip, { session: '', origin: '' });
  const hasClip = (id: string) => isVideo(id) && clipOf('', id).clip !== null;
  const isOneDay = trip.from === trip.to;
  const forGuest = ({ id, thumbnailPath: _path, large, alongMeters, ...photo }: Photo) => ({ ...photo, ...(isOneDay && { alongMeters }), id: nameFor(address, id), thumbnail: thumbnails[Number(id.slice(11)) % thumbnails.length], large: large && { id: nameFor(address, id) }, hasClip: hasClip(id) });
  if (name !== undefined) {
    const asked = days.flatMap((d) => d.photos).find((p) => withPhotos && p.large !== null && nameFor(address, p.id) === name);
    if (isClip !== undefined) return asked !== undefined && hasClip(asked.id) ? 'clip' : 'none';
    return asked === undefined ? 'none' : { picture: tripPicture(`/ids/${asked.large!.id}`)! };
  }
  return {
    json: {
      ...head, plan: plan?.content ?? null, text: withNotes ? head.text : null, cover: withPhotos && cover !== null ? forGuest(cover) : null,
      days: days.map(({ startsAt: _s, endsAt: _e, ownTitle: _o, leftOut: _l, photoCount: _c, arePhotosChosen: _a, activities, photos, mainPhotoId, note, ...d }) => ({
        ...d, note: withNotes ? note : null, photos: withPhotos ? photos.map(forGuest) : [], mainPhotoId: withPhotos && mainPhotoId !== null ? nameFor(address, mainPhotoId) : null, activities: activities.map(({ id: _i, places: _p, endedAt, ...a }) => ({ ...a, ...(isOneDay && { endedAt }) })),
      })),
    },
  };
}

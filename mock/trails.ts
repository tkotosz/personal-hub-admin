import { isVideo } from './clips.ts';
import { encoded, type Place } from './polyline.ts';
import { isOnSite, siteFields, siteSource, type ForSite } from './site.ts';
import { thumbnailPathOf } from './thumbnails.ts';
import { tripAdventures, tripForSite } from './trips.ts';

/**
 * Made-up trails in the invented world of Explore. On the Lantern Way are a stage walked in two outings, two stages walked in one,
 * a begun stage and two ahead; one activity most likely was part of it, another only came by, and one was not. Of the Goose Round
 * nothing was done yet, and its first stages are missing. The Duck Round is finished. What is done is measured from the outings, so an answer changes
 * everything it does in the hub. What is changed is kept per session; the session `trips-none` has none.
 */
type Context = { session: string };
type Problem = { path: string[]; code: string; message: string };
type Stage = { number: number; name: string; distanceMeters: number; climbMeters: number; places: Place[]; heights: number[] };
/** From one share of a stage to another, 0 to 1. */
type On = { stage: number; from: number; to: number };
type Activity = { id: string; sport: string; name: string; startedAt: string; hours: number; distanceMeters: number; climb: number; on: On[]; towns: { name: string; isFirst: boolean }[]; summits: { name: string; elevationMeters: number | null }[]; photoCount: number; chosen: number[]; isLikely: boolean };
type Stamp = { name: string; stage: number; at: number };
type Trail = {
  id: string; name: string; kind: 'ON_FOOT' | 'BY_BIKE'; timeZone: string; text: string | null; officialMeters: number | null; coverPhotoId: string | null;
  stages: Stage[]; stamps: Stamp[]; activities: Activity[]; parts: string[]; declined: string[]; notes: Record<string, string>; photos: Record<string, number[]>; mainPhotos?: Record<string, string | null>;
};

const [MILL, GEESE, FERN, QUINCE, HILL, COPPER, SEA] = [[45.1, 5.2], [45.2, 5.38], [45.32, 5.58], [45.36, 5.75], [45.46, 5.98], [45.38, 6.2], [45.3, 6.5]] as [number, number][];

function stage(number: number, name: string, km: number, climb: number, [a, b]: [number, number], [c, d]: [number, number], from: number, to: number, top: number): Stage {
  const last = km * 10;
  const places = Array.from({ length: last + 1 }, (_, i) => {
    const share = i / last;
    const aside = 0.02 * Math.sin(Math.PI * share) * (Math.sin(share * 11) + 0.3 * Math.sin(share * 37));
    return { latitude: a + (c - a) * share + aside, longitude: b + (d - b) * share + aside / 2 };
  });
  const heights = places.map((_, i) => Math.round(from + (to - from) * (i / last) + top * Math.sin((Math.PI * i) / last) ** 2 + 18 * Math.sin(i / 7)));
  return { number, name, distanceMeters: km * 1000, climbMeters: climb, places, heights };
}
const quiet = { towns: [], summits: [], photoCount: 0, chosen: [], isLikely: true };

const LANTERN: Trail = {
  id: 'lantern', name: 'The Lantern Way', kind: 'ON_FOOT', timeZone: 'Europe/Paris', officialMeters: 128_000, coverPhotoId: 'w3-12',
  text: 'From the old mill to the sea, a few days every year.\nThe stamps are described on https://lanterns.example.com.',
  stages: [
    stage(1, 'Old Mill – Three Geese', 18, 420, MILL, GEESE, 210, 320, 90),
    stage(2, 'Three Geese – Fernhollow', 22, 610, GEESE, FERN, 320, 380, 160),
    stage(3, 'Fernhollow – Quince', 15, 280, FERN, QUINCE, 380, 410, 60),
    stage(4, 'Quince – Kettle Hill', 24, 1130, QUINCE, HILL, 410, 1290, 40),
    stage(5, 'Kettle Hill – Copperton', 20, 260, HILL, COPPER, 1290, 240, 0),
    stage(6, 'Copperton – Harbor of Lanterns', 26, 540, COPPER, SEA, 240, 5, 180),
  ],
  stamps: [
    { name: 'The old mill', stage: 1, at: 0 }, { name: 'Bakery', stage: 1, at: 0.5 }, { name: 'Three Geese', stage: 1, at: 1 },
    { name: 'Lookout tower', stage: 2, at: 0.6 }, { name: 'Fernhollow', stage: 3, at: 0 }, { name: 'Quince', stage: 4, at: 0 },
    { name: 'Fog Hut', stage: 4, at: 0.7 }, { name: 'Kettle Hill', stage: 5, at: 0 }, { name: 'Copperton', stage: 6, at: 0 }, { name: 'Lighthouse', stage: 6, at: 1 },
  ],
  activities: [
    { ...quiet, id: 'w1', sport: 'hiking', name: 'First steps', startedAt: '2025-09-14T07:30:00.000Z', hours: 3, distanceMeters: 10_400, climb: 260, on: [{ stage: 1, from: 0, to: 0.55 }], photoCount: 40, chosen: [3, 17] },
    { ...quiet, id: 'w2', sport: 'walking', name: 'On from the bakery', startedAt: '2025-10-04T08:00:00.000Z', hours: 4, distanceMeters: 14_900, climb: 240, on: [{ stage: 1, from: 0.48, to: 1 }], towns: [{ name: 'Three Geese', isFirst: true }] },
    { ...quiet, id: 'w3', sport: 'hiking', name: 'Two stages in a day', startedAt: '2026-03-08T05:40:00.000Z', hours: 11, distanceMeters: 38_100, climb: 905, on: [{ stage: 2, from: 0, to: 1 }, { stage: 3, from: 0, to: 1 }], towns: [{ name: 'Fernhollow', isFirst: true }, { name: 'Three Geese', isFirst: false }, { name: 'Quince', isFirst: true }], summits: [{ name: 'Owl Rock', elevationMeters: 548 }], photoCount: 120, chosen: [4, 12, 31, 55, 78, 101] },
    { ...quiet, id: 'w4', sport: 'hiking', name: 'Into the fog', startedAt: '2026-04-18T06:00:00.000Z', hours: 5, distanceMeters: 19_800, climb: 470, on: [{ stage: 4, from: 0, to: 0.4 }], photoCount: 12, chosen: [0, 1, 2, 5] },
    { ...quiet, id: 'c1', sport: 'hiking', name: 'Down to Copperton', startedAt: '2026-05-23T07:00:00.000Z', hours: 5, distanceMeters: 20_600, climb: 180, on: [{ stage: 5, from: 0, to: 1 }], photoCount: 20, chosen: [2, 9] },
    { ...quiet, id: 'c2', sport: 'running', name: 'Along the river', startedAt: '2026-06-02T15:00:00.000Z', hours: 2, distanceMeters: 17_000, climb: 210, on: [{ stage: 6, from: 0.2, to: 0.5 }], isLikely: false },
    { ...quiet, id: 'c3', sport: 'running', name: 'Evening run', startedAt: '2025-11-02T16:00:00.000Z', hours: 1, distanceMeters: 8_200, climb: 60, on: [{ stage: 1, from: 0, to: 0.2 }], isLikely: false },
  ],
  parts: ['w1', 'w2', 'w3', 'w4'], declined: ['c3'], notes: { w3: 'Up before the owls. The last hour was in the dark, and nobody minded.' }, photos: {},
};
const GOOSE: Trail = {
  id: 'goose', name: 'The Goose Round', kind: 'BY_BIKE', timeZone: 'Europe/Paris', officialMeters: null, coverPhotoId: null, text: null,
  stages: [stage(3, 'Fernhollow', 41, 350, FERN, HILL, 380, 900, 120), stage(4, 'Kettle Hill', 38, 210, HILL, COPPER, 900, 240, 60), stage(5, 'Copperton', 55, 480, COPPER, SEA, 240, 5, 140)],
  stamps: [], activities: [], parts: [], declined: [], notes: {}, photos: {},
};

const DUCK: Trail = {
  id: 'duck', name: 'The Duck Round', kind: 'BY_BIKE', timeZone: 'Europe/Paris', officialMeters: null, coverPhotoId: null, text: null,
  stages: [stage(1, 'Old Mill – Fernhollow', 45, 300, MILL, FERN, 210, 380, 60), stage(2, 'Fernhollow – Quince – Harbor of Lanterns', 60, 420, FERN, SEA, 380, 5, 90)],
  stamps: [], parts: ['d1'], declined: [], notes: {}, photos: {},
  activities: [{ ...quiet, id: 'd1', sport: 'cycling', name: 'All of it at once', startedAt: '2024-06-08T05:00:00.000Z', hours: 9, distanceMeters: 108_000, climb: 760, on: [{ stage: 1, from: 0, to: 1 }, { stage: 2, from: 0, to: 0.9 }] }],
};

/** A stage of the Lantern Way, whose points are 100 meters apart: what is planned on it is cut from it. */
export const lanternStage = (number: number): Pick<Stage, 'places' | 'heights'> => stageOf(LANTERN, number);

const PHOTO = /^(\w+)-(\d+)$/;
const takenAt = (a: Activity, i: number) => new Date(Date.parse(a.startedAt) + ((i + 0.5) / a.photoCount) * a.hours * 3_600_000).toISOString();

/** For the picker: every photo of an outing, the latest first; null for other moments. */
export function photosOfOuting(from: string | undefined) {
  const activity = LANTERN.activities.find((a) => a.startedAt === from);
  if (activity === undefined) return null;
  return Array.from({ length: activity.photoCount }, (_, i) => ({
    id: `${activity.id}-${i}`, link: `https://photos.google.com/photo/example-${activity.id}-${i}`, fileName: `TRAIL_${i}.jpg`, kind: isVideo(`${activity.id}-${i}`) ? 'VIDEO' : 'PHOTO', takenAt: takenAt(activity, i),
    description: null, durationSeconds: isVideo(`${activity.id}-${i}`) ? 6 : null, thumbnailPath: thumbnailPathOf(`${activity.id}-${i}`),
  })).reverse();
}

const pointOf = (s: Stage, share: number) => Math.round(share * (s.places.length - 1));
const stageOf = (trail: Trail, number: number) => trail.stages.find((s) => s.number === number)!;
const startOf = (trail: Trail, number: number) => trail.stages.filter((s) => s.number < number).reduce((sum, s) => sum + s.distanceMeters, 0);
const metersOn = (trail: Trail, a: Activity) => a.on.reduce((sum, { stage: n, from, to }) => sum + (to - from) * stageOf(trail, n).distanceMeters, 0);
const placesOf = (trail: Trail, a: Activity) => a.on.flatMap(({ stage: n, from, to }) => stageOf(trail, n).places.slice(pointOf(stageOf(trail, n), from), pointOf(stageOf(trail, n), to) + 1));

/** The parts of a stage the outings did, those that meet as one. */
function doneParts(trail: Trail, s: Stage) {
  const parts: { from: number; to: number }[] = [];
  const all = trail.activities.filter((a) => trail.parts.includes(a.id)).flatMap((a) => a.on).filter((on) => on.stage === s.number);
  for (const { from, to } of all.map((on) => ({ from: pointOf(s, on.from), to: pointOf(s, on.to) })).sort((a, b) => a.from - b.from)) {
    const before = parts.at(-1);
    if (before !== undefined && from <= before.to) before.to = Math.max(before.to, to);
    else parts.push({ from, to });
  }
  return parts;
}

function photo(trail: Trail, a: Activity, i: number) {
  // along its stages one after the other
  const at = ((i + 0.5) / a.photoCount) * a.on.length;
  const on = a.on[Math.floor(at)];
  const share = on.from + (on.to - on.from) * (at % 1);
  const s = stageOf(trail, on.stage);
  const isUpright = i % 5 === 1;
  // one says nothing about where it was
  const isLost = i === 78;
  return {
    photo: { id: `${a.id}-${i}`, takenAt: takenAt(a, i), isVideo: isVideo(`${a.id}-${i}`), caption: null, position: isLost ? null : s.places[pointOf(s, share)], width: isUpright ? 1067 : 1600, height: isUpright ? 1600 : 1067, thumbnailPath: thumbnailPathOf(`${a.id}-${i}`), large: { id: `trip-picture-${i}` } },
    stage: isLost ? null : s.number, alongMeters: isLost ? null : startOf(trail, s.number) + share * s.distanceMeters,
  };
}

const shownOf = (trail: Trail, a: Activity) => (trail.photos[a.id] ?? a.chosen).map((i) => `${a.id}-${i}`);

function shown(trail: Trail, session: string) {
  const stages = trail.stages.map(({ places, ...s }) => {
    const parts = doneParts(trail, { places, ...s });
    return { ...s, route: encoded(places), doneParts: parts, isDone: parts.reduce((sum, p) => sum + p.to - p.from, 0) >= 0.8 * (places.length - 1) };
  });
  const outings = trail.activities.filter((a) => trail.parts.includes(a.id)).toSorted((a, b) => a.startedAt.localeCompare(b.startedAt)).map((a) => ({
    activity: { id: a.id, sport: a.sport, name: a.name, startedAt: a.startedAt, durationSeconds: a.hours * 3600, distanceMeters: a.distanceMeters, elevationGainMeters: a.climb },
    day: a.startedAt.slice(0, 10), note: trail.notes[a.id] ?? null, stages: a.on.map((on) => on.stage), onTrailMeters: metersOn(trail, a), towns: a.towns, summits: a.summits,
    photos: (trail.photos[a.id] ?? a.chosen).map((i) => photo(trail, a, i)), photoCount: a.photoCount, arePhotosChosen: a.id in trail.photos,
    mainPhotoId: shownOf(trail, a).find((id) => id === trail.mainPhotos?.[a.id]) ?? null,
  }));
  const distanceMeters = trail.stages.reduce((sum, s) => sum + s.distanceMeters, 0);
  const doneMeters = stages.reduce((sum, s) => sum + (s.isDone ? s.distanceMeters : (s.doneParts.reduce((all, p) => all + p.to - p.from, 0) / (s.heights.length - 1)) * s.distanceMeters), 0);
  const photos = outings.flatMap((o) => o.photos.map((p) => p.photo));
  return {
    id: trail.id, name: trail.name, kind: trail.kind, timeZone: trail.timeZone, text: trail.text, officialMeters: trail.officialMeters, distanceMeters, doneMeters,
    state: outings.length === 0 ? 'PLANNED' : stages.every((s) => s.isDone) ? 'FINISHED' : 'ONGOING',
    cover: photos.find((p) => p.id === trail.coverPhotoId) ?? photos[0] ?? null, stages, outings,
    ...siteFields(session, { ...trail, firstDay: outings[0]?.day ?? null }), siteSource: siteSource(session, trail.id),
    stamps: trail.stamps.map(({ name, stage: n, at }) => {
      const s = stageOf(trail, n);
      const point = pointOf(s, at);
      const by = outings.find((o) => trail.activities.find((a) => a.id === o.activity.id)!.on.some((on) => on.stage === n && pointOf(s, on.from) <= point && point <= pointOf(s, on.to)));
      return { name, ...s.places[point], stage: n, alongMeters: startOf(trail, n) + at * s.distanceMeters, stampedOn: by?.day ?? null };
    }),
    asked: trail.activities.filter((a) => !trail.parts.includes(a.id) && !trail.declined.includes(a.id)).map((a) => ({
      id: a.id, sport: a.sport, name: a.name, day: a.startedAt.slice(0, 10), startedAt: a.startedAt, distanceMeters: a.distanceMeters, route: [encoded(placesOf(trail, a))],
      share: Math.min(1, metersOn(trail, a) / a.distanceMeters), onTrailMeters: metersOn(trail, a), stages: a.on.map((on) => on.stage), isLikely: a.isLikely,
    })),
    declined: trail.activities.filter((a) => trail.declined.includes(a.id)).map(({ id, sport, name, startedAt, distanceMeters: meters }) => ({ id, sport, name, startedAt, distanceMeters: meters })),
  };
}

const kept = new Map<string, Trail[]>();
export function trailsOf(session: string): Trail[] {
  const own = kept.get(session) ?? (session === 'trips-none' ? [] : [LANTERN, GOOSE, DUCK]);
  kept.set(session, own);
  return own;
}
function change({ session }: Context, id: string, to: (trail: Trail) => Trail | Problem) {
  const trail = trailsOf(session).find((t) => t.id === id);
  if (trail === undefined) return { trail: null, userErrors: [{ path: ['id'], code: 'NOT_FOUND', message: 'There is no such trail.' }] };
  const changed = to(trail);
  if (!('id' in changed)) return { trail: null, userErrors: [changed] };
  kept.set(session, trailsOf(session).map((t) => (t.id === id ? changed : t)));
  return { trail: shown(changed, session), userErrors: [] };
}

/** For the owner's site: the trip or trail with this id, null when there is none. A trail nothing was done of can be there, too. */
export function findForSite(session: string, id: string): (ForSite & { suggested: string }) | null {
  const trail = trailsOf(session).find((t) => t.id === id);
  if (trail === undefined) return tripForSite(session, id);
  return {
    id, kind: 'trail', hasSomething: true, suggested: shown(trail, session).siteSlug,
    settle: (seen) => {
      const suggested = trail.activities.filter((a) => trail.parts.includes(a.id)).map((a) => [a.id, a.chosen.filter((i) => seen.includes(`${a.id}-${i}`))] as const);
      const photos = { ...Object.fromEntries(suggested.filter(([, those]) => those.length > 0)), ...trail.photos };
      kept.set(session, trailsOf(session).map((t) => (t.id === id ? { ...t, photos } : t)));
    },
  };
}

function adventure(trail: Trail, session: string) {
  const { id, name, kind, distanceMeters, doneMeters, stages, outings, state, cover } = shown(trail, session);
  return {
    id, name, trail: { kind, distanceMeters, doneMeters, stageCount: stages.length, doneStageCount: stages.filter((s) => s.isDone).length },
    from: outings[0]?.day ?? null, to: outings.at(-1)?.day ?? null, state, cover, isShared: false, isOnSite: isOnSite(session, id),
  };
}

type Input<T> = { input: T };
type Changes = { id: string; name?: string; text?: string; officialMeters?: number; coverPhotoId?: string };

export const trailQueries = {
  /** What nothing was done of yet comes first. */
  adventures: (_: unknown, _arguments: unknown, { session }: Context) => [...tripAdventures(session), ...trailsOf(session).map((t) => adventure(t, session))].sort((a, b) => (b.to ?? '9').localeCompare(a.to ?? '9')),
  trail: (_: unknown, { id }: { id: string }, { session }: Context) => {
    const trail = trailsOf(session).find((t) => t.id === id);
    return trail === undefined ? null : shown(trail, session);
  },
};

export const trailMutations = {
  /** Every file is the way of the Goose Round. */
  createTrail: (_: unknown, { input: { fileId: _file, ...words } }: Input<{ name: string; kind: Trail['kind']; timeZone: string; fileId: string }>, { session }: Context) => {
    const trail: Trail = { ...GOOSE, ...words, id: crypto.randomUUID() };
    kept.set(session, [...trailsOf(session), trail]);
    return { trail: shown(trail, session), userErrors: [] };
  },
  changeTrail: (_: unknown, { input: { id, text, officialMeters, ...changes } }: Input<Changes>, context: Context) =>
    change(context, id, (trail) => ({ ...trail, ...changes, text: text === undefined ? trail.text : text.trim() || null, officialMeters: officialMeters === undefined ? trail.officialMeters : officialMeters || null })),
  /** A file for a trail nothing was done of has a stage less than before; for any other there is no way in it. */
  drawTrail: (_: unknown, { input: { trailId } }: Input<{ trailId: string; fileId: string }>, context: Context) => {
    if (trailsOf(context.session).find((t) => t.id === trailId)?.parts.length !== 0) return { trail: null, userErrors: [{ path: ['fileId'], code: 'NOT_A_TRAIL', message: 'There is no track with heights in this file.' }] };
    return change(context, trailId, (trail) => ({ ...trail, stages: trail.stages.slice(0, -1) }));
  },
  answerTrailActivity: (_: unknown, { input: { trailId, activityId, isPart } }: Input<{ trailId: string; activityId: string; isPart: boolean }>, context: Context) =>
    change(context, trailId, (trail) => {
      const without = (ids: string[]) => ids.filter((id) => id !== activityId);
      return { ...trail, parts: isPart ? [...without(trail.parts), activityId] : without(trail.parts), declined: isPart ? without(trail.declined) : [...without(trail.declined), activityId] };
    }),
  noteTrailOuting: (_: unknown, { input: { trailId, activityId, note } }: Input<{ trailId: string; activityId: string; note: string }>, context: Context) =>
    change(context, trailId, (trail) => {
      const { [activityId]: _before, ...others } = trail.notes;
      return { ...trail, notes: note.trim() === '' ? others : { ...others, [activityId]: note.trim() } };
    }),
  chooseTrailPhotos: (_: unknown, { input: { trailId, activityId, photoIds } }: Input<{ trailId: string; activityId: string; photoIds: string[] }>, context: Context) =>
    change(context, trailId, (trail) => ({ ...trail, photos: { ...trail.photos, [activityId]: photoIds.map((id) => Number(PHOTO.exec(id)![2])).sort((a, b) => a - b) } })),
  /** As the main photo of a day of a trip. */
  chooseOutingMainPhoto: (_: unknown, { input: { trailId, activityId, photoId } }: Input<{ trailId: string; activityId: string; photoId?: string | null }>, context: Context) =>
    change(context, trailId, (trail) => {
      const outing = trail.activities.find((a) => a.id === activityId && trail.parts.includes(a.id));
      if (outing === undefined) return { path: ['activityId'], code: 'NOT_PART', message: 'This activity is not part of the trail.' };
      if (photoId != null && !shownOf(trail, outing).includes(photoId)) return { path: ['photoId'], code: 'NOT_OF_OUTING', message: 'This photo is not among those shown of this outing.' };
      return { ...trail, mainPhotos: { ...trail.mainPhotos, [activityId]: photoId ?? null } };
    }),
  removeTrail: (_: unknown, { id }: { id: string }, { session }: Context) => {
    kept.set(session, trailsOf(session).filter((t) => t.id !== id));
    return { removedId: id, userErrors: [] };
  },
};

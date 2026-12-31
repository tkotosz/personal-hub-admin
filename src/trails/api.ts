import { graphql, type UserError } from '../api.ts';
import type { LeftOut, TripPhoto } from '../trips/api.ts';

export type TrailKind = 'ON_FOOT' | 'BY_BIKE';
export type AdventureState = 'PLANNED' | 'ONGOING' | 'FINISHED';

/** From one point of a stage to another, both in it. */
export type StagePart = { from: number; to: number };

export type TrailStage = {
  /** The first one need not be 1. */
  number: number;
  name: string;
  distanceMeters: number;
  climbMeters: number;
  isDone: boolean;
  doneParts: StagePart[];
  /** Encoded: points the same distance apart, about 100 meters. */
  route: string;
  /** At each of these points. */
  heights: number[];
};

/** `alongMeters`: from the trail's start. */
export type TrailStamp = { name: string; latitude: number; longitude: number; stage: number; alongMeters: number; stampedOn: string | null };

/** `stage` is null when it was not taken by the trail, or nobody knows where. */
export type TrailPhoto = { photo: TripPhoto; stage: number | null; alongMeters: number | null };

export type TrailOuting = {
  activity: { id: string; sport: string; name: string; startedAt: string; durationSeconds: number; distanceMeters: number; elevationGainMeters: number | null };
  day: string;
  note: string | null;
  /** The numbers of the stages it was about; none when it was not on the trail as it is drawn now. */
  stages: number[];
  onTrailMeters: number;
  towns: { name: string; isFirst: boolean }[];
  summits: { name: string; elevationMeters: number | null }[];
  photos: TrailPhoto[];
  /** All that were taken on it. */
  photoCount: number;
};

/** An activity that may be part of the trail. */
export type Candidate = {
  id: string;
  sport: string;
  name: string;
  day: string;
  distanceMeters: number;
  route: string[];
  /** How much of its way was on the trail, 0 to 1. */
  share: number;
  stages: number[];
  isLikely: boolean;
};

export type Declined = LeftOut & { startedAt: string };

export type Trail = {
  id: string;
  name: string;
  kind: TrailKind;
  state: AdventureState;
  timeZone: string;
  text: string | null;
  distanceMeters: number;
  officialMeters: number | null;
  doneMeters: number;
  cover: { id: string } | null;
  stages: TrailStage[];
  stamps: TrailStamp[];
  outings: TrailOuting[];
  asked: Candidate[];
  declined: Declined[];
};

/** What an answer changes: all but the line, which is most of a trail. */
export type Done = Pick<Trail, 'state' | 'doneMeters' | 'cover' | 'outings' | 'asked' | 'declined'> & {
  stages: Pick<TrailStage, 'number' | 'isDone' | 'doneParts'>[];
  stamps: Pick<TrailStamp, 'stampedOn'>[];
};
export type TrailHead = Pick<Trail, 'name' | 'text' | 'officialMeters' | 'cover'>;
export type TrailAnswer<T> = { trail: T | null; userErrors: UserError[] };

const PHOTO = 'photo { id takenAt isVideo caption position { latitude longitude } width height thumbnail large { id } } stage alongMeters';
const OUTINGS = `outings {
    activity { id sport name startedAt durationSeconds distanceMeters elevationGainMeters } day note stages onTrailMeters photoCount
    towns { name isFirst } summits { name elevationMeters } photos { ${PHOTO} }
  }`;
const ANSWERS = `state doneMeters cover { id } ${OUTINGS}
  asked { id sport name day distanceMeters route share stages isLikely }
  declined { id sport name startedAt distanceMeters }`;
const DONE = `${ANSWERS} stages { number isDone doneParts { from to } } stamps { stampedOn }`;
const HEAD = 'name text officialMeters cover { id }';
const TRAIL = `id kind timeZone distanceMeters ${HEAD} ${ANSWERS}
  stages { number name distanceMeters climbMeters isDone doneParts { from to } route heights }
  stamps { name latitude longitude stage alongMeters stampedOn }`;
const ERRORS = 'userErrors { path code message }';

/** Null when there is none with this id. */
export async function loadTrail(token: string, id: string): Promise<Trail | null> {
  return (await graphql<{ trail: Trail | null }>(token, `query Trail($id: ID!) { trail(id: $id) { ${TRAIL} } }`, { id })).trail;
}

/** One mutation with an input; `asks` is what of the trail comes back. */
async function change<T>(token: string, field: string, type: string, input: object, asks: string): Promise<TrailAnswer<T>> {
  const name = field.charAt(0).toUpperCase() + field.slice(1);
  const query = `mutation ${name}($input: ${type}!) { ${field}(input: $input) { trail { ${asks} } ${ERRORS} } }`;
  return (await graphql<Record<string, TrailAnswer<T>>>(token, query, { input }))[field];
}

export type NewTrail = { name: string; kind: TrailKind; timeZone: string; fileId: string };
export const createTrail = (token: string, trail: NewTrail) => change<{ id: string }>(token, 'createTrail', 'CreateTrailInput', trail, 'id');

/** What is left out stays as it is; `officialMeters` 0 takes it away. */
export type TrailChanges = { name?: string; text?: string; officialMeters?: number; coverPhotoId?: string };
export const changeTrail = (token: string, id: string, changes: TrailChanges) => change<TrailHead>(token, 'changeTrail', 'ChangeTrailInput', { id, ...changes }, HEAD);

/** Another line: everything is measured again. */
export const drawTrail = (token: string, trailId: string, fileId: string) => change<Trail>(token, 'drawTrail', 'DrawTrailInput', { trailId, fileId }, TRAIL);

export const answerTrailActivity = (token: string, trailId: string, activityId: string, isPart: boolean) =>
  change<Done>(token, 'answerTrailActivity', 'AnswerTrailActivityInput', { trailId, activityId, isPart }, DONE);

export type Outings = Pick<Trail, 'outings' | 'cover'>;
const WITH_COVER = `cover { id } ${OUTINGS}`;
export const noteTrailOuting = (token: string, trailId: string, activityId: string, note: string) => change<Outings>(token, 'noteTrailOuting', 'NoteTrailOutingInput', { trailId, activityId, note }, WITH_COVER);
export const chooseTrailPhotos = (token: string, trailId: string, activityId: string, photoIds: string[]) =>
  change<Outings>(token, 'chooseTrailPhotos', 'ChooseTrailPhotosInput', { trailId, activityId, photoIds }, WITH_COVER);

export async function removeTrail(token: string, id: string): Promise<{ userErrors: UserError[] }> {
  return (await graphql<{ removeTrail: { userErrors: UserError[] } }>(token, `mutation RemoveTrail($id: ID!) { removeTrail(id: $id) { ${ERRORS} } }`, { id })).removeTrail;
}

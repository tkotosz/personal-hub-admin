import type { LakeListed, LakeShown, LapShown, LapSumsShown } from '@tkotosz/adventure-kit/lakes';
import { graphql, type UserError } from '../api.ts';
import type { Spot } from '../ideas/api.ts';
import { SITE, type OnSite } from '../site/api.ts';
import { PICTURES, type TripPhoto } from '../trips/api.ts';
import { listInWords } from './words.ts';

/** The place to visit a lake is, in explore. */
export type LakeSpot = Pick<Spot, 'id' | 'note' | 'been' | 'references'>;

/** What the list is called, and whether it is on the owner's site. */
export type ListWords = { title: string; text: string | null; isOnSite: boolean };
export type ListHead = ListWords & {
  /** Where it is on the owner's site; null when the hub has none. */
  siteUrl: string | null;
};
export type ListedLake = LakeListed & { id: string; spot: LakeSpot | null };
/** The longest loop first. */
export type LakeList = ListHead & { lakes: ListedLake[] };

export type Lap = LapShown & {
  id: string;
  /** When a photo was taken that can be chosen for it. */
  startsAt: string;
  endsAt: string;
  isOffSite: boolean;
  photos: TripPhoto[];
  /** All that were taken on it. */
  photoCount: number;
};
/** What the owner said was no lap. */
export type LeftOutLap = Pick<Lap, 'id' | 'name' | 'from' | 'to' | 'distanceMeters'>;
export type Lake = Omit<LakeShown, 'laps'> &
  OnSite & {
    id: string;
    name: string;
    timeZone: string;
    /** Whether it has a page on the owner's site. */
    hasPage: boolean;
    spot: LakeSpot | null;
    laps: Lap[];
    leftOut: LeftOutLap[];
  };

/** For the cards: what there is of each, without a line. */
export type LakeCards = { title: string; lakes: { id: string; name: string; hasPage: boolean; loopMeters: number; sums: Pick<LapSumsShown, 'count' | 'fastestSeconds'> }[] };

/** What another lap, or one less, changes of a lake. */
export type Counted = Pick<Lake, 'way' | 'sums' | 'laps' | 'leftOut'>;
/** The laps with their photos, and nothing else of them. */
export type WithPhotos = { laps: Pick<Lap, 'id' | 'photos' | 'photoCount'>[] };
export type LakeAnswer<T> = { lake: T | null; userErrors: UserError[] };

const ERRORS = 'userErrors { path code message }';
const SUMS = 'sums { count distanceMeters durationSeconds fastestSeconds elevationGainMeters firstFrom firstTo lastTo rideMeters }';
const SPOT = 'spot { id note been references { id url title site addedAt } }';
const HEAD = 'title text isOnSite siteUrl';
const PHOTOS = `photoCount photos { id takenAt isVideo caption position { latitude longitude } width height ${PICTURES} }`;
const COUNTED = `way ${SUMS} leftOut { id name from to distanceMeters }
  laps { id name from to dayCount startsAt endsAt distanceMeters durationSeconds elevationGainMeters rideMeters route isFastest notFastestBecause isOffSite ${PHOTOS} }`;

export const loadLakes = async (token: string): Promise<LakeList> =>
  (await graphql<{ lakes: LakeList }>(token, `query Lakes { lakes { ${HEAD} lakes { id name loopMeters outline way ${SUMS} ${SPOT} } } }`)).lakes;

export const loadLakeCards = async (token: string): Promise<LakeCards> =>
  (await graphql<{ lakes: LakeCards }>(token, 'query LakeCards { lakes { title lakes { id name hasPage loopMeters sums { count fastestSeconds } } } }')).lakes;

/** Null when there is none with this id. */
export async function loadLake(token: string, id: string): Promise<Lake | null> {
  return (await graphql<{ lake: Lake | null }>(token, `query Lake($id: ID!) { lake(id: $id) { id name timeZone text loopMeters outline hasPage ${SPOT} ${SITE} ${COUNTED} } }`, { id })).lake;
}

/** False: it was none. True: it was one after all. */
export async function changeLap(token: string, lakeId: string, lapId: string, isLap: boolean): Promise<LakeAnswer<Counted>> {
  const query = `mutation ChangeLap($input: ChangeLapInput!) { changeLap(input: $input) { lake { ${COUNTED} } ${ERRORS} } }`;
  return (await graphql<{ changeLap: LakeAnswer<Counted> }>(token, query, { input: { lakeId, lapId, isLap } })).changeLap;
}

export async function chooseLapPhotos(token: string, lakeId: string, lapId: string, photoIds: string[]): Promise<LakeAnswer<WithPhotos>> {
  const query = `mutation ChooseLapPhotos($input: ChooseLapPhotosInput!) { chooseLapPhotos(input: $input) { lake { laps { id ${PHOTOS} } } ${ERRORS} } }`;
  return (await graphql<{ chooseLapPhotos: LakeAnswer<WithPhotos> }>(token, query, { input: { lakeId, lapId, photoIds } })).chooseLapPhotos;
}

export async function saveLakeList(token: string, words: ListWords): Promise<{ lakes: ListHead | null; userErrors: UserError[] }> {
  const query = `mutation SaveLakeList($input: SaveLakeListInput!) { saveLakeList(input: $input) { lakes { ${HEAD} } ${ERRORS} } }`;
  const { saveLakeList: answer } = await graphql<{ saveLakeList: { lakes: ListHead | null; userErrors: UserError[] } }>(token, query, { input: words });
  return { ...answer, userErrors: answer.userErrors.map(listInWords) };
}

export async function removeLake(token: string, id: string): Promise<{ userErrors: UserError[] }> {
  return (await graphql<{ removeLake: { userErrors: UserError[] } }>(token, `mutation RemoveLake($id: ID!) { removeLake(id: $id) { ${ERRORS} } }`, { id })).removeLake;
}

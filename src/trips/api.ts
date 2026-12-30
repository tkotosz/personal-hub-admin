import { graphql, type UserError } from '../api.ts';
import type { Sky, Wind } from '../weather/api.ts';

/** WebP in Base64, at most 400 pixels, and the file of the large one (1600), null until it is made. */
type Pictures = { thumbnail: string | null; large: { id: string } | null };

export type TripSummary = { id: string; name: string; from: string; to: string; cover: Pictures | null; isShared: boolean };

export type TripPhoto = Pictures & {
  id: string;
  takenAt: string;
  isVideo: boolean;
  caption: string | null;
  /** Null when neither the photo nor an activity knows where it was taken. */
  position: { latitude: number; longitude: number } | null;
  width: number | null;
  height: number | null;
};

export type TripActivity = {
  id: string;
  sport: string;
  name: string;
  startedAt: string;
  durationSeconds: number;
  distanceMeters: number;
  /** Encoded lines; none without positions. */
  route: string[];
  /** 100 places the same distance apart; none when not known. */
  heights: number[];
};

export type LeftOut = { id: string; sport: string; name: string; distanceMeters: number };

export type TripDay = {
  number: number;
  day: string;
  /** Its two midnights in the trip's time zone. */
  startsAt: string;
  endsAt: string;
  /** What the owner called it, else the name of its longest activity. */
  title: string | null;
  ownTitle: string | null;
  note: string | null;
  activities: TripActivity[];
  leftOut: LeftOut[];
  /** Of its longest activity. */
  sport: string | null;
  distanceMeters: number;
  durationSeconds: number;
  elevationGainMeters: number;
  weather: { temperatureCelsius: number; lowestCelsius: number; highestCelsius: number; sky: Sky; daylight: boolean; wind: Wind } | null;
  towns: { name: string; isFirst: boolean }[];
  summits: { name: string; isPass: boolean; elevationMeters: number | null; latitude: number; longitude: number; isFirst: boolean }[];
  /** Those on the page. */
  photos: TripPhoto[];
  /** All that were taken on the day. */
  photoCount: number;
};

/** What guests see besides the days: both can be left out. */
export type Shown = { withPhotos: boolean; withNotes: boolean };
/** Everyone with the address sees the trip, without a login. */
export type TripShare = Shown & { url: string };

export type Trip = {
  id: string;
  name: string;
  from: string;
  to: string;
  timeZone: string;
  text: string | null;
  cover: TripPhoto | null;
  days: TripDay[];
  distanceMeters: number;
  elevationGainMeters: number;
  newTownCount: number;
  newSummitCount: number;
  /** Null while only the owner sees it. */
  share: TripShare | null;
};

/** What is left out stays as it is. */
export type TripChanges = { name?: string; from?: string; to?: string; timeZone?: string; text?: string; coverPhotoId?: string };
export type NewTrip = { name: string; from: string; to: string; timeZone: string };

export type Answer<T> = { trip: T | null; userErrors: UserError[] };

const PICTURES = 'thumbnail large { id }';
const SHARE = 'url withPhotos withNotes';
const PHOTO = `id takenAt isVideo caption position { latitude longitude } width height ${PICTURES}`;
const DAY = `number day startsAt endsAt title ownTitle note sport distanceMeters durationSeconds elevationGainMeters photoCount
  activities { id sport name startedAt durationSeconds distanceMeters route heights }
  leftOut { id sport name distanceMeters }
  weather { temperatureCelsius lowestCelsius highestCelsius sky daylight wind { metersPerSecond gustsMetersPerSecond directionDegrees } }
  towns { name isFirst }
  summits { name isPass elevationMeters latitude longitude isFirst }
  photos { ${PHOTO} }`;
const TRIP = `id name from to timeZone text distanceMeters elevationGainMeters newTownCount newSummitCount share { ${SHARE} } cover { ${PHOTO} } days { ${DAY} }`;
const ERRORS = 'userErrors { path code message }';

/** The one that began last first. */
export async function loadTrips(token: string): Promise<TripSummary[]> {
  return (await graphql<{ trips: TripSummary[] }>(token, `query Trips { trips { id name from to isShared cover { ${PICTURES} } } }`)).trips;
}

/** Null when there is none with this id. */
export async function loadTrip(token: string, id: string): Promise<Trip | null> {
  return (await graphql<{ trip: Trip | null }>(token, `query Trip($id: ID!) { trip(id: $id) { ${TRIP} } }`, { id })).trip;
}

/** One mutation with an input; `asks` is what of the trip comes back. */
async function change<T>(token: string, field: string, input: object, asks: string): Promise<Answer<T>> {
  const type = field.charAt(0).toUpperCase() + field.slice(1);
  const data = await graphql<Record<string, Answer<T>>>(token, `mutation ${type}($input: ${type}Input!) { ${field}(input: $input) { trip { ${asks} } ${ERRORS} } }`, { input });
  return data[field];
}

export const createTrip = (token: string, trip: NewTrip) => change<{ id: string }>(token, 'createTrip', trip, 'id');

/** Its words and its cover: the days stay as they are, so they are not asked for. */
export type TripHead = Pick<Trip, 'name' | 'text' | 'cover'>;
export const changeTripHead = (token: string, id: string, changes: TripChanges) => change<TripHead>(token, 'changeTrip', { id, ...changes }, `name text cover { ${PHOTO} }`);
/** With other dates or another time zone the days are others. */
export const changeTrip = (token: string, id: string, changes: TripChanges) => change<Trip>(token, 'changeTrip', { id, ...changes }, TRIP);

export type DayWords = Pick<TripDay, 'number' | 'title' | 'ownTitle' | 'note'>;
export const changeTripDay = (token: string, tripId: string, day: string, words: { title?: string; note?: string }) =>
  change<{ days: DayWords[] }>(token, 'changeTripDay', { tripId, day, ...words }, 'days { number title ownTitle note }');

export const chooseTripPhotos = (token: string, tripId: string, day: string, photoIds: string[]) => change<Trip>(token, 'chooseTripPhotos', { tripId, day, photoIds }, TRIP);

export const leaveOutTripActivity = (token: string, tripId: string, activityId: string, leftOut: boolean) => change<Trip>(token, 'leaveOutTripActivity', { tripId, activityId, leftOut }, TRIP);

/** Only whether it worked: a caption changes nothing else. */
export async function captionTripPhoto(token: string, tripId: string, photoId: string, caption: string): Promise<{ userErrors: UserError[] }> {
  const query = `mutation CaptionTripPhoto($input: CaptionTripPhotoInput!) { captionTripPhoto(input: $input) { ${ERRORS} } }`;
  return (await graphql<{ captionTripPhoto: { userErrors: UserError[] } }>(token, query, { input: { tripId, photoId, caption } })).captionTripPhoto;
}

export type TripShared = Pick<Trip, 'share'>;
/** Of a trip that is shared already, what guests see changes and the address stays. */
export const shareTrip = (token: string, tripId: string, shown: Shown) => change<TripShared>(token, 'shareTrip', { tripId, ...shown }, `share { ${SHARE} }`);

/** Its address ends at once. */
export async function stopSharingTrip(token: string, tripId: string): Promise<Answer<TripShared>> {
  const query = `mutation StopSharingTrip($tripId: ID!) { stopSharingTrip(tripId: $tripId) { trip { share { ${SHARE} } } ${ERRORS} } }`;
  return (await graphql<{ stopSharingTrip: Answer<TripShared> }>(token, query, { tripId })).stopSharingTrip;
}

export async function removeTrip(token: string, id: string): Promise<{ userErrors: UserError[] }> {
  return (await graphql<{ removeTrip: { userErrors: UserError[] } }>(token, `mutation RemoveTrip($id: ID!) { removeTrip(id: $id) { ${ERRORS} } }`, { id })).removeTrip;
}

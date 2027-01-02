import type { Sky, Wind } from '@tkotosz/adventure-kit/words';
import { graphql, type UserError } from '../api.ts';
import { SITE, type OnSite } from '../site/api.ts';

/** The address of the small one (WebP, at most 400 pixels), and the file of the large one (1600), null until it is made. */
export type Pictures = { thumbnailPath: string | null; large: { id: string } | null };

export type TripPhoto = Pictures & {
  id: string;
  takenAt: string;
  isVideo: boolean;
  caption: string | null;
  /** Null when neither the photo nor an activity knows where it was taken. */
  position: { latitude: number; longitude: number } | null;
  /** On a trip of one day: how far along its way, in meters. Null where nobody knows, and on a longer one. */
  alongMeters: number | null;
  width: number | null;
  height: number | null;
};

export type TripActivity = {
  id: string;
  sport: string;
  name: string;
  startedAt: string;
  /** Of its recording, with the pauses; null while that can't be read. */
  endedAt: string | null;
  /** Without the pauses. */
  durationSeconds: number;
  distanceMeters: number;
  /** Encoded lines; none without positions. */
  route: string[];
  /** At places the same distance apart, more of them on a trip of one day; none when not known. */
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
  /** How far down it went; null while that is not known. */
  elevationLossMeters: number | null;
  weather: { temperatureCelsius: number; lowestCelsius: number; highestCelsius: number; sky: Sky; daylight: boolean; wind: Wind } | null;
  towns: { name: string }[];
  summits: { name: string; elevationMeters: number | null; latitude: number; longitude: number }[];
  /** Those on the page. */
  photos: TripPhoto[];
  /** All that were taken on the day. */
  photoCount: number;
  /** False: the hub suggests the ones that are shown. */
  arePhotosChosen: boolean;
  /** The large one of the day, chosen by the owner. */
  mainPhotoId: string | null;
};

/** What guests see besides the days: both can be left out. */
export type Shown = { withPhotos: boolean; withNotes: boolean };
/** Everyone with the address sees the trip, without a login. */
export type TripShare = Shown & { url: string };

export type Trip = OnSite & {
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
  elevationLossMeters: number | null;
  /** Null while only the owner sees it. */
  share: TripShare | null;
};

/** What is left out stays as it is. */
export type TripChanges = { name?: string; from?: string; to?: string; timeZone?: string; text?: string; coverPhotoId?: string };
/** From the ideas it comes from, when there are any; `areDatesSettled` is false while the dates are only a possibility. */
export type NewTrip = { name: string; from: string; to: string; timeZone: string; ideaIds?: string[]; areDatesSettled?: boolean };

export type Answer<T> = { trip: T | null; userErrors: UserError[] };

export const PICTURES = 'thumbnailPath large { id }';
const SHARE = 'url withPhotos withNotes';
const PHOTO = `id takenAt isVideo caption position { latitude longitude } alongMeters width height ${PICTURES}`;
const DAY = `number day startsAt endsAt title ownTitle note sport distanceMeters durationSeconds elevationGainMeters elevationLossMeters photoCount arePhotosChosen mainPhotoId
  activities { id sport name startedAt endedAt durationSeconds distanceMeters route heights }
  leftOut { id sport name distanceMeters }
  weather { temperatureCelsius lowestCelsius highestCelsius sky daylight wind { metersPerSecond gustsMetersPerSecond directionDegrees } }
  towns { name }
  summits { name elevationMeters latitude longitude }
  photos { ${PHOTO} }`;
const TRIP = `id name from to timeZone text distanceMeters elevationGainMeters elevationLossMeters share { ${SHARE} } ${SITE} cover { ${PHOTO} } days { ${DAY} }`;
const ERRORS = 'userErrors { path code message }';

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

/** Its words and its cover, and the address its name would give it: the days stay as they are, so they are not asked for. */
export type TripHead = Pick<Trip, 'name' | 'text' | 'cover' | 'siteSlug'>;
export const changeTripHead = (token: string, id: string, changes: TripChanges) => change<TripHead>(token, 'changeTrip', { id, ...changes }, `name text siteSlug cover { ${PHOTO} }`);
/** With other dates or another time zone the days are others. */
export const changeTrip = (token: string, id: string, changes: TripChanges) => change<Trip>(token, 'changeTrip', { id, ...changes }, TRIP);

/** What changed of a day, by its date: its number is another one when the trip got other dates on another device. */
export type DayChanged = Pick<TripDay, 'day'> & Partial<TripDay>;
export const changeTripDay = (token: string, tripId: string, day: string, words: { title?: string; note?: string }) =>
  change<{ days: DayChanged[] }>(token, 'changeTripDay', { tripId, day, ...words }, 'days { day title ownTitle note }');

export const chooseTripPhotos = (token: string, tripId: string, day: string, photoIds: string[]) => change<Trip>(token, 'chooseTripPhotos', { tripId, day, photoIds }, TRIP);

export const leaveOutTripActivity = (token: string, tripId: string, activityId: string, leftOut: boolean) => change<Trip>(token, 'leaveOutTripActivity', { tripId, activityId, leftOut }, TRIP);

/** Null takes the choice back. */
export const chooseMainPhoto = (token: string, tripId: string, day: string, photoId: string | null) =>
  change<{ days: DayChanged[] }>(token, 'chooseMainPhoto', { tripId, day, photoId }, 'days { day mainPhotoId }');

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

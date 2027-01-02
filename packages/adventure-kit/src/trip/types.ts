import type { PhotoShown } from '../ui/pictures.tsx';
import type { Sky, Wind } from '../words/weather.ts';

/** What a trip's page draws, and no more: an app's own types may have more, and are given as they are. */
export type TripShown = {
  name: string;
  /** Such as 2026-05-01. */
  from: string;
  /** Null while it goes on. */
  to: string | null;
  text: string | null;
  cover: PhotoShown | null;
  days: DayShown[];
  distanceMeters: number;
  elevationGainMeters: number;
  /** How far down it went: null, or left out, where that is not known. */
  elevationLossMeters?: number | null;
  /** Such as Europe/Paris: without it no times are told. */
  timeZone?: string;
};

export type DayShown = {
  number: number;
  day: string;
  title: string | null;
  note: string | null;
  /** Of its longest activity. */
  sport: string | null;
  activities: ActivityShown[];
  distanceMeters: number;
  durationSeconds: number;
  elevationGainMeters: number;
  elevationLossMeters?: number | null;
  weather: { temperatureCelsius: number; lowestCelsius: number; highestCelsius: number; sky: Sky; daylight: boolean; wind: Wind } | null;
  /** All it came through and to, known before or not, in the order they were reached. */
  towns: { name: string }[];
  /** Passes, too. */
  summits: { name: string; elevationMeters: number | null; latitude: number; longitude: number }[];
  photos: PhotoShown[];
  /** The large one, as the owner chose it. Without it the first wide one is large. */
  mainPhotoId?: string | null;
};

export type ActivityShown = {
  sport: string;
  name: string;
  /** Without it the day tells no times. */
  startedAt?: string;
  /** When it ended, with its pauses: null, or left out, where that is not known. Only a trip of one day tells it. */
  endedAt?: string | null;
  /** Without its pauses. */
  durationSeconds: number;
  distanceMeters: number;
  /** Encoded lines; none without positions. */
  route: string[];
  /** At places the same distance apart, however many; none when not known. */
  heights: number[];
};

export type DayOf<T extends TripShown> = T['days'][number];
export type ActivityOf<T extends TripShown> = DayOf<T>['activities'][number];
export type PhotoOf<T extends TripShown> = DayOf<T>['photos'][number];

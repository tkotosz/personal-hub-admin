import type { PhotoShown } from '../ui/pictures.tsx';
import type { Sky } from '../words/weather.ts';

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
  newTownCount: number;
  newSummitCount: number;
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
  weather: { temperatureCelsius: number; lowestCelsius: number; highestCelsius: number; sky: Sky; daylight: boolean } | null;
  towns: { name: string; isFirst: boolean }[];
  summits: { name: string; isPass: boolean; elevationMeters: number | null; latitude: number; longitude: number; isFirst: boolean }[];
  photos: PhotoShown[];
};

export type ActivityShown = {
  sport: string;
  name: string;
  /** Without it the day tells no times. */
  startedAt?: string;
  durationSeconds: number;
  distanceMeters: number;
  /** Encoded lines; none without positions. */
  route: string[];
  /** 100 places the same distance apart; none when not known. */
  heights: number[];
};

export type DayOf<T extends TripShown> = T['days'][number];
export type ActivityOf<T extends TripShown> = DayOf<T>['activities'][number];
export type PhotoOf<T extends TripShown> = DayOf<T>['photos'][number];

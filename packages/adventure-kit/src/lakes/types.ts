import type { PhotoShown } from '../ui/pictures.tsx';

/** What the pages of lakes draw, and no more: an app's own types may have more, and are given as they are. */
export type LakesShown = {
  title: string;
  text: string | null;
  /** In the order they are shown. */
  lakes: LakeListed[];
};

/** The water and the way around it, as encoded lines. */
export type LakeWater = {
  /** Closed. From OpenStreetMap: the views name its contributors. */
  outline: string[];
  /** A lap once there is one, else one suggested. Empty when neither is known. */
  way: string[];
};

export type LakeListed = LakeWater & {
  name: string;
  /** How long the way around is said to be. */
  loopMeters: number;
  sums: LapSumsShown;
};

/** Of all laps. */
export type LapSumsShown = {
  /** 0: still to ride. */
  count: number;
  distanceMeters: number;
  durationSeconds: number;
  /** Null when none was ridden in one day as a ride of its own. */
  fastestSeconds: number | null;
  /** Of the fastest one, else of the last one. Null when nobody knows. */
  elevationGainMeters: number | null;
  /** The days of the first one, such as 2026-05-01. */
  firstFrom: string | null;
  firstTo: string | null;
  /** The last day of the last one. */
  lastTo: string | null;
  /** How long the last ride was, when every lap was a part of a longer one. */
  rideMeters: number | null;
};

/** Without its name: an app says how its page is called. */
export type LakeShown = LakeWater & {
  text: string | null;
  loopMeters: number;
  sums: LapSumsShown;
  /** The first one first. */
  laps: LapShown[];
};

export type LapShown = {
  name: string;
  from: string;
  to: string;
  dayCount: number;
  distanceMeters: number;
  /** Of a part of a longer ride only about. */
  durationSeconds: number;
  elevationGainMeters: number | null;
  /** How long the whole ride was, when the lap was a part of it. */
  rideMeters: number | null;
  isFastest: boolean;
  /** Why it does not count as the fastest. */
  notFastestBecause: string | null;
  /** Encoded. */
  route: string[];
  photos: PhotoShown[];
};

export type LakeOf<T extends LakesShown> = T['lakes'][number];
export type LapOf<T extends LakeShown> = T['laps'][number];
export type LapPhotoOf<T extends LakeShown> = LapOf<T>['photos'][number];

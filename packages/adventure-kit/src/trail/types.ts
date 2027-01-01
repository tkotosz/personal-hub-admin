import type { PhotoShown } from '../ui/pictures.tsx';
import type { TrailKind } from '../words/adventures.ts';

/** What a trail's page draws, and no more: an app's own types may have more, and are given as they are. */
export type TrailShown = {
  name: string;
  kind: TrailKind;
  state: 'PLANNED' | 'ONGOING' | 'FINISHED';
  text: string | null;
  distanceMeters: number;
  /** How long those who made it say it is. */
  officialMeters: number | null;
  doneMeters: number;
  cover: { id: string } | null;
  stages: StageShown[];
  stamps: StampShown[];
  /** The first one first. */
  outings: OutingShown[];
  /** Such as Europe/Paris: without it no times are told. */
  timeZone?: string;
};

/** From one point of a stage to another, both in it. */
export type StagePart = { from: number; to: number };

export type StageShown = {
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

/** `alongMeters`: from the trail's start. `stampedOn`: the day it was got, or passed; null while it is ahead. */
export type StampShown = { name: string; latitude: number; longitude: number; stage: number; alongMeters: number; stampedOn: string | null };

export type OutingShown = {
  activity: { name: string; distanceMeters: number; elevationGainMeters: number | null };
  day: string;
  note: string | null;
  /** The numbers of the stages it was about; none when it was not on the trail as it is drawn now. */
  stages: number[];
  onTrailMeters: number;
  towns: { name: string; isFirst: boolean }[];
  summits: { name: string; elevationMeters: number | null }[];
  photos: TrailPhotoShown[];
  /** The large one, as the owner chose it. Without one in a chapter its first wide photo is large. */
  mainPhotoId?: string | null;
};

/** `stage` is null when it was not taken by the trail, or nobody knows where. */
export type TrailPhotoShown = { photo: PhotoShown; stage: number | null; alongMeters: number | null };

export type OutingOf<T extends TrailShown> = T['outings'][number];
export type TrailPhotoOf<T extends TrailShown> = OutingOf<T>['photos'][number]['photo'];

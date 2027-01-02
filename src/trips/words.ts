import { count, counted } from '@tkotosz/adventure-kit/words';
import type { DoneOuting } from '../trails/api.ts';
import type { TripPlan } from '../plans/api.ts';
import type { DayChanged, Trip, TripDay } from './api.ts';

/** What only the owner's page of a trip says, and what a change makes of the trip: pure, so unit-tested. */
/** `day 2`; the one of a trip of one day has no number. */
export const dayName = ({ days }: Pick<Trip, 'days'>, { number }: Pick<TripDay, 'number'>): string => (days.length === 1 ? 'the day' : `day ${number}`);
export function photosText(day: TripDay): string {
  return day.photoCount === 0 ? 'No photos of this day' : shownText(day.photos.length, day.photoCount);
}
export const shownText = (shown: number, all: number): string => `${count(shown)} of ${counted(all, 'photo', 'photos')} shown`;

/** The trip with what changed of its days. */
export function withDays(trip: Trip, changed: DayChanged[]): Trip {
  const byDate = new Map(changed.map((d) => [d.day, d]));
  return { ...trip, days: trip.days.map((d) => ({ ...d, ...byDate.get(d.day) })) };
}

/** The trip with another caption under a photo: on its day and, when it is the cover, there. */
export function withCaption(trip: Trip, photoId: string, caption: string): Trip {
  const text = caption.trim() === '' ? null : caption.trim();
  return {
    ...trip,
    cover: trip.cover?.id === photoId ? { ...trip.cover, caption: text } : trip.cover,
    days: trip.days.map((d) => (d.photos.some((p) => p.id === photoId) ? { ...d, photos: d.photos.map((p) => (p.id === photoId ? { ...p, caption: text } : p)) } : d)),
  };
}

/** The photos the page shows now, by id. */
export const photosShown = ({ days }: Pick<Trip, 'days'>): string[] => days.flatMap((day) => day.photos.map((photo) => photo.id));

const isOneOf = (outings: DoneOuting[]) => ({ id }: { id: string }) => outings.some(({ activity }) => activity.id === id);
/** Whether something done on the day is one of the `outings` of a trail: its photos and notes are on the trail's page. */
export const isOnTrail = (day: TripDay, outings: DoneOuting[]): boolean => day.activities.some(isOneOf(outings));
/**
 * What the owner wrote or chose for the day itself, an activity that is not on the trail, or photos of a day without an activity
 * (a trail shows only those taken on the way): that is only on the page of the trip.
 */
export const dayHasItsOwn = (day: TripDay, outings: DoneOuting[]): boolean =>
  day.note !== null || day.ownTitle !== null || day.arePhotosChosen || (day.activities.length === 0 ? day.photoCount > 0 : !day.activities.every(isOneOf(outings)));
/** Whether the page of the trip has something that is nowhere else, or others see it. */
export const hasItsOwn = ({ share, site, days }: Pick<Trip, 'share' | 'site' | 'days'>, outings: DoneOuting[]): boolean => share !== null || site !== null || days.some((day) => dayHasItsOwn(day, outings));

/** Whether guests of the trip see its plan: until it is over and something was done on it, as the service `trips` has it. */
export const guestsSeePlan = (plan: Pick<TripPlan, 'trip'> | null, { days }: { days: Pick<TripDay, 'activities'>[] }): boolean =>
  plan !== null && plan.trip.plan !== null && !(plan.trip.state === 'FINISHED' && days.some((day) => day.activities.length > 0));

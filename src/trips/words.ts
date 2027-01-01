import { count, counted } from '@tkotosz/adventure-kit/words';
import type { DayWords, Trip, TripDay } from './api.ts';

/** What only the owner's page of a trip says, and what a change makes of the trip: pure, so unit-tested. */
export function photosText(day: TripDay): string {
  return day.photoCount === 0 ? 'No photos of this day' : shownText(day.photos.length, day.photoCount);
}
export const shownText = (shown: number, all: number): string => `${count(shown)} of ${counted(all, 'photo', 'photos')} shown`;

/** The trip with new words for some of its days. */
export function withDayWords(trip: Trip, words: DayWords[]): Trip {
  const byNumber = new Map(words.map((w) => [w.number, w]));
  return { ...trip, days: trip.days.map((d) => ({ ...d, ...byNumber.get(d.number) })) };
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

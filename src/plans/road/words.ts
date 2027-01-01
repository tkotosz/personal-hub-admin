import { count } from '@tkotosz/adventure-kit/words';
import type { PlanRoute } from '../api.ts';
import { lossOf } from '../loss.ts';
import type { RoadDay } from './choices.ts';
import { callable, telAddress } from '../text.tsx';

/** How the page for the road writes times, lengths and days. */

/** `8:05`; minutes after midnight are of the next day: 1470 is `0:30`. */
export function clock(minute: number): string {
  const m = ((Math.round(minute) % 1440) + 1440) % 1440;
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
}

/** `45 min`, `2 h`, `2 h 15` */
export function duration(minutes: number): string {
  const m = Math.round(minutes);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}` : ''}`;
}

/** `560 m up`, `480 m down`; `560 m of climbing` alone. */
export function climbWords(route: Pick<PlanRoute, 'climbMeters' | 'alongMeters' | 'heights'>): string[] {
  const [up, down] = [route.climbMeters, lossOf(route) ?? 0];
  return [...(up > 0 ? [`${count(up)} m ${down > 0 ? 'up' : 'of climbing'}`] : []), ...(down > 0 ? [`${count(down)} m down`] : [])];
}

/** `now`, `in 1 minute`, `in 2 h 15` */
export const soon = (minutes: number): string => (minutes <= 0 ? 'now' : minutes < 60 ? `in ${minutes} minute${minutes === 1 ? '' : 's'}` : `in ${duration(minutes)}`);

export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** `6 May` */
export const dayMonth = (day: string): string => new Date(`${day}T00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });

/** A dash never starts a line. */
export const titleOf = ({ title, number }: { title: string | null; number: number }): string => title?.replaceAll(' –', '\u00a0–') ?? `Day ${number}`;

/** `London time` for Europe/London. */
export const zoneText = (zone: string): string => `${zone.split('/').at(-1)!.replaceAll('_', ' ')} time`;

/** Where a time is from while nobody confirmed it. */
export function sourceText({ source, doubt }: { source: string | null; doubt: string | null }, year: string): string | null {
  if (source === null) return doubt === null ? null : `Not sure: ${doubt}`;
  return doubt === null ? `For ${year} not confirmed: ${source}.` : `Not confirmed: ${source}. ${doubt}`;
}

/** `address` is null for one that can't be called, only read. */
export type PhoneNumber = { name: string; phone: string; address: string | null };

/** All that stands together with the first digits of a number, readable or not: 34–35, 34x5, 1.99.00, and the hours behind it. */
const MORE = String.raw`(?:[ /.:–-]?\d[\d\p{L}]*)*`;
/** In a note: a link that calls, a number with its country, or one without it that follows another number. */
const IN_NOTE = new RegExp(String.raw`\[([^[\]]+)\]\(tel:([^)\s]*)\)|(?:\(\+[\d ]{2,8}\)|\+\d+(?:[ -]?\(\d{1,4}\))?)${MORE}|(?<=\d ?(?:/|,|or|and) )0\d(?![:.h])${MORE}`, 'gu');
/** Hours, a date or a count behind a number: a single digit alone is not part of one. */
const BEHIND = / (?:24\/7|(?:1?\d|2[0-4])[:.h].*|\d(?:[–-](?:1?\d|2[0-4]))?|(?:19|20)\d\d-\d\d-\d\d)$/;
/** The number in what was found, or all of it when none can be called. Null for what is too short for one. */
function alone(found: string): string | null {
  const before = found.replace(BEHIND, '');
  return callable(before).length > 0 ? before : found.replace(/\D/g, '').length < 8 ? null : found;
}

/** Whose number it is, by what stands before it on its line: all of it, or up to the first colon. Null when that is no name. */
function nameBefore(text: string): string | null {
  const bare = (words: string) => words.replace(/[\s:,(–-]+$/, '');
  const words = bare(bare(text.replace(/\[([^[\]]+)\]\(\S*\)/g, '$1').replaceAll('**', '')).replace(/(?<!\p{L})(call|phone|tel\.?|or)$/iu, ''));
  return [words, words.split(':')[0]].find((name) => /^\p{Lu}.{1,39}$/u.test(name) && !/^(Call|Phone)\b|[.!?] |\+\d|\d{5}/.test(name)) ?? null;
}

/** Everybody who may be called on a day, each number once: those of its times, of the night and in the notes, and the emergency number at the end. */
export function numbersOf(day: RoadDay): PhoneNumber[] {
  const found = new Map<string, PhoneNumber>();
  const add = (phone: string | null, name: string) => {
    if (phone === null) return;
    const numbers: Omit<PhoneNumber, 'name'>[] = callable(phone);
    for (const number of numbers.length > 0 ? numbers : [{ phone, address: null }]) {
      const key = number.address ?? phone;
      if (!found.has(key)) found.set(key, { name, ...number });
    }
  };
  for (const time of [...day.times, ...day.versions.flatMap((version) => version.times)]) add(time.phone, time.what);
  if (day.night !== null) add(day.night.phone, day.night.name);
  for (const { what, note } of day.notes) {
    for (const line of (note ?? '').split('\n')) {
      for (const { 0: number, 1: words, 2: called, index } of line.matchAll(IN_NOTE)) {
        const isNamed = words !== undefined && /\p{L}/u.test(words);
        // as it is written, when that is the number it calls
        const isNumber = called !== undefined && telAddress(words) === telAddress(called);
        add(isNumber ? words : (called ?? alone(number)), isNamed ? words : (nameBefore(line.slice(0, index)) ?? what));
      }
    }
  }
  return [...found.values(), { name: 'Emergency', phone: '112', address: 'tel:112' }];
}

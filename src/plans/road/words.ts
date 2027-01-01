import type { RoadDay } from './choices.ts';
import { callable, isOfKnownLength, plain, telAddress } from '../text.tsx';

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

/** A number without its country that follows a slash is the next one. */
const NEXT = String.raw`0(?:[ /-]*\d){8}`;
/** All that stands together with the first digits of a number, readable or not: 34–35, 34x5, 1.99.00, (123), and the hours behind it. */
const MORE = String.raw`(?:(?: ?[-–—] ?| ?/ ?(?!${NEXT})|[ .:])?(?:\d[\d\p{L}]*|\(\d{1,4}\)))*`;
/** In a note: a link that calls, a number with its country, or one without it that follows another number. */
const IN_NOTE = new RegExp(String.raw`\[([^[\]]+)\]\(tel:((?:[^()\s]|\([^()\s]*\))+)\)|(?:\(\+[\d ]{2,8}\)|\+\d[\d\p{L}]*)${MORE}|(?<=\d ?(?:/ ?|(?:,|or|and) ))0\d(?![:.h])${MORE}`, 'gu');

/** Hours or a date behind a number: no number is written so. */
const HOURS = / (?:[-–—] )?(?:24\/7|(?:1?\d|2[0-4])(?::\d\d|h).*|(?:19|20)\d\d-\d\d-\d\d)$/;
/** Perhaps a count, a year or hours, perhaps the end of the number: 8, 2nd, - 12, 9-17, 8.00-16.00, (2027). */
const PERHAPS_BEHIND = / (?:\(\d{1,4}\)|(?:[-–—] )?\d\d?\.\d\d.*|(?:\d|[-–—] \d+)\p{L}*(?: ?[-–] ?\d\d?)?)$/u;

/** +10 000-12 000 with what it is of behind it. */
const AMOUNT = /^\+\d{1,3}(?:[ .]\d{3})+(?: ?[-–/] ?\d{1,3}(?:[ .]\d{3})+)?$/;
const UNIT = /^ ?(?:Ft|HUF|forint|EUR|euro|€|CHF|Kč|zł|£|k?m\b)/i;

/** What to call in what was found, or all of it to read when that is not sure. Nothing for what is too short for a number. */
function readable(found: string): Omit<PhoneNumber, 'name'>[] {
  const asWritten = found.replace(/\D/g, '').length < 8 ? [] : [{ phone: found, address: null }];
  const text = found.replace(HOURS, '');
  const behind = PERHAPS_BEHIND.exec(text)?.[0] ?? '';
  const before = text.slice(0, text.length - behind.length);
  // whole without it: then it must be no number any more with it
  if (behind !== '' && callable(before).length > 0) return callable(before + /\d+/.exec(behind)![0]).length > 0 ? asWritten : callable(before);
  const numbers = callable(text);
  // one or two digits at the end may be a count
  return numbers.length === 0 || (/\D\d\d?$/.test(text) && !numbers.every(isOfKnownLength)) ? asWritten : numbers;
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
  const add = (numbers: Omit<PhoneNumber, 'name'>[], name: string) => {
    for (const number of numbers) {
      const key = number.address ?? number.phone;
      if (!found.has(key)) found.set(key, { name, ...number });
    }
  };
  const addAll = (phone: string | null, name: string) => {
    if (phone === null) return;
    const numbers = callable(phone);
    add(numbers.length > 0 ? numbers : [{ phone, address: null }], name);
  };
  for (const time of [...day.times, ...day.versions.flatMap((version) => version.times)]) addAll(time.phone, time.what);
  if (day.night !== null) addAll(day.night.phone, day.night.name);
  for (const { what, note } of day.notes) {
    for (const line of (note ?? '').split('\n').map(plain)) {
      for (const { 0: number, 1: words, 2: called, index } of line.matchAll(IN_NOTE)) {
        const name = nameBefore(line.slice(0, index)) ?? what;
        if (called !== undefined) {
          // as it is written, when that is the number it calls
          const address = telAddress(words);
          addAll(address !== null && address === telAddress(called) ? words : called, /\p{L}/u.test(words) ? words : name);
        } else if (!AMOUNT.test(number) || !UNIT.test(line.slice(index + number.length))) add(readable(number), name);
      }
    }
  }
  return [...found.values(), { name: 'Emergency', phone: '112', address: 'tel:112' }];
}

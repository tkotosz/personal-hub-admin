import { count } from '@tkotosz/adventure-kit/words';
import type { PlanRoute } from '../api.ts';
import { lossOf } from '../loss.ts';
import type { RoadDay } from './choices.ts';
import { callable, COUNTRY, isOfKnownLength, plain, telAddress, type Callable } from '../text.tsx';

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

/** A + with a country, alone or with more digits than an amount has: +2050 is a climb. */
const ABROAD = String.raw`\+(?:(?=(?<country>${COUNTRY}))\k<country>(?!\d)|\d{5})`;
/** A number of Hungary, +36 or 06, whole and in its usual groups: Budapest, one of the long areas, or another area. 06-22 07-21 08-20 are hours, and 06 22 34 46 58 minutes. */
const LONG_AREA = '(?:[2357]0|[23]1)';
const AREA = (area: string, number: string) => String.raw`(?:${area}|\(${area}\))[ ./-]?${number}`;
const HUNGARY = String.raw`(?<![\d\p{L}]|\d[.:-])(?:\+36|06)[ .-]?(?:${[
  AREA('1', String.raw`\d{3}[ .-]?\d{4}`),
  AREA(LONG_AREA, String.raw`(?:\d{3}[ .-]?\d{4}|\d{3}[ .-]\d\d[ .-]\d\d|\d\d[ .-]\d\d[ .-]\d{3})`),
  AREA(`(?!${LONG_AREA})[2-9]\\d`, String.raw`\d{3}[ .-]?\d{3}`),
].join('|')})(?![\d\p{L}]|:\d)`;
/** In a note: a link that calls, the address of a page, and where a number begins. */
const IN_NOTE = new RegExp(String.raw`\[([^[\]]+)\]\(tel:((?:[^()\s]|\([^()\s]*\))+)\)|https?://[^\s)]+|${HUNGARY}|(?:\((?=\+[\d ]{2,8}\)))?${ABROAD}`, 'gu');
/** A number as it may be written: one separator at a time, and brackets only around its area. 8:00 and 34x5 are not of it. */
const NUMBER = /^\+\d+(?![\d\p{L}]|:\d)(?:[ -]?\(\d{1,4}\))?(?:[ .-]?\d+(?![\d\p{L}]|:\d)){0,14}/u;
/** All that stands together with a number that can't be read. */
const ALL = /^(?:\(\+[\d ]{2,8}\)|\+\d[\d\p{L}]*)(?:(?: ?[-–—/] ?|[ .:])?(?:\d[\d\p{L}]*|\(\d{1,4}\)))*/u;

/** Where it is not known how long a number is: its last digits may be a count, or it is two amounts, +20 500-30 500. */
const MAY_BE_MORE = /\D\d\d?$|^\+\d{1,3}[ .]?\d{3}-\d{1,3}[ .]?\d{3}$/;
/** And what stands behind it may be the rest of it, if it is no hour and no whole number with a 0 in front. */
const MAY_GO_ON = /^ ?(?:[-–—/]|\((?=\d+\)))? ?(?!0(?:[ .-]?\d){8})\d(?!\d?(?::\d\d|h))/;

/** +10 000-12 000, with what it is of behind it. */
const AMOUNT = /^\+\d{1,3}(?:[ .]?\d{3}){1,2}(?: ?[-–—/] ?\d{1,3}(?:[ .]?\d{3}){1,2})?$/;
const UNIT = /^ ?(?:[Ff]t|HUF|forint|EUR|euro|CHF|Kč|zł|k?m|[€£])(?!\p{L}| ?\d)/u;

const HUNGARIAN = new RegExp(`^${HUNGARY}`, 'u');

/** The number a text begins with when nothing else can be meant. */
function numberAt(text: string): Callable | null {
  const hungarian = HUNGARIAN.exec(text)?.[0];
  if (hungarian !== undefined) return { phone: hungarian, address: `tel:${hungarian.replace(/[^\d+]/g, '')}` };
  const written = NUMBER.exec(text)?.[0] ?? '';
  // where it is known how long it is, it ends there, whatever follows
  const whole = [...written.matchAll(/\d(?!\d)/g)].flatMap(({ index }) => {
    const phone = written.slice(0, index + 1);
    return callable(phone.replace(/[.-]/g, ' ')).filter(isOfKnownLength).map(({ address }) => ({ phone, address }));
  });
  if (whole.length === 1) return whole[0];
  const behind = text.slice(written.length);
  if (MAY_BE_MORE.test(written) || MAY_GO_ON.test(behind) || UNIT.test(behind)) return null;
  return callable(written.replaceAll('.', ' ')).map(({ address }) => ({ phone: written, address }))[0] ?? null;
}

/** What begins with a + and can't be called, to be read. Null for what is too short, and for an amount. */
function unreadAt(text: string): string | null {
  const all = ALL.exec(text)?.[0];
  if (all === undefined) return null;
  // a dash with a space beside it stands between two things
  const isLong = all.split(/ [-–—]|[-–—] /)[0].replace(/\D/g, '').length >= 8;
  return isLong && !(AMOUNT.test(all) && UNIT.test(text.slice(all.length))) ? all : null;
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
      let end = 0;
      let name = what;
      for (const { 0: begin, 1: words, 2: called, index } of line.matchAll(IN_NOTE)) {
        if (index < end || begin.startsWith('http')) continue;
        // a second number has the name that stands between the two, or the one of the first
        const before = line.slice(end, index).replace(end === 0 ? '' : /^[\s,;/]+/, '');
        name = nameBefore(before.endsWith(': ') ? capital(before) : before) ?? name;
        if (called !== undefined) {
          // as it is written, when that is the number it calls
          const address = telAddress(words);
          addAll(address !== null && address === telAddress(called) ? words : called, /\p{L}/u.test(words) ? words : name);
          end = index + begin.length;
          continue;
        }
        const text = line.slice(index);
        const number = numberAt(text);
        const phone = number?.phone ?? unreadAt(text);
        if (phone === null) continue;
        add([{ phone, address: number?.address ?? null }], name);
        end = index + phone.length;
      }
    }
  }
  return [...found.values(), { name: 'Emergency', phone: '112', address: 'tel:112' }];
}

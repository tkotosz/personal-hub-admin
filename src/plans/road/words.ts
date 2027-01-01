import type { RoadDay } from './choices.ts';
import { telAddress } from '../text.tsx';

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

export type PhoneNumber = { name: string; phone: string; address: string };

/** Everybody who may be called on a day, each number once: those of its times, of the night and in the notes, and the emergency number at the end. */
export function numbersOf(day: RoadDay): PhoneNumber[] {
  const found = new Map<string, PhoneNumber>();
  const add = (phone: string | null, name: string) => {
    const address = phone === null ? null : telAddress(phone);
    if (phone !== null && address !== null && !found.has(address)) found.set(address, { name, phone, address });
  };
  for (const time of [...day.times, ...day.versions.flatMap((version) => version.times)]) add(time.phone, time.what);
  if (day.night !== null) add(day.night.phone, day.night.name);
  for (const { what, note } of day.notes) for (const [phone] of (note ?? '').matchAll(/\+\d[\d ]{8,}\d/g)) add(phone, what);
  return [...found.values(), { name: 'Emergency', phone: '112', address: 'tel:112' }];
}

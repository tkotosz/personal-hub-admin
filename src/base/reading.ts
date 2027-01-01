import { count } from '@tkotosz/adventure-kit/words';
import type { Health, RoomKey } from './data.ts';
import { escaped } from './svg.ts';

/** Asks the hub something: a GraphQL query whose name starts with `Base`. */
export type Ask = <T>(query: string, variables?: Record<string, unknown>) => Promise<T>;

/** What a room, or a part of the building, asks the hub every minute and after its own events, and what it makes of the answer. */
export type Reading<T = unknown> = {
  /** The questions of the hub it uses. Without one of them its service does not run, and nothing is asked. */
  needs: string[];
  load: (ask: Ask) => Promise<T>;
  /** The line beside its name. */
  sign: (known: T) => string;
  /** What needs the owner in it, beyond how its service is. */
  trouble?: (known: T) => Health | null;
  /** What its details show (HTML). */
  details: (known: T) => string;
  /** What is only asked once its details are open (HTML). */
  more?: (ask: Ask) => Promise<string>;
};
/** So that readings of different things fit into one list: what `load` gives is what the others get. */
export const reading = <T>(of: Reading<T>): Reading => of as unknown as Reading;
export type Readings = Record<RoomKey, Reading | undefined>;

// The pieces the details are made of. All of them take plain texts.

/** A line that opens a page: something the room holds. */
export const row = (page: string, title: string, small = '') =>
  `<button type="button" class="row" data-page="${escaped(page)}"><span>${escaped(title)}</span>${small ? `<small>${escaped(small)}</small>` : ''}</button>`;
export const rows = (heading: string, list: string[]) => (list.length > 0 ? `<h4>${escaped(heading)}</h4>${list.join('')}` : '');
/** Numbers with what they count, side by side. */
export const facts = (list: [value: string | number, what: string][]) =>
  `<dl class="facts">${list.map(([value, what]) => `<div><dt>${escaped(what)}</dt><dd>${escaped(typeof value === 'number' ? count(value) : value)}</dd></div>`).join('')}</dl>`;
export const note = (text: string) => `<p>${escaped(text)}</p>`;

export const counted = (n: number, one: string, many = one + 's') => `${count(n)} ${n === 1 ? one : many}`;
/** `IN_PROGRESS` → `In progress`. */
export const words = (value: string) => {
  const text = value.replace(/[_-]/g, ' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
};
/** A date without its time, "3 Dec 2026". */
export const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

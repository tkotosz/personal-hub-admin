import { lapHours } from '@tkotosz/adventure-kit/lakes';
import { counted } from '@tkotosz/adventure-kit/words';
import type { UserError } from '../api.ts';
import type { Lake, LakeCards, WithPhotos } from './api.ts';

/** What only the owner's pages of lakes say, and what an answer makes of a lake: pure, so unit-tested. */

export const LAKES = '/lakes';
export const lakePath = (id: string): string => `${LAKES}/${encodeURIComponent(id)}`;

/** What the page of a lake is called, here and on the site. */
export const aroundText = (name: string): string => `Around ${name}`;

/** `9 times around, the fastest in 4h 43m` */
export function timesText({ count, fastestSeconds }: LakeCards['lakes'][number]['sums']): string {
  if (count === 0) return 'Still to ride';
  if (count === 1) return `Once around${fastestSeconds === null ? '' : `, in ${lapHours(fastestSeconds)}`}`;
  return `${counted(count, 'time', 'times')} around${fastestSeconds === null ? '' : `, the fastest in ${lapHours(fastestSeconds)}`}`;
}

/** The lake with the photos its laps have now. */
export function withPhotos(lake: Lake, { laps }: WithPhotos): Lake {
  const byId = new Map(laps.map((lap) => [lap.id, lap]));
  return { ...lake, laps: lake.laps.map((lap) => ({ ...lap, ...byId.get(lap.id) })) };
}

const OF_THE_LIST: Record<string, string> = {
  INVALID: 'The title has 1 to 120 characters.',
  TOO_LONG: 'The second line has room for 200 characters.',
  NO_SITE: 'The hub does not know your site: its address is not set (SITE_BASE_URL of the service trips).',
};
/** An error of the service as a sentence for the owner; one this app does not know stays as it came. */
export const listInWords = (error: UserError): UserError => ({ ...error, message: OF_THE_LIST[error.code] ?? error.message });

/** What visitors will see of the list, said where it is turned on. */
export const LIST_SHOWN = [
  'The title, the second line and every lake of the list: on a page of its own, and on your home page with its map.',
  'Of each lake its water, how often you rode around it, the days and the numbers. A lap counts there once it has been over for 24 hours, and never one with a ride you keep off your site’s map.',
  'The way around, whole. A lap that starts at your door shows where that is.',
  'Never the notes and links of your places to visit, or what you said was no lap.',
];

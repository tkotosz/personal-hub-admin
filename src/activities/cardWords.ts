import { count, hoursMinutes, km } from '@tkotosz/adventure-kit/words';
import type { CardDetails } from './cardDetails.ts';
import type { Overview } from './overview.ts';

/** How a card says things: pure, so unit-tested. */

/** `Sun 20 Dec, 10:12`; of another year `Sun 20 Dec 2025`. */
export function dayAndTime(startedAt: string, now: Date): string {
  const at = new Date(startedAt);
  const part = (options: Intl.DateTimeFormatOptions) => at.toLocaleString('en-GB', options);
  const day = `${part({ weekday: 'short' })} ${part({ day: 'numeric' })} ${part({ month: 'short' })}`;
  return at.getFullYear() === now.getFullYear() ? `${day}, ${part({ hour: '2-digit', minute: '2-digit' })}` : `${day} ${at.getFullYear()}`;
}

/** Its numbers with what they are; one it does not have (indoors no distance, on the water no climb) is left out. */
export function numbers({ distanceMeters, durationSeconds, elevationGainMeters }: Overview): { value: string; of: string }[] {
  return [
    ...(distanceMeters > 0 ? [{ value: km(distanceMeters), of: 'distance' }] : []),
    { value: hoursMinutes(durationSeconds), of: 'time' },
    ...(Math.round(elevationGainMeters ?? 0) > 0 ? [{ value: `${count(elevationGainMeters ?? 0)} m`, of: 'climb' }] : []),
  ];
}

/** All of up to four names; of more the first three and how many others. */
const some = (names: string[]): string => (names.length <= 4 ? names.join(', ') : `${names.slice(0, 3).join(', ')} and ${names.length - 3} more`);

/** What was new on it: `First time on Kettle Hill`, `3 new towns: …`. */
export function firsts({ newSummits, newTowns }: Pick<CardDetails, 'newSummits' | 'newTowns'>): { of: 'summits' | 'towns'; words: string }[] {
  return [
    ...(newSummits.length > 0 ? [{ of: 'summits' as const, words: `First time on ${some(newSummits)}` }] : []),
    ...(newTowns.length > 0 ? [{ of: 'towns' as const, words: `${newTowns.length === 1 ? 'New town' : `${newTowns.length} new towns`}: ${some(newTowns)}` }] : []),
  ];
}

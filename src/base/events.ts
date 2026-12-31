import { BOOKKEEPING, type JournalEvent } from '../journal/api.ts';
import { eventName } from '../journal/events.ts';
import { type Entry, type HubEvent, type MindKey } from './data.ts';
import { clock } from './entries.ts';
import { roomOf } from './places.ts';

// The journal's events as the tower acts them out.

const patterns = BOOKKEEPING.map(
  (pattern) =>
    new RegExp(
      `^${pattern
        .split('.')
        .map((word) => (word === '*' ? '[^.]+' : word))
        .join('\\.')}$`,
    ),
);
/** Services tell each other such things all day. */
export const isRoutine = (type: string) => patterns.some((pattern) => pattern.test(type));

/** The outside service a room's news come through. */
const VIA: Record<string, string> = { mail: 'gmail', activities: 'garmin', health: 'garmin' };
/** Whose weekly menus the food service brings: the plane drops them too, though Sync does not follow this one. */
export const TELETAL = 'Teletál';
const MINDS: string[] = ['owner', 'claude', 'chatgpt', 'gemini', 'muse'] satisfies MindKey[];

/** The mind a memory is in: its id begins with it. */
export function mindOf(subject: string | null | undefined): MindKey | undefined {
  const mind = subject?.split('/')[0] ?? '';
  return MINDS.includes(mind) ? (mind as MindKey) : undefined;
}

export type Told = Pick<JournalEvent, 'type' | 'source' | 'subject' | 'time' | 'outcome' | 'actor' | 'receivedBy' | 'traceId'>;

/** What the journal tells of an event, before anybody has looked up what it was about. */
export function eventOf({ type, source, subject, time, outcome, actor, receivedBy, traceId }: Told): HubEvent {
  const event: HubEvent = { type, from: roomOf(source), to: [...new Set(receivedBy.map(roomOf))], text: eventName(type), at: time };
  if (subject !== null) event.subject = subject;
  if (traceId !== null) event.trace = traceId;
  if (actor !== null) event.actor = actor;
  if (outcome === 'FAILED') event.failed = true;
  if (isRoutine(type)) event.routine = true;
  if (VIA[source] !== undefined && !event.routine) event.via = VIA[source];
  if (source === 'brain') event.tank = mindOf(subject);
  if (type === 'food.menu.published') event.source = TELETAL;
  return event;
}

export const entryOf = (event: HubEvent): Entry => ({ time: clock(event.at === undefined ? undefined : new Date(event.at)), ...event });

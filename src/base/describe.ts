import { eventName } from '../journal/events.ts';
import type { HubEvent } from './data.ts';
import { MEDIA_ROOMS } from './places.ts';
import type { Ask } from './reading.ts';
import { RUN, type RunAnswer, runOf } from './runs.ts';

// The journal keeps that something happened, not what it was. This looks the things up by their ids, several in one question.

type Lookup = {
  /** The hub's question for one of them, and what is asked about it. */
  query: string;
  fields: string;
  argument?: string;
  /** What the answer adds to the event. */
  tells: (thing: never, event: HubEvent) => Partial<HubEvent>;
};
const lookup = <T>(query: string, fields: string, tells: (thing: T, event: HubEvent) => Partial<HubEvent>, argument?: string): Lookup => ({
  query,
  fields,
  tells,
  argument,
});
const named = (event: HubEvent, name: string) => ({ text: `${eventName(event.type)}: ${name}` });

/** By the beginning of the event's type. */
const LOOKUPS: Record<string, Lookup> = {
  'sync.item.': lookup<{ title: string; source: string }>('syncItem', 'title source', ({ title, source }) => ({ text: title, source })),
  'notifier.notification.': lookup<{ title: string }>('notification', 'title', ({ title }, e) => named(e, title)),
  'activities.activity.': lookup<{ name: string; distanceMeters: number }>('activity', 'name distanceMeters', ({ name, distanceMeters }, e) =>
    named(e, distanceMeters > 0 ? `${name}, ${(distanceMeters / 1000).toFixed(1)} km` : name),
  ),
  'media.entry.': lookup<{ kind: string; title: string }>('mediaEntry', 'kind title', ({ kind, title }, e) => ({
    ...named(e, title),
    from: MEDIA_ROOMS[kind] ?? 'media',
  })),
  'brain.memory.': lookup<{ title: string }>('brainMemory', 'title', ({ title }, e) => named(e, title)),
  'bills.bill.': lookup<{ label: string | null; provider: string | null; propertyId: string | null; propertyName: string | null }>(
    'bill',
    'label provider propertyId propertyName',
    ({ label, provider, propertyId, propertyName }, e) => ({
      ...named(e, [label ?? provider ?? 'not read yet', propertyName].filter(Boolean).join(', ')),
      ...(propertyId === null ? {} : { property: propertyId }),
    }),
  ),
  'bills.statement.': lookup<{ month: string; propertyId: string; propertyName: string | null }>(
    'statement',
    'month propertyId propertyName',
    ({ month, propertyId, propertyName }, e) => ({ ...named(e, [propertyName, month].filter(Boolean).join(', ')), property: propertyId }),
  ),
  'inventory.item.': lookup<{ name: string }>('item', 'name', ({ name }, e) => named(e, name)),
  'inventory.purchase.': lookup<{ shop: string }>('purchase', 'shop', ({ shop }, e) => named(e, shop)),
  'mail.message.': lookup<{ subject: string; labels: string[] }>(
    'mailMessage',
    'subject labels',
    ({ subject, labels }, e) => ({ ...named(e, subject || '(no subject)'), important: labels.includes('IMPORTANT') || labels.includes('STARRED') }),
    'messageId',
  ),
  'files.file.': lookup<{ name: string }>('file', 'name', ({ name }, e) => named(e, name)),
  'shares.share.': lookup<{ fileName: string }>('share', 'fileName', ({ fileName }, e) => named(e, fileName)),
  'wornways.video.': lookup<{ title: string }>('video', 'title', ({ title }, e) => named(e, title)),
  'automations.run.finished': lookup<RunAnswer>('automationRun', RUN, (answer) => {
    const run = runOf(answer);
    return { run, text: run.result === 'failed' ? `A rule failed: ${run.rule}` : `Rule ran: ${run.rule}` };
  }),
};
export function lookupOf({ type, subject }: HubEvent): Lookup | null {
  if (subject === undefined) return null;
  const start = Object.keys(LOOKUPS).find((key) => type.startsWith(key));
  return start === undefined ? null : LOOKUPS[start];
}

/** What can be said without asking. */
function said(event: HubEvent): HubEvent {
  if (event.subject === undefined) return event;
  if (event.type === 'admin-mcp.tool.called') return { ...event, text: `Tool used: ${event.subject.replaceAll('_', ' ')}` };
  if (event.type === 'backup.run.finished') return { ...event, text: `${event.failed ? 'Backup failed' : 'Backup finished'}: ${event.subject}` };
  return event;
}

/** No more things than this are looked up in one question. */
export const AT_ONCE = 12;

/**
 * The events with what they were about, in the same order. What cannot be looked up (it is gone, its service does not run, there
 * are too many) keeps the name of its type.
 */
export async function describe(ask: Ask, has: (query: string) => boolean, events: HubEvent[]): Promise<HubEvent[]> {
  const wanted = new Map<string, { lookup: Lookup; subject: string }>();
  const keyOf = (event: HubEvent) => {
    const found = lookupOf(event);
    return found !== null && has(found.query) ? `${found.query} ${event.subject}` : null;
  };
  // The newest ones first: they are what is looked at.
  for (const event of events.toReversed()) {
    const key = keyOf(event);
    if (key !== null && wanted.size < AT_ONCE) wanted.set(key, { lookup: lookupOf(event)!, subject: event.subject! });
  }
  const answers = new Map<string, unknown>();
  if (wanted.size > 0) {
    const list = [...wanted];
    const fields = list.map(([, { lookup }], i) => `t${i}: ${lookup.query}(${lookup.argument ?? 'id'}: $s${i}) { ${lookup.fields} }`);
    const types = list.map(([, { lookup }], i) => `$s${i}: ${lookup.argument === undefined ? 'ID!' : 'String!'}`);
    const variables = Object.fromEntries(list.map(([, { subject }], i) => [`s${i}`, subject]));
    try {
      const answer = await ask<Record<string, unknown>>(`query BaseThings(${types.join(', ')}) { ${fields.join(' ')} }`, variables);
      list.forEach(([key], i) => answers.set(key, answer[`t${i}`]));
    } catch {
      // They are shown by the names of their types.
    }
  }
  return events.map((event) => {
    const thing = answers.get(keyOf(event) ?? '');
    return thing === undefined || thing === null ? said(event) : { ...event, ...lookupOf(event)!.tells(thing as never, event) };
  });
}

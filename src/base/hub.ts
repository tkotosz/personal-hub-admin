import { graphql, SessionExpired } from '../api.ts';
import { loadConnections } from '../connections/api.ts';
import { BOOKKEEPING, type JournalEvent, loadStates, type ServiceState } from '../journal/api.ts';
import type { Entry, HubEvent, Queue, RoomKey } from './data.ts';
import { describe } from './describe.ts';
import { entryOf, eventOf } from './events.ts';
import { notKnown, type Outside, outsideOf } from './outside.ts';
import { type Asking, keepAsking } from './poll.ts';
import type { Ask, Readings } from './reading.ts';

// What the tower knows of the hub, asked again and again while the page is open: the events every few seconds, and how
// everything is every minute.

const EVENTS_EVERY = 5000;
const QUEUES_EVERY = 5000;
const STATES_EVERY = 60_000;
/** A service has written down what its event tells of by then. */
const AFTER_EVENT = 1500;
/** What the tower remembers of what happened. */
const REMEMBERED = 300;

/** The drawn tower, as far as the hub tells it something. */
export type Listener = {
  showOutside: (outside: Outside[]) => void;
  showServices: (services: ServiceState[] | null) => void;
  showQueues: (queues: Queue[] | null) => void;
  /** What a room has learned; null when it does not get an answer. */
  showKnown: (key: RoomKey, known: unknown) => void;
  /** What has just happened, oldest first. */
  take: (events: HubEvent[]) => void;
  /** Whether the hub says what happens. */
  showAnswering: (answering: boolean) => void;
  /** What came to the sources while nobody looked. */
  deliver: (items: Missed[]) => void;
};
/** An item of a source that came since the last visit. */
export type Missed = { source: string; title: string };
export type JournalFilter = { sources?: string[]; types?: string[]; exceptTypes?: string[]; actors?: string[] };

export type Hub = {
  ask: Ask;
  /** Whether the hub answers this question: its service runs. */
  has: (query: string) => boolean;
  /** What has happened, as far as the tower has told it: oldest first. */
  journal: Entry[];
  /** The latest entries of the journal, newest first. */
  entries: (filter: JournalFilter, first?: number) => Promise<Entry[]>;
  /** Tells `listener` what is known and what comes. `keys` are the rooms to ask for. Gives the function that ends it. */
  attach: (listener: Listener, keys: RoomKey[]) => () => void;
  close: () => void;
};

type EventPage = { nodes: JournalEvent[]; pageInfo: { hasNextPage: boolean } };
const EVENT = 'id cursor source type subject time outcome actor receivedBy traceId';

/** When the tower was last looked at, on this device. */
const SEEN = 'base.seen';
function lastSeen(): string | null {
  try {
    return localStorage.getItem(SEEN);
  } catch {
    return null;
  }
}
function seen(): void {
  try {
    localStorage.setItem(SEEN, new Date().toISOString());
  } catch {
    // Without a memory nothing came since the last visit.
  }
}

type Answer = { name: string; waiting: number; inProgress: number; handled: number; isRead: boolean };
/** The queues with how many messages went through each per second since the reading before. */
export function queuesOf(now: { readAt: string; queues: Answer[] }, before: { readAt: string; queues: Answer[] } | null): Queue[] {
  const seconds = before === null ? 0 : (Date.parse(now.readAt) - Date.parse(before.readAt)) / 1000;
  return now.queues.map(({ name, waiting, inProgress, handled, isRead }) => {
    const earlier = before?.queues.find((queue) => queue.name === name)?.handled;
    // The broker counts from its start: after a new one there is less than before.
    const rate = earlier === undefined || seconds <= 0 || handled < earlier ? null : (handled - earlier) / seconds;
    return { name, waiting, inProgress, isRead, rate };
  });
}

type Options = {
  token: string;
  queries: ReadonlySet<string>;
  readings: Readings;
  /** The broker stopped or started answering. */
  onBroker: (down: boolean) => void;
  /** Automations stopped or started. */
  onAutomations: (down: boolean) => void;
  onSessionExpired: () => void;
};
/** The problems that mean that a service is not there at all. */
const GONE = ['Service gone', 'Container not answering'];

export function openHub({ token, queries, readings, onBroker, onAutomations, onSessionExpired }: Options): Hub {
  let listener: Listener | null = null;
  let closed = false;
  let outside: Outside[] = notKnown();
  let services: ServiceState[] | null = null;
  let queues: Queue[] | null = null;
  const known: Record<RoomKey, unknown> = {};
  const journal: Entry[] = [];
  const has = (query: string) => queries.has(query);
  /** Without a journal there is nobody to ask. */
  let answering = has('journalEvents');
  const tell = (to: (listener: Listener) => void) => {
    if (listener !== null && !closed) to(listener);
  };
  function failed(error: unknown): never {
    if (error instanceof SessionExpired && !closed) onSessionExpired();
    throw error;
  }
  const ask: Ask = (query, variables) => graphql<never>(token, query, variables).catch(failed);

  const always: Asking[] = [];
  if (has('connectionsStatus')) {
    const look = async () => {
      try {
        outside = outsideOf(await loadConnections(token).catch(failed));
      } catch (error) {
        outside = notKnown(outside);
        throw error;
      } finally {
        tell((tower) => tower.showOutside(outside));
      }
    };
    always.push(keepAsking(look, STATES_EVERY));
  }
  if (has('serviceStates')) {
    const look = async () => {
      try {
        services = (await loadStates(token).catch(failed)).services;
        const automations = services.find(({ service }) => service === 'automations');
        if (!closed) onAutomations(automations?.problems.some(({ title }) => GONE.includes(title)) ?? false);
      } catch (error) {
        services = null;
        throw error;
      } finally {
        tell((tower) => tower.showServices(services));
      }
    };
    always.push(keepAsking(look, STATES_EVERY));
  }
  if (has('brokerQueues')) {
    type Reading = { readAt: string; queues: Answer[] };
    let before: Reading | null = null;
    let refused = 0;
    const look = async () => {
      try {
        const { brokerQueues } = await ask<{ brokerQueues: Reading }>(
          'query BaseQueues { brokerQueues { readAt queues { name waiting inProgress handled isRead } } }',
        );
        queues = queuesOf(brokerQueues, before);
        before = brokerQueues;
        refused = 0;
        if (!closed) onBroker(false);
      } catch (error) {
        queues = before = null;
        // Once can be a restart. The journal says when it is the broker that does not answer.
        refused = error instanceof Error && error.message.includes('message broker') ? refused + 1 : 0;
        if (refused >= 2 && !closed) onBroker(true);
        throw error;
      } finally {
        tell((tower) => tower.showQueues(queues));
      }
    };
    always.push(keepAsking(look, QUEUES_EVERY, QUEUES_EVERY));
  }

  const about = async (events: JournalEvent[]) => describe(ask, has, events.map(eventOf));
  async function entries(filter: JournalFilter, first = 20): Promise<Entry[]> {
    const { journalEvents } = await ask<{ journalEvents: EventPage }>(
      `query BaseEntries($first: Int, $filter: JournalEventFilter) { journalEvents(first: $first, filter: $filter) { nodes { ${EVENT} } } }`,
      { first, filter },
    );
    return (await about(journalEvents.nodes.toReversed())).map(entryOf).toReversed();
  }

  /** Where in the journal the tower is: what comes after it has not been told. */
  let cursor: string | null = null;
  let silent = 0;
  async function begin() {
    const newest = await ask<{ journalEvents: { nodes: { cursor: string }[] } }>('query BaseNewest { journalEvents(first: 1) { nodes { cursor } } }');
    const history = await entries({ exceptTypes: BOOKKEEPING }, 40);
    journal.splice(0, journal.length, ...history.toReversed());
    cursor = newest.journalEvents.nodes[0]?.cursor ?? null;
    tell((tower) => tower.showAnswering(true));
  }
  async function follow() {
    const { journalEvents } = await ask<{ journalEvents: EventPage }>(
      `query BaseEvents($after: String) { journalEvents(first: 50, order: OLDEST_FIRST, after: $after) { nodes { ${EVENT} } pageInfo { hasNextPage } } }`,
      { after: cursor },
    );
    const { nodes, pageInfo } = journalEvents;
    // Too much has happened to act it out: it is history.
    if (pageInfo.hasNextPage) return begin();
    if (nodes.length === 0) return;
    cursor = nodes.at(-1)!.cursor;
    const events = await about(nodes);
    if (listener === null) journal.push(...events.filter(({ routine }) => !routine).map(entryOf));
    tell((tower) => tower.take(events));
    journal.splice(0, journal.length - REMEMBERED);
    for (const source of new Set(events.filter(({ routine, run }) => !routine || run !== undefined).map(({ from }) => from))) askSoon(source);
  }
  if (has('journalEvents')) {
    const look = async () => {
      try {
        await (cursor === null ? begin() : follow());
        silent = 0;
        seen();
      } catch (error) {
        silent++;
        throw error;
      } finally {
        if (answering !== silent < 2) {
          answering = silent < 2;
          tell((tower) => tower.showAnswering(answering));
        }
      }
    };
    void missed().finally(() => {
      if (!closed) always.push(keepAsking(look, EVENTS_EVERY));
    });
  }
  /** What the sources got since the tower was last looked at. */
  let waiting: Missed[] = [];
  async function missed() {
    const since = lastSeen();
    if (since === null || !has('syncItems')) return;
    try {
      const { syncItems } = await ask<{ syncItems: { nodes: Missed[] } }>(
        'query BaseSince($since: DateTime) { syncItems(first: 100, since: $since) { nodes { source title } } }',
        { since },
      );
      waiting = syncItems.nodes;
      tell(handOver);
    } catch {
      // The plane then brings only what comes from now on.
    }
  }
  function handOver(tower: Listener) {
    if (waiting.length > 0) tower.deliver(waiting);
    waiting = [];
  }

  // What the rooms in the tower ask for.
  const rooms = new Map<RoomKey, Asking>();
  const soon = new Map<RoomKey, ReturnType<typeof setTimeout>>();
  function askSoon(key: RoomKey) {
    // A thing of Media nobody could look up may be in any of its rooms.
    const about = key === 'media' ? ['library', 'cinema', 'anime', 'gaming'] : [key];
    for (const room of about) {
      if (!rooms.has(room)) continue;
      clearTimeout(soon.get(room));
      soon.set(
        room,
        setTimeout(() => rooms.get(room)?.now(), AFTER_EVENT),
      );
    }
  }
  function askFor(key: RoomKey) {
    const reading = readings[key];
    if (reading === undefined || !reading.needs.every(has)) return;
    const look = async () => {
      try {
        known[key] = await reading.load(ask);
      } catch (error) {
        known[key] = null;
        throw error;
      } finally {
        tell((tower) => tower.showKnown(key, known[key]));
      }
    };
    rooms.set(key, keepAsking(look, STATES_EVERY));
  }
  function askForNothing() {
    for (const asking of rooms.values()) asking.stop();
    for (const timer of soon.values()) clearTimeout(timer);
    rooms.clear();
    soon.clear();
  }

  return {
    ask,
    has,
    journal,
    entries,
    attach(tower, keys) {
      listener = tower;
      tower.showOutside(outside);
      tower.showServices(services);
      tower.showQueues(queues);
      tower.showAnswering(answering);
      for (const [key, value] of Object.entries(known)) tower.showKnown(key, value);
      handOver(tower);
      for (const key of keys) askFor(key);
      return () => {
        askForNothing();
        listener = null;
      };
    },
    close() {
      closed = true;
      askForNothing();
      for (const asking of always) asking.stop();
    },
  };
}

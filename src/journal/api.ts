import { graphql } from '../api.ts';

/** An event some service announced, as the journal keeps it for 30 days (never its content). */
export type JournalEvent = {
  id: string;
  cursor: string;
  source: string;
  type: string;
  subject: string | null;
  time: string;
  outcome: 'OK' | 'FAILED';
  /** Who did it: `owner`, `system`, `automations` or an agent (`claude`, `chatgpt`, `gemini`, `muse`); null when nobody is named. */
  actor: string | null;
  receivedBy: string[];
  traceId: string | null;
};

export type EventPage = {
  nodes: JournalEvent[];
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
};

/** What the list shows: what happened, only what failed, or every event there is. */
export type Show = 'events' | 'failures' | 'everything';

export type EventFilter = {
  sources?: string[];
  exceptTypes?: string[];
  traceId?: string;
  outcome?: 'FAILED';
  actors?: string[];
};

/**
 * Events services send to keep each other up to date, most of all that there are: a rule that ran
 * and search documents. Hidden until asked for. A rule that failed is among the failures.
 */
export const BOOKKEEPING = ['automations.run.finished', '*.searchDocument.*', '*.searchReindex.*', 'search.reindex.requested'];

/** The most events of one chain an opened event shows. */
export const CHAIN_LIMIT = 100;

const EVENT = 'id cursor source type subject time outcome actor receivedBy traceId';

export function filterOf(show: Show, source: string | null, actor: string | null): EventFilter {
  return {
    ...(source === null ? {} : { sources: [source] }),
    ...(actor === null ? {} : { actors: [actor] }),
    ...(show === 'events' ? { exceptTypes: BOOKKEEPING } : {}),
    ...(show === 'failures' ? { outcome: 'FAILED' as const } : {}),
  };
}

/** Newest first. */
export async function listEvents(token: string, filter: EventFilter, after: string | null): Promise<EventPage> {
  const data = await graphql<{ journalEvents: EventPage }>(
    token,
    `query JournalEvents($filter: JournalEventFilter, $after: String) { journalEvents(first: 50, after: $after, filter: $filter) { nodes { ${EVENT} } pageInfo { hasNextPage endCursor } } }`,
    { filter, after },
  );
  return data.journalEvents;
}

/** The events that led to one another, in the order they happened. */
export async function loadChain(token: string, traceId: string): Promise<EventPage> {
  const data = await graphql<{ journalEvents: EventPage }>(
    token,
    `query JournalChain($filter: JournalEventFilter) { journalEvents(first: ${CHAIN_LIMIT}, order: OLDEST_FIRST, filter: $filter) { nodes { ${EVENT} } pageInfo { hasNextPage endCursor } } }`,
    { filter: { traceId } },
  );
  return data.journalEvents;
}

export type ServiceActivity = { service: string; sent: number; failed: number };

/** The services, by name, with the events each sent in the last 24 hours. */
export async function loadServices(token: string): Promise<ServiceActivity[]> {
  const data = await graphql<{ journalActivity: { services: ServiceActivity[] } }>(
    token,
    'query JournalServices { journalActivity(minutes: 1440) { services { service sent failed } } }',
  );
  return data.journalActivity.services;
}

/** `ATTENTION`: it works, and something needs the owner. `UNKNOWN`: nobody looked. */
export type ServiceHealth = 'OK' | 'ATTENTION' | 'FAILING' | 'UNKNOWN';

export type ServiceProblem = {
  id: string;
  service: string;
  title: string;
  detail: string;
  health: ServiceHealth;
  since: string;
  /** null while it goes on. */
  endedAt: string | null;
};

export type ServiceState = { service: string; health: ServiceHealth; since: string | null; problems: ServiceProblem[] };

/** `checkedAt`: when the platform's alerts last answered; null: never. */
export type ServiceStates = { checkedAt: string | null; services: ServiceState[] };

const PROBLEM = 'id service title detail health since endedAt';

/** How every service is now. */
export async function loadStates(token: string): Promise<ServiceStates> {
  const data = await graphql<{ serviceStates: ServiceStates }>(
    token,
    `query ServiceStates { serviceStates { checkedAt services { service health since problems { ${PROBLEM} } } } }`,
  );
  return data.serviceStates;
}

/** How many days back the opened line looks. */
export const PAST_DAYS = 7;

/** What was wrong and is over, the last to end first. */
export async function loadPastProblems(token: string): Promise<ServiceProblem[]> {
  const data = await graphql<{ pastServiceProblems: ServiceProblem[] }>(token, `query PastServiceProblems { pastServiceProblems(days: ${PAST_DAYS}) { ${PROBLEM} } }`);
  return data.pastServiceProblems;
}

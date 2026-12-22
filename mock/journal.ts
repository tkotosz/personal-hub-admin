// The journal's made-up events for the mock API: two chains (an activity and its video; a bill whose
// notification failed), a rule that ran and a search update every few minutes, 60 events in all.

type MockEvent = {
  id: string;
  cursor: string;
  source: string;
  type: string;
  subject: string;
  time: string;
  recordedAt: string;
  outcome: 'OK' | 'FAILED';
  receivedBy: string[];
  traceId: string;
  correlationId: string | null;
};

type Filter = { sources?: string[]; types?: string[]; exceptTypes?: string[]; subject?: string; traceId?: string; outcome?: string };

const CHAINS: { type: string; receivedBy: string[]; trace: string; failed?: boolean }[] = [
  { type: 'activities.activity.imported', receivedBy: ['wornways'], trace: 'ride' },
  { type: 'wornways.video.rendered', receivedBy: [], trace: 'ride' },
  { type: 'wornways.notification.requested', receivedBy: ['notifier'], trace: 'ride' },
  { type: 'notifier.notification.sent', receivedBy: [], trace: 'ride' },
  { type: 'bills.bill.imported', receivedBy: [], trace: 'bill' },
  { type: 'bills.notification.requested', receivedBy: ['notifier'], trace: 'bill' },
  { type: 'notifier.notification.failed', receivedBy: [], trace: 'bill', failed: true },
  { type: 'automations.run.finished', receivedBy: [], trace: 'nightly', failed: true },
];

/** Oldest first; the chains are the newest. */
function events(): MockEvent[] {
  const quiet = Array.from({ length: 52 }, (_, i) =>
    i % 2 === 0
      ? { type: 'automations.run.finished', receivedBy: [], trace: `run-${i}` }
      : { type: 'files.searchDocument.updated', receivedBy: ['search'], trace: `file-${i}` },
  );
  const all = [...quiet, ...CHAINS];
  return all.map((event, i) => {
    const time = new Date(Date.now() - (all.length - i) * 90_000).toISOString();
    return {
      id: `event-${i}`,
      cursor: String(i),
      source: event.type.split('.')[0],
      type: event.type,
      subject: `thing-${i}`,
      time,
      recordedAt: time,
      outcome: 'failed' in event && event.failed === true ? 'FAILED' : 'OK',
      receivedBy: event.receivedBy,
      traceId: event.trace,
      correlationId: null,
    };
  });
}

/** As the topic exchange matches: `*` is one word, `#` any number. */
function matches(pattern: string, type: string): boolean {
  const expression = pattern
    .split('.')
    .map((word) => (word === '*' ? '[^.]+' : word === '#' ? '.*' : word))
    .join('\\.');
  return new RegExp(`^${expression}$`).test(type);
}

export function journalEvents(_: unknown, { first, after, order, filter }: { first: number; after?: string; order: string; filter?: Filter }) {
  const all = events().filter(
    (e) =>
      (filter?.sources?.includes(e.source) ?? true) &&
      (filter?.types?.some((p) => matches(p, e.type)) ?? true) &&
      !(filter?.exceptTypes?.some((p) => matches(p, e.type)) ?? false) &&
      (filter?.subject === undefined || filter.subject === e.subject) &&
      (filter?.traceId === undefined || filter.traceId === e.traceId) &&
      (filter?.outcome === undefined || filter.outcome === e.outcome),
  );
  const ordered = order === 'OLDEST_FIRST' ? all : all.reverse();
  const start = after === undefined || after === null ? 0 : ordered.findIndex((e) => e.cursor === after) + 1;
  const nodes = ordered.slice(start, start + first);
  return {
    nodes,
    totalCount: ordered.length,
    pageInfo: { hasNextPage: start + first < ordered.length, endCursor: nodes.at(-1)?.cursor ?? null },
  };
}

export function journalActivity() {
  const all = events();
  const names = [...new Set(all.flatMap((e) => [e.source, ...e.receivedBy]))].sort();
  return {
    since: all[0].time,
    services: names.map((service) => {
      const sent = all.filter((e) => e.source === service);
      return {
        service,
        sent: sent.length,
        received: all.filter((e) => e.receivedBy.includes(service)).length,
        failed: sent.filter((e) => e.outcome === 'FAILED').length,
        lastSentAt: sent.at(-1)?.recordedAt ?? null,
      };
    }),
  };
}

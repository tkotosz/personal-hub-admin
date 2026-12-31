import { when } from '@tkotosz/adventure-kit/words';
import { useCallback, useEffect, useState } from 'react';
import type { PageProps } from '../shell/Shell.tsx';
import { Chips, ErrorNote, Facts, PageHead, Pill, ServiceIcon, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import {
  CHAIN_LIMIT,
  filterOf,
  listEvents,
  loadChain,
  loadServices,
  type EventPage,
  type JournalEvent,
  type ServiceActivity,
  type Show,
} from './api.ts';
import { ACTORS, actorName, eventName, moment, route, signOf } from './events.ts';
import { Services } from './Services.tsx';

const SHOWS: { value: Show; label: string }[] = [
  { value: 'events', label: 'Events' },
  { value: 'failures', label: 'Failures' },
  { value: 'everything', label: 'Everything' },
];

const HINT: Record<Show, string> = {
  events: 'Rules that ran and search updates are left out: they are under Everything.',
  failures: 'Only what failed, rules included.',
  everything: 'Every event, rules that ran and search updates too.',
};

/** Sent by the same service with the same id: one event, whichever page or chain gave it. */
const keyOf = (event: JournalEvent): string => `${event.source}/${event.id}`;

/** The journal: how the services are, and what happened in the hub in the last 30 days. `?show=`, `?service=`, `?by=` narrow it. */
export function JournalPage({ token, search, navigate, onSessionExpired }: PageProps) {
  const { busy, error, run } = useApi(onSessionExpired);
  const [page, setPage] = useState<EventPage | null>(null);
  const [services, setServices] = useState<ServiceActivity[]>([]);
  const [opened, setOpened] = useState<JournalEvent | null>(null);
  const [asked, setAsked] = useState(0);
  const show = SHOWS.find((s) => s.value === search.get('show'))?.value ?? 'events';
  const source = search.get('service');
  const actor = search.get('by');

  const reload = useCallback(() => run(async () => setPage(await listEvents(token, filterOf(show, source, actor), null))), [run, token, show, source, actor]);
  useEffect(() => void reload(), [reload]);
  // only the choice of services: without it the list still works
  useEffect(() => void loadServices(token).then(setServices, () => undefined), [token]);

  const loadMore = () =>
    run(async () => {
      if (page === null) return;
      const next = await listEvents(token, filterOf(show, source, actor), page.pageInfo.endCursor);
      setPage({ ...next, nodes: [...page.nodes, ...next.nodes] });
    });

  const narrow = (to: { show?: Show; source?: string | null; actor?: string | null }) => {
    const query = new URLSearchParams();
    const nextShow = to.show ?? show;
    const nextSource = to.source === undefined ? source : to.source;
    const nextActor = to.actor === undefined ? actor : to.actor;
    if (nextShow !== 'events') query.set('show', nextShow);
    if (nextSource !== null) query.set('service', nextSource);
    if (nextActor !== null) query.set('by', nextActor);
    navigate(query.size === 0 ? '/journal' : `/journal?${query}`);
  };

  const names = services.map((s) => s.service);
  if (source !== null && !names.includes(source)) names.push(source);
  const actors = actor === null || ACTORS.includes(actor) ? ACTORS : [...ACTORS, actor];

  return (
    <>
      <PageHead title="Journal" sub="What happened in the hub in the last 30 days, newest first.">
        <button
          className="btn"
          disabled={busy}
          onClick={() => {
            setAsked(asked + 1);
            void reload();
          }}
        >
          Refresh
        </button>
      </PageHead>
      <Services token={token} asked={asked} onSessionExpired={onSessionExpired} />
      <div className="toolbar journal-filter">
        <Chips label="Show" value={show} choices={SHOWS} onChange={(value) => narrow({ show: value })} />
        <select aria-label="Service" value={source ?? ''} onChange={(e) => narrow({ source: e.target.value === '' ? null : e.target.value })}>
          <option value="">Every service</option>
          {names.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <select aria-label="Done by" value={actor ?? ''} onChange={(e) => narrow({ actor: e.target.value === '' ? null : e.target.value })}>
          <option value="">By anyone</option>
          {actors.map((one) => (
            <option key={one} value={one}>
              {actorName(one)}
            </option>
          ))}
        </select>
      </div>
      <p className="muted">{HINT[show]}</p>
      <ErrorNote message={error} onRetry={() => void reload()} />
      {page !== null && (
        <div className="card list">
          {page.nodes.length === 0 && <p className="muted empty">{show === 'failures' ? 'Nothing failed.' : 'Nothing happened.'}</p>}
          {page.nodes.map((event) => (
            <EventRow key={keyOf(event)} event={event} at={when(event.time)} onOpen={() => setOpened(event)} />
          ))}
          {page.pageInfo.hasNextPage && (
            <button className="btn more" disabled={busy} onClick={() => void loadMore()}>
              Load more
            </button>
          )}
        </div>
      )}
      {opened !== null && (
        <Opened key={keyOf(opened)} event={opened} token={token} onOpen={setOpened} onClose={() => setOpened(null)} onSessionExpired={onSessionExpired} />
      )}
    </>
  );
}

function EventRow({ event, at, here = false, onOpen }: { event: JournalEvent; at: string; here?: boolean; onOpen: () => void }) {
  const sign = signOf(event.source);
  return (
    <button className={`r link${here ? ' here' : ''}`} aria-current={here ? 'true' : undefined} onClick={onOpen}>
      {sign === null ? (
        <span className="ic" aria-hidden="true">
          •
        </span>
      ) : (
        <ServiceIcon id={sign} />
      )}
      <div className="t">
        <b>{eventName(event.type)}</b>
        <span>
          {/* the system is behind most events: only the others are named in the list */}
          {event.actor !== null && event.actor !== 'system' && <strong>{actorName(event.actor)} · </strong>}
          {route(event.source, event.receivedBy)}
        </span>
      </div>
      <div className="end">
        {event.outcome === 'FAILED' && <Pill tone="bad">Failed</Pill>} {at}
      </div>
    </button>
  );
}

/** One event, and the chain it is in: what led to it and what it led to. */
function Opened({
  event,
  token,
  onOpen,
  onClose,
  onSessionExpired,
}: {
  event: JournalEvent;
  token: string;
  onOpen: (event: JournalEvent) => void;
  onClose: () => void;
  onSessionExpired: () => void;
}) {
  const { error, run } = useApi(onSessionExpired);
  const [chain, setChain] = useState<EventPage | null>(null);
  const { traceId } = event;

  const load = useCallback(() => run(async () => setChain(traceId === null ? null : await loadChain(token, traceId))), [run, token, traceId]);
  useEffect(() => void load(), [load]);

  return (
    <Sheet title={eventName(event.type)} onClose={onClose}>
      <Facts
        facts={[
          ['Type', event.type],
          ['When', moment(event.time)],
          ['Done by', event.actor === null ? 'not known' : actorName(event.actor)],
          ['From', event.source],
          ['To', event.receivedBy.length === 0 ? 'no service in particular' : event.receivedBy.join(', ')],
          ['About', event.subject],
          ['Outcome', event.outcome === 'FAILED' ? <Pill tone="bad">Failed</Pill> : null],
        ]}
      />
      <h3>What led to what</h3>
      <ErrorNote message={error} onRetry={() => void load()} />
      {traceId === null && <p className="muted">This event is in no chain.</p>}
      {chain !== null && chain.nodes.length === 1 && <p className="muted">Nothing before it, nothing after it.</p>}
      {chain !== null && chain.nodes.length > 1 && (
        <ol className="chain list" aria-label="The chain">
          {chain.nodes.map((one) => (
            <li key={keyOf(one)}>
              <EventRow event={one} at={moment(one.time)} here={keyOf(one) === keyOf(event)} onOpen={() => onOpen(one)} />
            </li>
          ))}
        </ol>
      )}
      {chain?.pageInfo.hasNextPage === true && <p className="muted">Only the first {CHAIN_LIMIT} events of the chain are shown.</p>}
    </Sheet>
  );
}

import { when } from '@tkotosz/adventure-kit/words';
import { useCallback, useEffect, useRef, useState } from 'react';
import { graphql, SessionExpired } from '../api.ts';
import { useAvailable } from '../available.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { InnerLink } from '../ui/ActOnOpen.tsx';
import { Chips, ErrorNote, PageHead } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { decisionLink, listDecided, outcome, type Decision } from './api.ts';
import { DeckCard } from './Deck.tsx';
import { holding, type Held, type Holding } from './holding.ts';
import { cardsOf, failedText, gather, type Waiting } from './waiting.ts';

/** An answer that did not work, for a card that waits again. */
type Problem = { key: string; message: string };

/**
 * `/decisions`: everything that waits for the owner, from every service, as a deck: one card at a time,
 * with all there is to read on it, swiped or answered with its buttons (`Deck.tsx`). An answer can be
 * undone for a moment before it is sent. `?card=<key>` starts with that card; `?show=decided` lists the
 * questions that are over.
 */
export default function DecisionsPage(props: PageProps) {
  const { search, navigate, onSessionExpired } = props;
  const decided = search.get('show') === 'decided';
  const [held, setHeld] = useState<Held | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const expired = useRef(onSessionExpired);
  expired.current = onSessionExpired;
  const [answers] = useState<Holding>(() =>
    holding({
      changed: setHeld,
      failed: ({ key, title }, error) => {
        if (error instanceof SessionExpired) expired.current();
        else setProblem({ key, message: `Not done: ${title}. ${error instanceof Error ? error.message : String(error)}` });
      },
    }),
  );
  useEffect(() => {
    // Leaving the page or the app sends what is still held.
    const onHide = () => {
      if (document.visibilityState === 'hidden') void answers.flush();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      void answers.flush();
    };
  }, [answers]);

  return (
    <>
      <PageHead title="To decide" sub="What waits for you, from every service" />
      <Chips
        label="Show"
        value={decided ? 'decided' : 'waiting'}
        choices={[
          { value: 'waiting', label: 'Waiting' },
          { value: 'decided', label: 'Decided' },
        ]}
        onChange={(show) => navigate(show === 'decided' ? '/decisions?show=decided' : '/decisions')}
      />
      <ErrorNote message={problem?.message ?? null} />
      {decided ? <Decided {...props} settle={answers.flush} /> : <Deck {...props} answers={answers} held={held} problem={problem} onAnswer={() => setProblem(null)} />}
    </>
  );
}

function Deck({ token, navigate, search, onSessionExpired, answers, held, problem, onAnswer }: PageProps & { answers: Holding; held: Held | null; problem: Problem | null; onAnswer: () => void }) {
  const { queries } = useAvailable();
  const { busy, error, run } = useApi(onSessionExpired);
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  /** The keys of the cards still in the deck, the top one first. */
  const [order, setOrder] = useState<string[]>([]);
  /** Goes up with every move, so a card that comes back starts in the middle again. */
  const [turn, setTurn] = useState(0);
  // The deck must not be dealt again when a token is renewed.
  const latest = useRef(token);
  latest.current = token;
  const wanted = useRef(search.get('card'));

  const load = useCallback(
    (first: string | null) =>
      run(async () => {
        const found = await gather((query, variables) => graphql(latest.current, query, variables), queries);
        const pending = answers.pending();
        const keys = cardsOf(found).map((card) => card.key).filter((key) => !pending.has(key));
        setWaiting(found);
        setOrder(first !== null && keys.includes(first) ? [first, ...keys.filter((key) => key !== first)] : keys);
        setTurn((n) => n + 1);
      }),
    [run, queries, answers],
  );
  // An answer that did not work: what still waits is read again, with that card on top.
  useEffect(() => void load(problem?.key ?? wanted.current), [load, problem]);

  if (waiting === null) return error === null ? <p className="muted">Loading…</p> : <ErrorNote message={error} onRetry={() => void load(wanted.current)} />;
  const cards = cardsOf(waiting);
  const top = cards.find((card) => card.key === order[0]);
  const more = waiting.total > cards.length;
  const move = (next: string[]) => {
    setOrder(next);
    setTurn((n) => n + 1);
    scrollTo(0, 0);
  };
  return (
    <>
      <ErrorNote message={error ?? (waiting.failed.length === 0 ? null : failedText(waiting.failed))} onRetry={() => void load(order[0] ?? null)} />
      {top === undefined ? (
        waiting.failed.length === 0 && !more && <p className="muted">Nothing waits for you.</p>
      ) : (
        <div className="deck">
          <p className="muted deck-count" aria-live="polite">
            {order.length + waiting.total - cards.length} to decide
          </p>
          <DeckCard
            key={`${top.key}:${turn}`}
            card={top}
            token={token}
            navigate={navigate}
            onSessionExpired={onSessionExpired}
            onDecide={(said, send) => {
              onAnswer();
              answers.hold({ key: top.key, title: top.title, said, send });
              move(order.filter((key) => key !== top.key));
            }}
            onLater={order.length > 1 ? () => move([...order.slice(1), top.key]) : null}
          />
        </div>
      )}
      {top === undefined && more && (
        <button className="btn" disabled={busy} onClick={() => void answers.flush().then(() => load(null))}>
          Show the rest
        </button>
      )}
      {held !== null && (
        <div className="toast deck-held" role="status">
          <span>{held.said}</span>
          <button
            className="btn small"
            onClick={() => {
              const back = answers.undo();
              if (back !== null) move([back.key, ...order.filter((key) => key !== back.key)]);
            }}
          >
            Undo
          </button>
        </div>
      )}
    </>
  );
}

/** The questions that are over. `settle`: an answer still on its way has to arrive first. */
function Decided({ token, navigate, onSessionExpired, settle }: PageProps & { settle: () => Promise<void> }) {
  const { error, run } = useApi(onSessionExpired);
  const available = useAvailable().queries.has('automationDecisions');
  const [decided, setDecided] = useState<Decision[] | null>(null);
  const load = useCallback(() => run(async () => {
    await settle();
    setDecided(available ? await listDecided(token) : []);
  }), [run, token, available, settle]);
  useEffect(() => void load(), [load]);
  return (
    <>
      <ErrorNote message={error} onRetry={() => void load()} />
      {decided === null && error === null && <p className="muted">Loading…</p>}
      {decided?.length === 0 && <p className="muted">No question was decided in the last 90 days.</p>}
      {decided !== null && decided.length > 0 && (
        <div className="card list" aria-label="Decided">
          {decided.map((d) => (
            <InnerLink key={d.id} to={decisionLink(d.id)} navigate={navigate} className="r link">
              <div className="t wrap">
                <b>{d.question}</b>
                <span>{outcome(d)}</span>
              </div>
              <div className="end">{when(d.endedAt ?? d.askedAt)}</div>
            </InnerLink>
          ))}
        </div>
      )}
    </>
  );
}

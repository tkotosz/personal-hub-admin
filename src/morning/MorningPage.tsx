import { useEffect, useReducer, useRef, useState, type ReactNode } from 'react';
import { createDeck, keyDirections, SwipeCard, useSwipeKeys, type Direction, type SwipeCardHandle } from '@tkotosz/deck-kit';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Film,
  List,
  Newspaper,
  Play,
  RotateCcw,
  Sunrise,
  X,
} from 'lucide-react';
import { graphql, SessionExpired } from '../api.ts';
import { useAvailable } from '../available.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { Artwork } from './Artwork.tsx';
import type { Edition } from './api.ts';
import { prepare, useLatest } from './daily.ts';
import { editionDate, shift, zone, type Story } from './edition.ts';
import { progress, store, type Progress } from './progress.ts';
import './morning.css';

const { emptyDeck, reduceDeck } = createDeck<Story, never>((s) => s.id);
const actions = [
  { direction: 'left', label: 'Pass', tone: 'pass', Icon: ArrowLeft },
  { direction: 'up', label: 'Details', tone: 'details', Icon: ArrowUp },
  { direction: 'down', label: 'Undo', tone: 'undo', Icon: ArrowDown },
  { direction: 'right', label: 'Save', tone: 'save', Icon: ArrowRight },
] as const;
const icons = { News: Newspaper, YouTube: Play, Cinema: Film };
const clock = new Intl.DateTimeFormat('en-GB', { timeZone: zone, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function MorningPage({ token, onSessionExpired, navigate }: PageProps) {
  const latest = useLatest();
  const [offset, setOffset] = useState(0);
  const day = shift(latest, offset);
  const [retry, setRetry] = useState(0);
  const [edition, setEdition] = useState<Edition & { day: string }>();
  const [error, setError] = useState(false);
  const { queries } = useAvailable();
  const available = queries.has('syncSources') && queries.has('syncItems');
  useEffect(() => {
    if (!available) return;
    let active = true;
    setEdition(undefined);
    setError(false);
    prepare((query, variables) => graphql(token, query, variables), day, retry > 0).then(
      (data) => {
        if (active) setEdition({ ...data, day });
      },
      (reason) => {
        if (!active) return;
        if (reason instanceof SessionExpired) onSessionExpired();
        else setError(true);
      },
    );
    return () => {
      active = false;
    };
  }, [token, day, retry, available, onSessionExpired]);

  const reload = () => setRetry((n) => n + 1);
  const masthead = (
    <header className="db-head">
      <div className="db-name">
        <Sunrise size={34} strokeWidth={1.6} />
        <h1>Daybreak</h1>
        <button className="db-close" aria-label="Close Daybreak" onClick={() => navigate('/')}>
          <X />
        </button>
      </div>
      <div className="db-date">
        <button disabled={offset === -6} onClick={() => setOffset(offset - 1)} aria-label="Previous morning">
          <ChevronLeft />
        </button>
        <time dateTime={day}>{editionDate(day)}</time>
        <button disabled={!offset} onClick={() => setOffset(offset + 1)} aria-label="Next morning">
          <ChevronRight />
        </button>
      </div>
    </header>
  );
  return (
    <main className="daybreak">
      {edition?.day === day && available ? (
        <Pile key={day} {...{ day, latest, edition, masthead, reload }} />
      ) : (
        <div className="db-loading">
          {masthead}
          {error || !available ? (
            <p role="alert">
              Couldn’t load your sources.{' '}
              <button className="btn" onClick={() => (available ? reload() : location.reload())}>
                Retry
              </button>
            </p>
          ) : (
            <p role="status">Gathering your morning edition…</p>
          )}
        </div>
      )}
      <footer className="db-foot">
        <span>Daily at 08:00 · Budapest</span>
        <button onClick={reload}>Refresh</button>
        <button onClick={() => navigate('/sources')}>Sources ↗</button>
      </footer>
    </main>
  );
}

function Pile({
  day,
  latest,
  edition: { cards, warnings },
  masthead,
  reload,
}: {
  day: string;
  latest: string;
  edition: Edition;
  masthead: ReactNode;
  reload(): void;
}) {
  const [choices, setChoices] = useState(() => progress(day));
  const [temporary, setTemporary] = useState(false);
  const [deck, dispatch] = useReducer(reduceDeck, emptyDeck, (initial) =>
    reduceDeck(initial, { type: 'loaded', cards: cards.filter((s) => !choices[s.id]), more: false }),
  );
  const [panel, setPanel] = useState<'list' | 'saved' | 'details' | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const card = useRef<SwipeCardHandle>(null);
  const nextId = useRef(0);
  const [version, setVersion] = useState(0);
  const top = deck.cards[0];
  const last = deck.history.at(-1);
  const saved = cards.filter((item) => choices[item.id] === 'save');
  const done = cards.length - deck.cards.length;
  useSwipeKeys(card, !!top && !panel, keyDirections);
  useEffect(() => {
    if (panel) {
      dialog.current?.showModal();
      dialog.current?.scrollTo(0, 0);
    } else dialog.current?.close();
  }, [panel]);
  function record(next: Progress) {
    setChoices(next);
    setTemporary(!store(day, latest, next));
  }
  function undo() {
    if (!last) return;
    const updated = { ...choices };
    delete updated[last.changes[0].card.id];
    record(updated);
    dispatch({ type: 'undone', id: last.id });
  }
  function decide(direction: Direction) {
    if (!top) return;
    if (direction === 'up' || direction === 'down') {
      setVersion((n) => n + 1);
      if (direction === 'up') setPanel('details');
      else undo();
      return;
    }
    const action = direction === 'right' ? 'save' : 'pass';
    record({ ...choices, [top.id]: action });
    dispatch({ type: 'decided', decision: { action, id: ++nextId.current, changes: [{ card: top, undo: [] }] } });
  }
  return (
    <div className="db-layout">
      <section className="db-info">
        {masthead}
        <div className="db-tools">
          <button onClick={() => setPanel('list')}>
            <List size={17} /> Edition <b>{cards.length}</b>
          </button>
          <button onClick={() => setPanel('saved')}>
            <Bookmark size={16} /> Saved <b>{saved.length}</b>
          </button>
        </div>
        {warnings.length > 0 && (
          <div className="db-warning" role="status">
            {warnings.join(' · ')} <button onClick={reload}>Retry</button>
          </div>
        )}
        {temporary && <p role="status">Progress is available only until you leave this page.</p>}
        <div className="db-progress" aria-live="polite">
          <progress value={done} max={cards.length || 1} />
          <span>
            {done} / {cards.length} done
          </span>
        </div>
        <div className="db-next">
          {deck.cards.length > 1 && (
            <>
              <h2>Coming up</h2>
              <Rows items={deck.cards.slice(1, 4)} choices={choices} />
            </>
          )}
        </div>
      </section>
      <section className="db-stage" aria-label="Morning pile">
        {top ? (
          <div className={'db-stack' + (deck.cards.length > 1 ? ' stacked' : '')}>
            <SwipeCard ref={card} key={top.id + ':' + version} actions={actions.filter((a) => a.direction !== 'down' || last)} onAction={decide}>
              <article className="db-story">
                <Artwork story={top} />
                <div className="db-copy">
                  <Metadata item={top} />
                  <h2>{top.title}</h2>
                  {top.summary && <p>{top.summary}</p>}
                  <div className="db-link">
                    <span>{top.tag}</span>
                    <Visit item={top} />
                  </div>
                </div>
              </article>
            </SwipeCard>
          </div>
        ) : (
          <div className="db-end">
            <Sunrise size={56} strokeWidth={1.4} />
            <h2>{cards.length ? 'You’re all caught up.' : 'A quiet morning.'}</h2>
            <p>
              {cards.length
                ? 'Your next edition arrives at 08:00 Budapest time.'
                : 'No stories for this edition. Check your sources or try another day.'}
            </p>
            {saved.length > 0 && (
              <button onClick={() => setPanel('saved')}>
                <BookmarkCheck size={18} /> View saved ({saved.length})
              </button>
            )}
            {last && (
              <button onClick={undo}>
                <RotateCcw size={17} /> Undo last swipe
              </button>
            )}
          </div>
        )}
        {top && (
          <nav className="db-controls" aria-label="Swipe actions">
            {actions.map(({ direction, Icon, label }) => (
              <button
                key={direction}
                className={'db-' + direction}
                title={label + ' · Arrow ' + direction}
                disabled={direction === 'down' && !last}
                onClick={() => (direction === 'down' ? undo() : void card.current?.swipe(direction))}
              >
                <Icon size={19} />
                {label}
              </button>
            ))}
          </nav>
        )}
      </section>
      <dialog ref={dialog} className="db-dialog" onCancel={() => setPanel(null)} aria-label={panel === 'saved' ? 'Saved' : 'Edition'}>
        <div className="db-dialog-head">
          <strong>{panel === 'saved' ? 'Saved' : panel === 'list' ? 'Your edition' : 'Details'}</strong>
          <button aria-label="Close" onClick={() => setPanel(null)}>
            <X />
          </button>
        </div>
        {panel === 'details' && top ? (
          <div className="db-detail">
            <Metadata item={top} />
            <h2>{top.title}</h2>
            <p>{top.summary || top.tag}</p>
            <Visit item={top} />
          </div>
        ) : (
          panel && (
            <>
              <p>
                {panel === 'saved'
                  ? 'Saved for this edition on this device. Revisit the past seven mornings while sources retain these items.'
                  : editionDate(day) + ' · 08:00 Budapest'}
              </p>
              {panel === 'saved' && !saved.length && <p>Swipe right to save a story here.</p>}
              <Rows
                items={panel === 'saved' ? saved : cards}
                choices={choices}
                onRead={(id, read) => record({ ...choices, [id]: read ? 'read' : 'save' })}
              />
            </>
          )
        )}
      </dialog>
    </div>
  );
}

function Metadata({ item }: { item: Story }) {
  const Icon = icons[item.section];
  return (
    <div className="db-meta">
      <Icon size={15} />
      <strong>{item.section}</strong>
      <span>{item.source}</span>
      {item.time && <time dateTime={item.time}>{clock.format(new Date(item.time))}</time>}
    </div>
  );
}
function Visit({ item }: { item: Story }) {
  return (
    <a
      target="_blank"
      rel="noreferrer"
      href={item.url}
      // Stop before Deck Kit's native drag listener sees even a small movement during a tap.
      onPointerDownCapture={(event) => event.stopPropagation()}
      draggable={false}
    >
      {item.section === 'YouTube' ? 'Watch on YouTube' : item.section === 'Cinema' ? 'View film' : 'Read article'} <ArrowUpRight size={17} />
    </a>
  );
}
function Rows({ items, choices, onRead }: { items: Story[]; choices: Progress; onRead?(id: string, read: boolean): void }) {
  return items.map((item) => {
    const choice = choices[item.id];
    const Icon = choice === 'save' ? BookmarkCheck : choice ? Check : icons[item.section];
    return (
      <div className="db-row" key={item.id}>
        <a target="_blank" rel="noreferrer" href={item.url}>
          <Icon size={18} />
          <span>
            <small>
              {item.section} · {item.source}
              {choice === 'read' && ' · Read'}
            </small>
            {item.title}
          </span>
          <ArrowUpRight size={16} />
        </a>
        {onRead && (choice === 'save' || choice === 'read') && (
          <button onClick={() => onRead(item.id, choice === 'save')}>{choice === 'save' ? 'Mark as read' : 'Save again'}</button>
        )}
      </div>
    );
  });
}

import { useCallback, useEffect, useReducer, useRef, useState, type ReactNode } from 'react';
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
  Compass,
  Cpu,
  Film,
  Globe,
  List,
  Newspaper,
  Play,
  RotateCcw,
  Sunrise,
  X,
} from 'lucide-react';
import { SessionExpired } from '../api.ts';
import { useAvailable } from '../available.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { Artwork } from './Artwork.tsx';
import { chooseStory, loadMorning, type Morning } from './api.ts';
import { useLatest } from './daily.ts';
import { editionDate, leftOut, neighbor, pageOf, savedAfter, sectionNames, zone, type Choice, type Edition, type Story } from './edition.ts';
import './morning.css';

const { emptyDeck, reduceDeck } = createDeck<Story, never>((s) => s.id);
const actions = [
  { direction: 'left', label: 'Pass', tone: 'pass', Icon: ArrowLeft },
  { direction: 'up', label: 'Details', tone: 'details', Icon: ArrowUp },
  { direction: 'down', label: 'Undo', tone: 'undo', Icon: ArrowDown },
  { direction: 'right', label: 'Save', tone: 'save', Icon: ArrowRight },
] as const;
const icons = { HUNGARY: Newspaper, WORLD: Globe, TECH: Cpu, INTERESTS: Compass, VIDEOS: Play, CINEMA: Film };
const clock = new Intl.DateTimeFormat('en-GB', { timeZone: zone, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
/** How often an edition that is due and not there yet is looked for. */
const LOOK_AGAIN = 30_000;

type Choices = Record<string, Choice | null>;

export default function MorningPage({ token, onSessionExpired, navigate }: PageProps) {
  const latest = useLatest();
  const [chosen, setChosen] = useState<string | null>(null);
  const day = chosen ?? latest;
  const [retry, setRetry] = useState(0);
  const [morning, setMorning] = useState<Morning & { day: string }>();
  const [error, setError] = useState(false);
  const available = useAvailable().queries.has('syncEdition');
  useEffect(() => {
    if (!available) return;
    let active = true;
    setError(false);
    loadMorning(token, day).then(
      (data) => {
        if (active) setMorning({ ...data, day });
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

  const shown = morning?.day === day ? morning : undefined;
  const missing = shown !== undefined && shown.syncEdition === null;
  const reload = () => {
    setMorning((now) => now && { ...now, day: '' });
    setRetry((n) => n + 1);
  };
  useEffect(() => {
    if (!missing || day !== latest) return;
    const timer = setInterval(() => setRetry((n) => n + 1), LOOK_AGAIN);
    return () => clearInterval(timer);
  }, [missing, day, latest]);

  // The days of the last answer stay while another edition loads.
  const days = morning?.syncEditionDays ?? [];
  const before = neighbor(days, day, -1);
  const after = day === latest ? null : (neighbor(days, day, 1) ?? latest);
  const go = (to: string | null) => setChosen(to === latest ? null : to);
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
        <button disabled={before === null} onClick={() => go(before)} aria-label="Previous morning">
          <ChevronLeft />
        </button>
        <time dateTime={day}>{editionDate(day)}</time>
        <button disabled={after === null} onClick={() => go(after)} aria-label="Next morning">
          <ChevronRight />
        </button>
      </div>
    </header>
  );
  return (
    <main className="daybreak">
      {shown?.syncEdition ? (
        <Pile key={`${day} ${retry}`} edition={shown.syncEdition} kept={shown.syncSavedStories} {...{ token, onSessionExpired, masthead }} />
      ) : (
        <div className="db-loading">
          {masthead}
          {error || !available ? (
            <p role="alert">
              Couldn’t load the edition.{' '}
              <button className="btn" onClick={() => (available ? reload() : location.reload())}>
                Retry
              </button>
            </p>
          ) : missing ? (
            <p role="status">{day === latest ? 'This morning’s edition is being made. It takes a few minutes.' : 'There is no edition of this day.'}</p>
          ) : (
            <p role="status">Opening your morning edition…</p>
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

/**
 * Sends each choice to the hub, one after the other, so that an undo never arrives before its swipe. What could not be
 * sent is kept to send again.
 */
function useChoosing(token: string, onSessionExpired: () => void) {
  const waiting = useRef(new Map<string, Choice | null>());
  const queue = useRef(Promise.resolve());
  const [unsent, setUnsent] = useState(0);
  const send = useCallback(
    (id: string) => {
      queue.current = queue.current.then(async () => {
        const choice = waiting.current.get(id);
        if (choice === undefined) return;
        try {
          await chooseStory(token, id, choice);
          if (waiting.current.get(id) === choice) waiting.current.delete(id);
          setUnsent(0);
        } catch (reason) {
          if (reason instanceof SessionExpired) onSessionExpired();
          setUnsent(waiting.current.size);
        }
      });
    },
    [token, onSessionExpired],
  );
  return {
    unsent,
    choose(id: string, choice: Choice | null) {
      waiting.current.set(id, choice);
      send(id);
    },
    again: () => [...waiting.current.keys()].forEach(send),
  };
}

function Pile({
  token,
  onSessionExpired,
  edition: { day, stories, sections },
  kept,
  masthead,
}: {
  token: string;
  onSessionExpired(): void;
  edition: Edition;
  kept: Story[];
  masthead: ReactNode;
}) {
  const [choices, setChoices] = useState<Choices>(() => Object.fromEntries([...kept, ...stories].map((s) => [s.id, s.choice])));
  const [saved, setSaved] = useState(kept);
  const { unsent, choose, again } = useChoosing(token, onSessionExpired);
  const [deck, dispatch] = useReducer(reduceDeck, emptyDeck, (initial) =>
    reduceDeck(initial, { type: 'loaded', cards: stories.filter((s) => s.choice === null), more: false }),
  );
  const [panel, setPanel] = useState<'list' | 'saved' | 'details' | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const card = useRef<SwipeCardHandle>(null);
  const nextId = useRef(0);
  const [version, setVersion] = useState(0);
  const top = deck.cards[0];
  const last = deck.history.at(-1);
  const done = stories.length - deck.cards.length;
  const left = leftOut(sections);
  useSwipeKeys(card, !!top && !panel, keyDirections);
  useEffect(() => {
    if (panel) {
      dialog.current?.showModal();
      dialog.current?.scrollTo(0, 0);
    } else dialog.current?.close();
  }, [panel]);
  function record(story: Story, choice: Choice | null) {
    setChoices((now) => ({ ...now, [story.id]: choice }));
    setSaved((now) => savedAfter(now, story, choice));
    choose(story.id, choice);
  }
  function undo() {
    if (!last) return;
    record(last.changes[0].card, null);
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
    record(top, direction === 'right' ? 'SAVED' : 'PASSED');
    dispatch({ type: 'decided', decision: { action, id: ++nextId.current, changes: [{ card: top, undo: [] }] } });
  }
  return (
    <div className="db-layout">
      <section className="db-info">
        {masthead}
        <div className="db-tools">
          <button onClick={() => setPanel('list')}>
            <List size={17} /> Edition <b>{stories.length}</b>
          </button>
          <button onClick={() => setPanel('saved')}>
            <Bookmark size={16} /> Saved <b>{saved.length}</b>
          </button>
        </div>
        {unsent > 0 && (
          <div className="db-warning" role="status">
            {unsent === 1 ? 'Your last swipe was' : `${unsent} swipes were`} not saved. <button onClick={again}>Retry</button>
          </div>
        )}
        <div className="db-progress" aria-live="polite">
          <progress value={done} max={stories.length || 1} />
          <span>
            {done} / {stories.length} done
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
                    <span>{tagOf(top)}</span>
                    <Visit item={top} />
                  </div>
                </div>
              </article>
            </SwipeCard>
          </div>
        ) : (
          <div className="db-end">
            <Sunrise size={56} strokeWidth={1.4} />
            <h2>{stories.length ? 'You’re all caught up.' : 'A quiet morning.'}</h2>
            <p>
              {stories.length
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
            <p>{top.summary || tagOf(top)}</p>
            <Visit item={top} />
            {top.papers.length > 0 && (
              <>
                <h3>Also in</h3>
                {top.papers.map((paper) => (
                  <div className="db-row" key={paper.source}>
                    <a target="_blank" rel="noreferrer" href={paper.url}>
                      <span>
                        <small>{paper.source}</small>
                        {paper.title}
                      </span>
                      <ArrowUpRight size={16} />
                    </a>
                  </div>
                ))}
              </>
            )}
          </div>
        ) : (
          panel && (
            <>
              <p>
                {panel === 'saved'
                  ? 'Saved on any morning, on any of your devices. A story stays here until you mark it as read.'
                  : editionDate(day) + ' · 08:00 Budapest'}
              </p>
              {panel === 'list' && left !== '' && <p className="db-left-out">The most important of the day: {left}.</p>}
              {panel === 'saved' && !saved.length && <p>Swipe right to save a story here.</p>}
              <Rows
                items={panel === 'saved' ? saved : stories}
                choices={choices}
                onRead={(story, read) => record(story, read ? 'READ' : 'SAVED')}
              />
            </>
          )
        )}
      </dialog>
    </div>
  );
}

/** How many papers wrote about it, or what else there is to say of it. */
function tagOf({ section, papers }: Story): string {
  if (papers.length > 0) return `In ${papers.length + 1} papers`;
  return section === 'CINEMA' ? 'In cinemas today' : section === 'VIDEOS' ? 'Subscriptions' : '';
}
function Metadata({ item }: { item: Story }) {
  const Icon = icons[item.section];
  return (
    <div className="db-meta">
      <Icon size={15} />
      <strong>{sectionNames[item.section]}</strong>
      <span>{item.source}</span>
      {item.publishedAt && <time dateTime={item.publishedAt}>{clock.format(new Date(item.publishedAt))}</time>}
    </div>
  );
}
function Visit({ item }: { item: Story }) {
  return (
    <a
      target="_blank"
      rel="noreferrer"
      href={pageOf(item)}
      // Stop before Deck Kit's native drag listener sees even a small movement during a tap.
      onPointerDownCapture={(event) => event.stopPropagation()}
      draggable={false}
    >
      {item.section === 'VIDEOS' ? 'Watch on YouTube' : item.section === 'CINEMA' ? 'View film' : 'Read article'} <ArrowUpRight size={17} />
    </a>
  );
}
function Rows({ items, choices, onRead }: { items: Story[]; choices: Choices; onRead?(story: Story, read: boolean): void }) {
  return items.map((item) => {
    const choice = choices[item.id];
    const Icon = choice === 'SAVED' ? BookmarkCheck : choice ? Check : icons[item.section];
    return (
      <div className="db-row" key={item.id}>
        <a target="_blank" rel="noreferrer" href={pageOf(item)}>
          <Icon size={18} />
          <span>
            <small>
              {[sectionNames[item.section], item.source].filter(Boolean).join(' · ')}
              {item.papers.length > 0 && ` +${item.papers.length}`}
              {choice === 'READ' && ' · Read'}
            </small>
            {item.title}
          </span>
          <ArrowUpRight size={16} />
        </a>
        {onRead && (choice === 'SAVED' || choice === 'READ') && (
          <button onClick={() => onRead(item, choice === 'SAVED')}>{choice === 'SAVED' ? 'Mark as read' : 'Save again'}</button>
        )}
      </div>
    );
  });
}

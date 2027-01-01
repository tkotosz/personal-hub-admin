import { keyDirections, SwipeCard, useSwipeKeys, type Direction, type SwipeCardHandle } from '@tkotosz/deck-kit';
import { clock, count } from '@tkotosz/adventure-kit/words';
import { useOver } from '@tkotosz/adventure-kit/ui';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Play, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { loadThumbnail, type Photo } from '../photos/api.ts';
import { loadOriginal } from '../photos/original.ts';
import { useNearPhotos } from '../photos/useNearPhotos.ts';
import { loadVideo } from '../photos/video.ts';
import { PhotoCloseUp } from './PhotoCloseUp.tsx';
import { comingOf, decided, hasRoom, MOST, pileOf, sortingOf, topOf, undone, type Choice, type Pile, type Said } from './sorting.ts';
import { VideoCloseUp } from './VideoCloseUp.tsx';
import './deck.css';

/** How many photos are loaded before their turn. */
const AHEAD = 4;
/** A little longer than a card takes to leave, in milliseconds. */
const LEAVES = 300;
/** A card told to go is seen to move after this, in milliseconds. */
const STARTS = 50;
/** Up is no choice: it shows the photo large, and plays a video. */
const CHOICES: Partial<Record<Direction, Choice>> = { left: 'no', right: 'yes', down: 'maybe' };
const ICONS = { left: ArrowLeft, up: ArrowUp, down: ArrowDown, right: ArrowRight };
const WORDS = {
  rest: { left: 'Nope', right: 'Add' },
  chosen: { left: 'Take out', right: 'Keep' },
};
/** What is said after a choice. */
const DONE: Record<Pile, Record<Choice, string>> = {
  rest: { yes: 'Added', no: 'Passed over', maybe: 'Comes again at the end' },
  chosen: { yes: 'Kept', no: 'Taken out', maybe: 'Comes again at the end' },
};
/** How long it stays, in milliseconds: as in the mail deck. */
const SAID_FOR = 5000;

type Props = {
  /** What the photos and videos are of: `day 3`. */
  name: string;
  pile: Pile;
  /** Of the whole day, the first one first. */
  photos: Photo[];
  timeZone: string;
  said: Said;
  /** `isAny`: whether a choice made in this deck stands. */
  onSay: (said: Said, isAny: boolean) => void;
  /** Something that could not be saved, with a way to try again. */
  problem: ReactNode;
  /** To the other pile, from the end of this one. */
  onReview: () => void;
  /** The next day with photos; null when there is none. */
  next: { name: string; go: () => void } | null;
  token: string;
  onClose: () => void;
};

/**
 * The photos of a day one after the other, each as large as the screen: to the right it goes on the page, to the left it doesn't, down it
 * comes again at the end, up it is there to look at closely, or plays when it is a video. After a choice there is an Undo for a moment, and
 * Ctrl+Z or Backspace always.
 */
export function PhotoDeck({ name, pile, photos, timeZone, said, onSay, problem, onReview, next, token, onClose }: Props) {
  const [sorting, setSorting] = useState(() => sortingOf(pileOf(pile, photos, said)));
  const card = useRef<SwipeCardHandle>(null);
  const { deck, before } = sorting;
  const photoOf = (id: string) => photos.find((p) => p.id === id)!;
  const top = topOf(deck);
  const coming = comingOf(deck, AHEAD);
  const near = top === null ? [] : [top, ...coming];
  // it may be taken back
  const last = deck.cards.slice(Math.max(0, deck.at - 1), deck.at);
  const hasSmall = (id: string) => photoOf(id).thumbnailPath !== null;
  const smalls = useNearPhotos(near.filter(hasSmall), last.filter(hasSmall), (id, signal) => loadThumbnail(token, photoOf(id).thumbnailPath!, signal));
  const addresses = useNearPhotos(near, last, (id, signal, onWait) => loadOriginal(token, id, signal, onWait));
  const stage = useRef<HTMLDivElement>(null);
  /** The card is on its way out. */
  const isLeaving = () => Number(getComputedStyle(stage.current?.querySelector('.swipe-card') ?? document.body).opacity) < 1;
  useSwipeKeys(card, top !== null, keyDirections);
  // over the deck, so Back leads to it again
  const [closeUp, look, endLook] = useOver<string>();
  /** The card is put back after it went up. */
  const [returns, setReturns] = useState(0);
  /** The choice just made, with its Undo. */
  const [done, setDone] = useState<{ choice: Choice; step: number } | null>(null);
  useEffect(() => {
    if (done === null) return;
    const timer = setTimeout(() => setDone(null), SAID_FOR);
    return () => clearTimeout(timer);
  }, [done]);

  const undo = () => {
    const back = undone(sorting);
    if (back === null) return;
    setSorting(back.sorting);
    setDone(null);
    onSay(back.said, back.sorting.before.length > 0);
  };
  const undoing = useRef(undo);
  undoing.current = undo;
  /** After the choice of a card on its way out is told. */
  const onceTold = (then: () => void) => void setTimeout(() => (isLeaving() ? setTimeout(then, LEAVES) : then()), STARTS);
  const undoSoon = () => onceTold(() => undoing.current());
  /** The button is tapped again while it waits: still one choice. */
  const isWaiting = useRef(false);
  const undoOnce = () => {
    if (isWaiting.current) return;
    isWaiting.current = true;
    onceTold(() => {
      isWaiting.current = false;
      undoing.current();
    });
  };
  /** The deck closes as soon as the card is gone: no photo opens over it any more. */
  const isClosing = useRef(false);
  const close = () => {
    isClosing.current = true;
    onceTold(onClose);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const isUndo = e.key === 'Backspace' || (e.key.toLowerCase() === 'z' && (e.ctrlKey || e.metaKey) && !e.shiftKey);
      if (!isUndo || e.repeat || document.querySelector('dialog[open]') !== null) return;
      e.preventDefault();
      undoSoon();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
  const act = (direction: Direction) => {
    const choice = CHOICES[direction];
    if (choice === undefined) {
      setReturns((n) => n + 1);
      if (top !== null && !isClosing.current) look(top);
      return;
    }
    const now = decided(sorting, said, choice);
    setSorting(now.sorting);
    setDone({ choice, step: now.sorting.before.length });
    onSay(now.said, now.sorting.before.length > 0);
  };

  const toReview = pileOf('chosen', photos, said).length;
  const canAdd = pile === 'chosen' || hasRoom(said);
  const actions = [
    { direction: 'left', label: WORDS[pile].left, tone: 'no', isOn: true },
    { direction: 'up', label: 'View', tone: 'view', isOn: true },
    { direction: 'down', label: 'Maybe', tone: 'maybe', isOn: true },
    { direction: 'right', label: WORDS[pile].right, tone: 'yes', isOn: canAdd },
  ] as const;
  const shot = (id: string) => <Shot photo={photoOf(id)} small={smalls.get(id)} address={addresses.get(id)} timeZone={timeZone} onPlay={() => void card.current?.swipe('up')} />;
  const closeUpOf = (photo: Photo) => {
    const address = addresses.get(photo.id);
    const picture = address ?? smalls.get(photo.id) ?? undefined;
    if (photo.kind === 'VIDEO') return <VideoCloseUp picture={picture} name={nameOf(photo, timeZone)} about={clock(photo.takenAt, timeZone)} load={(...how) => loadVideo(token, photo.id, ...how)} onClose={endLook} />;
    return <PhotoCloseUp src={picture} name={`${nameOf(photo, timeZone)}, large`} about={aboutOf(photo, address, timeZone)} onClose={endLook} />;
  };

  return (
    <DeckScreen
      name={`${pile === 'rest' ? 'Sort the photos' : 'Review the chosen photos'}, ${name}`}
      head={
        <span role="status">
          {top !== null && `${deck.round > 0 ? 'Maybes: ' : ''}${count(deck.at + 1)} of ${count(deck.cards.length)} · `}
          {count(said.picked.size)} chosen
        </span>
      }
      // a choice just made is still told
      onClose={close}
    >
      {problem !== null && <div className="photo-deck-problem">{problem}</div>}
      {top === null ? (
        <div className="photo-deck-end">
          <h2>{deck.cards.length === 0 ? 'Nothing left to sort.' : `That was ${name}.`}</h2>
          <p>{count(said.picked.size)} chosen for the page.</p>
          {pile === 'rest' && toReview > 0 && <button type="button" className={next === null ? 'btn primary' : 'btn'} onClick={onReview}>Review the chosen ({count(toReview)})</button>}
          {next !== null && <button type="button" className="btn primary" onClick={next.go}>Sort {next.name} ›</button>}
          <button type="button" className="btn" onClick={onClose}>Back to all photos</button>
          {before.length > 0 && <button type="button" className="btn quiet" onClick={undo}>Undo the last swipe</button>}
        </div>
      ) : (
        <>
          <div ref={stage} className="photo-deck-stage">
            {coming[0] !== undefined && coming[0] !== top && (
              <div className="photo-deck-next" aria-hidden="true">{shot(coming[0])}</div>
            )}
            <SwipeCard ref={card} key={`${deck.round}:${deck.at}:${returns}`} actions={actions.filter((a) => a.isOn)} onAction={act}>
              {shot(top)}
            </SwipeCard>
          </div>
          {done !== null && (
            <div key={done.step} className="photo-deck-done" role="status">
              {DONE[pile][done.choice]}
              <button type="button" onClick={undoOnce}>Undo</button>
            </div>
          )}
          {!canAdd && <p className="photo-deck-full" role="status">There is room for {MOST}. Take one out to add another.</p>}
          <nav className="photo-deck-bar" aria-label="What to do with the photo">
            {actions.map(({ direction, label, tone, isOn }) => {
              const Icon = ICONS[direction];
              return (
                <button key={direction} type="button" className={`tone-${tone}`} disabled={!isOn} title={`${label}: arrow ${direction}`} onClick={() => void card.current?.swipe(direction)}>
                  <Icon size={20} aria-hidden="true" />
                  {label}
                </button>
              );
            })}
          </nav>
        </>
      )}
      {closeUp !== null && closeUpOf(photoOf(closeUp))}
    </DeckScreen>
  );
}

/** The whole screen, with a way back: the deck, and what is there before its photos are. The app behind it can't be reached meanwhile. */
export function DeckScreen({ name, head, onClose, children }: { name: string; head?: ReactNode; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const app = document.getElementById('root');
    app?.toggleAttribute('inert', true);
    box.current?.focus();
    return () => {
      app?.toggleAttribute('inert', false);
    };
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // what lies over the deck closes by itself
      if (event.key === 'Escape' && document.querySelector('dialog[open]') === null) onClose();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [onClose]);
  return createPortal(
    <div ref={box} className="photo-deck" role="dialog" aria-modal="true" aria-label={name} tabIndex={-1}>
      <header>
        {head}
        <button type="button" aria-label="Close the deck" onClick={onClose}>
          <X size={22} aria-hidden="true" />
        </button>
      </header>
      {children}
    </div>,
    document.body,
  );
}

const nameOf = (photo: Photo, timeZone: string): string => `${photo.kind === 'VIDEO' ? 'Video' : 'Photo'} at ${clock(photo.takenAt, timeZone)}`;

/** When it was taken, and whether this is the photo itself yet. */
function aboutOf(photo: Photo, address: string | null | undefined, timeZone: string): string {
  const at = clock(photo.takenAt, timeZone);
  if (address === undefined) return `${at} · loading…`;
  return address === null ? `${at} · only the small picture could be loaded` : at;
}

/** A finger that moved further than this was a swipe, in pixels. */
const TAP = 10;

/** The small picture, mostly there before its turn, and the photo itself as soon as it is there. Of a video it is a picture, too, with a sign that plays it. */
function Shot({ photo, small, address, timeZone, onPlay }: { photo: Photo; small: string | null | undefined; address: string | null | undefined; timeZone: string; onPlay: () => void }) {
  const from = useRef({ x: 0, y: 0 });
  const shown = address ?? small ?? undefined;
  return (
    <figure className="photo-deck-shot">
      {/* with a text but no address, browsers draw the sign of a broken picture */}
      <img src={shown} alt={shown === undefined ? '' : nameOf(photo, timeZone)} draggable={false} />
      {photo.kind === 'VIDEO' && (
        // no button: a swipe may start on it, and the one below does the same
        <span
          className="trip-play"
          aria-hidden="true"
          onPointerDown={({ clientX: x, clientY: y }) => {
            from.current = { x, y };
          }}
          onClick={({ clientX, clientY }) => Math.hypot(clientX - from.current.x, clientY - from.current.y) <= TAP && onPlay()}
        >
          <Play fill="currentColor" />
        </span>
      )}
      <figcaption className="photo-deck-about">{aboutOf(photo, address, timeZone)}</figcaption>
    </figure>
  );
}

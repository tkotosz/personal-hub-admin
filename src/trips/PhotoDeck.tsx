import { keyDirections, SwipeCard, useSwipeKeys, type Direction, type SwipeCardHandle } from '@tkotosz/deck-kit';
import { clock, count } from '@tkotosz/adventure-kit/words';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Photo } from '../photos/api.ts';
import { loadOriginal } from '../photos/original.ts';
import { useNearPhotos } from '../photos/useNearPhotos.ts';
import { comingOf, decided, hasRoom, MOST, pileOf, sortingOf, topOf, undone, type Choice, type Pile, type Said } from './sorting.ts';
import './deck.css';

/** How many photos are loaded before their turn. */
const AHEAD = 4;
/** A little longer than a card takes to leave, in milliseconds. */
const LEAVES = 300;
const CHOICES: Partial<Record<Direction, Choice>> = { left: 'no', right: 'yes', up: 'maybe' };
const ICONS = { left: ArrowLeft, up: ArrowUp, down: ArrowDown, right: ArrowRight };
const WORDS = {
  rest: { left: 'Nope', right: 'Add' },
  chosen: { left: 'Take out', right: 'Keep' },
};

type Props = {
  /** What the photos are of: `day 3`. */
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
 * The photos of a day one after the other, each as large as the screen: to the right it goes on the page, to the left it doesn't, up it
 * comes again at the end, down takes the last choice back.
 */
export function PhotoDeck({ name, pile, photos, timeZone, said, onSay, problem, onReview, next, token, onClose }: Props) {
  const [sorting, setSorting] = useState(() => sortingOf(pileOf(pile, photos, said)));
  const card = useRef<SwipeCardHandle>(null);
  const { deck, before } = sorting;
  const top = topOf(deck);
  const coming = comingOf(deck, AHEAD);
  // the one before may be taken back
  const addresses = useNearPhotos(top === null ? [] : [top, ...coming], deck.cards.slice(Math.max(0, deck.at - 1), deck.at), (id, signal, onWait) => loadOriginal(token, id, signal, onWait));
  const stage = useRef<HTMLDivElement>(null);
  /** The card is on its way out. */
  const isLeaving = () => Number(getComputedStyle(stage.current?.querySelector('.swipe-card') ?? document.body).opacity) < 1;
  /** Two fingers are on the photo: to look closer, not to decide. */
  const [isPinched, setIsPinched] = useState(false);
  const fingers = useRef(new Set<number>());
  useEffect(() => {
    // a finger may be lifted anywhere
    const onLift = (e: PointerEvent) => {
      // after the card was told of it
      if (fingers.current.delete(e.pointerId) && fingers.current.size === 0) setTimeout(() => setIsPinched(false));
    };
    addEventListener('pointerup', onLift);
    addEventListener('pointercancel', onLift);
    return () => {
      removeEventListener('pointerup', onLift);
      removeEventListener('pointercancel', onLift);
    };
  }, []);
  useSwipeKeys(card, top !== null, keyDirections);

  const undo = () => {
    const back = undone(sorting);
    if (back === null) return;
    setSorting(back.sorting);
    onSay(back.said, back.sorting.before.length > 0);
  };
  const act = (direction: Direction) => {
    const choice = CHOICES[direction];
    if (choice === undefined) return undo();
    const now = decided(sorting, said, choice);
    setSorting(now.sorting);
    onSay(now.said, now.sorting.before.length > 0);
  };

  const toReview = pileOf('chosen', photos, said).length;
  const canAdd = pile === 'chosen' || hasRoom(said);
  const actions = [
    { direction: 'left', label: WORDS[pile].left, tone: 'no', isOn: true },
    { direction: 'up', label: 'Maybe', tone: 'maybe', isOn: true },
    { direction: 'down', label: 'Undo', tone: 'undo', isOn: before.length > 0 },
    { direction: 'right', label: WORDS[pile].right, tone: 'yes', isOn: canAdd },
  ] as const;
  const shot = (id: string) => <Shot photo={photos.find((p) => p.id === id)!} address={addresses.get(id)} timeZone={timeZone} />;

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
      onClose={() => (isLeaving() ? setTimeout(onClose, LEAVES) : onClose())}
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
          <div
            ref={stage}
            className="photo-deck-stage"
            onPointerDownCapture={(e) => {
              // Deck Kit's card listens by itself: touched while it leaves, it would stop there and never tell its choice
              if (isLeaving()) return e.stopPropagation();
              fingers.current.add(e.pointerId);
              if (fingers.current.size > 1) setIsPinched(true);
            }}
          >
            {coming[0] !== undefined && coming[0] !== top && (
              <div className="photo-deck-next" aria-hidden="true">{shot(coming[0])}</div>
            )}
            <SwipeCard ref={card} key={`${deck.round}:${deck.at}`} actions={isPinched ? [] : actions.filter((a) => a.isOn)} onAction={act}>
              {shot(top)}
            </SwipeCard>
          </div>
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
      if (event.key === 'Escape') onClose();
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

/** The small picture at once, the photo itself as soon as it is there. */
function Shot({ photo, address, timeZone }: { photo: Photo; address: string | null | undefined; timeZone: string }) {
  const at = clock(photo.takenAt, timeZone);
  const small = photo.thumbnail === null ? undefined : `data:image/webp;base64,${photo.thumbnail}`;
  return (
    <figure className="photo-deck-shot">
      <img src={address ?? small} alt={`Photo at ${at}`} draggable={false} className={address ? undefined : 'small'} />
      <figcaption>
        {at}
        {address === undefined && ' · loading…'}
        {address === null && ' · only the small picture could be loaded'}
      </figcaption>
    </figure>
  );
}

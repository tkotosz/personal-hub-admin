import { Picture, PicturesFrom, useOver } from '@tkotosz/adventure-kit/ui';
import { clock, count } from '@tkotosz/adventure-kit/words';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { listPhotos, type Photo } from '../photos/api.ts';
import { useOwnPictures } from '../photos/useOwnPictures.ts';
import { ErrorNote, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import type { Passed } from './passed.ts';
import { DeckScreen, PhotoDeck } from './PhotoDeck.tsx';
import { MOST, pileOf, turned, type Pile, type Said } from './sorting.ts';

const A_PAGE = 100;
const WITH_ROOM = { day: 'A day', outing: 'An outing', lap: 'A lap' };

/** What the photos are of: a `day`, an `outing` or a `lap`, from when to when, the ones on the page, and how many there are. */
export type PhotosOf = {
  /** What is remembered of them is kept under this. */
  key: string;
  title: string;
  /** In the deck: `day 3`. */
  name: string;
  what: 'day' | 'outing' | 'lap';
  startsAt: string;
  endsAt: string;
  timeZone: string;
  chosen: string[];
  /** False: the hub suggests them, and may suggest others later. */
  isChosen: boolean;
  count: number;
};

type Props = {
  of: PhotosOf;
  token: string;
  passed: Passed;
  onSessionExpired: () => void;
  /** Told each choice, null for the one there was: the page saves the last one however the picker is closed, so a tap beside it and Back lose nothing. */
  onPick: (chosen: string[] | null) => void;
  /** Save what was picked so far: the phone may end the app while it is not on the screen. */
  onKeep: () => void;
  /** The next day with photos, from the end of a deck. */
  next: { name: string; go: () => void } | null;
  onClose: () => void;
};

/** Every photo of a day, an outing or a lap: as a grid, where a tap adds one or takes it away, and as a deck to go through one by one. */
export function PhotoPicker(props: Props) {
  // over the picker, so Back leads from the deck to the grid; and it stays when the next day comes
  const [pile, open, close, , turn] = useOver<Pile>();
  const { next } = props;
  const nextSorted = next && {
    ...next,
    go: () => {
      turn('rest');
      next.go();
    },
  };
  return <Photos key={props.of.key} {...props} next={nextSorted} pile={pile} onSort={open} onTurn={turn} onGrid={close} />;
}

function Photos({ of, token, passed: memory, onSessionExpired, onPick, onKeep, next, onClose, pile, onSort, onTurn, onGrid }: Props & { pile: Pile | null; onSort: (pile: Pile) => void; onTurn: (pile: Pile) => void; onGrid: () => void }) {
  const { error, run } = useApi(onSessionExpired);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [isAll, setIsAll] = useState(false);
  const [said, setSaid] = useState<Said>(() => ({ picked: new Set(of.chosen), passed: new Set() }));
  const { picked, passed } = said;
  const [first] = useState(of.chosen);
  const pictures = useOwnPictures(token);
  const current = useRef(token);
  current.current = token;
  const load = useCallback(
    (isGone: () => boolean) =>
      run(async () => {
        const known = memory.load(of.key);
        // awaited at the end
        known.catch(() => undefined);
        let after: string | null = null;
        const found: Photo[] = [];
        do {
          const page = await listPhotos(current.current, { from: of.startsAt, to: of.endsAt }, A_PAGE, after);
          if (isGone()) return;
          found.push(...page.nodes);
          // the first ones first
          setPhotos(found.toReversed());
          after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
        } while (after !== null);
        const passedBefore = await known;
        if (isGone()) return;
        stored.current = passedBefore;
        setSaid((now) => ({ ...now, passed: new Set([...passedBefore].filter((id) => !now.picked.has(id))) }));
        setIsAll(true);
      }),
    // once a day: another token must not start again what is being chosen
    [run, memory.load, of.key],
  );
  useEffect(() => {
    let isGone = false;
    void load(() => isGone);
    return () => {
      isGone = true;
    };
  }, [load]);

  const isSame = first.length === picked.size && first.every((id) => picked.has(id));
  // saved already, or a suggestion that was gone through in a deck: then the ones there were are a choice as well
  const [isKept, setIsKept] = useState(false);
  const [isGoneThrough, setIsGoneThrough] = useState(false);
  const isChoice = !isSame || isKept || isGoneThrough;
  useEffect(() => {
    onPick(isChoice ? [...picked] : null);
    // the page's own function, another one at each draw
  }, [picked, isChoice]);
  const onHide = useRef(() => {});
  onHide.current = () => {
    if (!isChoice) return;
    setIsKept(true);
    onKeep();
  };
  useEffect(() => {
    const onChange = () => {
      if (document.visibilityState === 'hidden') onHide.current();
    };
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);

  /** The ones passed over as the hub has them, or is being told. */
  const stored = useRef<ReadonlySet<string> | null>(null);
  const { keep, failed } = memory;
  useEffect(() => {
    if (!isAll || stored.current === null || isEqual(stored.current, passed)) return;
    stored.current = passed;
    keep(of.key, passed);
  }, [isAll, passed, keep, of.key]);
  const unsaved = failed.get(of.key);
  const notRemembered = <ErrorNote message={unsaved ? `What you passed over is not saved: ${unsaved.problem}` : null} onRetry={() => keep(of.key, passed)} />;

  /** Whether the suggestion was gone through before this deck was opened. */
  const wasGoneThrough = useRef(false);
  useEffect(() => {
    wasGoneThrough.current = isGoneThrough;
    // at each deck
  }, [pile]);
  const say = (next: Said, isAny: boolean) => {
    setSaid(next);
    setIsGoneThrough(!of.isChosen && (isAny || wasGoneThrough.current));
  };
  const turn = useCallback((id: string) => setSaid((now) => turned(now, id)), []);
  const reload = () => void load(() => false);

  if (pile !== null) {
    if (!isAll) {
      return (
        <DeckScreen name={`Sort the photos, ${of.name}`} onClose={onGrid}>
          <div className="photo-deck-wait">{error === null ? <p role="status">Loading the photos of {of.name}…</p> : <ErrorNote message={error} onRetry={reload} />}</div>
        </DeckScreen>
      );
    }
    return (
      <PhotoDeck key={pile} {...{ pile, photos, said, token, next }} name={of.name} timeZone={of.timeZone} problem={unsaved ? notRemembered : null} onSay={say} onReview={() => onTurn('chosen')} onClose={onGrid} />
    );
  }
  const rest = pileOf('rest', photos, said).length;
  const chosen = pileOf('chosen', photos, said).length;
  const passedHere = photos.filter((p) => passed.has(p.id)).length;
  return (
    <Sheet title={of.title} onClose={onClose}>
      <p className="muted trip-how" role="status">
        {count(picked.size)} of {count(of.count)} shown. {picked.size >= MOST ? `${WITH_ROOM[of.what]} has room for ${MOST}.` : 'Tap to add or take away.'}
      </p>
      <div className="trip-sort">
        <button type="button" className="btn" disabled={!isAll || rest === 0} onClick={() => onSort('rest')}>Sort the rest{isAll && ` (${count(rest)})`}</button>
        <button type="button" className="btn" disabled={!isAll || chosen === 0} onClick={() => onSort('chosen')}>Review the chosen{isAll && ` (${count(chosen)})`}</button>
      </div>
      {passedHere > 0 && (
        <p className="muted trip-how">
          {count(passedHere)} passed over.{' '}
          <button type="button" className="trip-again" onClick={() => setSaid((now) => ({ ...now, passed: new Set() }))}>Start over</button>
        </p>
      )}
      <ErrorNote message={error} onRetry={reload} />
      {notRemembered}
      <div className="trip-picks">
        <PicturesFrom pictures={pictures}>
          {photos.map((p) => (
            <Pick key={p.id} photo={p} isPicked={picked.has(p.id)} timeZone={of.timeZone} onTurn={turn} />
          ))}
        </PicturesFrom>
      </div>
      {!isAll && error === null && <p className="muted">Loading the photos…</p>}
      <div className="trip-done">
        <button className="btn primary" onClick={onClose}>
          Done
        </button>
      </div>
    </Sheet>
  );
}

const isEqual = (one: ReadonlySet<string>, other: ReadonlySet<string>): boolean => one.size === other.size && [...one].every((id) => other.has(id));

/** On the page, once the picker is closed: what was passed over and could not be saved. */
export function PassedProblem({ passed: { failed, keep } }: { passed: Passed }) {
  if (failed.size === 0) return null;
  const again = () => [...failed].forEach(([key, { value }]) => keep(key, value));
  return <ErrorNote message={`What you passed over is not saved: ${[...failed.values()][0].problem}`} onRetry={again} />;
}

/** On its own, so that a tap draws one of the 250 again and not all. */
const Pick = memo(function Pick({ photo, isPicked, timeZone, onTurn }: { photo: Photo; isPicked: boolean; timeZone: string; onTurn: (id: string) => void }) {
  return (
    <button type="button" aria-pressed={isPicked} aria-label={`${photo.kind === 'VIDEO' ? 'Video' : 'Photo'} at ${clock(photo.takenAt, timeZone)}`} onClick={() => onTurn(photo.id)}>
      <Picture photo={photo} alt="" />
      {photo.kind === 'VIDEO' && <span className="trip-video" aria-hidden="true">▶</span>}
      <i aria-hidden="true">✓</i>
    </button>
  );
});

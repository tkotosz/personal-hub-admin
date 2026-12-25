import { useCallback, useEffect, useRef, useState } from 'react';
import { useSwipeKeys } from '@tkotosz/deck-kit';
import { SessionExpired } from '../api.ts';
import { useAvailable } from '../available.ts';
import { holding, type Held, type Holding } from '../decisions/holding.ts';
import { SwipeCard, type Side, type SwipeCardHandle } from '../decisions/SwipeCard.tsx';
import type { PageProps } from '../shell/Shell.tsx';
import { planAnime } from '../sync/anime.ts';
import { InnerLink } from '../ui/ActOnOpen.tsx';
import { Chips, ErrorNote, Facts, PageHead, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { bringBackAnime, kindText, loadSeason, passAnime, seasonLabel, sourceText, startsText, which, type Season, type SeasonAnime } from './api.ts';

const SIDES = { left: 'Not for me', right: 'Watchlist' };
const KEYS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up' } as const;
/** An answer that did not work, for a card that waits again. */
type Problem = { key: string; message: string };

/**
 * `/anime`: the anime of the next season (`?season=this`: of this one) as a deck: right puts one on the
 * owner's list at MyAnimeList, left passes on it, up opens all there is to know. An answer can be undone for a
 * moment before it is sent (decisions/holding.ts), so what is undone never reaches MyAnimeList.
 */
export default function SeasonPage(props: PageProps) {
  const { search, navigate, onSessionExpired } = props;
  const running = useAvailable().queries.has('animeSeason');
  const season = which(search.get('season'));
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
      <PageHead title="Anime season" sub="What to watch, from MyAnimeList" />
      <Chips
        label="Season"
        value={season}
        choices={[
          { value: 'next', label: 'Next season' },
          { value: 'this', label: 'This season' },
        ]}
        onChange={(chosen) => {
          setProblem(null);
          navigate(chosen === 'this' ? '/anime?season=this' : '/anime');
        }}
      />
      <ErrorNote message={problem?.message ?? null} />
      {running ? (
        <Deck key={season} {...props} season={season} answers={answers} held={held} problem={problem} onAnswer={() => setProblem(null)} />
      ) : (
        <p className="muted">Not available: Anime is not running.</p>
      )}
    </>
  );
}

function Deck({ token, navigate, onSessionExpired, season, answers, held, problem, onAnswer }: PageProps & {
  season: 'next' | 'this'; answers: Holding; held: Held | null; problem: Problem | null; onAnswer: () => void;
}) {
  const { error, run } = useApi(onSessionExpired);
  const back = useApi(onSessionExpired);
  const [data, setData] = useState<Season | null>(null);
  /** The anime still in the deck, the top one first. */
  const [order, setOrder] = useState<SeasonAnime[]>([]);
  const [passed, setPassed] = useState<SeasonAnime[]>([]);
  const [open, setOpen] = useState<SeasonAnime | null>(null);
  /** Goes up with every move, so a card that comes back starts in the middle again. */
  const [turn, setTurn] = useState(0);
  const card = useRef<SwipeCardHandle>(null);
  // The deck must not be dealt again when a token is renewed.
  const latest = useRef(token);
  latest.current = token;
  const top = order[0];
  useSwipeKeys(card, top !== undefined && open === null, KEYS);

  const load = useCallback(
    () =>
      run(async () => {
        // an answer still on its way, given on the other tab, changes what is left
        await answers.flush();
        const found = await loadSeason(latest.current, season);
        setData(found);
        setOrder(found.toDecide);
        setPassed(found.passed);
        setTurn((n) => n + 1);
      }),
    [run, answers, season],
  );
  useEffect(() => void load(), [load]);

  const putBack = useCallback((anime: SeasonAnime) => {
    setPassed((all) => all.filter((one) => one.malId !== anime.malId));
    setOrder((all) => [anime, ...all.filter((one) => one.malId !== anime.malId)]);
    setTurn((n) => n + 1);
  }, []);
  const known = useRef<SeasonAnime[]>([]);
  known.current = data === null ? [] : [...data.toDecide, ...data.passed];
  const find = (malId: string) => known.current.find((one) => one.malId === malId);
  useEffect(() => {
    const failed = problem === null ? undefined : find(problem.key);
    if (failed !== undefined) putBack(failed);
  }, [problem, putBack]);

  if (data === null) return error === null ? <p className="muted">Loading…</p> : <ErrorNote message={error} onRetry={() => void load()} />;
  if (data.season === null) {
    const [refused] = data.userErrors;
    return (
      <>
        <ErrorNote message={refused?.message ?? 'MyAnimeList could not be read.'} onRetry={() => void load()} />
        {refused?.code === 'NOT_CONNECTED' && (
          <p>
            <InnerLink to="/connections" navigate={navigate} className="btn">
              Open Connections
            </InnerLink>
          </p>
        )}
      </>
    );
  }

  const decide = (anime: SeasonAnime, side: Side) => {
    onAnswer();
    answers.hold({
      key: anime.malId,
      title: anime.title,
      said: side === 'right' ? 'On your watchlist' : 'Not for you',
      send: () => (side === 'right' ? planAnime : passAnime)(latest.current, anime.malId),
    });
    setOrder((all) => all.filter((one) => one.malId !== anime.malId));
    if (side === 'left') setPassed((all) => [anime, ...all]);
    setTurn((n) => n + 1);
  };
  const bringBack = async (anime: SeasonAnime) => {
    // it may be the one that is just being passed on
    await answers.flush();
    if (back.succeeded(await back.run(() => bringBackAnime(latest.current, anime.malId)))) putBack(anime);
  };
  const next = order[1];
  return (
    <>
      <p className="muted deck-count" aria-live="polite">
        {seasonLabel(data.season)} · {order.length} to decide
      </p>
      {top === undefined ? (
        <p className="muted">Nothing left to decide in this season.</p>
      ) : (
        <div className="deck">
          <div className={next === undefined ? 'deck-cards' : 'deck-cards several'}>
            <SwipeCard key={`${top.malId}:${turn}`} ref={card} label={top.title} sides={SIDES} up="Details" onUp={() => setOpen(top)} onSwipe={(side) => decide(top, side)}>
              <CardFace anime={top} onOpen={() => setOpen(top)} />
            </SwipeCard>
          </div>
          {/* the next cover is there when its card is */}
          {next?.cover && <img src={next.cover} alt="" hidden />}
          <div className="deck-bar" role="group" aria-label="Decide">
            <button className="btn" onClick={() => void card.current?.swipe('left')}>
              <span aria-hidden="true">←</span> {SIDES.left}
            </button>
            {next !== undefined && (
              <button
                className="btn quiet"
                onClick={() => {
                  setOrder(([first, ...rest]) => (first === undefined ? rest : [...rest, first]));
                  setTurn((n) => n + 1);
                }}
              >
                Later
              </button>
            )}
            <button className="btn primary" onClick={() => void card.current?.swipe('right')}>
              {SIDES.right} <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>
      )}
      {held !== null && (
        <div className="toast deck-held" role="status">
          <span>{held.said}</span>
          <button
            className="btn small"
            onClick={() => {
              const undone = find(answers.undo()?.key ?? '');
              if (undone !== undefined) putBack(undone);
            }}
          >
            Undo
          </button>
        </div>
      )}
      <ErrorNote message={back.error} />
      {passed.length > 0 && (
        <details className="anime-passed">
          <summary>Not for you ({passed.length})</summary>
          <div className="card rows">
            {passed.map((anime) => (
              <div key={anime.malId} className="r">
                <a className="t" href={anime.url} target="_blank" rel="noreferrer">
                  <b>{anime.title}</b>
                  <span>{kindText(anime)}</span>
                </a>
                <button className="btn small" disabled={back.busy} aria-label={`Bring back ${anime.title}`} onClick={() => void bringBack(anime)}>
                  Bring back
                </button>
              </div>
            ))}
          </div>
        </details>
      )}
      {open !== null && (
        <Details
          anime={open}
          onClose={() => setOpen(null)}
          onDecide={(side) => {
            setOpen(null);
            void card.current?.swipe(side);
          }}
        />
      )}
    </>
  );
}

function Cover({ anime }: { anime: SeasonAnime }) {
  const [missing, setMissing] = useState(false);
  return anime.cover === null || missing ? (
    <div className="anime-cover none" aria-hidden="true">
      ❀
    </div>
  ) : (
    <img className="anime-cover" src={anime.cover} alt="" draggable={false} onError={() => setMissing(true)} />
  );
}

/** What fits on the card: the description is cut, as the card moves up too and so can't scroll. */
function CardFace({ anime, onOpen }: { anime: SeasonAnime; onOpen: () => void }) {
  return (
    <>
      <div className="anime-face">
        <Cover anime={anime} />
        <div>
          <h2>{anime.title}</h2>
          {anime.originalTitle !== anime.title && <p className="muted">{anime.originalTitle}</p>}
          <p>{startsText(anime.startsOn)}</p>
          <p>{kindText(anime)}</p>
          {anime.genres.length > 0 && <p className="muted">{anime.genres.join(', ')}</p>}
        </div>
      </div>
      <p className="anime-synopsis">{anime.synopsis ?? 'No description yet.'}</p>
      <button className="btn quiet" onClick={onOpen}>
        <span aria-hidden="true">↑</span> Details
      </button>
    </>
  );
}

const numbers = new Intl.NumberFormat('en-US');

function Details({ anime, onClose, onDecide }: { anime: SeasonAnime; onClose: () => void; onDecide: (side: Side) => void }) {
  return (
    <Sheet title={anime.title} onClose={onClose}>
      <Facts
        facts={[
          ['Original title', anime.originalTitle === anime.title ? null : anime.originalTitle],
          ['Start', startsText(anime.startsOn).replace(/^Starts /, '')],
          ['Kind', kindText({ ...anime, studios: [] })],
          ['Studio', anime.studios.join(', ')],
          ['Genres', anime.genres.join(', ')],
          ['Made from', sourceText(anime.source)],
          ['Score', anime.score],
          ['On the lists of', `${numbers.format(anime.members)} people`],
        ]}
      />
      <p className="given">{anime.synopsis ?? 'No description yet.'}</p>
      <p>
        <a className="btn" href={anime.url} target="_blank" rel="noreferrer">
          Open on MyAnimeList ↗
        </a>
      </p>
      <div className="opts">
        <button className="btn" onClick={() => onDecide('left')}>
          {SIDES.left}
        </button>
        <button className="btn primary" onClick={() => onDecide('right')}>
          {SIDES.right}
        </button>
      </div>
    </Sheet>
  );
}

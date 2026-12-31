import { count } from '@tkotosz/adventure-kit/words';
import { useCallback, useEffect, useState } from 'react';
import type { PageProps } from '../shell/Shell.tsx';
import { ErrorNote, Rows } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { besideLunch, coursesText, getLunches, lunchOf, lunchPath, type Lunch } from './lunches.ts';
import { LunchSheet } from './LunchSheet.tsx';
import { kcalText } from './words.ts';

/** How long after the last letter the words are searched: food reads every order for it. */
const TYPING_MS = 300;

/** Every lunch ordered from Teletál, the newest first, found by name; `?lunch=2027-01-04/P` opens one. */
export function LunchesView({ token, search, navigate, onSessionExpired }: PageProps) {
  const { busy, error, run } = useApi(onSessionExpired);
  const [typed, setTyped] = useState('');
  const [words, setWords] = useState('');
  const [found, setFound] = useState<{ words: string; total: number; lunches: Lunch[] } | null>(null);
  const opened = lunchOf(search.get('lunch'));

  useEffect(() => {
    const timer = setTimeout(() => setWords(typed.trim()), TYPING_MS);
    return () => clearTimeout(timer);
  }, [typed]);

  const [failed, setFailed] = useState(0);
  useEffect(() => {
    // an answer to words that were typed over since is not shown
    let current = true;
    void run(async () => {
      const answer = await getLunches(token, words, 0);
      if (current) setFound({ words, ...answer });
    });
    return () => {
      current = false;
    };
  }, [run, token, words, failed]);

  const more = useCallback(
    () =>
      run(async () => {
        if (found === null) return;
        const next = await getLunches(token, found.words, found.lunches.length);
        setFound((now) => (now === found ? { ...next, words: found.words, lunches: [...found.lunches, ...next.lunches] } : now));
      }),
    [run, token, found],
  );

  return (
    <>
      <section className="card" aria-label="Lunches">
        <div className="meal-head">
          <h2>Lunches</h2>
          {found !== null && <span className="muted">{count(found.total)}</span>}
        </div>
        <input type="search" placeholder="Find a lunch" aria-label="Find a lunch" value={typed} onChange={(e) => setTyped(e.target.value)} />
        <ErrorNote message={error} onRetry={() => setFailed(failed + 1)} />
        {found === null && error === null && <p className="muted">Loading…</p>}
        {found !== null && (
          <Rows
            empty={found.words === '' ? 'Nothing was ordered yet. The orders come from the mails of Teletál.' : 'No lunch has these words.'}
            rows={found.lunches.map((lunch) => {
              const { day, dish } = lunch;
              const courses = coursesText(dish);
              return {
                key: `${day}/${dish.code}`,
                lead: dish.photo === null ? <span className="thumb" /> : <img className="thumb" src={dish.photo} alt="" loading="lazy" />,
                wrap: true,
                title: dish.name,
                sub: courses === null ? besideLunch(lunch) : `${courses} · ${besideLunch(lunch)}`,
                end: dish.kcal === null ? undefined : kcalText(dish.kcal),
                onOpen: () => navigate(lunchPath({ day, code: dish.code })),
              };
            })}
          />
        )}
        {found !== null && found.lunches.length < found.total && (
          <button className="btn more" disabled={busy} onClick={() => void more()}>
            Show more
          </button>
        )}
      </section>
      {opened !== null && (
        <LunchSheet key={`${opened.day}/${opened.code}`} lunch={opened} token={token} onSessionExpired={onSessionExpired} onClose={() => navigate('/food/lunches')} onDay={(day) => navigate(`/food?day=${day}`)} />
      )}
    </>
  );
}

import { useEffect, useState, type FormEvent } from 'react';
import type { UserError } from '../api.ts';
import { ErrorNote, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { loadEveryCountry, markExplored, unmarkExplored, type AnyCountry, type Mark } from './api.ts';
import { toAdd } from './places.ts';

type Marking = { token: string; onSessionExpired: () => void; onClose: () => void };

/** What a mark says, in a sentence. */
export const markSentence = ({ been, year }: Mark): string => (been ? `You said you were here${year === null ? '' : ` in ${year}`}.` : 'You said you were not here.');

/**
 * What the owner says of a country or a region by hand: they were there (and in which year), they were not, or neither
 * again. `isNew`: one they add, so there is nothing to deny.
 */
export function MarkSheet({ place, name, mark, isNew = false, token, onSessionExpired, onClose, onDone }: Marking & { place: string; name: string; mark: Mark | null; isNew?: boolean; onDone: () => void }) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [year, setYear] = useState(mark?.been && mark.year !== null ? String(mark.year) : '');
  const say = async (action: () => Promise<{ userErrors: UserError[] }>) => {
    if (succeeded(await run(action))) onDone();
  };
  return (
    <Sheet title={name} onClose={onClose}>
      <form
        className="form"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void say(() => markExplored(token, place, true, year === '' ? null : Number(year)));
        }}
      >
        <p className="muted">
          {mark !== null && <>{markSentence(mark)} </>}
          What you say here wins over your activities and photos.
        </p>
        <label>
          Year, if you know it
          <input type="number" inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value)} />
        </label>
        <button className="btn primary" disabled={busy}>
          I was here
        </button>
        {!isNew && (
          <button type="button" className="btn" disabled={busy} onClick={() => void say(() => markExplored(token, place, false, null))}>
            I was not here
          </button>
        )}
        {mark !== null && (
          <button type="button" className="btn" disabled={busy} onClick={() => void say(() => unmarkExplored(token, place))}>
            Take back what I said
          </button>
        )}
        <ErrorNote message={error} />
      </form>
    </Sheet>
  );
}

/** Adds a country the owner was in without an activity or a photo: found by its name, then marked. */
export function AddCountrySheet({ token, onSessionExpired, onClose, onAdded }: Marking & { onAdded: (name: string) => void }) {
  const { error, run } = useApi(onSessionExpired);
  const [countries, setCountries] = useState<AnyCountry[] | null>(null);
  const [words, setWords] = useState('');
  const [chosen, setChosen] = useState<AnyCountry | null>(null);
  useEffect(() => {
    void run(async () => setCountries(await loadEveryCountry(token)));
  }, [run, token]);

  if (chosen !== null) {
    return <MarkSheet place={chosen.code} name={chosen.name} mark={chosen.mark} isNew token={token} onSessionExpired={onSessionExpired} onClose={onClose} onDone={() => onAdded(chosen.name)} />;
  }
  const found = toAdd(countries ?? [], words);
  return (
    <Sheet title="Add a country" onClose={onClose}>
      <input type="search" aria-label="Find a country" placeholder="Name of the country" autoFocus value={words} onChange={(e) => setWords(e.target.value)} />
      <ErrorNote message={error} />
      {countries === null && error === null && <p className="muted">Loading…</p>}
      {countries !== null && (
        <div className="rows countries" role="region" aria-label="Countries to add">
          {found.length === 0 && <p className="muted empty">No country to add with this name. Those you were in are on the map already.</p>}
          {found.map((c) => (
            <button key={c.code} type="button" className="r link" onClick={() => setChosen(c)}>
              <div className="t">
                <b>{c.name}</b>
                {c.mark !== null && <span>{markSentence(c.mark)}</span>}
              </div>
            </button>
          ))}
        </div>
      )}
    </Sheet>
  );
}

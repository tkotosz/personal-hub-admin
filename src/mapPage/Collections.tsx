import { doneText, LAKES_COLOR } from '@tkotosz/adventure-kit/lakes';
import type { CSSProperties } from 'react';
import { useAvailable } from '../available.ts';
import { useKept } from '../explore/useKept.ts';
import { loadLakeCards, type LakeCards } from '../lakes/api.ts';
import { aroundText, LAKES, lakePath, timesText } from '../lakes/words.ts';
import { ErrorNote } from '../ui/parts.tsx';
import { Link } from '../ui/Link.tsx';

type Props = { token: string; navigate: (to: string) => void; onSessionExpired: () => void };

/** On the map's first page: the lists that can be finished, and what is done again and again. It asks by itself, so a failure leaves the rest alone. */
export function Collections({ token, navigate, onSessionExpired }: Props) {
  const { queries } = useAvailable();
  const { value, error, reload } = useKept<LakeCards>('lake cards', () => loadLakeCards(token), onSessionExpired, queries.has('lakes'));
  const lakes = value?.lakes ?? [];
  if (lakes.length === 0 && error === null) return null;
  return (
    <>
      <h3>Collections</h3>
      <ErrorNote message={error} onRetry={() => void reload()} />
      {value !== undefined && lakes.length > 0 && (
        <div className="collections" role="region" aria-label="Collections">
          <Link className="collection" to={LAKES} navigate={navigate}>
            <b>{value.title}</b>
            <em>{doneText(lakes)}</em>
            <span className="collection-bar" style={{ '--color': LAKES_COLOR } as CSSProperties} aria-hidden="true">
              {lakes.toSorted((a, b) => Math.min(b.sums.count, 1) - Math.min(a.sums.count, 1)).map(({ id, sums }) => <i key={id} className={sums.count > 0 ? 'done' : undefined} />)}
            </span>
          </Link>
          {lakes.filter((lake) => lake.hasPage).map(({ id, name, sums }) => (
            <Link key={id} className="collection" to={lakePath(id)} navigate={navigate}>
              <b>{aroundText(name)}</b>
              <span>{timesText(sums)}</span>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}

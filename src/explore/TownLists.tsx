import { count } from '@tkotosz/adventure-kit/words';
import { useMemo } from 'react';
import { isFiltered } from '../activities/filters.ts';
import { Link } from '../ui/Link.tsx';
import type { Town } from './api.ts';
import type { LevelProps } from './LevelPage.tsx';
import { inOrder, townPath } from './places.ts';

type ListProps = { towns: Town[] } & Pick<LevelProps, 'filters' | 'to' | 'navigate'>;

/** The towns whose border was crossed, but that are not visited for all that: the pale ones on the map. */
export function PassedTowns({ filters, ...list }: ListProps) {
  if (isFiltered(filters)) return <TownNames {...list} kind="passed" text="where you only crossed the border" more="with these filters" />;
  return <TownNames {...list} kind="passed" text="still to visit" more="you only crossed their border" />;
}

/** The other towns of a region; there can be hundreds. */
export function OtherTowns({ filters, ...list }: ListProps) {
  return <TownNames {...list} kind="other" text={isFiltered(filters) ? 'not visited with these filters' : 'never visited'} />;
}

/** How many towns there are of a kind, and their names once it is opened. */
function TownNames({ towns, kind, text, more, to, navigate }: Omit<ListProps, 'filters'> & { kind: 'passed' | 'other'; text: string; more?: string }) {
  const byName = useMemo(() => inOrder(towns, 'name'), [towns]);
  if (towns.length === 0) return null;
  return (
    <details className="card town-names">
      <summary>
        <i className={`swatch ${kind}`} aria-hidden="true" /> {count(towns.length)} {text}
        {more !== undefined && <span className="muted"> · {more}</span>}
      </summary>
      <div className="pills">
        {byName.map((t) => (
          <Link key={t.id} className="pill plain" to={to(townPath(t.id))} navigate={navigate}>
            {t.name}
          </Link>
        ))}
      </div>
    </details>
  );
}

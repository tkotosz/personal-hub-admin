import { useState, type FormEvent } from 'react';
import { useKept } from '../explore/useKept.ts';
import { InventoryHead } from '../inventory/InventoryHead.tsx';
import type { PageProps } from '../shell/Shell.tsx';
import { Link } from '../ui/Link.tsx';
import { ErrorNote, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { createKit, listKits, type Kit } from './api.ts';
import { KitView } from './KitView.tsx';
import { emptyKit, kitPath, sumOf, things, toWeigh, weighsText } from './kits.ts';
import { Weigh } from './Weigh.tsx';

/**
 * Kits: lists of what is taken along, or of what a bike is made of, with what they weigh. All of them (`/inventory/kits`), one
 * (`/inventory/kits/<id>`, where the search leads), a new one (`?new`), and what is to be put on the scale (`?weigh`,
 * `?weigh=<id>` for one kit).
 */
export function KitsPage(props: PageProps) {
  const { path, search } = props;
  const id = decodeURIComponent(path.slice('/inventory/kits/'.length));
  if (id !== '') return <KitView key={id} {...props} id={id} />;
  if (search.has('weigh')) return <Weigh {...props} kitId={search.get('weigh') || null} />;
  return <AllKits {...props} />;
}

function AllKits({ token, search, navigate, onSessionExpired }: PageProps) {
  const { value: kits, error, reload } = useKept('kits', () => listKits(token), onSessionExpired);
  const waiting = kits === undefined ? 0 : toWeigh(kits, 'none').length;
  return (
    <>
      <InventoryHead tab="kits" navigate={navigate}>
        <button className="btn primary" onClick={() => navigate('/inventory/kits?new')}>
          Add
        </button>
      </InventoryHead>
      <ErrorNote message={error} onRetry={() => void reload()} />
      {kits === undefined && error === null && <p className="muted">Loading…</p>}
      {kits?.length === 0 && <p className="page-note">No kits yet. A kit is a list of what you take along, such as for a hike, with what it weighs.</p>}
      {waiting > 0 && (
        <p>
          <Link className="btn" to="/inventory/kits?weigh" navigate={navigate}>
            Put {things(waiting)} on the scale
          </Link>
        </p>
      )}
      {kits !== undefined && kits.length > 0 && (
        <div className="kit-cards">
          {kits.map((kit) => (
            <KitCard key={kit.id} kit={kit} navigate={navigate} />
          ))}
        </div>
      )}
      {search.has('new') && <NewKit token={token} navigate={navigate} onSessionExpired={onSessionExpired} />}
    </>
  );
}

function KitCard({ kit, navigate }: { kit: Kit; navigate: (to: string) => void }) {
  return (
    <Link className="card kit-card" to={kitPath(kit.id)} navigate={navigate}>
      <b>{kit.name}</b>
      <span className="weighs">{weighsText(kit)}</span>
      {kit.text !== null && <span className="muted about">{kit.text}</span>}
      {kit.describes === null && <GroupsBar kit={kit} />}
    </Link>
  );
}

/** The kit's weight as one bar, cut into its groups; the kit's page names them. */
function GroupsBar({ kit }: { kit: Kit }) {
  const variant = kit.variants[0] ?? null;
  const parts = kit.groups.map(({ name, sums }) => ({ name, grams: sumOf(sums, variant).carriedGrams })).filter(({ grams }) => grams > 0);
  if (parts.length === 0) return null;
  return (
    <span className="kit-bar svc-inventory" aria-hidden="true">
      {parts.map(({ name, grams }) => (
        <i key={name} style={{ flexGrow: grams }} title={name} />
      ))}
    </span>
  );
}

function NewKit({ token, navigate, onSessionExpired }: Pick<PageProps, 'token' | 'navigate' | 'onSessionExpired'>) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [name, setName] = useState('');
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const result = await run(() => createKit(token, emptyKit(name.trim())));
    if (succeeded(result) && result?.kit != null) navigate(kitPath(result.kit.id));
  };
  return (
    <Sheet title="New kit" onClose={() => navigate('/inventory/kits')}>
      <form className="form" onSubmit={(e) => void save(e)}>
        <label>
          Name
          <input required autoFocus maxLength={100} placeholder="Bikepacking" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <button className="btn primary" disabled={busy || name.trim() === ''}>
          Add
        </button>
      </form>
      <ErrorNote message={error} />
    </Sheet>
  );
}

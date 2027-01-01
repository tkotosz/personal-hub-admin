import { useOver } from '@tkotosz/adventure-kit/ui';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useDragSort } from '../ui/dragSort.ts';
import { move, remove } from '../ui/list.ts';
import { ErrorNote, PageHead, Sheet } from '../ui/parts.tsx';
import type { KitInput, WholeKit } from './api.ts';
import { draftOf, inputOfDraft, isGroup, moveGroup, newKey, type DraftBag, type DraftFact, type KitDraft, type Named } from './draft.ts';
import { ItemPicker } from './LineSheets.tsx';

type Props = { kit: WholeKit; token: string; busy: boolean; error: string | null; onSessionExpired: () => void; onCancel: () => void; onSave: (from: WholeKit, input: KitInput) => Promise<boolean> };

/** What was changed and not saved when the page was left, by the kit's id: Edit goes on with it, for as long as the app is open. */
const unsaved = new Map<string, { from: WholeKit; draft: KitDraft }>();

/** For an input's `pattern`: not only spaces. */
const A_NAME = String.raw`.*\S.*`;

/**
 * Changes a kit's frame: its name and words, what it describes, its facts, variants, bags and groups, and the order of its
 * things (≡ drags one, into another group too). Nothing is saved before Save. A single thing is changed on the kit's page.
 *
 * What is typed belongs to the kit it was started from, and is saved over that version only: a `kit` that was changed elsewhere
 * takes its place while nothing is typed yet, and otherwise when the owner says so. Leaving the page (the phone's Back) keeps it.
 */
export function KitEdit({ kit, token, busy, error, onSessionExpired, onCancel, onSave }: Props) {
  const [left] = useState(() => unsaved.get(kit.id));
  const [from, setFrom] = useState(left?.from ?? kit);
  const [draft, setDraft] = useState(() => left?.draft ?? draftOf(kit));
  /** What an item is being picked for: the kit itself, or the bag of this key. */
  const [picking, pick, closePicker] = useOver<'kit' | { bag: string }>();
  const isTouched = JSON.stringify(draft) !== JSON.stringify(draftOf(from));
  const isOld = kit.version !== from.version;
  const startFrom = (now: WholeKit) => {
    setFrom(now);
    setDraft(draftOf(now));
  };
  if (isOld && !isTouched) startFrom(kit);
  useEffect(() => {
    if (isTouched) unsaved.set(from.id, { from, draft });
    else unsaved.delete(from.id);
  }, [isTouched, from, draft]);
  useEffect(() => {
    if (!isTouched) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener('beforeunload', ask);
    return () => removeEventListener('beforeunload', ask);
  }, [isTouched]);
  const change = (to: Partial<KitDraft>) => setDraft((now) => ({ ...now, ...to }));
  const save = (e: FormEvent) => {
    e.preventDefault();
    void onSave(from, inputOfDraft(draft)).then((isSaved) => isSaved && unsaved.delete(from.id));
  };
  const cancel = () => {
    if (isTouched && !confirm('Leave without saving what you changed?')) return;
    unsaved.delete(from.id);
    onCancel();
  };
  return (
    <>
      <form className="form kit-edit" onSubmit={save}>
        <PageHead title={`Edit ${kit.name}`}>
          <button type="button" className="btn" onClick={cancel}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy || isOld}>
            Save
          </button>
        </PageHead>
        <ErrorNote message={error} />
        {isOld && isTouched && (
          <div className="confirm" role="alert">
            The kit was changed elsewhere since you opened this page, so what you typed cannot be saved over it.
            <button type="button" className="btn" onClick={() => startFrom(kit)}>
              Start again from how it is now
            </button>
          </div>
        )}
        {!isOld && isTouched && left?.from === from && (
          <div className="page-note" role="status">
            These are your changes from before: they are not saved yet.{' '}
            <button type="button" className="btn small" onClick={() => startFrom(kit)}>
              Start again
            </button>
          </div>
        )}
        <label>
          Name
          <input required maxLength={100} value={draft.name} onChange={(e) => change({ name: e.target.value })} />
        </label>
        <label>
          About it
          <textarea rows={3} maxLength={2000} value={draft.text} onChange={(e) => change({ text: e.target.value })} />
        </label>
        <div className="kit-of">
          {draft.describes === null ? (
            <button type="button" className="btn small" onClick={() => pick('kit')}>
              It is the parts of one thing, such as a bike
            </button>
          ) : (
            <>
              <span>The parts of {draft.describes.name}: the kit weighs what that does.</span>
              <button type="button" className="btn small" onClick={() => change({ describes: null })}>
                No
              </button>
            </>
          )}
        </div>

        <NamedList<DraftFact>
          title="Facts"
          about="In a word or two: Frame, Steel."
          one="fact"
          all={draft.facts}
          make={() => ({ key: newKey(), name: '', value: '' })}
          onChange={(facts) => change({ facts })}
          more={(fact, set) => <input aria-label={`Value of ${fact.name}`} required pattern={A_NAME} maxLength={200} placeholder="Steel" value={fact.value} onChange={(e) => set({ value: e.target.value })} />}
        />
        <NamedList<Named>
          title="Variants"
          about="When some things are only for one of them: Summer, Winter."
          one="variant"
          all={draft.variants}
          make={() => ({ key: newKey(), name: '' })}
          onChange={(variants) => change({ variants })}
        />
        <NamedList<DraftBag>
          title="Bags"
          about={`What it is packed in. A bag that is in the inventory can be named, so that its own weight is shown. That weight counts only when the bag is one of the things of the kit too, such as in a group Bags.${draft.photos.some(({ outlines }) => outlines.length > 0) ? ' The outline of a bag on a photo goes with the bag.' : ''}`}
          one="bag"
          all={draft.bags}
          make={() => ({ key: newKey(), name: '', liters: '', itemId: null, itemName: null })}
          onChange={(bags) => change({ bags })}
          more={(bag, set) => (
            <>
              <input className="liters" aria-label={`Liters of ${bag.name}`} inputMode="decimal" pattern="\s*\d+([.,]\d+)?\s*" title="A number of liters" placeholder="liters" value={bag.liters} onChange={(e) => set({ liters: e.target.value })} />
              {bag.itemId === null ? (
                <button type="button" className="btn small" onClick={() => pick({ bag: bag.key })}>
                  Which one?
                </button>
              ) : (
                <button type="button" className="btn small" title="No longer this one" onClick={() => set({ itemId: null, itemName: null })}>
                  {bag.itemName} ✕
                </button>
              )}
            </>
          )}
        />
        <Order draft={draft} onChange={(rows) => setDraft((now) => ({ ...now, rows: rows(now.rows) }))} />
      </form>

      {picking !== null && (
        <Sheet title={picking === 'kit' ? 'The parts of what?' : 'Which bag is it?'} onClose={closePicker}>
          <ItemPicker
            token={token}
            onSessionExpired={onSessionExpired}
            onPick={({ id, name }) => {
              if (picking === 'kit') change({ describes: { id, name } });
              else change({ bags: draft.bags.map((bag) => (bag.key === picking.bag ? { ...bag, itemId: id, itemName: name, name: bag.name === '' ? name : bag.name } : bag)) });
              closePicker();
            }}
          />
        </Sheet>
      )}
    </>
  );
}

type NamedListProps<T extends Named> = {
  title: string;
  about: string;
  one: string;
  all: T[];
  make: () => T;
  onChange: (all: T[]) => void;
  more?: (one: T, set: (to: Partial<T>) => void) => ReactNode;
};

function NamedList<T extends Named>({ title, about, one, all, make, onChange, more }: NamedListProps<T>) {
  return (
    <fieldset aria-label={title}>
      <h2>{title}</h2>
      <p className="muted">{about}</p>
      {all.map((entry, i) => {
        const set = (to: Partial<T>) => onChange(all.map((other) => (other.key === entry.key ? { ...other, ...to } : other)));
        return (
          <div className="named" key={entry.key}>
            <input aria-label={`Name of ${one} ${i + 1}`} required pattern={A_NAME} maxLength={100} placeholder="Name" value={entry.name} onChange={(e) => set({ name: e.target.value } as Partial<T>)} />
            {more?.(entry, set)}
            <button type="button" className="btn quiet small" aria-label={`Remove ${one} ${entry.name}`} onClick={() => onChange(remove(all, i))}>
              ✕
            </button>
          </div>
        );
      })}
      <button type="button" className="btn small" onClick={() => onChange([...all, make()])}>
        Add a {one}
      </button>
    </fieldset>
  );
}

/** The groups and their things in one list. A thing dragged under another group belongs to that one. */
function Order({ draft, onChange }: { draft: KitDraft; onChange: (change: (rows: KitDraft['rows']) => KitDraft['rows']) => void }) {
  const { dragging, grab, grid } = useDragSort((from, to) => onChange((rows) => move(rows, from, to)));
  return (
    <fieldset aria-label="Groups and things">
      <h2>Groups and things</h2>
      <p className="muted">Drag ≡ to move a thing. The things of a group that is removed go to the one above it.</p>
      <div className="kit-order" {...grid}>
        {draft.rows.map((row, i) =>
          isGroup(row) ? (
            <div className="named is-group" key={row.key} data-index={i}>
              <input aria-label={`Name of group ${row.group}`} required pattern={A_NAME} maxLength={100} placeholder="Name" value={row.group} onChange={(e) => onChange((rows) => rows.map((r) => (r.key === row.key ? { key: row.key, group: e.target.value } : r)))} />
              <button type="button" className="btn quiet small" aria-label={`Move ${row.group} up`} onClick={() => onChange((rows) => moveGroup(rows, row.key, -1))}>
                ↑
              </button>
              <button type="button" className="btn quiet small" aria-label={`Move ${row.group} down`} onClick={() => onChange((rows) => moveGroup(rows, row.key, 1))}>
                ↓
              </button>
              <button type="button" className="btn quiet small" aria-label={`Remove group ${row.group}`} onClick={() => onChange((rows) => rows.filter((r) => r.key !== row.key))}>
                ✕
              </button>
            </div>
          ) : (
            <div className={dragging === i ? 'thing dragging' : 'thing'} key={row.key} data-index={i}>
              <span>{row.label}</span>
              <span className="grip" role="button" aria-label={`Drag ${row.label}`} onPointerDown={grab(i)}>
                ≡
              </span>
            </div>
          ),
        )}
      </div>
      <button type="button" className="btn small" onClick={() => onChange((rows) => [...rows, { key: newKey(), group: '' }])}>
        Add a group
      </button>
    </fieldset>
  );
}

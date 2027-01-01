import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { listItems, makeOf, type ItemSummary } from '../inventory/api.ts';
import { WeightInput } from '../inventory/WeightInput.tsx';
import { weightText } from '../inventory/weights.ts';
import { Link } from '../ui/Link.tsx';
import { ErrorNote, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import type { Kit, KitLineInput } from './api.ts';
import { formOf, lineOf, newLine, type LineForm, type Place } from './kits.ts';

type Shared = { kit: Kit; token: string; busy: boolean; error: string | null; onSessionExpired: () => void; onClose: () => void };
/** What a line is of: an item, or (null) a thing in words. */
type Picked = { id: string; name: string } | null;

/** Puts one thing after the other into the kit: found in the inventory, or in words. The next one goes to the same group and bag. */
export function AddThing({ kit, token, busy, error, onSessionExpired, onClose, onAdd }: Shared & { onAdd: (group: string, line: KitLineInput) => Promise<boolean> }) {
  const [picked, setPicked] = useState<Picked | undefined>(undefined);
  const [form, setForm] = useState(() => newLine(kit.groups.at(-1)?.name ?? '', ''));
  const [added, setAdded] = useState<string | null>(null);
  const pick = (item: Picked, name: string) => {
    setPicked(item);
    setForm({ ...newLine(form.group, form.bag), name });
    setAdded(null);
  };
  return (
    <Sheet title={picked === undefined ? 'Add a thing' : form.name === '' ? 'A thing in words' : form.name} onClose={onClose}>
      {picked === undefined ? (
        <>
          {added !== null && (
            <p className="ok" role="status">
              {added} is in it. What else?
            </p>
          )}
          <ItemPicker token={token} within={kit} onSessionExpired={onSessionExpired} onPick={(item) => pick(item, item.name)} onWords={(words) => pick(null, words)} />
        </>
      ) : (
        <LineFields
          kit={kit}
          form={form}
          item={picked}
          busy={busy}
          action="Add"
          onChange={setForm}
          onSubmit={async () => {
            if (!(await onAdd(form.group.trim(), lineOf(form, picked?.id ?? null)))) return;
            setAdded(form.name);
            setPicked(undefined);
          }}
        >
          <button type="button" className="btn quiet" onClick={() => setPicked(undefined)}>
            Another thing
          </button>
        </LineFields>
      )}
      <ErrorNote message={error} />
    </Sheet>
  );
}

type ChangeProps = Shared & { place: Place; navigate: (to: string) => void; onSave: (group: string, line: KitLineInput) => Promise<void>; onRemove: () => Promise<void> };

/** One line of the kit: how it is packed, another thing in its place, or out with it. */
export function ChangeLine({ kit, place, token, busy, error, navigate, onSessionExpired, onClose, onSave, onRemove }: ChangeProps) {
  const [{ line, group }] = useState(() => ({ line: kit.groups[place.group].lines[place.line], group: kit.groups[place.group].name }));
  const [form, setForm] = useState(() => formOf(line, group));
  const [item, setItem] = useState<Picked>(line.item === null ? null : { id: line.item.id, name: line.name });
  const [isReplacing, setIsReplacing] = useState(false);
  return (
    <Sheet title={isReplacing ? `Instead of ${line.name}` : form.name || line.name} onClose={onClose}>
      {isReplacing ? (
        <ItemPicker
          token={token}
          within={kit}
          onSessionExpired={onSessionExpired}
          onPick={(next) => {
            setItem(next);
            setForm({ ...form, name: next.name, part: '', weight: '' });
            setIsReplacing(false);
          }}
          onWords={(words) => {
            setItem(null);
            setForm({ ...form, name: words, brand: '', model: '', weight: '' });
            setIsReplacing(false);
          }}
        />
      ) : (
        <>
          {!line.isTaken && item?.id === line.item?.id && <p className="warn">You no longer have it: it is not counted. Take it out, or put another thing in its place.</p>}
          {item !== null && item.id === line.item?.id && (
            <p className="muted">
              {[makeOf(line), line.part === null && line.weight !== null ? weightText(line.weight) : ''].filter((part) => part !== '').join(' · ')}{' '}
              <Link className="of" to={`/inventory?item=${encodeURIComponent(item.id)}`} navigate={navigate}>
                Open in the inventory
              </Link>
            </p>
          )}
          <LineFields kit={kit} form={form} item={item} busy={busy} action="Save" onChange={setForm} onSubmit={() => onSave(form.group.trim(), lineOf(form, item?.id ?? null))}>
            <button type="button" className="btn" onClick={() => setIsReplacing(true)}>
              Another thing instead
            </button>
            <button type="button" className="btn danger" disabled={busy} onClick={() => void onRemove()}>
              Take it out
            </button>
          </LineFields>
        </>
      )}
      <ErrorNote message={error} />
    </Sheet>
  );
}

type FieldsProps = { kit: Kit; form: LineForm; item: Picked; busy: boolean; action: string; onChange: (form: LineForm) => void; onSubmit: () => Promise<void>; children: ReactNode };

function LineFields({ kit, form, item, busy, action, onChange, onSubmit, children }: FieldsProps) {
  const field = (name: keyof LineForm) => ({ value: String(form[name]), onChange: (e: { target: { value: string } }) => onChange({ ...form, [name]: e.target.value }) });
  const check = (name: 'isWorn' | 'isPrivate') => ({ checked: form[name], onChange: (e: { target: { checked: boolean } }) => onChange({ ...form, [name]: e.target.checked }) });
  const send = (e: FormEvent) => {
    e.preventDefault();
    void onSubmit();
  };
  return (
    <form className="form" onSubmit={send}>
      {item === null && (
        <>
          <label>
            Name
            <input required maxLength={200} {...field('name')} />
          </label>
          <div className="two">
            <label>
              Brand
              <input {...field('brand')} />
            </label>
            <label>
              Model
              <input {...field('model')} />
            </label>
          </div>
        </>
      )}
      <div className="two">
        <label>
          Group
          <input required list="kit-groups" placeholder="Sleeping, Tools" {...field('group')} />
          <datalist id="kit-groups">
            {kit.groups.map(({ name }) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </label>
        <label>
          Quantity
          <input required inputMode="numeric" pattern="\s*[1-9]\d*\s*" title="A whole number" {...field('quantity')} />
        </label>
      </div>
      {(kit.bags.length > 0 || kit.variants.length > 0) && (
        <div className="two">
          {kit.bags.length > 0 && (
            <label>
              Bag
              <select {...field('bag')}>
                <option value="">In no bag</option>
                {kit.bags.map(({ name }) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </label>
          )}
          {kit.variants.length > 0 && (
            <label>
              Taken
              <select {...field('variant')}>
                <option value="">always</option>
                {kit.variants.map((name) => (
                  <option key={name} value={name}>
                    only {name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}
      {item !== null && (
        <label>
          Only a part of it (when its parts are packed apart)
          <input placeholder="poles" {...field('part')} />
        </label>
      )}
      {(item === null || form.part.trim() !== '') && (
        <div className="two">
          <label>
            Weight of one, in grams
            <WeightInput value={form.weight} onChange={(weight) => onChange({ ...form, weight })} />
          </label>
          <label>
            The weight is
            <select {...field('from')}>
              <option value="SCALE">weighed at home</option>
              <option value="MAKER">from the maker</option>
            </select>
          </label>
        </div>
      )}
      <label>
        Note
        <input maxLength={500} {...field('note')} />
      </label>
      <label className="check">
        <input type="checkbox" {...check('isWorn')} />
        Worn, or fixed to the bike: not carried
      </label>
      <label className="check">
        <input type="checkbox" {...check('isPrivate')} />
        Only for me: never shown to others in this kit
      </label>
      <div className="opts">
        <button className="btn primary" disabled={busy}>
          {action}
        </button>
        {children}
      </div>
    </form>
  );
}

type PickerProps = { token: string; within?: Kit; onSessionExpired: () => void; onPick: (item: ItemSummary) => void; onWords?: (words: string) => void };

/** Finds a thing of the inventory as its name is typed; what is not there can be put down in words (`onWords`). */
export function ItemPicker({ token, within, onSessionExpired, onPick, onWords }: PickerProps) {
  const { error, run } = useApi(onSessionExpired);
  const [text, setText] = useState('');
  const [found, setFound] = useState<{ query: string; items: ItemSummary[] } | null>(null);
  const query = text.trim();
  useEffect(() => {
    let isOver = false;
    const timer = setTimeout(
      () =>
        void run(async () => {
          const page = await listItems(token, { categoryId: null, status: 'IN_USE', location: null, query: query === '' ? null : query }, null);
          if (!isOver) setFound({ query, items: page.nodes });
        }),
      query === '' ? 0 : 250,
    );
    return () => {
      isOver = true;
      clearTimeout(timer);
    };
  }, [run, token, query]);
  const taken = new Set(within?.groups.flatMap((group) => group.lines.map((line) => line.item?.id)));
  return (
    <div className="item-picker">
      <input type="search" autoFocus aria-label="Find a thing" placeholder="Name, brand or category" value={text} onChange={(e) => setText(e.target.value)} />
      <ErrorNote message={error} />
      <div className="list">
        {found?.items.map((item) => (
          <button key={item.id} type="button" className="r link" onClick={() => onPick(item)}>
            <span className="t">
              <b>{item.name}</b>
              <span>{[makeOf(item), item.category?.name].filter((part) => part !== undefined && part !== '').join(' · ')}</span>
            </span>
            {taken.has(item.id) && <span className="end">in it already</span>}
          </button>
        ))}
        {found !== null && found.items.length === 0 && <p className="muted empty">Nothing of that name is in the inventory.</p>}
      </div>
      {onWords !== undefined && (
        <button type="button" className="btn" onClick={() => onWords(query)}>
          {query === '' ? 'Something that is not in the inventory' : `“${query}” in words only`}
        </button>
      )}
    </div>
  );
}

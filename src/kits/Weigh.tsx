import { useState, type FormEvent } from 'react';
import { useKept } from '../explore/useKept.ts';
import { updateItem } from '../inventory/api.ts';
import { WeightInput } from '../inventory/WeightInput.tsx';
import { gramsText, typedGrams, type Weight } from '../inventory/weights.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { Back, Chips, ErrorNote, PageHead } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { getKit, listKits, saveKit } from './api.ts';
import { inputOf, kitPath, toWeigh, withItemWeight, withLine, type ToWeigh } from './kits.ts';

type Which = 'none' | 'maker';

/** With the scale on the table: what is in the kits and was never weighed, one after the other. A weight belongs to the item, so it counts in every kit. */
export function Weigh({ token, kitId, navigate, onSessionExpired }: PageProps & { kitId: string | null }) {
  // read afresh each time and not shared with the list's: its sums would be old after the first weight
  const { value: all, error, reload, keep } = useKept('kits:weigh', () => listKits(token), onSessionExpired);
  const { busy, error: problem, setError, run, succeeded } = useApi(onSessionExpired);
  const [which, setWhich] = useState<Which>('none');
  const [skipped, setSkipped] = useState<string[]>([]);
  const [said, setSaid] = useState<string | null>(null);

  const kits = (all ?? []).filter((kit) => kitId === null || kit.id === kitId);
  const [none, maker] = [toWeigh(kits, 'none'), toWeigh(kits, 'maker')];
  const waiting = which === 'none' ? none : maker;
  const left = waiting.filter(({ key }) => !skipped.includes(key));
  const next = left.at(0);

  /** Puts a line's own weight on it: on the kit as it is now, as others may have changed it. */
  const weighLine = async (thing: Extract<ToWeigh, { itemId: null }>, weight: Weight): Promise<boolean> => {
    const kit = await run(() => getKit(token, thing.kitId));
    if (kit == null) return false;
    const [before, line] = [kits.find(({ id }) => id === kit.id), inputOf(kit).groups[thing.place.group]?.lines[thing.place.line]];
    if (line === undefined || kit.version !== before?.version) {
      await reload();
      setError('The kit was changed elsewhere in the meantime. Please look again what is to be weighed.');
      return false;
    }
    const result = await run(() => saveKit(token, kit, withLine(inputOf(kit), thing.place, kit.groups[thing.place.group].name, { ...line, weight })));
    if (!succeeded(result) || result?.kit == null) return false;
    const saved = result.kit;
    keep((now) => now.map((one) => (one.id === saved.id ? saved : one)));
    return true;
  };
  const weighItem = async (itemId: string, weight: Weight): Promise<boolean> => {
    if (!succeeded(await run(() => updateItem(token, itemId, { weight })))) return false;
    keep((now) => withItemWeight(now, itemId, weight));
    return true;
  };
  const save = async (thing: ToWeigh, grams: number) => {
    const weight: Weight = { grams, from: 'SCALE' };
    if (await (thing.itemId === null ? weighLine(thing, weight) : weighItem(thing.itemId, weight))) setSaid(`${thing.name}: ${gramsText(grams)}`);
  };

  return (
    <>
      <Back to={kitId === null ? '/inventory/kits' : kitPath(kitId)} label={kitId === null ? 'Kits' : (kits[0]?.name ?? 'The kit')} navigate={navigate} />
      <PageHead title="On the scale" sub={all === undefined ? undefined : `${none.length} without a weight, ${maker.length} with only the maker's`} />
      <Chips<Which>
        label="Which"
        value={which}
        choices={[
          { value: 'none', label: `No weight (${none.length})` },
          { value: 'maker', label: `The maker's (${maker.length})` },
        ]}
        onChange={(to) => {
          setWhich(to);
          setSaid(null);
        }}
      />
      <ErrorNote message={error} onRetry={() => void reload()} />
      {said !== null && (
        <p className="ok" role="status">
          {said}
        </p>
      )}
      {all === undefined && error === null && <p className="muted">Loading…</p>}
      {all !== undefined && next === undefined && (
        <p className="page-note">
          {waiting.length === 0 ? 'Everything here is weighed.' : `${waiting.length} skipped.`}{' '}
          {waiting.length > 0 && (
            <button className="btn small" onClick={() => setSkipped([])}>
              Go through them again
            </button>
          )}
        </p>
      )}
      {next !== undefined && <OnScale key={next.key} thing={next} left={left.length} busy={busy} onSave={(grams) => void save(next, grams)} onSkip={() => setSkipped([...skipped, next.key])} />}
      <ErrorNote message={problem} />
    </>
  );
}

function OnScale({ thing, left, busy, onSave, onSkip }: { thing: ToWeigh; left: number; busy: boolean; onSave: (grams: number) => void; onSkip: () => void }) {
  const [text, setText] = useState('');
  const grams = typedGrams(text);
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (grams !== null) onSave(grams);
  };
  return (
    <form className="card form on-scale" onSubmit={send}>
      <div>
        <h2>{thing.name}</h2>
        <div className="muted">{[thing.about, thing.kits.join(', ')].filter((part) => part !== '').join(' · ')}</div>
        {thing.weight !== null && <div className="muted">Its maker says {gramsText(thing.weight.grams)}.</div>}
      </div>
      <label>
        {thing.quantity > 1 ? `Grams, one of the ${thing.quantity}` : 'Grams'}
        <WeightInput required autoFocus value={text} onChange={setText} />
      </label>
      <div className="opts">
        <button className="btn primary" disabled={busy}>
          Save
        </button>
        <button type="button" className="btn" disabled={busy} onClick={onSkip}>
          Skip
        </button>
        <span className="muted">{left === 1 ? 'the last one' : `${left} left`}</span>
      </div>
    </form>
  );
}

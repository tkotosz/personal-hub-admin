import { count } from '@tkotosz/adventure-kit/words';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { PageProps } from '../shell/Shell.tsx';
import { ErrorNote, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { getTable, removeFood, removeUsualMeal, saveFood, saveUsualMeal, type Food, type FoodInput, type FoodTable, type FoodUnit, type UsualMeal, type UsualMealInput } from './api.ts';
import { draftKcal, foodLine, matches, valuesText, type DraftLine } from './draft.ts';
import { amountText, kcalText, PER, plain, typedNumber } from './words.ts';

type Open = { food: Food | null } | { usualMeal: UsualMeal | null };

/** The owner's own table of foods, and the usual meals made of them. */
export function FoodsView({ token, onSessionExpired }: PageProps) {
  const { busy, error, setError, run, succeeded } = useApi(onSessionExpired);
  const [table, setTable] = useState<FoodTable | null>(null);
  const [words, setWords] = useState('');
  const [open, setOpen] = useState<Open | null>(null);

  const reload = useCallback(() => run(async () => setTable(await getTable(token))), [run, token]);
  useEffect(() => void reload(), [reload]);

  const show = (what: Open | null) => {
    setError(null);
    setOpen(what);
  };
  const change = async (action: () => Promise<Parameters<typeof succeeded>[0]>) => {
    if (!succeeded(await run(action))) return;
    setOpen(null);
    await reload();
  };

  const foods = table?.foods.filter((food) => matches([food.name, ...food.otherNames], words)) ?? [];
  return (
    <>
      <ErrorNote message={open === null ? error : null} onRetry={() => void reload()} />
      {table === null && error === null && <p className="muted">Loading…</p>}
      {table !== null && (
        <>
          <section className="card" aria-label="Usual meals">
            <div className="meal-head">
              <h2>Usual meals</h2>
              <button className="btn small" disabled={table.foods.length === 0} onClick={() => show({ usualMeal: null })}>
                New usual meal
              </button>
            </div>
            {table.usualMeals.length === 0 && <p className="muted empty">Foods you often eat together, such as your usual breakfast, are entered with one tap.</p>}
            {table.usualMeals.map((usual) => (
              <button className="cat" key={usual.id} onClick={() => show({ usualMeal: usual })}>
                <span className="t">
                  <b>{usual.name}</b>
                  <span>{usual.foods.map(({ food, amount }) => `${food.name} ${amountText(amount, food.unit)}`).join(', ')}</span>
                </span>
                <span className="go">{kcalText(usual.kcal)}</span>
              </button>
            ))}
          </section>
          <section className="card" aria-label="Foods">
            <div className="meal-head">
              <h2>Foods</h2>
              <span className="muted">{count(table.foods.length)}</span>
              <button className="btn small" onClick={() => show({ food: null })}>
                New food
              </button>
            </div>
            {table.foods.length === 0 ? (
              <p className="muted empty">The table is empty. Add a food here, or tell Claude what you ate: it looks the calories up and asks before it saves them.</p>
            ) : (
              <input type="search" placeholder="Find a food" aria-label="Find a food" value={words} onChange={(e) => setWords(e.target.value)} />
            )}
            {foods.map((food) => (
              <button className="cat" key={food.id} onClick={() => show({ food })}>
                <span className="t">
                  <b>{food.name}</b>
                  <span>{[valuesText(food.values), food.source].filter((part) => part !== '').join(' · ')}</span>
                </span>
                <span className="go">
                  {kcalText(food.values.kcal)} / {PER[food.unit]}
                </span>
              </button>
            ))}
            {table.foods.length > 0 && foods.length === 0 && <p className="muted empty">Nothing in the table has that name.</p>}
          </section>
        </>
      )}
      {open !== null && 'food' in open && (
        <FoodSheet
          food={open.food}
          busy={busy}
          error={error}
          onClose={() => show(null)}
          onSave={(input) => void change(() => saveFood(token, input))}
          onRemove={(food) => void change(() => removeFood(token, food.id))}
        />
      )}
      {open !== null && 'usualMeal' in open && table !== null && (
        <UsualMealSheet
          usualMeal={open.usualMeal}
          foods={table.foods}
          busy={busy}
          error={error}
          onClose={() => show(null)}
          onSave={(input) => void change(() => saveUsualMeal(token, input))}
          onRemove={(usual) => void change(() => removeUsualMeal(token, usual.id))}
        />
      )}
    </>
  );
}

/** "Remove", asked twice: once here, once for sure. */
function Remove({ name, busy, onRemove }: { name: string; busy: boolean; onRemove: () => void }) {
  const [sure, setSure] = useState(false);
  if (!sure) {
    return (
      <button type="button" className="btn danger" disabled={busy} onClick={() => setSure(true)}>
        Remove
      </button>
    );
  }
  return (
    <div className="confirm">
      Remove {name}? Meals already entered keep it.
      <button type="button" className="btn danger" disabled={busy} onClick={onRemove}>
        Remove it
      </button>
    </div>
  );
}

type FoodSheetProps = { food: Food | null; busy: boolean; error: string | null; onClose: () => void; onSave: (input: FoodInput) => void; onRemove: (food: Food) => void };

function FoodSheet({ food, busy, error, onClose, onSave, onRemove }: FoodSheetProps) {
  const written = (value: number | null | undefined) => (value === null || value === undefined ? '' : String(value));
  const [form, setForm] = useState({
    name: food?.name ?? '',
    otherNames: food?.otherNames.join(', ') ?? '',
    unit: food?.unit ?? ('GRAM' as FoodUnit),
    kcal: written(food?.values.kcal),
    protein: written(food?.values.protein),
    carbohydrate: written(food?.values.carbohydrate),
    fat: written(food?.values.fat),
    source: food?.source ?? '',
  });
  const field = (name: keyof typeof form) => ({ value: form[name], onChange: (e: { target: { value: string } }) => setForm({ ...form, [name]: e.target.value }) });
  const grams = (['protein', 'carbohydrate', 'fat'] as const).map((name) => [name, form[name].trim() === '' ? undefined : typedNumber(form[name], true)] as const);
  const kcal = typedNumber(form.kcal, true);
  const ready = form.name.trim() !== '' && form.source.trim() !== '' && kcal !== null && grams.every(([, value]) => value !== null);
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (!ready || kcal === null) return;
    const values = Object.fromEntries(grams.filter(([, value]) => value !== undefined)) as Partial<Food['values']>;
    const otherNames = form.otherNames.split(',').map((name) => name.trim()).filter((name) => name !== '');
    onSave({ ...(food === null ? {} : { id: food.id }), name: form.name.trim(), otherNames, unit: form.unit, values: { ...values, kcal }, source: form.source.trim() });
  };
  return (
    <Sheet title={food?.name ?? 'New food'} onClose={onClose}>
      <form className="form" onSubmit={send}>
        <label>
          Name
          <input required {...field('name')} />
        </label>
        <label>
          Other names
          <input placeholder="separated by commas" {...field('otherNames')} />
        </label>
        <label>
          Values are for
          <select {...field('unit')} onChange={(e) => setForm({ ...form, unit: e.target.value as FoodUnit })}>
            {(['GRAM', 'PIECE', 'PORTION'] as const).map((unit) => (
              <option key={unit} value={unit}>
                {PER[unit]}
              </option>
            ))}
          </select>
        </label>
        <div className="two">
          <label>
            Calories
            <input required inputMode="decimal" {...field('kcal')} />
          </label>
          <label>
            Protein, g
            <input inputMode="decimal" {...field('protein')} />
          </label>
          <label>
            Carbohydrate, g
            <input inputMode="decimal" {...field('carbohydrate')} />
          </label>
          <label>
            Fat, g
            <input inputMode="decimal" {...field('fat')} />
          </label>
        </div>
        <label>
          Where the values come from
          <input required placeholder="the label, my estimate" {...field('source')} />
        </label>
        {food !== null && <p className="muted">Meals already entered keep the calories they have.</p>}
        <button className="btn primary" disabled={busy || !ready}>
          Save
        </button>
        {food !== null && <Remove name={food.name} busy={busy} onRemove={() => onRemove(food)} />}
      </form>
      <ErrorNote message={error} />
    </Sheet>
  );
}

type UsualMealSheetProps = { usualMeal: UsualMeal | null; foods: Food[]; busy: boolean; error: string | null; onClose: () => void; onSave: (input: UsualMealInput) => void; onRemove: (usualMeal: UsualMeal) => void };

function UsualMealSheet({ usualMeal, foods, busy, error, onClose, onSave, onRemove }: UsualMealSheetProps) {
  const [name, setName] = useState(usualMeal?.name ?? '');
  const [lines, setLines] = useState<DraftLine[]>(() => usualMeal?.foods.map(({ food, amount }) => foodLine(food, amount)) ?? []);
  const amounts = lines.flatMap(({ foodId, amount }) => {
    const typed = typedNumber(amount);
    return foodId === undefined || typed === null ? [] : [{ foodId, amount: typed }];
  });
  const ready = name.trim() !== '' && lines.length > 0 && amounts.length === lines.length;
  const sum = draftKcal(lines);
  return (
    <Sheet title={usualMeal?.name ?? 'New usual meal'} onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) onSave({ ...(usualMeal === null ? {} : { id: usualMeal.id }), name: name.trim(), foods: amounts });
        }}
      >
        <label>
          Name
          <input required placeholder="Usual breakfast" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="rows meal-lines">
          {lines.map((line) => (
            <div className="r" key={line.key}>
              <div className="t wrap">
                <b>{line.name}</b>
              </div>
              <label className="amount">
                <input
                  inputMode="decimal"
                  aria-label={`Amount of ${line.name}`}
                  value={line.amount}
                  onChange={(e) => setLines(lines.map((one) => (one.key === line.key ? { ...one, amount: e.target.value } : one)))}
                />
                {line.unit === 'GRAM' ? 'g' : line.unit === 'PIECE' ? 'pcs' : 'portion'}
              </label>
              <button type="button" className="btn small quiet" aria-label={`Remove ${line.name}`} onClick={() => setLines(lines.filter((one) => one.key !== line.key))}>
                ✕
              </button>
            </div>
          ))}
        </div>
        <label>
          Add a food
          <select
            value=""
            onChange={(e) => {
              const food = foods.find(({ id }) => id === e.target.value);
              if (food !== undefined) setLines([...lines, foodLine(food)]);
            }}
          >
            <option value="">Choose…</option>
            {foods.map((food) => (
              <option key={food.id} value={food.id}>
                {food.name}
              </option>
            ))}
          </select>
        </label>
        <button className="btn primary" disabled={busy || !ready}>
          Save{sum !== null && sum > 0 && ` ${plain(Math.round(sum))} kcal`}
        </button>
        {usualMeal !== null && <Remove name={usualMeal.name} busy={busy} onRemove={() => onRemove(usualMeal)} />}
      </form>
      <ErrorNote message={error} />
    </Sheet>
  );
}

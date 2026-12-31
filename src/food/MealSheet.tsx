import { shortDay, weekday } from '@tkotosz/adventure-kit/words';
import { useState } from 'react';
import { ErrorNote, Sheet } from '../ui/parts.tsx';
import type { FoodTable, LineInput, Meal, MealKind, WaitingDish } from './api.ts';
import { dishLine, draftKcal, draftOf, foodLine, inputsOf, lineKcal, matches, onceLine, withUsualMeal, type DraftLine } from './draft.ts';
import { kcalText, MEAL_NAMES, PER, typedNumber } from './words.ts';

/** How many foods show before something is typed. */
const FIRST_FOODS = 8;
const UNIT_SIGNS = { GRAM: 'g', PIECE: 'pcs', PORTION: 'portion' };

type Props = {
  day: string;
  kind: MealKind;
  /** The meal as it is; none when nobody told of it yet: a lunch then starts with the dish ordered for it, when that is only one. */
  meal: Meal | undefined;
  /** What was ordered for the day, and what is left of the days before it. */
  dishes: WaitingDish[];
  table: FoodTable;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (lines: LineInput[]) => void;
  onForget: () => void;
};

/** Tells what a meal was: its lines, then what can be added to it, the usual meals first. */
export function MealSheet({ day, kind, meal, dishes, table, busy, error, onClose, onSave, onForget }: Props) {
  const ofDay = dishes.filter((dish) => dish.day === day);
  const [lines, setLines] = useState<DraftLine[]>(() => (meal !== undefined ? draftOf(meal, table) : kind === 'LUNCH' && ofDay.length === 1 ? [dishLine(ofDay[0])] : []));
  const [words, setWords] = useState('');
  const [name, setName] = useState('');
  const [kcal, setKcal] = useState('');

  const change = (changed: DraftLine[]) => {
    setLines(changed);
    setWords('');
  };
  const add = (line: DraftLine) => change([...lines, line]);
  const found = table.foods.filter((food) => matches([food.name, ...food.otherNames], words)).slice(0, words.trim() === '' ? FIRST_FOODS : undefined);
  const usualMeals = table.usualMeals.filter((usual) => matches([usual.name], words));
  // the other half of a dish, or its second portion, is a matter of its amount
  const left = dishes.filter((dish) => !lines.some((line) => line.dishCode === dish.code && line.dishDay === dish.day) && matches([dish.name, dish.code], words));
  const once = typedNumber(kcal, true);
  const inputs = inputsOf(lines);
  const sum = draftKcal(lines);
  return (
    <Sheet title={`${MEAL_NAMES[kind]}, ${shortDay(day)}`} onClose={onClose}>
      <div className="rows meal-lines">
        {lines.map((line) => {
          const ofLine = lineKcal(line);
          return (
            <div className="r" key={line.key}>
              <div className="t wrap">
                <b>{line.name}</b>
                <span>{ofLine === null ? (line.kcal === null ? 'calories not known yet' : 'how much?') : kcalText(ofLine)}</span>
              </div>
              {line.unit !== null && (
                <label className="amount">
                  <input
                    inputMode="decimal"
                    aria-label={`Amount of ${line.name}`}
                    value={line.amount}
                    autoFocus={line.amount === ''}
                    onChange={(e) => setLines(lines.map((one) => (one.key === line.key ? { ...one, amount: e.target.value } : one)))}
                  />
                  {UNIT_SIGNS[line.unit]}
                </label>
              )}
              <button className="btn small quiet" aria-label={`Remove ${line.name}`} onClick={() => setLines(lines.filter((one) => one.key !== line.key))}>
                ✕
              </button>
            </div>
          );
        })}
        {lines.length === 0 && <p className="muted empty">Nothing yet. Add what it was below.</p>}
      </div>

      <ErrorNote message={error} />
      <div className="opts">
        <button className="btn primary" disabled={busy || inputs === null || lines.length === 0} onClick={() => inputs !== null && onSave(inputs)}>
          Save{lines.length > 0 && sum !== null && ` ${kcalText(sum)}`}
        </button>
        {lines.length === 0 && (
          <button className="btn" disabled={busy} onClick={() => onSave([])}>
            Nothing eaten
          </button>
        )}
        {meal !== undefined && (
          <button className="btn quiet" disabled={busy} onClick={onForget}>
            {kind === 'LUNCH' && ofDay.length > 0 ? 'Not eaten yet' : 'Not entered'}
          </button>
        )}
      </div>

      <h3>Add</h3>
      <input type="search" placeholder="Find a food" aria-label="Find a food" value={words} onChange={(e) => setWords(e.target.value)} />
      <div className="picks">
        {usualMeals.map((usual) => (
          <button className="cat" key={usual.id} onClick={() => change(withUsualMeal(lines, usual))}>
            <span className="t">
              <b>{usual.name}</b>
              <span>{usual.foods.map(({ food }) => food.name).join(', ')}</span>
            </span>
            <span className="go">{kcalText(usual.kcal)}</span>
          </button>
        ))}
        {left.map((dish) => (
          <button className="cat" key={`${dish.day}/${dish.code}`} onClick={() => add(dishLine(dish))}>
            <span className="t">
              <b>{dish.name}</b>
              <span>{dish.day === day ? `${dish.code} from Teletál` : `${dish.code} from ${weekday(dish.day)}`}</span>
            </span>
            <span className="go">{dish.kcal === null ? '' : kcalText(dish.kcal)}</span>
          </button>
        ))}
        {found.map((food) => (
          <button className="cat" key={food.id} onClick={() => add(foodLine(food))}>
            <span className="t">
              <b>{food.name}</b>
            </span>
            <span className="go">
              {kcalText(food.values.kcal)} / {PER[food.unit]}
            </span>
          </button>
        ))}
        {words.trim() !== '' && usualMeals.length + left.length + found.length === 0 && <p className="muted empty">Nothing in the table has that name.</p>}
      </div>

      <h3>Something else</h3>
      <form
        className="form once"
        onSubmit={(e) => {
          e.preventDefault();
          if (once === null || name.trim() === '') return;
          add(onceLine(name.trim(), { kcal: once, protein: null, carbohydrate: null, fat: null }));
          setName('');
          setKcal('');
        }}
      >
        <label>
          What it was
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          Calories
          <input inputMode="decimal" value={kcal} onChange={(e) => setKcal(e.target.value)} />
        </label>
        <button className="btn" disabled={once === null || name.trim() === ''}>
          Add
        </button>
      </form>
    </Sheet>
  );
}

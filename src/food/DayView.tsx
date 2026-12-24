import { useCallback, useEffect, useState } from 'react';
import { useAvailable } from '../available.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { addDays, shortDay, today } from '../ui/days.ts';
import { ErrorNote, Rows } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { getBurned, getDay, getTable, removeMeal, saveMeal, type Burned, type DayDish, type FoodDay, type FoodTable, type LineInput, type Meal, type MealKind } from './api.ts';
import { leftOf, leftText, targetOf } from './balance.ts';
import type { LunchKey } from './lunches.ts';
import { LunchSheet } from './LunchSheet.tsx';
import { MealSheet } from './MealSheet.tsx';
import { amountText, kcalText, MEAL_NAMES, MEALS, missingText, plain, timesText } from './words.ts';

export const isDay = (text: string | null): text is string => text !== null && /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text));

/** One day (`?day=2027-01-04`, today without it): its meals with their calories, each to be told or changed. */
export function DayView({ token, search, navigate, onSessionExpired }: PageProps) {
  const now = today();
  const asked = search.get('day');
  const day = isDay(asked) ? asked : now;
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [shown, setShown] = useState<{ eaten: FoodDay; ordered: DayDish[] } | null>(null);
  const [burned, setBurned] = useState<Burned | undefined>(undefined);
  const [table, setTable] = useState<FoodTable | null>(null);
  const [telling, setTelling] = useState<MealKind | null>(null);
  const [looking, setLooking] = useState<LunchKey | null>(null);
  const lookAt = (code: string, of: string = day) => setLooking({ day: of, code });

  const hasBurned = useAvailable().queries.has('burnedDays');

  const reload = useCallback(
    () =>
      run(async () => {
        const [read, burnedDays] = await Promise.all([getDay(token, day), hasBurned ? getBurned(token, day, day) : []]);
        setBurned(burnedDays[0]);
        setShown(read);
      }),
    [run, token, day, hasBurned],
  );
  useEffect(() => void reload(), [reload]);

  const go = (to: string) => navigate(to === now ? '/food' : `/food?day=${to}`);
  const open = async (kind: MealKind) => {
    const foods = await run(() => getTable(token));
    if (foods === undefined) return;
    setTable(foods);
    setTelling(kind);
  };
  const change = async (action: () => ReturnType<typeof saveMeal>) => {
    const answer = await run(action);
    if (!succeeded(answer) || !answer?.day || shown === null) return;
    setShown({ ...shown, eaten: answer.day });
    setTelling(null);
  };

  // the last day stays until the next one is here, so that its numbers are never under another day's name
  const current = shown?.eaten.day === day ? shown : null;
  const mealOf = (kind: MealKind) => current?.eaten.meals.find((meal) => meal.kind === kind);
  return (
    <>
      <div className="day-nav">
        <button className="btn" aria-label="The day before" onClick={() => go(addDays(day, -1))}>
          ‹
        </button>
        <label>
          <b>{day === now ? 'Today' : shortDay(day)}</b>
          <input type="date" aria-label="Day" value={day} onChange={(e) => isDay(e.target.value) && go(e.target.value)} />
        </label>
        <button className="btn" aria-label="The day after" onClick={() => go(addDays(day, 1))}>
          ›
        </button>
      </div>
      <ErrorNote message={telling === null ? error : null} onRetry={() => void reload()} />
      {current === null && error === null && <p className="muted">Loading…</p>}
      {current !== null && day > now && <Coming dishes={current.ordered} onLook={lookAt} />}
      {current !== null && day <= now && (
        <>
          <Eaten day={current.eaten} burned={burned} now={now} />
          {MEALS.map((kind) => (
            <MealCard
              key={kind}
              kind={kind}
              meal={mealOf(kind)}
              waiting={kind === 'LUNCH' && mealOf(kind) === undefined ? current.ordered : []}
              busy={busy}
              onTell={() => void open(kind)}
              onLook={lookAt}
              onAte={(dishes) => void change(() => saveMeal(token, day, kind, dishes.map(({ code }) => ({ dishCode: code, dishDay: day, amount: 1 }))))}
              onNothing={() => void change(() => saveMeal(token, day, kind, []))}
            />
          ))}
        </>
      )}
      {looking !== null && <LunchSheet lunch={looking} token={token} onSessionExpired={onSessionExpired} onClose={() => setLooking(null)} />}
      {telling !== null && table !== null && current !== null && (
        <MealSheet
          day={day}
          kind={telling}
          meal={mealOf(telling)}
          dishes={current.ordered}
          table={table}
          busy={busy}
          error={error}
          onClose={() => setTelling(null)}
          onSave={(lines: LineInput[]) => void change(() => saveMeal(token, day, telling, lines))}
          onForget={() => void change(() => removeMeal(token, day, telling))}
        />
      )}
    </>
  );
}

/** What the day adds up to and what is missing from it, beside the target and what was burned. */
function Eaten({ day, burned, now }: { day: FoodDay; burned: Burned | undefined; now: string }) {
  const target = targetOf(day.goal, burned);
  const left = leftOf(day, target, now);
  const calories: [string, string][] = [
    ...(target === null ? [] : [[kcalText(target), 'to eat'] as [string, string]]),
    ...(burned?.total == null ? [] : [[kcalText(burned.total), day.day === now ? 'burned so far' : 'burned'] as [string, string]]),
  ];
  const nutrients = ([[day.values.protein, 'protein'], [day.values.carbohydrate, 'carbohydrate'], [day.values.fat, 'fat']] as [number | null, string][]).flatMap(
    ([grams, name]): [string, string][] => (grams === null || day.values.kcal === 0 ? [] : [[`${Math.round(grams)} g`, name]]),
  );
  return (
    <section className="card latest-health" aria-label="Eaten">
      <div>
        <div className="number">{kcalText(day.values.kcal)}</div>
        <div className="muted">{left === null ? 'eaten' : `eaten, ${leftText(left)}`}</div>
        {day.missing.length > 0 && <div className="muted">{missingText(day.missing)}</div>}
        {!day.complete && <div className="warn">The calories of something are not known yet</div>}
      </div>
      {[calories, nutrients].map(
        (stats, index) =>
          stats.length > 0 && (
            <div className="stats" key={index}>
              {stats.map(([value, name]) => (
                <div key={name}>
                  <b>{value}</b>
                  <span>{name}</span>
                </div>
              ))}
            </div>
          ),
      )}
    </section>
  );
}

type MealCardProps = {
  kind: MealKind;
  meal: Meal | undefined;
  /** The dishes that were ordered for this meal, while nobody told whether they were eaten. */
  waiting: DayDish[];
  busy: boolean;
  onTell: () => void;
  /** Opens the details of a dish that was ordered: for this day, or for another. */
  onLook: (code: string, day?: string) => void;
  onAte: (dishes: DayDish[]) => void;
  onNothing: () => void;
};

/** One meal of the day: what it was, what was ordered for it, or that nobody told of it yet. */
function MealCard({ kind, meal, waiting, busy, onTell, onLook, onAte, onNothing }: MealCardProps) {
  const name = MEAL_NAMES[kind];
  const isKnown = meal !== undefined || waiting.length > 0;
  return (
    <section className="card" aria-label={name}>
      <div className="meal-head">
        <h2>{name}</h2>
        {meal !== undefined && meal.lines.length > 0 && <span className="muted">{meal.kcal === null ? 'not known yet' : kcalText(meal.kcal)}</span>}
        <button className="btn small" disabled={busy} onClick={onTell} aria-label={`${isKnown ? 'Change' : 'Add'} ${name.toLowerCase()}`}>
          {isKnown ? 'Change' : 'Add'}
        </button>
      </div>
      {waiting.length > 0 && (
        <>
          <Rows empty="" rows={dishRows(waiting, onLook)} />
          <p className="muted empty">Ordered, not eaten yet.</p>
          <div className="opts">
            <button className="btn primary" disabled={busy} onClick={() => onAte(waiting)}>
              Ate it
            </button>
            <button className="btn quiet" disabled={busy} onClick={onNothing}>
              Nothing eaten
            </button>
          </div>
        </>
      )}
      {meal === undefined ? (
        kind !== 'SNACK' && waiting.length === 0 && (
          <p className="muted empty">
            Not entered yet.{' '}
            <button className="btn small quiet" disabled={busy} onClick={onNothing}>
              Nothing eaten
            </button>
          </p>
        )
      ) : (
        <Rows
          empty="Nothing eaten"
          rows={meal.lines.map((line, index) => ({
            key: `${index}:${line.name}`,
            wrap: true,
            title: line.usualMealId === null ? line.name : timesText(line.amount, line.name),
            sub: [line.dishCode, line.usualMealId === null && line.amount !== null && line.unit !== null ? amountText(line.amount, line.unit) : null].filter((part) => part !== null).join(' · ') || undefined,
            end: line.values === null ? '?' : kcalText(line.values.kcal),
            onOpen: line.dishCode === null ? undefined : () => onLook(line.dishCode!, line.dishDay ?? undefined),
          }))}
        />
      )}
      {meal?.ordered && <p className="muted empty">As ordered, one portion of each. Change it if it was eaten otherwise.</p>}
    </section>
  );
}

/** A day to come: only what was ordered for it is known. */
function Coming({ dishes, onLook }: { dishes: DayDish[]; onLook: (code: string) => void }) {
  return (
    <section className="card" aria-label="Ordered">
      <h2>Lunch</h2>
      <Rows empty="Nothing ordered" rows={dishRows(dishes, onLook)} />
    </section>
  );
}

const dishRows = (dishes: DayDish[], onLook: (code: string) => void) =>
  dishes.map((dish) => ({
    key: dish.code,
    lead: dish.photo === null ? undefined : <img className="thumb" src={dish.photo} alt="" loading="lazy" />,
    wrap: true,
    title: dish.name,
    sub: dish.quantity === 1 ? dish.code : `${dish.code} · ${plain(dish.quantity)} portions`,
    end: dish.kcal === null ? undefined : kcalText(dish.kcal),
    onOpen: () => onLook(dish.code),
  }));

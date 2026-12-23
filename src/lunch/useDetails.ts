import { createContext, use, useCallback, useEffect, useMemo, useState } from 'react';
import type { Dish, DishDetails, WeekKey } from './core/types.ts';
import { createDetailsQueue, type Asker, type DetailsAnswer } from './details-queue.ts';

/** Where a dish's details stand. */
export type DetailsState = 'loaded' | 'loading' | 'failed';

export interface Details {
  stateOf(dish: Dish): DetailsState;
  /** Asks for the details of these dishes, in place of those the same asker wanted before. */
  want(asker: Asker, dishes: Dish[]): void;
  retry(dish: Dish): void;
}

export const DetailsContext = createContext<Details>({
  stateOf: dish => (dish.components ? 'loaded' : 'loading'),
  want: () => {},
  retry: () => {},
});

const keyOf = (week: WeekKey, id: string) => `${week}/${id}`;

/** Loads the details of the week's dishes with `load` as the screens and the plan ask for them. */
export function useDetails(week: WeekKey, load: (week: WeekKey, id: string) => Promise<DishDetails>) {
  const [answers, setAnswers] = useState<Record<string, DetailsAnswer | undefined>>({});
  const [queue] = useState(() =>
    createDetailsQueue(
      key => {
        const [ofWeek = '', id = ''] = key.split('/');
        return load(ofWeek, id);
      },
      (key, answer) => setAnswers(current => ({ ...current, [key]: answer })),
    ),
  );
  const detailsOf = useCallback(
    (ofWeek: WeekKey, id: string) => {
      const answer = answers[keyOf(ofWeek, id)];
      return answer === 'failed' ? undefined : answer;
    },
    [answers],
  );
  const want = useCallback(
    (asker: Asker, dishes: Dish[]) =>
      queue.want(
        asker,
        dishes.map(dish => keyOf(week, dish.id)),
      ),
    [queue, week],
  );
  const context = useMemo<Details>(
    () => ({
      stateOf: dish => (dish.components ? 'loaded' : answers[keyOf(week, dish.id)] === 'failed' ? 'failed' : 'loading'),
      want,
      retry: dish => queue.retry(keyOf(week, dish.id)),
    }),
    [answers, week, want, queue],
  );
  return { context, detailsOf };
}

/** Loads the details of those of `dishes` that lack them, in this order, while the calling component is on screen. */
function useWanted(want: Details['want'], asker: Asker, dishes: Dish[]): void {
  const missing = dishes.filter(dish => !dish.components);
  const ids = missing.map(dish => dish.id).join(' ');
  useEffect(() => {
    want(asker, missing);
    // The IDs stand for the dishes, which are new objects on every render.
  }, [want, asker, ids]);
  useEffect(() => () => want(asker, []), [want, asker]);
}

/** For a deck or list: its cards come before anything else. */
export function useWantedCards(dishes: Dish[]): void {
  useWanted(use(DetailsContext).want, 'cards', dishes);
}

/** For the planner itself, which provides the context. */
export function useWantedPlan({ want }: Details, dishes: Dish[]): void {
  useWanted(want, 'plan', dishes);
}

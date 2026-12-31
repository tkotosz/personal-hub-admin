import { useCallback, useEffect, useRef, useState } from 'react';
import { useApi } from '../useApi.ts';
import type { Shapes } from './api.ts';
import { drawable } from './places.ts';
import type { Ring } from './shapes.ts';

/** The last answers, for as long as the app is open: going up a level or coming back shows them at once. */
const kept = new Map<string, unknown>();

/**
 * An answer of the service, asked for each time the page opens or its `key` changes; what was there before is shown
 * meanwhile, and so is the answer of the key before (`isOld`): a changed filter does not empty the page. `keep` puts what a
 * change made of the answer in its place, without asking again. Nothing is asked while it is not `isWanted`.
 */
export function useKept<T>(key: string, ask: () => Promise<T>, onSessionExpired: () => void, isWanted = true) {
  const { error, run } = useApi(onSessionExpired);
  const [, redraw] = useState(0);
  const asking = useRef(ask);
  asking.current = ask;
  const before = useRef<T | undefined>(undefined);
  /** How often it was changed: an answer asked for before a change does not know of it. */
  const changes = useRef(0);
  const reload = useCallback(
    () =>
      run(async () => {
        const changed = changes.current;
        const answer = await asking.current();
        if (changed === changes.current) kept.set(key, answer);
        redraw((n) => n + 1);
      }),
    [run, key],
  );
  const keep = useCallback(
    (change: (now: T) => T) => {
      const now = kept.get(key);
      if (now === undefined) return;
      changes.current++;
      kept.set(key, change(now as T));
      redraw((n) => n + 1);
    },
    [key],
  );
  useEffect(() => {
    if (isWanted) void reload();
  }, [reload, isWanted]);

  const own = kept.get(key) as T | undefined;
  if (own !== undefined) before.current = own;
  const isOld = own === undefined && before.current !== undefined;
  // after a failure the numbers of another filter would pass for this one's
  return { value: own ?? (error === null ? before.current : undefined), isOld, error, reload, keep };
}

/** Borders by a country's code or the id of a region or a town, ready to draw. */
export type Borders = Map<string, Ring[][]>;
const keptBorders = new Map<string, Borders>();

/**
 * The borders of a map: asked for once, whatever the filters, and again only when one of the `needed` is not there (a
 * country just added). `needed` is undefined until it is known.
 */
export function useBorders(key: string, ask: () => Promise<Shapes>, needed: string[] | undefined, onSessionExpired: () => void, isWanted = true) {
  const { busy, error, run } = useApi(onSessionExpired);
  const [, redraw] = useState(0);
  const borders = keptBorders.get(key);
  const asking = useRef(ask);
  asking.current = ask;
  /** What was needed when it was last asked: what the service does not have is not asked for again and again. */
  const askedFor = useRef<string | null>(null);
  const wanted = needed?.join() ?? '';
  const question = `${key} ${wanted}`;
  const load = useCallback(
    () =>
      run(async () => {
        keptBorders.set(key, drawable(await asking.current()));
        redraw((n) => n + 1);
      }),
    [run, key],
  );
  useEffect(() => {
    if (!isWanted || busy || askedFor.current === question) return;
    if (borders !== undefined && wanted.split(',').every((id) => id === '' || borders.has(id))) return;
    askedFor.current = question;
    void load();
  }, [isWanted, busy, borders, wanted, question, load]);
  return { borders, error, reload: load };
}

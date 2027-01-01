import { useCallback, useEffect, useState } from 'react';
import { withChoices, type DayChoices } from './choices.ts';

/** What is kept of a trip on the road: what was chosen for its days, and what is in the bags already. */
export type Kept = { days: DayChoices; packed: string[] };
const NOTHING: Kept = { days: {}, packed: [] };

const read = (text: string | null | undefined): Kept => {
  try {
    return { ...NOTHING, ...(JSON.parse(text ?? '{}') as Partial<Kept>) };
  } catch {
    return NOTHING; // not ours
  }
};

/** The page of the address, before what is kept in it: `#day/3~…`. */
export const pageInAddress = (): string => location.hash.slice(1).split('~')[0];

type Keeper = { read: () => Kept; write: (kept: Kept) => void };
/** In the browser, or in the address where a page may keep nothing: a file opened from the phone's Downloads. */
export function keeperOf(tripId: string): Keeper {
  const key = `plan-road.${tripId}`;
  try {
    localStorage.setItem(`${key}.try`, '1');
    localStorage.removeItem(`${key}.try`);
    return { read: () => read(localStorage.getItem(key)), write: (kept) => localStorage.setItem(key, JSON.stringify(kept)) };
  } catch {
    return {
      read: () => {
        try {
          // what is kept may have a ~ in it, which stays as it is in an address
          return read(decodeURIComponent(location.hash.slice(location.hash.indexOf('~') + 1)));
        } catch {
          return NOTHING;
        }
      },
      write: (kept) => history.replaceState(history.state, '', `#${pageInAddress()}~${encodeURIComponent(JSON.stringify(kept))}`),
    };
  }
}

/** What is kept, and how to change it. `stay` writes it once more: a link within the page leads to an address without it. */
export function useRoadKept(tripId: string) {
  const [keeper] = useState(() => keeperOf(tripId));
  const [kept, setKept] = useState(keeper.read);
  const put = useCallback(
    (next: Kept) => {
      setKept(next);
      keeper.write(next);
    },
    [keeper],
  );
  return {
    kept,
    choose: (changes: DayChoices) => put({ ...kept, days: withChoices(kept.days, changes) }),
    pack: (packed: string[]) => put({ ...kept, packed }),
    stay: () => keeper.write(kept),
  };
}

/** The moment: looked at every half a minute, and as soon as the page is seen again, such as after an hour in the bag. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const look = () => {
      const next = new Date();
      setNow((before) => (Math.floor(before.getTime() / 60_000) === Math.floor(next.getTime() / 60_000) ? before : next));
    };
    const timer = setInterval(look, 30_000);
    document.addEventListener('visibilitychange', look);
    addEventListener('pageshow', look);
    addEventListener('focus', look);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', look);
      removeEventListener('pageshow', look);
      removeEventListener('focus', look);
    };
  }, []);
  return now;
}

import { useEffect, useState } from 'react';
import { withChoices, type DayChoices } from './choices.ts';

function read(key: string): DayChoices {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? '{}') as { days?: DayChoices }).days ?? {};
  } catch {
    return {}; // not ours
  }
}

/** What was chosen for the days of a trip on the road: kept in the browser. */
export function useChoices(tripId: string) {
  const key = `plan-road.${tripId}`;
  const [choices, setChoices] = useState(() => read(key));
  const choose = (changes: DayChoices) => {
    const days = withChoices(choices, changes);
    setChoices(days);
    localStorage.setItem(key, JSON.stringify({ days }));
  };
  return { choices, choose };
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

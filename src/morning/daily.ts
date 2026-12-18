import { useEffect, useState } from 'react';
import { cutoff, editionDay, shift } from './edition.ts';
import { loadEdition, type Edition } from './api.ts';

export function useLatest() {
  const [day, setDay] = useState(() => editionDay(new Date()));
  useEffect(() => {
    const update = () => setDay(editionDay(new Date()));
    const timer = setTimeout(update, Math.max(50, cutoff(shift(day, 1)) - Date.now() + 50));
    document.addEventListener('visibilitychange', update);
    window.addEventListener('pageshow', update);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', update);
      window.removeEventListener('pageshow', update);
    };
  }, [day]);
  return day;
}

// Share the in-flight work between Home and the reader. Discard the content after a short handoff.
let current: { token: string; day: string; data: Promise<Edition> } | undefined;
let latestIds: { day: string; ids: string[] } | undefined;
export const preparedIds = (day: string) => (latestIds?.day === day ? latestIds.ids : undefined);
export function prepare(token: string, day: string, refresh = false) {
  if (!refresh && current?.token === token && current.day === day) return current.data;
  const data = loadEdition(token, day);
  current = { token, day, data };
  const clear = () => {
    if (current?.data === data) current = undefined;
  };
  void data.then(({ cards, warnings }) => {
    if (current?.data !== data) return;
    if (day === editionDay(new Date())) latestIds = warnings.length ? undefined : { day, ids: cards.map((c) => c.id) };
    if (warnings.length) clear();
    else setTimeout(clear, 60000);
  }, clear);
  return data;
}

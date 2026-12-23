import { useEffect, useState } from 'react';
import type { Ask } from '../home/widget.ts';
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

// Share the in-flight work between the Home widget and the reader. Discard the content after a short handoff.
let current: { day: string; data: Promise<Edition> } | undefined;
let latestIds: { day: string; ids: string[] } | undefined;
export function prepare(ask: Ask, day: string, refresh = false) {
  if (!refresh && current?.day === day) return current.data;
  const data = loadEdition(ask, day);
  current = { day, data };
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

/** What the Home widget shows of an edition: its item IDs only, null when a source did not answer. */
export type Morning = { day: string; ids: string[] | null };
/** The latest edition for the widget, gathered now unless this visit already did. */
export async function latestMorning(ask: Ask): Promise<Morning> {
  const day = editionDay(new Date());
  if (latestIds?.day === day) return latestIds;
  const { cards, warnings } = await prepare(ask, day);
  return { day, ids: warnings.length ? null : cards.map((c) => c.id) };
}

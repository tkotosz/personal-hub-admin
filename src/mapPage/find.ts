import type { Around } from './useAround.ts';

export type Found = { id: string; name: string };
export type FoundIn = { towns: Found[]; countries: Found[]; summits: Found[]; spots: Found[]; activities: Found[] };

const simple = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const AT_MOST = 8;

/** What of the map has the words in its name, accents or not; those that begin with them first. Null for less than two letters. */
export function find({ countries = [], towns = [], summits = [], spots = [], activities = [] }: Pick<Around, 'countries' | 'towns' | 'summits' | 'spots' | 'activities'>, words: string): FoundIn | null {
  const wanted = simple(words.trim());
  if (wanted.length < 2) return null;
  const among = (all: Found[]): Found[] => {
    const named = all.map(({ id, name }) => ({ id, name, at: simple(name).indexOf(wanted) })).filter((one) => one.at >= 0);
    return named.sort((a, b) => Number(a.at > 0) - Number(b.at > 0)).slice(0, AT_MOST).map(({ id, name }) => ({ id, name }));
  };
  return {
    countries: among(countries.map((c) => ({ id: c.code, name: c.name }))),
    towns: among(towns.filter((t) => t.visited)),
    summits: among(summits),
    spots: among(spots),
    activities: among(activities),
  };
}

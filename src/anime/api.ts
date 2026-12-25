import { graphql, type UserError } from '../api.ts';
import { formatLabel } from '../sync/anime.ts';

/** An anime of a season, as the anime service reads it at MyAnimeList. */
export type SeasonAnime = {
  malId: string; title: string; originalTitle: string; format: string;
  /** As exact as MyAnimeList has it: 2027-01-08, 2027-01 or 2027. */
  startsOn: string | null;
  episodes: number | null; score: number | null; members: number; source: string | null; synopsis: string | null;
  studios: string[]; genres: string[]; cover: string | null; url: string;
};

export type Season = {
  season: { year: number; name: 'WINTER' | 'SPRING' | 'SUMMER' | 'FALL' } | null;
  /** The most popular first. */
  toDecide: SeasonAnime[];
  /** What the owner passed on, the last one first. */
  passed: SeasonAnime[];
  userErrors: UserError[];
};

/** A deck made from a list of anime, such as those of a video. */
export type AnimeDeck = {
  id: string; name: string;
  /** Where the list is from. */
  source: string | null;
};

/** What the page sorts: a season or a deck. */
export type ToSort = {
  /** Null when it could not be read (`userErrors`). */
  name: string | null;
  /** Null for a season. */
  deck: AnimeDeck | null;
  toDecide: SeasonAnime[];
  passed: SeasonAnime[];
  userErrors: UserError[];
};

/** Which season, seen from today: the address's `?season=`. */
export type Which = 'next' | 'this';
export const which = (value: string | null): Which => value === 'this' ? 'this' : 'next';

const CARD = `fragment Card on SeasonAnime {
      malId title originalTitle format startsOn episodes score members source synopsis studios genres cover url
    }`;

export async function loadSeason(token: string, chosen: Which): Promise<ToSort> {
  const { season, ...rest } = (await graphql<{ animeSeason: Season }>(token,
    `query AnimeSeason($season: AnimeSeasonChoice!) {
      animeSeason(season: $season) {
        season { year name } toDecide { ...Card } passed { ...Card } userErrors { path code message }
      }
    }
    ${CARD}`, { season: chosen.toUpperCase() })).animeSeason;
  return { ...rest, name: season && seasonLabel(season), deck: null };
}

export async function loadDeck(token: string, id: string): Promise<ToSort> {
  const { animeDeck } = await graphql<{ animeDeck: Omit<ToSort, 'name'> }>(token,
    `query AnimeDeck($id: ID!) {
      animeDeck(id: $id) {
        deck { id name source } toDecide { ...Card } passed { ...Card } userErrors { path code message }
      }
    }
    ${CARD}`, { id });
  return { ...animeDeck, name: animeDeck.deck?.name ?? null };
}

/** The decks with something left to decide, the newest first. */
export async function loadDecks(token: string) {
  return (await graphql<{ animeDecks: AnimeDeck[] }>(token, 'query AnimeDecks { animeDecks { id name source } }')).animeDecks;
}

type Changed = { userErrors: UserError[] };

/** Not interested: the hub leaves it out of its season from now on; MyAnimeList hears nothing of it. */
export async function passAnime(token: string, malId: string) {
  return (await graphql<{ passAnime: Changed }>(token,
    'mutation PassAnime($malId: ID!) { passAnime(malId: $malId) { userErrors { path code message } } }', { malId })).passAnime;
}

export async function bringBackAnime(token: string, malId: string) {
  return (await graphql<{ bringBackAnime: Changed }>(token,
    'mutation BringBackAnime($malId: ID!) { bringBackAnime(malId: $malId) { userErrors { path code message } } }', { malId })).bringBackAnime;
}

/** The list is gone; what was decided with it stays decided. */
export async function deleteDeck(token: string, id: string) {
  return (await graphql<{ deleteAnimeDeck: Changed }>(token,
    'mutation DeleteAnimeDeck($id: ID!) { deleteAnimeDeck(id: $id) { userErrors { path code message } } }', { id })).deleteAnimeDeck;
}

const words = (name: string) => name.charAt(0).toUpperCase() + name.slice(1).toLowerCase().replaceAll('_', ' ');

export const seasonLabel = ({ year, name }: NonNullable<Season['season']>) => `${words(name)} ${year}`;

export function startsText(startsOn: string | null): string {
  if (startsOn === null) return 'Start not known yet';
  if (startsOn.length === 4) return `Some time in ${startsOn}`;
  const day = startsOn.length === 10;
  const date = new Date(`${startsOn}${day ? '' : '-01'}T00:00:00Z`);
  const text = date.toLocaleDateString('en-GB', { ...(day ? { weekday: 'short', day: 'numeric' } : {}), month: day ? 'short' : 'long', year: 'numeric', timeZone: 'UTC' });
  return day ? `Starts ${text}` : `Some time in ${text}`;
}

/** What it is, in a line: TV · 12 episodes · Studio Pier. */
export const kindText = ({ format, episodes, studios }: SeasonAnime) =>
  [formatLabel(format), episodes !== null && episodes > 1 && `${episodes} episodes`, studios.join(', ')].filter(Boolean).join(' · ');

export const sourceText = (source: string | null) => source === null ? null : words(source);

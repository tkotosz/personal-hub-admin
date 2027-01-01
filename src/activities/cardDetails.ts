import { graphql } from '../api.ts';
import type { Photo } from '../photos/api.ts';
import type { ActivityWeather } from '../weather/ActivityWeather.tsx';
import type { Overview } from './overview.ts';

/** What a card shows beyond the list, from the activities service. */
export type CardDetails = {
  /** Encoded lines (`polyline.ts`); empty when there is nothing to draw. */
  route: string[];
  weather: Pick<ActivityWeather, 'temperatureCelsius' | 'sky' | 'daylight'> | null;
  /** The first town it reached. */
  place: string | null;
  /** The summits and towns it was the first activity to reach, in order. */
  newSummits: string[];
  newTowns: string[];
};

/** The photos taken during it: where the small pictures of the first few are (null when there is none), and how many there are. */
export type CardPhotos = { count: number; first: Pick<Photo, 'thumbnailPath'>[] };

type Answer = {
  route: string[] | null;
  weather: CardDetails['weather'];
  summits: { isFirst: boolean; summit: { name: string } }[];
  towns: { isFirst: boolean; town: { name: string } }[];
};

/** How many cards are asked for in one request. */
export const TOGETHER = 10;
/** How many photos a card has room for. */
export const THUMBNAILS = 3;

/** In groups that are asked for together. */
export function inGroups<T>(all: T[]): T[][] {
  return Array.from({ length: Math.ceil(all.length / TOGETHER) }, (_, i) => all.slice(i * TOGETHER, (i + 1) * TOGETHER));
}

const DAYS_MS = 2 * 86_400_000;

/** Whether its details may still change: its route and weather are looked up some time after it came in. */
export const isRecent = ({ startedAt }: Pick<Overview, 'startedAt'>, now: number): boolean => now - Date.parse(startedAt) < DAYS_MS;

/** The details of a few activities, by id; one that is gone meanwhile is left out. */
export async function loadDetails(token: string, ids: string[]): Promise<Map<string, CardDetails>> {
  const fields = 'route weather { temperatureCelsius sky daylight } summits { isFirst summit { name } } towns { isFirst town { name } }';
  const data = await graphql<Record<string, Answer | null>>(
    token,
    `query ActivityCards(${ids.map((_, i) => `$id${i}: ID!`).join(', ')}) { ${ids.map((_, i) => `a${i}: activity(id: $id${i}) { ${fields} }`).join(' ')} }`,
    Object.fromEntries(ids.map((id, i) => [`id${i}`, id])),
  );
  return new Map(ids.flatMap((id, i) => (data[`a${i}`] ? [[id, detailsOf(data[`a${i}`]!)] as const] : [])));
}

function detailsOf({ route, weather, summits, towns }: Answer): CardDetails {
  return {
    route: route ?? [],
    weather,
    place: towns[0]?.town.name ?? null,
    // a summit can be on OpenStreetMap twice
    newSummits: [...new Set(summits.filter((s) => s.isFirst).map((s) => s.summit.name))],
    newTowns: towns.filter((t) => t.isFirst).map((t) => t.town.name),
  };
}

/** The photos taken during a few activities, by the activity's id. */
export async function loadPhotosOf(token: string, activities: Pick<Overview, 'id' | 'startedAt' | 'durationSeconds'>[]): Promise<Map<string, CardPhotos>> {
  const data = await graphql<Record<string, { totalCount: number; nodes: CardPhotos['first'] }>>(
    token,
    `query CardPhotos(${activities.map((_, i) => `$during${i}: PhotoFilterInput`).join(', ')}) { ${activities
      .map((_, i) => `p${i}: photos(first: ${THUMBNAILS}, filter: $during${i}) { totalCount nodes { thumbnailPath } }`)
      .join(' ')} }`,
    Object.fromEntries(
      activities.map((a, i) => [`during${i}`, { from: a.startedAt, to: new Date(Date.parse(a.startedAt) + a.durationSeconds * 1000).toISOString() }]),
    ),
  );
  return new Map(activities.map((a, i) => [a.id, { count: data[`p${i}`].totalCount, first: data[`p${i}`].nodes }]));
}

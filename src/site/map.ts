import { count, when } from '@tkotosz/adventure-kit/words';
import { SessionExpired, type UserError } from '../api.ts';

/** The owner's map on their site as one switch, though two services have a half of it each: pure, so unit-tested. */

export type MapPart = 'routes' | 'places';
export type SiteRoutes = { isShown: boolean; routeCount: number; renewedAt: string | null };
export type SitePlaces = { isShown: boolean; countryCount: number; townCount: number; summitCount: number; renewedAt: string | null };
/** A half that is not here is of a service that does not run; null: it could not be asked, so nobody knows. */
export type SiteMap = { routes?: SiteRoutes | null; places?: SitePlaces | null };

export const PARTS: MapPart[] = ['routes', 'places'];
export type MapState = 'on' | 'off' | 'partly' | 'unknown';

const halves = (map: SiteMap) => PARTS.flatMap((part) => (map[part] === undefined ? [] : [{ part, half: map[part] }]));

export function stateOf(map: SiteMap): MapState {
  const all = halves(map).map(({ half }) => half?.isShown ?? null);
  if (all.includes(null)) return 'unknown';
  if (all.every((isShown) => isShown)) return 'on';
  return all.some((isShown) => isShown) ? 'partly' : 'off';
}

/** The halves that are not known to be so already. */
export const toSwitch = (map: SiteMap, isShown: boolean): MapPart[] => halves(map).filter(({ half }) => half?.isShown !== isShown).map(({ part }) => part);

/** Switches each of them on its own; what went wrong, by half. */
export async function switchParts(parts: MapPart[], switchOne: (part: MapPart) => Promise<{ userErrors: UserError[] }>): Promise<Partial<Record<MapPart, string>>> {
  const problems: Partial<Record<MapPart, string>> = {};
  const results = await Promise.allSettled(parts.map(switchOne));
  results.forEach((result, i) => {
    if (result.status === 'rejected') {
      if (result.reason instanceof SessionExpired) throw result.reason;
      problems[parts[i]] = result.reason instanceof Error ? result.reason.message : String(result.reason);
    } else if (result.value.userErrors.length > 0) {
      problems[parts[i]] = result.value.userErrors.map((e) => e.message).join(' ');
    }
  });
  return problems;
}

/** `The places could not be put on your site: …` */
export const problemText = (part: MapPart, isShown: boolean, message: string): string => `The ${part} could not be ${isShown ? 'put on' : 'taken off'} your site: ${message}`;

/** `The routes are on your site, the places are not.` */
export const partlyText = (map: SiteMap): string => (map.routes?.isShown ? 'The routes are on your site, the places are not.' : 'The places are on your site, the routes are not.');

/** How much of each is on it, and since when, of the halves that are shown: the routes say when they last were others, the places when they were last made. */
export function numbersOf({ routes, places }: SiteMap, now?: Date): [string, string][] {
  return [
    ...(routes?.isShown ? ([['Routes', count(routes.routeCount)]] as [string, string][]) : []),
    ...(places?.isShown ? ([['Countries', count(places.countryCount)], ['Towns', count(places.townCount)], ['Summits', count(places.summitCount)]] as [string, string][]) : []),
    ...(routes?.isShown ? ([['Routes last changed', at(routes.renewedAt, now)]] as [string, string][]) : []),
    ...(places?.isShown ? ([['Places last made', at(places.renewedAt, now)]] as [string, string][]) : []),
  ];
}

/** Just turned on, a half may still be in the making. */
const at = (renewedAt: string | null, now?: Date): string => (renewedAt === null ? 'not yet, in some minutes' : when(renewedAt, now));

export const STATE_WORDS: Record<MapState, string> = { on: 'Shown', off: 'Not shown', partly: 'Partly shown', unknown: 'Not known now' };

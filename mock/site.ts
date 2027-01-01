import { activityOverview } from './activities.ts';
import { exploreQueries } from './explore.ts';
import { exploreSummits } from './summits.ts';

/**
 * What the owner has on their site: the trips, the trails and the pages of lakes, the map, and the activities kept off it, per session. Nothing is there at
 * first. The session `site-none` is a hub without a site, and in `site-waiting` the services trips asks do not answer: what is changed of a page follows. Errors are those of the services, with other words: the app has its own.
 */
type Context = { session: string };
type Source = { name: string; url: string };
type Page = { slug: string; withNotes: boolean; publishedAt: string; source: Source | null };
type Kept = {
  /** By the id of a trip, a trail or a lake; null once it was taken off. */
  pages: Map<string, Page | null>;
  /** Every address there ever was, and whose it is. */
  slugs: Map<string, string>;
  sources: Map<string, Source>;
  offActivities: Set<string>;
  routesSince: string | null;
  placesSince: string | null;
};
/** What the site needs to know of a trip, a trail or a lake. `hasPage`: only a lake may have none. `settle`: of these photos, those suggested are the chosen ones from now on. */
export type ForSite = { id: string; kind: 'trip' | 'trail' | 'lake'; hasPage?: boolean; hasSomething: boolean; settle: (seen: string[]) => void };

export const SITE_HOST = 'example.org';
const DAY = 86_400_000;
const NOW = () => new Date().toISOString();

const all = new Map<string, Kept>();
function siteOf(session: string): Kept {
  const own = all.get(session) ?? { pages: new Map(), slugs: new Map(), sources: new Map(), offActivities: new Set(), routesSince: null, placesSince: null };
  all.set(session, own);
  return own;
}

const pageOf = (page: Page | null | undefined) => (page ? { ...page, url: `https://${SITE_HOST}/adventures/${page.slug}` } : null);

function suggested(name: string, firstDay: string | null): string {
  const plain = name.normalize('NFD').replace(/[\p{Mn}'’]/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 70).replace(/^-|-$/g, '');
  const year = firstDay?.slice(0, 4) ?? '';
  return year === '' || plain.includes(year) ? plain : `${plain}-${year}`;
}

/** The fields of a trip, a trail or a lake about the site. */
export function siteFields(session: string, { id, name, firstDay }: { id: string; name: string; firstDay: string | null }) {
  const { pages, slugs } = siteOf(session);
  const last = pages.get(id)?.slug ?? [...slugs].findLast(([, of]) => of === id)?.[0];
  return { site: pageOf(pages.get(id)), siteSlug: last ?? suggested(name, firstDay) };
}
export const siteSource = (session: string, id: string): Source | null => siteOf(session).sources.get(id) ?? null;
export const takeOff = (session: string, id: string): void => void siteOf(session).pages.set(id, null);
export const isOnSite = (session: string, id: string): boolean => siteOf(session).pages.get(id) != null;

const refused = (code: string, path: string) => ({ site: null, isPending: false, userErrors: [{ path: ['input', path], code, message: `Made-up ${code}` }] });

type ShowInput = { input: { id: string; slug?: string; withNotes: boolean; source?: Source; photos?: string[] } };

/** Needs to be told how a trip, a trail or a lake is found. */
export const siteMutations = (find: (session: string, id: string) => (ForSite & { suggested: string }) | null) => ({
  showOnSite: (_: unknown, { input }: ShowInput, { session }: Context) => {
    const adventure = find(session, input.id);
    const { pages, slugs, sources } = siteOf(session);
    if (session === 'site-none') return refused('NO_SITE', 'id');
    if (adventure === null) return refused('NOT_FOUND', 'id');
    if (adventure.hasPage === false) return refused('NO_PAGE', 'id');
    const slug = input.slug ?? adventure.suggested;
    if (slug.length > 80 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return refused('INVALID_SLUG', 'slug');
    if ((slugs.get(slug) ?? input.id) !== input.id) return refused('SLUG_TAKEN', 'slug');
    const source = adventure.kind === 'trail' ? (input.source ?? sources.get(input.id) ?? null) : null;
    if (adventure.kind === 'trail' && source === null) return refused('SOURCE_NEEDED', 'source');
    if (source !== null && (source.name.trim() === '' || !/^https:\/\/[^/@]+(\/|$)/.test(source.url))) return refused('INVALID_SOURCE', 'source');
    if (!adventure.hasSomething) return refused('NOTHING_TO_SHOW', 'id');
    adventure.settle(input.photos ?? []);
    const isPending = session === 'site-waiting' && pages.get(input.id) != null;
    slugs.delete(slug);
    slugs.set(slug, input.id);
    if (source !== null) sources.set(input.id, source);
    const page = { slug, withNotes: adventure.kind === 'lake' || input.withNotes, publishedAt: pages.get(input.id)?.publishedAt ?? NOW(), source };
    pages.set(input.id, page);
    return { site: pageOf(page), isPending, userErrors: [] };
  },
  takeOffSite: (_: unknown, { id }: { id: string }, { session }: Context) => {
    if (find(session, id) === null) return refused('NOT_FOUND', 'id');
    takeOff(session, id);
    return { site: null, isPending: false, userErrors: [] };
  },
});

export const isKeptOff = (session: string, activityId: string): boolean => siteOf(session).offActivities.has(activityId);
const endOf = (a: { startedAt: string; durationSeconds: number }) => Date.parse(a.startedAt) + a.durationSeconds * 1000;

function siteRoutes(session: string) {
  const { routesSince } = siteOf(session);
  const there = activityOverview().filter((a) => a.route.length > 0 && !a.sport.startsWith('virtual_') && !isKeptOff(session, a.id) && endOf(a) < Date.now() - DAY);
  return { isShown: routesSince !== null, routeCount: routesSince === null ? 0 : there.length, renewedAt: routesSince };
}
function sitePlaces(session: string) {
  const { placesSince } = siteOf(session);
  const counted = (n: () => number) => (placesSince === null ? 0 : n());
  return {
    isShown: placesSince !== null, renewedAt: placesSince,
    countryCount: counted(() => exploreQueries.exploreCountries(null, { all: false }, { session }).length),
    townCount: counted(() => exploreQueries.exploreTowns(null, {}, { session }).filter((t) => t.visited).length),
    summitCount: counted(() => exploreSummits(null, {}, { session }).length),
  };
}

export const siteMapQueries = {
  siteRoutes: (_: unknown, _arguments: unknown, { session }: Context) => siteRoutes(session),
  sitePlaces: (_: unknown, _arguments: unknown, { session }: Context) => sitePlaces(session),
};
export const siteMapMutations = {
  showSiteRoutes: (_: unknown, { isShown }: { isShown: boolean }, { session }: Context) => {
    siteOf(session).routesSince = isShown ? NOW() : null;
    return { siteRoutes: siteRoutes(session), userErrors: [] };
  },
  showSitePlaces: (_: unknown, { isShown }: { isShown: boolean }, { session }: Context) => {
    siteOf(session).placesSince = isShown ? NOW() : null;
    return { sitePlaces: sitePlaces(session), userErrors: [] };
  },
  keepActivityOffSite: (_: unknown, { id, isOff: off }: { id: string; isOff: boolean }, { session }: Context) => {
    const { offActivities } = siteOf(session);
    if (off) offActivities.add(id);
    else offActivities.delete(id);
    return { activity: { id }, userErrors: [] };
  },
};

/** The fields of an activity about the site, in the list and opened. */
export const isOffSite = (activity: { id: string }, _: unknown, { session }: Context) => isKeptOff(session, activity.id);
export const endedAt = (activity: { startedAt: string; durationSeconds: number }) => new Date(endOf(activity)).toISOString();

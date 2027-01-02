import { graphql, type UserError } from '../api.ts';
import type { MapPart, SitePlaces, SiteRoutes } from './map.ts';
import { inWords, kitInWords } from './words.ts';

/** Who made a trail, and their website: its page on the site names them. */
export type TrailSource = { name: string; url: string };

/** Where a trip, a trail or the page of a lake is on the owner's site. `source`: only of a trail. `withNotes`: always true of a lake. */
export type SitePage = { url: string; slug: string; withNotes: boolean; source: TrailSource | null };

/** What a trip, a trail and a lake know of the site. */
export type OnSite = {
  /** Null while it is not there. */
  site: SitePage | null;
  /** The last part of its address: the one it has or had, else one made from its name. */
  siteSlug: string;
  /** Of a trail: who made it, as last named. */
  siteSource?: TrailSource | null;
};

/** How it is to be shown. `source` only of a trail. */
export type SiteChoice = { slug: string; withNotes: boolean; source?: TrailSource };

const PAGE = 'url slug withNotes source { name url }';
export const SITE = `site { ${PAGE} } siteSlug`;
const ERRORS = 'userErrors { path code message }';

type PageAnswer = { site: SitePage | null; userErrors: UserError[] };

/**
 * Puts a trip, a trail or the page of a lake on the site, or changes how it is there. `photos`: those its page shows now. Where the hub only suggested them, they
 * are chosen by that; the service can't know which the owner saw. Of a lake there are
 * none: its photos are only ever chosen. `isPending`: what was changed is there, the rest follows.
 */
export async function showOnSite(token: string, id: string, choice: SiteChoice, photos: string[]): Promise<PageAnswer & { isPending: boolean }> {
  const query = `mutation ShowOnSite($input: ShowOnSiteInput!) { showOnSite(input: $input) { site { ${PAGE} } isPending ${ERRORS} } }`;
  const { showOnSite: answer } = await graphql<{ showOnSite: PageAnswer & { isPending: boolean } }>(token, query, { input: { id, ...choice, photos } });
  return { ...answer, userErrors: answer.userErrors.map(inWords) };
}

export async function takeOffSite(token: string, id: string): Promise<PageAnswer> {
  const query = `mutation TakeOffSite($id: ID!) { takeOffSite(id: $id) { site { ${PAGE} } ${ERRORS} } }`;
  const { takeOffSite: answer } = await graphql<{ takeOffSite: PageAnswer }>(token, query, { id });
  return { ...answer, userErrors: answer.userErrors.map(inWords) };
}

export async function keepActivityOffSite(token: string, id: string, isOff: boolean): Promise<{ activity: { isOffSite: boolean } | null; userErrors: UserError[] }> {
  const query = `mutation KeepActivityOffSite($id: ID!, $isOff: Boolean!) { keepActivityOffSite(id: $id, isOff: $isOff) { activity { isOffSite } ${ERRORS} } }`;
  return (await graphql<{ keepActivityOffSite: { activity: { isOffSite: boolean } | null; userErrors: UserError[] } }>(token, query, { id, isOff })).keepActivityOffSite;
}

/** Where a kit is on the site. `isShown`: false while there is nothing in it that visitors may see. */
export type KitSite = { url: string; slug: string; isShown: boolean };
/** What a kit knows of the site: `site` is null while it is not there, `siteSlug` the last part of its address as of a trip. */
export type KitOnSite = { site: KitSite | null; siteSlug: string };

export const KIT_SITE = 'site { url slug isShown } siteSlug';

export type KitAnswer = { kit: KitOnSite | null; userErrors: UserError[] };

/** Puts a kit on the site, or gives it another address there. */
export async function showKitOnSite(token: string, kitId: string, slug: string): Promise<KitAnswer> {
  const query = `mutation ShowKitOnSite($input: ShowKitOnSiteInput!) { showKitOnSite(input: $input) { kit { ${KIT_SITE} } ${ERRORS} } }`;
  const { showKitOnSite: answer } = await graphql<{ showKitOnSite: KitAnswer }>(token, query, { input: { kitId, slug } });
  return { ...answer, userErrors: answer.userErrors.map(kitInWords) };
}

export async function takeKitOffSite(token: string, id: string): Promise<KitAnswer> {
  const query = `mutation TakeKitOffSite($id: ID!) { takeKitOffSite(id: $id) { kit { ${KIT_SITE} } ${ERRORS} } }`;
  const { takeKitOffSite: answer } = await graphql<{ takeKitOffSite: KitAnswer }>(token, query, { id });
  return { ...answer, userErrors: answer.userErrors.map(kitInWords) };
}

// ---- the map: half of it is of the service activities, half of explore. Each half is asked and switched on its own, so one
// service that fails does not hold up the other.

const ROUTES = 'siteRoutes { isShown routeCount renewedAt }';
const PLACES = 'sitePlaces { isShown countryCount townCount summitCount renewedAt }';

export const loadSiteRoutes = async (token: string): Promise<SiteRoutes> => (await graphql<{ siteRoutes: SiteRoutes }>(token, `query SiteRoutes { ${ROUTES} }`)).siteRoutes;
export const loadSitePlaces = async (token: string): Promise<SitePlaces> => (await graphql<{ sitePlaces: SitePlaces }>(token, `query SitePlaces { ${PLACES} }`)).sitePlaces;

type RoutesAnswer = { siteRoutes: SiteRoutes; userErrors: UserError[] };
type PlacesAnswer = { sitePlaces: SitePlaces; userErrors: UserError[] };

export async function showSiteRoutes(token: string, isShown: boolean): Promise<RoutesAnswer> {
  const query = `mutation ShowSiteRoutes($isShown: Boolean!) { showSiteRoutes(isShown: $isShown) { ${ROUTES} ${ERRORS} } }`;
  return (await graphql<{ showSiteRoutes: RoutesAnswer }>(token, query, { isShown })).showSiteRoutes;
}

export async function showSitePlaces(token: string, isShown: boolean): Promise<PlacesAnswer> {
  const query = `mutation ShowSitePlaces($isShown: Boolean!) { showSitePlaces(isShown: $isShown) { ${PLACES} ${ERRORS} } }`;
  return (await graphql<{ showSitePlaces: PlacesAnswer }>(token, query, { isShown })).showSitePlaces;
}

/** The root field that tells whether the service of a half runs. */
export const FIELD: Record<MapPart, string> = { routes: 'siteRoutes', places: 'sitePlaces' };

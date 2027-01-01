import { graphql, type UserError } from '../api.ts';
import type { SpotKind } from './kinds.ts';

/** A video, a post or a page about a spot. */
export type SpotReference = { id: string; url: string; title: string | null; site: string; addedAt: string };

/** The line of a spot that is a way to go. Not exact: only straight from one place it goes through to the next. */
export type SpotRoute = {
  isExact: boolean;
  meters: number;
  /** Encoded; more than one where it has gaps. */
  lines: string[];
};

/** A place the owner wants to visit, or wanted to and was at (`been`). */
export type Spot = {
  id: string;
  name: string;
  kind: SpotKind;
  latitude: number;
  longitude: number;
  countryCode: string | null;
  countryName: string | null;
  note: string | null;
  been: boolean;
  /** One the owner really dreams of: it stands under Someday. */
  isStarred: boolean;
  references: SpotReference[];
  /** The spot is at its start. */
  route: SpotRoute | null;
  savedAt: string;
};

/** What is left out stays as it is. */
export type SpotChanges = { name?: string; kind?: SpotKind; note?: string; been?: boolean; isStarred?: boolean; removeReferences?: string[] };

/** A spot near another one: how far, and how far along the route of the one asked about and of this one; null without a route. */
export type Near = { id: string; meters: number; alongMeters: number | null; alongSpotMeters: number | null };

type Payload = { userErrors: UserError[] };
const ERRORS = 'userErrors { path code message }';

/** Every spot, the one saved last first: the page filters them itself. */
export async function loadSpots(token: string): Promise<Spot[]> {
  const query = 'query Spots { spots { id name kind latitude longitude countryCode countryName note been isStarred savedAt references { id url title site addedAt } route { isExact meters lines } } }';
  return (await graphql<{ spots: Spot[] }>(token, query)).spots;
}

/** The spots near one, the nearest first. */
export async function loadNear(token: string, id: string, withinMeters: number): Promise<Near[]> {
  const query = 'query SpotsNear($id: ID!, $within: Float!) { spotsNear(id: $id, withinMeters: $within) { meters alongMeters alongSpotMeters spot { id } } }';
  const { spotsNear } = await graphql<{ spotsNear: (Omit<Near, 'id'> & { spot: { id: string } })[] }>(token, query, { id, within: withinMeters });
  return spotsNear.map(({ spot, ...near }) => ({ id: spot.id, ...near }));
}

export async function changeSpot(token: string, id: string, changes: SpotChanges): Promise<Payload> {
  const query = `mutation ChangeSpot($input: ChangeSpotInput!) { changeSpot(input: $input) { ${ERRORS} } }`;
  return (await graphql<{ changeSpot: Payload }>(token, query, { input: { id, ...changes } })).changeSpot;
}

/** Gives the spot this line in place of the one it had, and moves it to its start. */
export async function setSpotRoute(token: string, id: string, lines: string[]): Promise<Payload> {
  const query = `mutation SetSpotRoute($input: SetSpotRouteInput!) { setSpotRoute(input: $input) { ${ERRORS} } }`;
  return (await graphql<{ setSpotRoute: Payload }>(token, query, { input: { id, lines } })).setSpotRoute;
}

export async function removeSpotRoute(token: string, id: string): Promise<Payload> {
  return (await graphql<{ removeSpotRoute: Payload }>(token, `mutation RemoveSpotRoute($id: ID!) { removeSpotRoute(id: $id) { ${ERRORS} } }`, { id })).removeSpotRoute;
}

export async function removeSpot(token: string, id: string): Promise<Payload> {
  return (await graphql<{ removeSpot: Payload }>(token, `mutation RemoveSpot($id: ID!) { removeSpot(id: $id) { ${ERRORS} } }`, { id })).removeSpot;
}

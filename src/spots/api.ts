import { graphql, type UserError } from '../api.ts';
import type { SpotKind } from './kinds.ts';

/** A video, a post or a page about a spot. */
export type SpotReference = { id: string; url: string; title: string | null; site: string; addedAt: string };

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
  references: SpotReference[];
  savedAt: string;
};

/** What is left out stays as it is. */
export type SpotChanges = { name?: string; kind?: SpotKind; note?: string; been?: boolean; removeReferences?: string[] };

type Payload = { userErrors: UserError[] };
const ERRORS = 'userErrors { path code message }';

/** Every spot, the one saved last first: the page filters them itself. */
export async function loadSpots(token: string): Promise<Spot[]> {
  const query = 'query Spots { spots { id name kind latitude longitude countryCode countryName note been savedAt references { id url title site addedAt } } }';
  return (await graphql<{ spots: Spot[] }>(token, query)).spots;
}

export async function changeSpot(token: string, id: string, changes: SpotChanges): Promise<Payload> {
  const query = `mutation ChangeSpot($input: ChangeSpotInput!) { changeSpot(input: $input) { ${ERRORS} } }`;
  return (await graphql<{ changeSpot: Payload }>(token, query, { input: { id, ...changes } })).changeSpot;
}

export async function removeSpot(token: string, id: string): Promise<Payload> {
  return (await graphql<{ removeSpot: Payload }>(token, `mutation RemoveSpot($id: ID!) { removeSpot(id: $id) { ${ERRORS} } }`, { id })).removeSpot;
}

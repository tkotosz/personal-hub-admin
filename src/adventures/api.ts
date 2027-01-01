import type { TrailKind } from '@tkotosz/adventure-kit/words';
import { graphql } from '../api.ts';
import type { AdventureState } from '../trails/api.ts';
import { PICTURES, type Pictures } from '../trips/api.ts';

/** A trip or a trail in the list. */
export type Adventure = {
  id: string;
  name: string;
  /** Null for a trip. */
  trail: { kind: TrailKind; distanceMeters: number; doneMeters: number; stageCount: number; doneStageCount: number } | null;
  /** Null for a trail nothing was done of yet. */
  from: string | null;
  to: string | null;
  state: AdventureState;
  cover: Pictures | null;
  isShared: boolean;
  isOnSite: boolean;
  /** A trip with a plan. */
  isPlanned: boolean;
};

/** The latest first. */
export async function loadAdventures(token: string): Promise<Adventure[]> {
  const query = `query Adventures { adventures { id name from to state isShared isOnSite isPlanned cover { ${PICTURES} } trail { kind distanceMeters doneMeters stageCount doneStageCount } } }`;
  return (await graphql<{ adventures: Adventure[] }>(token, query)).adventures;
}

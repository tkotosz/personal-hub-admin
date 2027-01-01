import { useCallback, useRef } from 'react';
import { graphql, type UserError } from '../api.ts';
import { useSaver } from '../ui/useSaver.ts';

/**
 * The photos of a day or an outing the owner passed over, by id: kept in the hub's preferences, so the deck goes on where it was on any
 * device. A document holds 64 KB, the ids of 1,600 photos.
 */
const MOST_KEPT = 1600;
const keyOf = (of: string) => `photo-deck.${of}`;

async function loadPassed(token: string, of: string): Promise<ReadonlySet<string>> {
  const { preferences } = await graphql<{ preferences: { document: unknown } | null }>(token, 'query PassedPhotos($key: String!) { preferences(key: $key) { document } }', { key: keyOf(of) });
  const ids = (preferences?.document as { passed?: unknown } | undefined)?.passed;
  return new Set(Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : []);
}

async function savePassed(token: string, of: string, passed: ReadonlySet<string>): Promise<UserError[]> {
  const { savePreferences } = await graphql<{ savePreferences: { userErrors: UserError[] } }>(
    token,
    'mutation SavePassedPhotos($key: String!, $document: JSON!) { savePreferences(key: $key, document: $document) { userErrors { path code message } } }',
    { key: keyOf(of), document: { passed: [...passed].slice(-MOST_KEPT) } },
  );
  return savePreferences.userErrors;
}

/** For the page, which is there longer than its picker: what is said of one day is still saved when the next one is looked at. */
export function usePassed(token: string, onSessionExpired: () => void) {
  const { keep, unsaved, failed } = useSaver<ReadonlySet<string>>(onSessionExpired, (of, passed) => savePassed(token, of, passed));
  const current = useRef(token);
  current.current = token;
  const load = useCallback(async (of: string) => unsaved(of) ?? loadPassed(current.current, of), [unsaved]);
  return { load, keep, failed };
}
export type Passed = ReturnType<typeof usePassed>;

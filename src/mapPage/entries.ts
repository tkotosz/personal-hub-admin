import type { View } from '@tkotosz/adventure-kit/map';
import type { Size } from './useSheet.ts';

/** How a page was left: how far its list was scrolled, how high it was, and where the map was for its focus. */
export type Left = { scroll: number; size: Size; at: { focus: string; view: View } | null };

/** By the browser's history: the same address opened anew starts anew. As long as the app is open, so also on coming back from an activity. */
const entries = new Map<string, Left>();

/** The number of this place in the browser's history, and how it was left: undefined the first time. */
export function arrive(): { id: string; left: Left | undefined } {
  const known: unknown = history.state?.mapEntry;
  if (typeof known === 'string') return { id: known, left: entries.get(known) };
  const id = crypto.randomUUID();
  history.replaceState({ ...history.state, mapEntry: id }, '');
  return { id, left: undefined };
}

export const leave = (id: string, how: Left): void => void entries.set(id, how);

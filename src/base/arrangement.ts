import { graphql, type UserError } from '../api.ts';
import type { RoomDefinition } from './room.ts';
import { ROOMS } from './rooms.ts';

/**
 * Which rooms are in the tower and in what order: one arrangement for all devices, kept in the hub by the `preferences` app,
 * with a copy on this device so that the tower is drawn at once.
 */
const KEY = 'base.rooms';
const COPY = 'base.rooms';

export const toDocument = (rooms: RoomDefinition[]) => ({ rooms: rooms.map((room) => room.key) });

/** A saved arrangement; rooms the app does not know, or named twice, are left out. Null when it is none at all. */
export function fromDocument(document: unknown, catalog = ROOMS): RoomDefinition[] | null {
  const keys = typeof document === 'object' && document !== null ? (document as { rooms?: unknown }).rooms : undefined;
  if (!Array.isArray(keys)) return null;
  return [...new Set<unknown>(keys)].flatMap((key) => catalog.find((room) => room.key === key) ?? []);
}
export const sameRooms = (a: RoomDefinition[], b: RoomDefinition[]) => a.length === b.length && a.every((room, i) => room === b[i]);

/** The arrangement this device last saw; null when it has none. */
export function cachedRooms(): RoomDefinition[] | null {
  try {
    return fromDocument(JSON.parse(localStorage.getItem(COPY) ?? 'null'));
  } catch {
    return null;
  }
}
function keepOnDevice(rooms: RoomDefinition[] | null): void {
  try {
    if (rooms === null) localStorage.removeItem(COPY);
    else localStorage.setItem(COPY, JSON.stringify(toDocument(rooms)));
  } catch {
    // a full storage only costs the instant draw next time
  }
}

/** The arrangement saved in the hub; null before the first save. */
export async function loadRooms(token: string): Promise<RoomDefinition[] | null> {
  const { preferences } = await graphql<{ preferences: { document: unknown } | null }>(
    token,
    'query BaseRooms($key: String!) { preferences(key: $key) { document } }',
    { key: KEY },
  );
  const rooms = preferences === null ? null : fromDocument(preferences.document);
  keepOnDevice(rooms);
  return rooms;
}

export async function saveRooms(token: string, rooms: RoomDefinition[]): Promise<UserError[]> {
  const { savePreferences } = await graphql<{ savePreferences: { userErrors: UserError[] } }>(
    token,
    'mutation SaveBaseRooms($key: String!, $document: JSON!) { savePreferences(key: $key, document: $document) { userErrors { path code message } } }',
    { key: KEY, document: toDocument(rooms) },
  );
  if (savePreferences.userErrors.length === 0) keepOnDevice(rooms);
  return savePreferences.userErrors;
}

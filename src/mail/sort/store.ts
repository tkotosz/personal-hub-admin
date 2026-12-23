import { graphql, type UserError } from '../../api.ts';
import { restoreSettings } from './settings.ts';
import type { Settings } from './types.ts';

/** Where the piles, the swipes and the pictures setting are kept: the hub's preferences, so every device shares them. */
export const settingsKey = 'mail.sorting';

export const settingsQuery = `query MailSortingSettings { preferences(key: "${settingsKey}") { document } }`;

export async function loadSettings(token: string): Promise<Settings> {
  const { preferences } = await graphql<{ preferences: { document: unknown } | null }>(token, settingsQuery);
  return restoreSettings(preferences?.document ?? null);
}

export async function saveSettings(token: string, settings: Settings): Promise<void> {
  const { savePreferences } = await graphql<{ savePreferences: { userErrors: UserError[] } }>(
    token,
    'mutation SaveMailSortingSettings($key: String!, $document: JSON!) { savePreferences(key: $key, document: $document) { preferences { updatedAt } userErrors { path code message } } }',
    { key: settingsKey, document: settings },
  );
  if (savePreferences.userErrors.length > 0) throw new Error(savePreferences.userErrors.map((e) => e.message).join(' '));
}

export interface Saver<T> {
  /** Saves the value once no newer one came for a moment: settings change with every letter typed. */
  later(value: T, onFailure: (error: unknown) => void): void;
  /** Saves what still waits, now. */
  flush(): void;
}

/** Saves the newest value only, one save after the other, so an older one never lands last. */
export function saver<T>(save: (value: T) => Promise<void>, wait = 600): Saver<T> {
  let waiting: { value: T; onFailure: (error: unknown) => void } | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let last: Promise<void> = Promise.resolve();
  const flush = () => {
    clearTimeout(timer);
    if (waiting === null) return;
    const { value, onFailure } = waiting;
    waiting = null;
    last = last.then(() => save(value)).catch(onFailure);
  };
  return {
    later(value, onFailure) {
      waiting = { value, onFailure };
      clearTimeout(timer);
      timer = setTimeout(flush, wait);
    },
    flush,
  };
}

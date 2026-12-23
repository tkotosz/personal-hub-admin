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

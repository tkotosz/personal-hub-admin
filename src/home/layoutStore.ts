import { graphql, type UserError } from '../api.ts';
import type { Available } from '../available.ts';
import { fromDocument, preferencesKey, toDocument, type DeviceKind, type Layout, type WidgetInfo } from './layout.ts';

/**
 * Where Home's layouts are kept: in the hub, by the `preferences` app (`dashboard.phone`,
 * `dashboard.wide`), and a copy on this device so Home draws at once on the next open. Without the
 * app (not running, or not built yet) Home uses the default layout and Edit cannot save.
 */
const cacheKey = (kind: DeviceKind) => `home.layout.${kind}`;

export const canSave = (available: Available): boolean => available.queries.has('preferences') && available.mutations.has('savePreferences');

/** The layout this device last saw; null when it has none. */
export function cachedLayout(kind: DeviceKind, known: (id: string) => WidgetInfo | undefined): Layout | null {
  try {
    return fromDocument(JSON.parse(localStorage.getItem(cacheKey(kind)) ?? 'null'), known);
  } catch {
    return null;
  }
}

function keepOnDevice(kind: DeviceKind, layout: Layout | null): void {
  if (layout === null) localStorage.removeItem(cacheKey(kind));
  else localStorage.setItem(cacheKey(kind), JSON.stringify(toDocument(layout)));
}

/** The layout saved in the hub; null before the first save. */
export async function loadLayout(token: string, kind: DeviceKind, known: (id: string) => WidgetInfo | undefined): Promise<Layout | null> {
  const data = await graphql<{ preferences: { document: unknown } | null }>(
    token,
    'query HomeLayout($key: String!) { preferences(key: $key) { document } }',
    { key: preferencesKey(kind) },
  );
  const layout = data.preferences === null ? null : fromDocument(data.preferences.document, known);
  keepOnDevice(kind, layout);
  return layout;
}

export async function saveLayout(token: string, kind: DeviceKind, layout: Layout): Promise<UserError[]> {
  const data = await graphql<{ savePreferences: { userErrors: UserError[] } }>(
    token,
    'mutation SaveHomeLayout($key: String!, $document: JSON!) { savePreferences(key: $key, document: $document) { preferences { updatedAt } userErrors { path code message } } }',
    { key: preferencesKey(kind), document: toDocument(layout) },
  );
  if (data.savePreferences.userErrors.length === 0) keepOnDevice(kind, layout);
  return data.savePreferences.userErrors;
}

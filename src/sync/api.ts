import { graphql, type UserError } from '../api.ts';

/** Which field of a feed's items is their page: their link, or their guid (a torrent site's, whose link is the .torrent file). */
export type ItemLink = 'LINK' | 'GUID';

/** Which section of the morning edition a feed's articles are for. */
export type Topic = 'HUNGARY' | 'WORLD' | 'TECH' | 'INTERESTS' | 'NONE';

/** A problem of a source's last fetch that failed: when, what, and what to do about it. */
export type SyncProblem = { at: string; message: string; whatToDo: string };

/** A source the sync service follows (a feed), its settings and how its fetching goes. */
export type SyncSource = {
  id: string;
  name: string;
  kind: 'YOUTUBE' | 'FEED' | 'IMDB' | 'GOODREADS' | 'MYANIMELIST' | 'STEAM' | 'NCORE' | 'IMDBDISCOVERY' | 'TMDB' | 'TAKEOUT' | 'HUCINEMA' | 'ANIME' | 'MOVIES' | 'MANGA';
  youtubeStatus?: { identity: string | null; name: string | null; count: number; refreshedAt: string | null; incomplete: number; interval: number } | null;
  discoveryStats?: { movies: number; changes: number; seconds: number; scans: number } | null;
  enabled: boolean;
  fetchEverySeconds: number;
  keep: number;
  feedUrl: string | null;
  itemLink: ItemLink;
  topic: Topic;
  announcing: boolean;
  createdAt: string;
  itemCount: number;
  newestItemAt: string | null;
  /** The connection it needs on the Connections screen (imdb); null when none. */
  connection: string | null;
  /** Its fetches give exports (files) rather than items. */
  givesExports: boolean;
  /** A fetch asked for, made by the schedule within a minute. */
  fetchAsked: boolean;
  status: { lastFetchAt: string | null; lastSuccessAt: string | null; failingSince: string | null; lastProblem: SyncProblem | null };
};

/** An item kept from a source, with the source's own fields (a feed's author, category, summary). */
export type SyncItem = {
  id: string;
  source: string;
  title: string;
  url: string | null;
  publishedAt: string | null;
  firstSeenAt: string;
  fields: { name: string; values: string[] }[];
};

/** An export kept from an export source (a CSV in the hub's files; a rule usually moves it on). */
export type SyncExport = { id: string; source: string; export: string; fileId: string; path: string; rows: number; receivedAt: string };

/** The settings a source can change; left out, a setting stays. */
export type SourceChanges = { enabled?: boolean; fetchEverySeconds?: number; keep?: number; feedUrl?: string; itemLink?: ItemLink; topic?: Topic };

export type NewFeed = { name: string; url: string; itemLink: ItemLink; topic: Topic; fetchEverySeconds: number; keep: number };

const SOURCE =
  'id name kind enabled fetchEverySeconds keep feedUrl itemLink topic announcing createdAt itemCount newestItemAt connection givesExports fetchAsked youtubeStatus { identity name count refreshedAt incomplete interval } discoveryStats { movies changes seconds scans } ' +
  'status { lastFetchAt lastSuccessAt failingSince lastProblem { at message whatToDo } }';
const ITEM = 'id source title url publishedAt firstSeenAt fields { name values }';
const EXPORT = 'id source export fileId path rows receivedAt';
const ERRORS = 'userErrors { path code message }';

type SourcePayload = { source: SyncSource | null; userErrors: UserError[] };

export async function loadSources(token: string): Promise<SyncSource[]> {
  return (await graphql<{ syncSources: { nodes: SyncSource[] } }>(token, `query SyncSources { syncSources(first: 100) { nodes { ${SOURCE} } } }`)).syncSources.nodes;
}

/** A source by its id; null when it is not followed (any more). */
export async function loadSource(token: string, id: string): Promise<SyncSource | null> {
  return (await graphql<{ syncSource: SyncSource | null }>(token, `query SyncSource($id: ID!) { syncSource(id: $id) { ${SOURCE} } }`, { id })).syncSource;
}

export async function loadItem(token: string, id: string): Promise<SyncItem | null> {
  const query = `query SyncItem($id: ID!) { syncItem(id: $id) { ${ITEM} } }`;
  return (await graphql<{ syncItem: SyncItem | null }>(token, query, { id })).syncItem;
}

/** A source's latest items, newest first. */
export async function loadItems(token: string, source: string): Promise<SyncItem[]> {
  return (
    await graphql<{ syncItems: { nodes: SyncItem[] } }>(
      token,
      `query SyncItems($source: String!) { syncItems(source: $source, first: 30) { nodes { ${ITEM} } } }`,
      { source },
    )
  ).syncItems.nodes;
}

/** A source's latest exports, newest first. */
export async function loadExports(token: string, source: string): Promise<SyncExport[]> {
  return (
    await graphql<{ syncExports: { nodes: SyncExport[] } }>(
      token,
      `query SyncExports($source: String!) { syncExports(source: $source, first: 30) { nodes { ${EXPORT} } } }`,
      { source },
    )
  ).syncExports.nodes;
}

export async function addFeed(token: string, input: NewFeed): Promise<SourcePayload> {
  return (
    await graphql<{ addSyncFeed: SourcePayload }>(token, `mutation AddSyncFeed($input: AddSyncFeedInput!) { addSyncFeed(input: $input) { source { ${SOURCE} } ${ERRORS} } }`, { input })
  ).addSyncFeed;
}

export async function updateSource(token: string, id: string, changes: SourceChanges): Promise<SourcePayload> {
  return (
    await graphql<{ updateSyncSource: SourcePayload }>(
      token,
      `mutation UpdateSyncSource($input: UpdateSyncSourceInput!) { updateSyncSource(input: $input) { source { ${SOURCE} } ${ERRORS} } }`,
      { input: { id, ...changes } },
    )
  ).updateSyncSource;
}

/** Stops following a feed; every item kept from it goes with it. */
export async function deleteFeed(token: string, id: string): Promise<SourcePayload> {
  return (await graphql<{ deleteSyncFeed: SourcePayload }>(token, `mutation DeleteSyncFeed($id: ID!) { deleteSyncFeed(id: $id) { source { id name } ${ERRORS} } }`, { id }))
    .deleteSyncFeed;
}

export type Fetched = {
  source: SyncSource | null;
  newItems: { id: string }[];
  newExports: { id: string }[];
  announced: boolean;
  /** An export source's fetch was asked for, made within a minute, not while the request waited. */
  queued: boolean;
  problem: SyncProblem | null;
  userErrors: UserError[];
};

/** Fetches a source now, on or off. */
export async function fetchSource(token: string, id: string): Promise<Fetched> {
  return (
    await graphql<{ fetchSyncSource: Fetched }>(
      token,
      `mutation FetchSyncSource($id: ID!) { fetchSyncSource(id: $id) { source { ${SOURCE} } newItems { id } newExports { id } announced queued problem { at message whatToDo } ${ERRORS} } }`,
      { id },
    )
  ).fetchSyncSource;
}

/** How a source stands, in a word and a tone: off, failing, waiting for its first fetch, or fine. */
export function sourceState(source: SyncSource): { tone: 'ok' | 'warn' | 'bad' | 'plain'; text: string } {
  if (!source.enabled) return { tone: 'plain', text: 'off' };
  if (source.status.failingSince !== null) return { tone: 'bad', text: 'failing' };
  if (source.fetchAsked) return { tone: 'warn', text: 'fetch asked' };
  if (source.status.lastFetchAt === null) return { tone: 'warn', text: 'not fetched yet' };
  return { tone: 'ok', text: 'following' };
}

/** Seconds as the page shows an interval: "30 min", "2 h", "1 d 6 h". */
export function every(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours < 24) return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
  const days = Math.floor(hours / 24);
  return hours % 24 === 0 ? `${days} d` : `${days} d ${hours % 24} h`;
}

/** The site's host of a URL, for a row ("telex.hu"); the URL itself when it is none. */
export function host(url: string | null): string {
  if (url === null) return '';
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** A field's values joined, or null when the item has none of it. */
export function field(item: Pick<SyncItem, 'fields'>, name: string): string | null {
  const values = item.fields.find((f) => f.name === name)?.values ?? [];
  return values.length === 0 ? null : values.join(', ');
}

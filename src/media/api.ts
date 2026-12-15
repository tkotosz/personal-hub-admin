import { graphql, type UserError } from '../api.ts';

export type MediaKind = 'MOVIE' | 'SERIES' | 'ANIME' | 'MANGA' | 'BOOK' | 'GAME';
export type MediaStatus = 'FINISHED' | 'IN_PROGRESS' | 'PAUSED' | 'DROPPED' | 'WANT_TO';
export type MediaOrder = 'ADDED' | 'TITLE' | 'RATING' | 'FINISHED';
export type ImportSource = 'myanimelist' | 'goodreads' | 'imdb' | 'steam';

/** Something the owner watched, read or played (or wants to), from the media service. */
export type MediaEntry = {
  id: string;
  kind: MediaKind;
  title: string;
  titles: { hungarian: string | null; english: string | null; original: string | null };
  format: string | null;
  year: number | null;
  creators: string[];
  links: { site: string; url: string }[];
  status: MediaStatus;
  rating: { score: number; scale: number; outOfTen: number } | null;
  note: string | null;
  progress: string | null;
  startedOn: string | null;
  finishedOn: string | null;
  ratedOn: string | null;
  times: number;
  sourceIds: string[];
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
};

export type MediaPage = {
  nodes: MediaEntry[];
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
  totalCount: number;
};

export type MediaFilter = {
  kind: MediaKind | null;
  status: MediaStatus | null;
  minOutOfTen: number | null;
  text: string;
  order: MediaOrder;
  deleted: boolean;
};

/** The fields of the add and edit form, as the inputs hold them (text; empty = none). */
export type EntryForm = {
  kind: MediaKind;
  hungarianTitle: string;
  englishTitle: string;
  originalTitle: string;
  format: string;
  year: string;
  /** one per line */
  creators: string;
  /** one per line: "site url" */
  links: string;
  status: MediaStatus;
  /** out of 10; a 5-star rating from Goodreads shows as its score out of 10 only when changed */
  rating: string;
  note: string;
  progress: string;
  startedOn: string;
  finishedOn: string;
  times: string;
};

export type MediaImport = { read: number; added: number; alreadyThere: number; skipped: number; problems: string[] };

type Payload<K extends string, T> = { [key in K]: T | null } & { userErrors: UserError[] };

export const KINDS: { kind: MediaKind; label: string }[] = [
  { kind: 'MOVIE', label: 'Movies' },
  { kind: 'SERIES', label: 'Series' },
  { kind: 'ANIME', label: 'Anime' },
  { kind: 'MANGA', label: 'Manga' },
  { kind: 'BOOK', label: 'Books' },
  { kind: 'GAME', label: 'Games' },
];

export const KIND_LABEL: Record<MediaKind, string> = {
  MOVIE: 'movie',
  SERIES: 'series',
  ANIME: 'anime',
  MANGA: 'manga',
  BOOK: 'book',
  GAME: 'game',
};

export const STATUS_LABEL: Record<MediaStatus, string> = {
  FINISHED: 'Finished',
  IN_PROGRESS: 'In progress',
  PAUSED: 'Paused',
  DROPPED: 'Dropped',
  WANT_TO: 'Want to',
};

export const ORDER_LABEL: Record<MediaOrder, string> = {
  ADDED: 'Added to the hub',
  TITLE: 'Title',
  RATING: 'Rating',
  FINISHED: 'Latest finished',
};

export const IMPORT_LABEL: Record<ImportSource, string> = {
  myanimelist: 'MyAnimeList (anime or manga list, .xml.gz)',
  goodreads: 'Goodreads (library export, .csv)',
  imdb: 'IMDb (ratings export, .csv)',
  steam: 'Steam (Games page saved as one file, .mhtml)',
};

const IMPORT_MUTATION: Record<ImportSource, string> = {
  myanimelist: 'importMyAnimeListExport',
  goodreads: 'importGoodreadsExport',
  imdb: 'importImdbRatings',
  steam: 'importSteamGamesPage',
};

const FIELDS =
  'id kind title titles { hungarian english original } format year creators links { site url } status ' +
  'rating { score scale outOfTen } note progress startedOn finishedOn ratedOn times sourceIds createdAt updatedAt deletedAt';
const ENTRY_PAYLOAD = `entry { ${FIELDS} } userErrors { path code message }`;

/** The list opens latest finished first: the dates from the sources, not when an entry came into the hub (imports). */
export const NO_FILTER: MediaFilter = { kind: null, status: null, minOutOfTen: null, text: '', order: 'FINISHED', deleted: false };

export async function listEntries(token: string, filter: MediaFilter, after: string | null): Promise<MediaPage> {
  const data = await graphql<{ mediaEntries: MediaPage }>(
    token,
    `query MediaEntries($after: String, $order: MediaEntryOrder, $text: String, $kinds: [MediaKind!], $statuses: [MediaStatus!],
      $minOutOfTen: Float, $deleted: Boolean) {
      mediaEntries(first: 50, after: $after, order: $order, text: $text, kinds: $kinds, statuses: $statuses,
        minOutOfTen: $minOutOfTen, deleted: $deleted) {
        nodes { ${FIELDS} } pageInfo { hasNextPage endCursor } totalCount
      }
    }`,
    {
      after,
      order: filter.order,
      text: filter.text.trim() === '' ? null : filter.text.trim(),
      kinds: filter.kind === null ? null : [filter.kind],
      statuses: filter.status === null ? null : [filter.status],
      minOutOfTen: filter.minOutOfTen,
      deleted: filter.deleted,
    },
  );
  return data.mediaEntries;
}

export async function getEntry(token: string, id: string): Promise<MediaEntry | null> {
  const data = await graphql<{ mediaEntry: MediaEntry | null }>(token, `query MediaEntry($id: ID!) { mediaEntry(id: $id) { ${FIELDS} } }`, { id });
  return data.mediaEntry;
}

export async function createEntry(token: string, input: Record<string, unknown>): Promise<Payload<'entry', MediaEntry>> {
  const data = await graphql<{ createMediaEntry: Payload<'entry', MediaEntry> }>(
    token,
    `mutation CreateMediaEntry($input: CreateMediaEntryInput!) { createMediaEntry(input: $input) { ${ENTRY_PAYLOAD} } }`,
    { input },
  );
  return data.createMediaEntry;
}

/** Changes the fields given; a field given as null is cleared. */
export async function updateEntry(token: string, input: Record<string, unknown> & { id: string }): Promise<Payload<'entry', MediaEntry>> {
  const data = await graphql<{ updateMediaEntry: Payload<'entry', MediaEntry> }>(
    token,
    `mutation UpdateMediaEntry($input: UpdateMediaEntryInput!) { updateMediaEntry(input: $input) { ${ENTRY_PAYLOAD} } }`,
    { input },
  );
  return data.updateMediaEntry;
}

export async function deleteEntry(token: string, id: string): Promise<Payload<'entry', MediaEntry>> {
  const data = await graphql<{ deleteMediaEntry: Payload<'entry', MediaEntry> }>(
    token,
    `mutation DeleteMediaEntry($id: ID!) { deleteMediaEntry(id: $id) { ${ENTRY_PAYLOAD} } }`,
    { id },
  );
  return data.deleteMediaEntry;
}

export async function restoreEntry(token: string, id: string): Promise<Payload<'entry', MediaEntry>> {
  const data = await graphql<{ restoreMediaEntry: Payload<'entry', MediaEntry> }>(
    token,
    `mutation RestoreMediaEntry($id: ID!) { restoreMediaEntry(id: $id) { ${ENTRY_PAYLOAD} } }`,
    { id },
  );
  return data.restoreMediaEntry;
}

export async function importExport(token: string, source: ImportSource, path: string): Promise<Payload<'import', MediaImport>> {
  const mutation = IMPORT_MUTATION[source];
  const data = await graphql<Record<string, Payload<'import', MediaImport>>>(
    token,
    `mutation ImportMedia($path: String!) {
      ${mutation}(input: { path: $path }) { import { read added alreadyThere skipped problems } userErrors { path code message } }
    }`,
    { path },
  );
  const payload = data[mutation];
  if (payload === undefined) throw new Error('Unexpected response');
  return payload;
}

/** The date that says when: "finished 2025-03", else "rated 2014-04-28" (IMDb), else "". */
export function dateText(entry: Pick<MediaEntry, 'finishedOn' | 'ratedOn'>): string {
  if (entry.finishedOn !== null) return `finished ${entry.finishedOn}`;
  if (entry.ratedOn !== null) return `rated ${entry.ratedOn}`;
  return '';
}

/** "8/10", or "4/5 ★" for a rating on Goodreads' 5-star scale; "" when unrated. */
export function ratingText(rating: MediaEntry['rating']): string {
  if (rating === null) return '';
  return rating.scale === 10 ? `${rating.score}/10` : `${rating.score}/${rating.scale} ★`;
}

/** The entry as the form shows it. A rating on another scale shows out of 10, rounded. */
export function formOf(entry: MediaEntry | null): EntryForm {
  return {
    kind: entry?.kind ?? 'MOVIE',
    hungarianTitle: entry?.titles.hungarian ?? '',
    englishTitle: entry?.titles.english ?? '',
    originalTitle: entry?.titles.original ?? '',
    format: entry?.format ?? '',
    year: entry?.year?.toString() ?? '',
    creators: (entry?.creators ?? []).join('\n'),
    links: (entry?.links ?? []).map((link) => `${link.site} ${link.url}`).join('\n'),
    status: entry?.status ?? 'FINISHED',
    rating: entry === null || entry.rating === null ? '' : String(Math.round(entry.rating.outOfTen)),
    note: entry?.note ?? '',
    progress: entry?.progress ?? '',
    startedOn: entry?.startedOn ?? '',
    finishedOn: entry?.finishedOn ?? '',
    times: entry === null ? '' : String(entry.times),
  };
}

const text = (value: string): string | null => (value.trim() === '' ? null : value.trim());
const lines = (value: string): string[] =>
  value
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');

/**
 * The form as the API's input fields (empty ones as null). An empty "times finished" is left out,
 * so the service decides it (1 when finished, else 0).
 */
export function inputOf(form: EntryForm): Record<string, unknown> {
  const rating = text(form.rating);
  const times = text(form.times);
  return {
    kind: form.kind,
    hungarianTitle: text(form.hungarianTitle),
    englishTitle: text(form.englishTitle),
    originalTitle: text(form.originalTitle),
    format: text(form.format),
    year: text(form.year) === null ? null : Number(form.year),
    creators: lines(form.creators),
    links: lines(form.links).map((line) => {
      const [site = '', ...url] = line.split(/\s+/);
      return { site, url: url.join(' ') };
    }),
    status: form.status,
    rating: rating === null ? null : { score: Number(rating), scale: 10 },
    note: text(form.note),
    progress: text(form.progress),
    startedOn: text(form.startedOn),
    finishedOn: text(form.finishedOn),
    ...(times === null ? {} : { times: Number(times) }),
  };
}

/**
 * Only what the form changed, for `updateMediaEntry` (a field given as null is cleared). The
 * rating is sent only when its number changed, so a 4-of-5 Goodreads rating stays on its scale.
 */
export function changesOf(before: EntryForm, after: EntryForm): Record<string, unknown> {
  const old = inputOf(before);
  const now = inputOf(after);
  const changes: Record<string, unknown> = {};
  for (const [field, value] of Object.entries(now)) {
    if (JSON.stringify(value) !== JSON.stringify(old[field])) changes[field] = value;
  }
  return changes;
}

/** This month as a partial date (YYYY-MM), for marking an entry finished. */
export function thisMonth(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

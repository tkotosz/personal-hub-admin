import { graphql, type UserError } from '../api.ts';

/** personal-hub's matters service (life admin): its API as the screens use it. */

export type TimeKind = 'AT' | 'DEADLINE' | 'NONE';
export type MatterStatus = 'OPEN' | 'CLOSED' | 'PAST' | 'DELETED';
export type Weekday = 'MO' | 'TU' | 'WE' | 'TH' | 'FR' | 'SA' | 'SU';
export type Frequency = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
export type LinkKind = 'BLOCKS' | 'BLOCKED_BY' | 'BEFORE' | 'AFTER' | 'PART_OF' | 'CONTAINS' | 'RELATED';
export type LinkInputKind = 'BLOCKS' | 'BEFORE' | 'PART_OF' | 'RELATED';

export type MatterTime = {
  kind: TimeKind;
  date: string | null;
  time: string | null;
  durationMinutes: number | null;
  recurrence: { frequency: Frequency; interval: number; weekdays: Weekday[]; until: string | null; count: number | null; text: string } | null;
  firstYear: number | null;
  countStyle: 'AGE' | 'ANNIVERSARY' | null;
};

export type MatterItem = {
  id: string;
  kind: 'NOTE' | 'LINK' | 'FILE';
  occurrence: string | null;
  createdAt: string;
  text: string | null;
  url: string | null;
  title: string | null;
  fileId: string | null;
  name: string | null;
  mediaType: string | null;
  size: number | null;
};

/** A matter as a list shows it. */
export type MatterSummary = {
  id: string;
  title: string;
  status: MatterStatus;
  outcome: string | null;
  tags: string[];
  time: MatterTime;
  touchedAt: string;
  closedAt: string | null;
  snoozedUntil: string | null;
  nextReminderAt: string | null;
  itemCount: number;
  items: { kind: MatterItem['kind']; mediaType: string | null }[];
  waitsFor: { id: string; title: string }[];
};

/** A matter with its page. */
export type Matter = MatterSummary & {
  createdAt: string;
  deletedAt: string | null;
  nextOccurrence: string | null;
  reminders: { before: string; at: string | null }[];
  remindersAreDefault: boolean;
  items: MatterItem[];
  occurrences: { date: string; years: number | null; items: MatterItem[] }[];
  links: { kind: LinkKind; matter: { id: string; title: string; status: MatterStatus; time: MatterTime } }[];
};

export type AgendaEntry = {
  date: string;
  years: number | null;
  items: { id: string }[];
  matter: { id: string; title: string; time: MatterTime; itemCount: number };
};

export type MatterTag = { name: string; count: number };

export type MatterPage = { nodes: MatterSummary[]; pageInfo: { hasNextPage: boolean; endCursor: string | null }; totalCount: number };

const TIME = 'time { kind date time durationMinutes recurrence { frequency interval weekdays until count text } firstYear countStyle }';
const SUMMARY = `id title status outcome tags ${TIME} touchedAt closedAt snoozedUntil nextReminderAt itemCount items { kind mediaType } waitsFor { id title }`;
const ITEM = 'id kind occurrence createdAt text url title fileId name mediaType size';
const PAGE_FIELDS = `id title status outcome tags ${TIME} createdAt touchedAt closedAt deletedAt snoozedUntil nextReminderAt nextOccurrence
  reminders { before at } remindersAreDefault itemCount items { ${ITEM} } occurrences { date years items { ${ITEM} } }
  links { kind matter { id title status ${TIME} } } waitsFor { id title }`;
const PAGE = `nodes { ${SUMMARY} } pageInfo { hasNextPage endCursor } totalCount`;

type Payload = { matter: Matter | null; userErrors: UserError[] };
type ItemPayload = { item: MatterItem | null; userErrors: UserError[] };

export async function getMatter(token: string, id: string): Promise<Matter | null> {
  return (await graphql<{ matter: Matter | null }>(token, `query Matter($id: ID!) { matter(id: $id) { ${PAGE_FIELDS} } }`, { id })).matter;
}

/** Now: this week's agenda, the radar and the shelf, in one request. */
export async function getNow(token: string, from: string, to: string): Promise<{ agenda: AgendaEntry[]; radar: MatterSummary[]; shelf: MatterPage }> {
  return graphql(
    token,
    `query MattersNow($from: String!, $to: String!) {
      agenda(from: $from, to: $to) { date years items { id } matter { id title ${TIME} itemCount } }
      radar { ${SUMMARY} }
      shelf(first: 20) { ${PAGE} }
    }`,
    { from, to },
  );
}

/** Open and closed matters holding every word and having the tag: words, a tag or both. */
export async function findMatters(token: string, query: string | null, tag: string | null = null): Promise<MatterPage> {
  return (
    await graphql<{ findMatters: MatterPage }>(
      token,
      `query FindMatters($query: String, $tag: String) { findMatters(query: $query, tag: $tag, first: 50) { ${PAGE} } }`,
      { query, tag },
    )
  ).findMatters;
}

/** Every tag in use, the most used first. */
export async function matterTags(token: string): Promise<MatterTag[]> {
  return (await graphql<{ matterTags: MatterTag[] }>(token, 'query MatterTags { matterTags { name count } }')).matterTags;
}

export async function closedMatters(token: string, after: string | null): Promise<MatterPage> {
  return (await graphql<{ closedMatters: MatterPage }>(token, `query ClosedMatters($after: String) { closedMatters(first: 30, after: $after) { ${PAGE} } }`, { after })).closedMatters;
}

export async function recentMatters(token: string): Promise<MatterSummary[]> {
  return (await graphql<{ recentMatters: MatterSummary[] }>(token, `query RecentMatters { recentMatters(first: 20) { ${SUMMARY} } }`)).recentMatters;
}

export type TimeInput = {
  kind: TimeKind;
  date?: string | null;
  time?: string | null;
  durationMinutes?: number | null;
  recurrence?: { frequency: Frequency; interval?: number; weekdays?: Weekday[]; until?: string | null; count?: number | null } | null;
  firstYear?: number | null;
  countStyle?: 'AGE' | 'ANNIVERSARY' | null;
};

async function mutate<T>(token: string, name: string, signature: string, call: string, selection: string, variables: Record<string, unknown>): Promise<T> {
  const data = await graphql<Record<string, T>>(token, `mutation ${name[0].toUpperCase()}${name.slice(1)}(${signature}) { ${name}(${call}) { ${selection} } }`, variables);
  return data[name];
}

const PAYLOAD = `matter { ${PAGE_FIELDS} } userErrors { path code message }`;
const ITEM_PAYLOAD = `item { ${ITEM} } userErrors { path code message }`;

export const createMatter = (token: string, title: string, time: TimeInput, tags: string[] = []) =>
  mutate<Payload>(token, 'createMatter', '$title: String!, $time: MatterTimeInput!, $tags: [String!]', 'input: { title: $title, time: $time, tags: $tags }', PAYLOAD, { title, time, tags });

export const updateMatter = (token: string, id: string, input: { title?: string; time?: TimeInput; tags?: string[] }) =>
  mutate<Payload>(token, 'updateMatter', '$id: ID!, $input: UpdateMatterInput!', 'id: $id, input: $input', PAYLOAD, { id, input });

export const closeMatter = (token: string, id: string, outcome: string) =>
  mutate<Payload>(token, 'closeMatter', '$id: ID!, $outcome: String', 'id: $id, outcome: $outcome', PAYLOAD, { id, outcome });

export const reopenMatter = (token: string, id: string) => mutate<Payload>(token, 'reopenMatter', '$id: ID!', 'id: $id', PAYLOAD, { id });
export const deleteMatter = (token: string, id: string) => mutate<Payload>(token, 'deleteMatter', '$id: ID!', 'id: $id', PAYLOAD, { id });
export const restoreMatter = (token: string, id: string) => mutate<Payload>(token, 'restoreMatter', '$id: ID!', 'id: $id', PAYLOAD, { id });

export const snoozeMatter = (token: string, id: string, until: string | null) =>
  mutate<Payload>(token, 'snoozeMatter', '$id: ID!, $until: String', 'id: $id, until: $until', PAYLOAD, { id, until });

export const linkMatters = (token: string, fromId: string, kind: LinkInputKind, toId: string) =>
  mutate<Payload>(token, 'linkMatters', '$input: LinkMattersInput!', 'input: $input', PAYLOAD, { input: { fromId, kind, toId } });

export const addNote = (token: string, matterId: string, text: string, occurrence: string | null = null) =>
  mutate<ItemPayload>(token, 'addMatterNote', '$input: AddMatterNoteInput!', 'input: $input', ITEM_PAYLOAD, { input: { matterId, text, occurrence } });

export const addLink = (token: string, matterId: string, url: string, title: string | null, occurrence: string | null = null) =>
  mutate<ItemPayload>(token, 'addMatterLink', '$input: AddMatterLinkInput!', 'input: $input', ITEM_PAYLOAD, { input: { matterId, url, title, occurrence } });

export const addFile = (
  token: string,
  matterId: string,
  file: { id: string; path: string; name: string; mediaType: string | null; size: number | null },
  occurrence: string | null = null,
) =>
  mutate<ItemPayload>(token, 'addMatterFile', '$input: AddMatterFileInput!', 'input: $input', ITEM_PAYLOAD, {
    input: { matterId, fileId: file.id, path: file.path, name: file.name, mediaType: file.mediaType, size: file.size, occurrence },
  });

export const removeItem = (token: string, id: string) =>
  mutate<{ removedItemId: string | null; userErrors: UserError[] }>(token, 'removeMatterItem', '$id: ID!', 'id: $id', 'removedItemId userErrors { path code message }', { id });

/** Where a matter's file is kept in the files service: `matters/<matter id>/<name>`. */
export function filePath(matterId: string, name: string): string {
  const clean = name.replace(/[\/\\]/g, '-').replace(/^\.+/, '').trim() || 'file';
  return `matters/${matterId}/${clean}`;
}

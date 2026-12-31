import { graphql, type UserError } from '../api.ts';
import { AlreadyThere, directoryOf, nameOf, uploadFile, type UploadedFile } from '../files/api.ts';
import { adminRoute } from '../search/api.ts';
import type { Mind } from './makers.ts';

/** The brain's memories: what one holds, finding them, and the changes its page makes. */
export type Kind = 'NOTE' | 'BOOKMARK' | 'PERSON' | 'CONTRACT' | 'ORGANIZATION' | 'PLACE' | 'TOPIC' | 'COUPON' | 'ACTIVITY' | 'MAIL' | 'CONTEXT';
export type Summary = { id: string; kind: Kind; title: string; happenedFrom: string | null; deleted: boolean };
export type Note = { id: string; text: string; madeBy: string; writtenAt: string };
export type Reference = { id: string; address: string; smallCopy: unknown; goneAt: string | null; brokenAt: string | null };
export type Link = { id: string; type: string; status: 'CONFIRMED' | 'PROPOSED'; outgoing: boolean; other: Summary };
export type Memory = {
  id: string;
  kind: Kind;
  title: string;
  why: string | null;
  appliesWhen: string | null;
  origin: string;
  evidence: string | null;
  happenedFrom: string | null;
  happenedTo: string | null;
  happenedIn: Summary | null;
  recordedAt: string;
  properties: unknown;
  madeBy: string;
  deletedAt: string | null;
  notes: Note[];
  references: Reference[];
  aliases: { id: string; name: string }[];
  links: Link[];
  happenedHere: Summary[];
  happenedHereCount: number;
};
export type Listed = { id: string; kind: Kind; title: string; happenedFrom: string | null; properties: unknown; score: number; linkCount: number };
export type ListPage = { nodes: Listed[]; totalCount: number; pageInfo: { hasNextPage: boolean; endCursor: string | null } };
export type Found = { hits: { memory: Summary; matchedIn: string[] }[]; total: number; meaningSkipped: boolean };
/** What a change gave: `actionId` undoes it. */
export type Changed = { actionId: string | null; userErrors: UserError[] };

/** Every kind with its name for one and for many, the ones kept by hand first. */
export const KINDS: { kind: Kind; one: string; many: string }[] = [
  { kind: 'NOTE', one: 'note', many: 'Notes' },
  { kind: 'BOOKMARK', one: 'bookmark', many: 'Bookmarks' },
  { kind: 'PERSON', one: 'person', many: 'People' },
  { kind: 'CONTRACT', one: 'contract', many: 'Contracts' },
  { kind: 'ORGANIZATION', one: 'organization', many: 'Organizations' },
  { kind: 'PLACE', one: 'place', many: 'Places' },
  { kind: 'TOPIC', one: 'topic', many: 'Topics' },
  { kind: 'COUPON', one: 'coupon', many: 'Coupons' },
  { kind: 'ACTIVITY', one: 'activity', many: 'Activities' },
  { kind: 'MAIL', one: 'mail', many: 'Mail' },
  { kind: 'CONTEXT', one: 'context', many: 'Contexts' },
];
export const kindName = (kind: Kind): string => KINDS.find((k) => k.kind === kind)?.one ?? String(kind).toLowerCase();

const BASE = '/brain/memories';
/** A memory's page. Its id is its mind and its UUID (`owner/<uuid>`): the slash stays, as search writes the address. */
export const memoryPath = (id: string): string => `${BASE}/${id}`;
export const memoryId = (path: string): string => decodeURIComponent(path.slice(BASE.length + 1));
export const uuid = (id: string): string => id.slice(id.indexOf('/') + 1);

/** The context a reminder about a memory carries, and the memory a context names (null for another one). */
export const reminderContext = (id: string): string => `brain:${id}`;
export const contextMemory = (context: unknown): string | null =>
  typeof context === 'string' && /^brain:(owner|claude|chatgpt|gemini|muse)\/[^/]+$/.test(context) ? context.slice('brain:'.length) : null;

const SUMMARY = 'id kind title happenedFrom deleted';

/** One memory, deleted or not; null when there is none. */
export async function getMemory(token: string, id: string): Promise<Memory | null> {
  const data = await graphql<{ brainMemory: Memory | null }>(
    token,
    `query Memory($id: ID!) { brainMemory(id: $id) {
      id kind title why appliesWhen origin evidence happenedFrom happenedTo happenedIn { ${SUMMARY} } recordedAt properties madeBy deletedAt
      notes { id text madeBy writtenAt }
      references { id address smallCopy goneAt brokenAt }
      aliases { id name }
      ${LINKS}
      happenedHere { ${SUMMARY} } happenedHereCount
    } }`,
    { id },
  );
  return data.brainMemory;
}

const LINKS = `links { id type status outgoing other { ${SUMMARY} } }`;

/** Only what a memory is linked to, from either end; nothing for one that is not there. */
export async function linksOf(token: string, id: string): Promise<Link[]> {
  const data = await graphql<{ brainMemory: { links: Link[] } | null }>(token, `query MemoryLinks($id: ID!) { brainMemory(id: $id) { ${LINKS} } }`, { id });
  return data.brainMemory?.links ?? [];
}

/** A mind's memories, of one kind or of all: the highest score first, then the newest. */
export async function listMemories(token: string, mind: Mind, kind: Kind | null, after: string | null): Promise<ListPage> {
  const data = await graphql<{ brainMemories: ListPage }>(
    token,
    `query Memories($mind: BrainMind!, $kind: BrainKind, $after: String) { brainMemories(mind: $mind, kind: $kind, order: SCORE, first: 50, after: $after) {
      nodes { id kind title happenedFrom properties score linkCount } totalCount pageInfo { hasNextPage endCursor }
    } }`,
    { mind, kind, after },
  );
  return data.brainMemories;
}

/** A mind's memories by words and by meaning, best first: of one kind, or of any. */
export async function searchMemories(token: string, words: string, kind: Kind | null, mind: Mind = 'OWNER'): Promise<Found> {
  const data = await graphql<{ brainSearch: Found }>(
    token,
    `query SearchMemories($words: String!, $kind: BrainKind, $mind: BrainSearchMind) { brainSearch(words: $words, kind: $kind, mind: $mind, first: 50) { hits { memory { ${SUMMARY} } matchedIn } total meaningSkipped } }`,
    { words, kind, mind },
  );
  return data.brainSearch;
}

async function change<F extends string>(token: string, operation: string, field: F, inputType: string, input: object, extra = ''): Promise<Changed & { memory?: { id: string } | null }> {
  const data = await graphql<Record<F, Changed & { memory?: { id: string } | null }>>(
    token,
    `mutation ${operation}($input: ${inputType}!) { ${field}(input: $input) { actionId ${extra} userErrors { path code message } } }`,
    { input },
  );
  return data[field];
}

export const addNote = (token: string, id: string, text: string) => change(token, 'AddMemoryNote', 'addBrainNote', 'AddBrainNoteInput', { memoryId: id, text });
export const changeNote = (token: string, noteId: string, text: string) => change(token, 'ChangeMemoryNote', 'changeBrainNote', 'ChangeBrainNoteInput', { noteId, text });
export const removeNote = (token: string, noteId: string) => change(token, 'RemoveMemoryNote', 'removeBrainNote', 'RemoveBrainNoteInput', { noteId });
export const deleteMemory = (token: string, id: string) => change(token, 'DeleteMemory', 'deleteBrainMemory', 'DeleteBrainMemoryInput', { memoryId: id });
export const restoreMemory = (token: string, id: string) => change(token, 'RestoreMemory', 'restoreBrainMemory', 'RestoreBrainMemoryInput', { memoryId: id });
export const undo = (token: string, actionId: string) => change(token, 'UndoMemoryChange', 'undoBrainAction', 'UndoBrainActionInput', { actionId });
/** A new memory of kind note, still without its text (`addNote` writes it). */
export const createNote = (token: string, title: string) =>
  change(token, 'CreateNote', 'createBrainMemory', 'CreateBrainMemoryInput', { kind: 'NOTE', title, origin: 'the owner wrote it in the admin app' }, 'memory { id }');

/** A web page kept to find again, still without its address (`addAddress` gives it): its host is what the list shows. */
export const createBookmark = (token: string, title: string, url: string) =>
  change(token, 'CreateBookmark', 'createBrainMemory', 'CreateBrainMemoryInput', { kind: 'BOOKMARK', title, origin: 'the owner kept it in the admin app', properties: { site: siteOf(url) } }, 'memory { id }');
export const addAddress = (token: string, id: string, url: string, title: string) =>
  change(token, 'AddMemoryAddress', 'addBrainReference', 'AddBrainReferenceInput', { memoryId: id, address: url, smallCopy: { title } });

export type AtAddress = Pick<Memory, 'id' | 'kind' | 'title' | 'deletedAt'>;
/** The memory that has this web address, deleted or not; null when none has it. */
export async function memoryAt(token: string, url: string): Promise<AtAddress | null> {
  const data = await graphql<{ brainMemoryAt: AtAddress | null }>(token, 'query MemoryAt($address: String!) { brainMemoryAt(address: $address) { id kind title deletedAt } }', { address: url });
  return data.brainMemoryAt;
}

/** `https://www.example.com/a` → `example.com` */
export const siteOf = (url: string): string => new URL(url).host.replace(/^www\./, '');

/** The page a bookmark is of: its first web address. */
export const bookmarked = ({ kind, references }: Pick<Memory, 'kind' | 'references'>): string | null =>
  kind === 'BOOKMARK' ? (references.find((r) => /^https?:\/\//.test(r.address))?.address ?? null) : null;

/** Where a memory's file is kept: `brain/<kind>/<memory uuid>/<name>`, the brain's own convention. */
export function filePath(memory: Pick<Memory, 'id' | 'kind'>, name: string): string {
  const clean = name.replace(/[/\\]/g, '-').replace(/^\.+/, '').trim() || 'file';
  return `brain/${memory.kind.toLowerCase()}/${uuid(memory.id)}/${clean}`;
}

/** `scan.pdf` → `scan (2).pdf` */
export function numbered(path: string, n: number): string {
  if (n === 1) return path;
  const dot = path.lastIndexOf('.');
  const end = dot > path.lastIndexOf('/') + 1 ? dot : path.length;
  return `${path.slice(0, end)} (${n})${path.slice(end)}`;
}

const MOST_OF_ONE_NAME = 20;

/** Uploads a file and attaches it to the memory; one with a name already taken gets a number, and replaces nothing. */
export async function attachFile(token: string, memory: Pick<Memory, 'id' | 'kind'>, file: File, onProgress: (fraction: number) => void): Promise<Changed> {
  const upload = async (n: number): Promise<UploadedFile> => {
    try {
      return await uploadFile(token, numbered(filePath(memory, file.name), n), file, onProgress, false);
    } catch (error) {
      if (error instanceof AlreadyThere && n < MOST_OF_ONE_NAME) return upload(n + 1);
      throw error;
    }
  };
  const { id, path, mediaType, size } = await upload(1);
  return change(token, 'AttachMemoryFile', 'attachBrainFile', 'AttachBrainFileInput', { memoryId: memory.id, fileId: id, path, name: nameOf(path), mediaType, size });
}

const RELATIONS: Record<string, [outgoing: string, incoming: string]> = {
  RELATED: ['related', 'related'],
  PART_OF: ['part of', 'a part of it'],
  REPLACED_BY: ['replaced by', 'replaces'],
  CAME_FROM: ['came from', 'came of it'],
  ABOUT: ['about', 'about it'],
  MERGED_INTO: ['merged into', 'merged into it'],
  WITH: ['with', 'with it'],
};

/** What the other memory is to this one. */
export function relation(link: Pick<Link, 'type' | 'outgoing' | 'status'>): string {
  const words = RELATIONS[link.type]?.[link.outgoing ? 0 : 1] ?? link.type.toLowerCase();
  return link.status === 'PROPOSED' ? `${words} (proposed)` : words;
}

const copied = (copy: unknown, field: string): string | null => {
  const value = (copy as Record<string, unknown> | null)?.[field];
  return typeof value === 'string' && value !== '' ? value : null;
};

/** The query parameter that opens one record on its service's page. */
const PAGES: Record<string, (id: string, copy: unknown) => string> = {
  activities: (id) => `/activities?activity=${id}`,
  mail: (id) => `/mail?message=${id}`,
  inventory: (id, copy) => `/inventory?${copied(copy, 'type') === 'purchase' ? 'purchase' : 'item'}=${id}`,
  bills: (id) => `/bills?tab=bills&bill=${id}`,
  media: (id) => `/media?entry=${id}`,
  wornways: (id) => `/videos?video=${id}`,
};

/** A reference as the page shows it: its name, what it is, and where it opens (null: nowhere). */
export function referenceView({ address, smallCopy, goneAt, brokenAt }: Omit<Reference, 'id'>): { title: string; sub: string; to: string | null; outside: boolean } {
  const state = goneAt !== null ? ' · gone' : brokenAt !== null ? ' · does not open' : '';
  const hub = /^hub:\/\/([a-z-]+)\/(.+)$/.exec(address);
  const title = copied(smallCopy, 'title') ?? copied(smallCopy, 'name') ?? copied(smallCopy, 'subject') ?? address;
  if (hub === null) {
    const web = /^https?:\/\//.test(address);
    return { title, sub: (web ? new URL(address).host : address) + state, to: web ? address : null, outside: true };
  }
  const [, service, id] = hub as unknown as [string, string, string];
  if (service === 'files') {
    const path = copied(smallCopy, 'path');
    return {
      title: copied(smallCopy, 'name') ?? title, sub: `file${state}`, outside: false,
      to: goneAt !== null || path === null ? null : `/browse?path=${encodeURIComponent(directoryOf(path))}&file=${encodeURIComponent(id)}`,
    };
  }
  const page = PAGES[service]?.(encodeURIComponent(id), smallCopy);
  return { title, sub: service + state, to: goneAt !== null || page === undefined ? null : adminRoute(page), outside: false };
}

/** A property's name and value in words (`birth_year` → "Birth year"); objects as JSON. */
export function propertyFacts(properties: unknown): [string, string][] {
  if (typeof properties !== 'object' || properties === null || Array.isArray(properties)) return [];
  return Object.entries(properties).flatMap(([name, value]) => {
    if (value === null || value === '' || (Array.isArray(value) && value.length === 0)) return [];
    const words = name.replaceAll('_', ' ');
    const plain = (v: unknown) => (typeof v === 'object' ? JSON.stringify(v) : typeof v === 'boolean' ? (v ? 'yes' : 'no') : String(v));
    return [[words.charAt(0).toUpperCase() + words.slice(1), Array.isArray(value) ? value.map(plain).join(', ') : plain(value)]];
  });
}

/** When it happened: a day, a day and a time, or a span; the hour only when one was given. */
export function happenedText(from: string | null, to: string | null): string | null {
  if (from === null) return to === null ? null : `until ${moment(to)}`;
  const start = moment(from);
  const end = to === null ? start : moment(to);
  return start === end ? start : `${start} – ${end}`;
}

function moment(iso: string): string {
  const at = new Date(iso);
  const format = { day: 'numeric', month: 'short', year: 'numeric' } as const;
  // A day alone is kept as its first moment, in UTC or here, or as its last.
  if (at.getTime() % 86_400_000 === 0) return at.toLocaleDateString('en-GB', { ...format, timeZone: 'UTC' });
  const day = at.toLocaleDateString('en-GB', format);
  const time = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
  return time === '00:00' || time === '23:59' ? day : `${day}, ${time}`;
}

/** `3 links`, or nothing for none. */
const linksText = (n: number): string | null => (n === 0 ? null : `${n} link${n === 1 ? '' : 's'}`);

/** The line under a memory in a list: what tells it from the others (its kind too, among every kind), and how many links it has. */
export function listLine({ kind, properties, happenedFrom, linkCount }: Pick<Listed, 'kind' | 'properties' | 'happenedFrom' | 'linkCount'>, amongAll = false): string {
  const p = (properties ?? {}) as Record<string, unknown>;
  const text = (name: string) => (typeof p[name] === 'string' ? (p[name] as string) : null);
  const birthday = /^(\d\d)-(\d\d)$/.exec(text('birthday') ?? '');
  const own =
    kind === 'PERSON' && birthday !== null
      ? `born ${new Date(2000, Number(birthday[1]) - 1, Number(birthday[2])).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`
      : kind === 'MAIL' ? text('from') : kind === 'CONTRACT' ? text('number') : kind === 'ACTIVITY' ? text('sport') : kind === 'BOOKMARK' ? text('site') : null;
  return [amongAll || own === null ? kindName(kind) : null, own, happenedFrom === null ? null : moment(happenedFrom), linksText(linkCount)].filter((part) => part !== null).join(' · ');
}

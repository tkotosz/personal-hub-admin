/**
 * What Android's share sheet sent to the installed app: the service worker (`public/sw.js`) keeps
 * it in the browser's cache under /shared/<id>; the share screen reads it here and forgets it once
 * it is kept in the brain (or after a day).
 */
const SHARED = 'shared';
const KEEP_MS = 86_400_000;

export type SharedFile = { key: string; name: string; type: string; size: number };
export type Shared = { title: string; text: string; url: string; files: SharedFile[]; at: number };

export async function readShared(id: string): Promise<Shared | null> {
  if (!('caches' in window)) return null;
  const cache = await caches.open(SHARED);
  const response = await cache.match(`/shared/${id}`);
  return response === undefined ? null : ((await response.json()) as Shared);
}

export async function sharedFile(file: SharedFile): Promise<File | null> {
  const response = await (await caches.open(SHARED)).match(file.key);
  return response === undefined ? null : new File([await response.blob()], file.name, { type: file.type });
}

export async function forgetShared(id: string, shared: Shared): Promise<void> {
  const cache = await caches.open(SHARED);
  await Promise.all([cache.delete(`/shared/${id}`), ...shared.files.map((file) => cache.delete(file.key))]);
}

/** Forgets what was shared more than a day ago and never added. */
export async function forgetOldShared(now = Date.now()): Promise<void> {
  if (!('caches' in window)) return;
  const cache = await caches.open(SHARED);
  for (const request of await cache.keys()) {
    const path = new URL(request.url).pathname;
    if (!/^\/shared\/[^/]+$/.test(path)) continue;
    const response = await cache.match(request);
    const shared = response === undefined ? null : ((await response.json()) as Shared);
    if (shared !== null && now - shared.at > KEEP_MS) await forgetShared(path.slice('/shared/'.length), shared);
  }
}

/** The web address in what was shared: its url, or the first address in its text. */
export function sharedUrl(shared: Pick<Shared, 'url' | 'text'>): string | null {
  if (/^https?:\/\//i.test(shared.url)) return shared.url;
  return shared.text.match(/https?:\/\/\S+/i)?.[0] ?? null;
}

/** What only says who sent the link, never which page it is. */
const TRACKING = /^(utm_.+|fbclid|gclid|igsh|igshid|mc_cid|mc_eid)$/;

/** The address a page is kept under, so the same page shared twice has the same one; null for one that is no address. */
export function pageAddress(url: string): string | null {
  if (!URL.canParse(url)) return null;
  const page = new URL(url);
  const tracking = [...page.searchParams.keys()].filter((name) => TRACKING.test(name) || (name === 'si' && /(^|\.)youtu(be\.com|\.be)$/.test(page.hostname)));
  for (const name of tracking) page.searchParams.delete(name);
  // `#:~:text=…` is the text Chrome highlights in a page shared from a selection.
  page.hash = page.hash.replace(/:~:.*$/, '');
  return page.href.replace(/#$/, '');
}

/** The text without the address (what is left is a note, when anything is). */
export function sharedNote(shared: Pick<Shared, 'url' | 'text' | 'title'>): string {
  const url = sharedUrl(shared);
  const text = (url === null ? shared.text : shared.text.replace(url, '')).trim();
  return text === shared.title.trim() ? '' : text;
}

const LONGEST_TITLE = 80;

/** A title for it: the one shared, else the address without its scheme, the first file's name, or the text's first line. */
export function sharedTitle(shared: Pick<Shared, 'title' | 'url' | 'text' | 'files'>): string {
  const url = sharedUrl(shared);
  const title = shared.title.trim() || (url?.replace(/^https?:\/\//i, '').replace(/\/$/, '') ?? shared.files[0]?.name ?? shared.text.trim().split('\n')[0]!);
  return title.length <= LONGEST_TITLE ? title : `${title.slice(0, LONGEST_TITLE - 1)}…`;
}

/** The text of the note it becomes, alone or on another memory: its words, then its address. */
export function noteWith(words: string, url: string | null): string {
  return [words.trim(), url === null || words.includes(url) ? '' : url].filter((part) => part !== '').join('\n');
}

/** The note on a memory it is added to: the shared title comes first, since no title of its own holds it. */
export function noteFor(shared: Pick<Shared, 'title'>, text: string): string {
  const title = shared.title.trim();
  return [title === '' || text.includes(title) ? '' : title, text.trim()].filter((part) => part !== '').join('\n');
}

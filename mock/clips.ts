import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { fileURLToPath } from 'node:url';

/**
 * The videos of the made-up trips and outings. They all play the same: a light that crosses a bay, drawn with ffmpeg (`clip.webm`, as the
 * tests' browser plays no H.264). Most have their clip. Of a day's, the eighteenth has only its file, which plays; the 27th's and the 81st's don't play
 * and get a clip 2 seconds after it was asked for, per session, as does the 54th's, whose file is large; the 36th's is damaged and no clip
 * can be made of it; the 45th's is too long, and large.
 */
const BYTES = readFileSync(fileURLToPath(new URL('./clip.webm', import.meta.url)));
const MAKING_MS = 2000;
const ONLY_FILE = 17;
const UNPLAYABLE = [26, 80];
const DAMAGED = 35;
const TOO_LONG = 44;
const LARGE = 53;

/** Every ninth of a day's, and one of an outing's. */
export function isVideo(id: string): boolean {
  const number = numberOf(id);
  return /^w\d-/.test(id) ? number === 101 : number % 9 === 8;
}
const numberOf = (id: string): number => Number(id.slice(id.lastIndexOf('-') + 1));

/** When each was asked for. */
const asked = new Map<string, number>();
export const makeClips = (session: string, ids: string[]): void => ids.forEach((id) => void asked.set(`${session} ${id}`, Date.now()));

/** What the service photos says of a video. */
export function clipOf(session: string, id: string) {
  const number = numberOf(id);
  const file = (mediaType: string, name = 'trip-clip', size = BYTES.length) => ({ id: name, mediaType, size });
  const askedAt = asked.get(`${session} ${id}`);
  const isMade = askedAt !== undefined && Date.now() - askedAt >= MAKING_MS;
  if (number === ONLY_FILE) return { original: file('video/webm'), clip: null, clipState: 'NONE' };
  if (number === DAMAGED) return { original: file('video/webm', 'damaged'), clip: null, clipState: isMade ? 'FAILED' : askedAt === undefined ? 'NONE' : 'WAITING' };
  if (number === TOO_LONG) return { original: file('video/webm', 'large-original', 4e9), clip: null, clipState: 'TOO_LONG' };
  if (number === LARGE && !isMade) return { original: file('video/webm', 'large-original', 600e6), clip: null, clipState: askedAt === undefined ? 'NONE' : 'WAITING' };
  if (UNPLAYABLE.includes(number) && !isMade) return { original: file('video/quicktime'), clip: null, clipState: askedAt === undefined ? 'NONE' : 'WAITING' };
  return { original: file('video/quicktime'), clip: { id: 'trip-clip' }, clipState: 'READY' };
}

/** The bytes, or the part of them that is asked for, as the real addresses answer. */
export function sendClip(request: IncomingMessage, response: ServerResponse): void {
  const size = BYTES.length;
  const [, first, last] = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range ?? '') ?? [];
  const headers = { 'content-type': 'video/webm', 'accept-ranges': 'bytes' };
  if (first === undefined) return void response.writeHead(200, { ...headers, 'content-length': size }).end(BYTES);
  const from = first === '' ? Math.max(0, size - Number(last)) : Number(first);
  const to = first === '' || last === '' ? size - 1 : Math.min(size - 1, Number(last));
  if (from > to) return void response.writeHead(416, { 'content-range': `bytes */${size}` }).end();
  response.writeHead(206, { ...headers, 'content-range': `bytes ${from}-${to}/${size}`, 'content-length': to - from + 1 }).end(BYTES.subarray(from, to + 1));
}

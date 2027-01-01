import { decoded } from '@tkotosz/adventure-kit/map';
import { SessionExpired } from '../../api.ts';
import { downloadFile, getFile } from '../../files/api.ts';
import { gpxFileName, gpxOf } from '../../ideas/gpx.ts';
import type { PlanFile, PlanRoute, TripPlan } from '../api.ts';
import { zipOf } from './zip.ts';

/** The GPX files of a plan: the file itself as it was planned, and for a way without one its line. */

export type GpxFile = { name: string; route: Pick<PlanRoute, 'file' | 'line'> };

/** The file of a way; null for a way that has neither a file nor a line. `title` names one that has no name. */
export const gpxFileOf = (route: PlanRoute | null, title: string): GpxFile | null =>
  route === null || (route.file === null && route.line === '') ? null : { name: route.fileName ?? gpxFileName(title), route };

/** A title can have a slash, which would make a folder of it in the ZIP. */
const allowed = (name: string): string => gpxFileName(name.replace(/\.gpx$/i, ''));

/**
 * All of them by day, those of every version and of the other ways, too. The number of the day comes first in the name, so they are
 * sorted by it on the bike computer as well. A file that several days share is there once. `files`: those of the whole trip, with their endings.
 */
export function gpxFilesOf({ trip, head, days }: TripPlan, files: Pick<PlanFile, 'name' | 'file'>[] = head.files): GpxFile[] {
  const whole = files.filter(({ name }) => /\.gpx$/i.test(name)).map(({ name, file }): GpxFile => ({ name: `00 ${allowed(name)}`, route: { file, line: '' } }));
  const ofDays = days.flatMap((day) => {
    const title = day.title ?? trip.name;
    return [gpxFileOf(day.route, title), ...day.versions.map((way) => gpxFileOf(way.route, way.title ?? `${title}, ${way.name}`)), ...day.otherWays.map((way) => gpxFileOf(way.route, `${title}, ${way.name}`))]
      .flatMap((one) => one ?? [])
      .map(({ name, route }): GpxFile => ({ name: `${String(day.number).padStart(2, '0')} ${allowed(name)}`, route }));
  });
  const taken = new Set<string>();
  return [...whole, ...ofDays].filter(({ name, route }) => {
    const key = route.file?.id ?? `${name} ${route.line}`;
    return !taken.has(key) && taken.add(key);
  });
}

/** As the hub has it, to the last byte; without a file a GPX made of the line. */
const bytesOf = async (token: string, { name, route }: GpxFile): Promise<Blob> =>
  route.file !== null ? downloadFile(token, route.file.id) : new Blob([gpxOf(name.replace(/\.gpx$/i, ''), [decoded(route.line)])], { type: 'application/gpx+xml' });

/** Two files with the same name would be one after unpacking, and some computers don't tell Day from day. */
function named(files: GpxFile[]): GpxFile[] {
  const taken = new Set<string>();
  return files.map((file) => {
    let { name } = file;
    for (let n = 2; taken.has(name.toLowerCase()); n++) name = file.name.replace(/(\.gpx)?$/i, ` (${n})$1`);
    taken.add(name.toLowerCase());
    return { ...file, name };
  });
}

const ENDING = /\.[a-z][a-z0-9]{1,4}$/i;
/** In the plan a file has a title, which may have no ending: then it gets the one the file has in the hub. */
async function withEnding<T extends Pick<PlanFile, 'name' | 'file'>>(token: string, one: T): Promise<T> {
  if (ENDING.test(one.name)) return one;
  const inHub = await getFile(token, one.file.id);
  if (inHub === null) throw new Error('it is no longer in the hub');
  return { ...one, name: one.name + (ENDING.exec(inHub.name)?.[0] ?? '') };
}

export const saveGpx = async (token: string, file: GpxFile): Promise<void> => save(await bytesOf(token, file), file.name);

export async function saveAllGpx(token: string, plan: TripPlan): Promise<void> {
  const missing: string[] = [];
  /** What could be loaded of these; the others are named as missing. */
  const arrived = async <T extends { name: string }, R>(all: T[], load: (one: T) => Promise<R>): Promise<R[]> => {
    const results = await Promise.allSettled(all.map(load));
    return results.flatMap((result, i) => {
      if (result.status === 'fulfilled') return [result.value];
      if (result.reason instanceof SessionExpired) throw result.reason;
      missing.push(`${all[i].name} (${result.reason instanceof Error ? result.reason.message : String(result.reason)})`);
      return [];
    });
  };
  const files = named(gpxFilesOf(plan, await arrived(plan.head.files, (file) => withEnding(token, file))));
  const entries = await arrived(files, async (file) => ({ name: file.name, bytes: new Uint8Array(await (await bytesOf(token, file)).arrayBuffer()) }));
  if (entries.length > 0) save(zipOf(entries), gpxFileName(plan.trip.name).replace(/\.gpx$/, '.zip'));
  // the page says it, also when the others are saved
  if (missing.length > 0) throw new Error(`${entries.length > 0 ? 'The ZIP is saved without what could not be loaded' : 'Nothing could be loaded'}: ${missing.join(', ')}.`);
}

/** Any other file of the plan. */
export async function saveFile(token: string, file: Pick<PlanFile, 'name' | 'file'>): Promise<void> {
  const { name } = await withEnding(token, file);
  save(await downloadFile(token, file.file.id), name);
}

function save(bytes: Blob, name: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(bytes);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

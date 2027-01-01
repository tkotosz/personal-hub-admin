import { decoded } from '@tkotosz/adventure-kit/map';
import { downloadFile } from '../../files/api.ts';
import { gpxFileName, gpxOf } from '../../ideas/gpx.ts';
import type { PlanRoute, TripPlan } from '../api.ts';
import { zipOf } from './zip.ts';

/** The GPX files of a plan: the file itself as it was planned, and for a way without one its line. */

export type GpxFile = { name: string; route: Pick<PlanRoute, 'file' | 'line'> };

/** The file of a way; null for a way that has neither a file nor a line. `title` names one that has no name. */
export const gpxFileOf = (route: PlanRoute | null, title: string): GpxFile | null =>
  route === null || (route.file === null && route.line === '') ? null : { name: route.fileName ?? gpxFileName(title), route };

/**
 * All of them by day, those of every version and of the other ways, too. The number of the day comes first in the name, so they are
 * sorted by it on the bike computer as well. A file that several days share is there once.
 */
export function gpxFilesOf({ trip, head, days }: TripPlan): GpxFile[] {
  const whole = head.files.filter(({ name }) => /\.gpx$/i.test(name)).map(({ name, file }): GpxFile => ({ name: `00 ${name}`, route: { file, line: '' } }));
  const ofDays = days.flatMap((day) => {
    const title = day.title ?? trip.name;
    return [gpxFileOf(day.route, title), ...day.versions.map((way) => gpxFileOf(way.route, way.title ?? `${title}, ${way.name}`)), ...day.otherWays.map((way) => gpxFileOf(way.route, `${title}, ${way.name}`))]
      .flatMap((one) => one ?? [])
      .map(({ name, route }): GpxFile => ({ name: `${String(day.number).padStart(2, '0')} ${name}`, route }));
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

/** Two files with the same name would be one after unpacking. */
function named(files: GpxFile[]): GpxFile[] {
  const count = new Map<string, number>();
  return files.map((file) => {
    const before = count.get(file.name) ?? 0;
    count.set(file.name, before + 1);
    return before === 0 ? file : { ...file, name: file.name.replace(/(\.gpx)?$/i, ` (${before + 1})$1`) };
  });
}

export const saveGpx = async (token: string, file: GpxFile): Promise<void> => save(await bytesOf(token, file), file.name);

export async function saveAllGpx(token: string, plan: TripPlan): Promise<void> {
  const files = named(gpxFilesOf(plan));
  const entries = await Promise.all(files.map(async (file) => ({ name: file.name, bytes: new Uint8Array(await (await bytesOf(token, file)).arrayBuffer()) })));
  save(zipOf(entries), gpxFileName(plan.trip.name).replace(/\.gpx$/, '.zip'));
}

/** Any other file of the plan. */
export const saveFile = async (token: string, { name, file }: { name: string; file: { id: string } }): Promise<void> => save(await downloadFile(token, file.id), name);

function save(bytes: Blob, name: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(bytes);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

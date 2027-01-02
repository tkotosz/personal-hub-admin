import { decoded } from '@tkotosz/adventure-kit/map';
import { downloadFile, getFile } from '../../files/api.ts';
import { gpxFileName, gpxOf } from '../../ideas/gpx.ts';
import type { PlanRoute, TripPlan } from '../api.ts';
import { dayText } from './words.ts';

/** The files of a plan: the one in the hub as it is, and for a way without one a GPX made of its line. */

export type Download = { name: string; file: { id: string } | null; /** Encoded: of a way without a file. */ line: string };

/** The GPX file of a way; null for a way that has neither a file nor a line. `title` names one that has no name. */
export const gpxFileOf = (route: PlanRoute | null, title: string): Download | null =>
  route === null || (route.file === null && route.line === '') ? null : { name: route.fileName ?? gpxFileName(title), file: route.file, line: route.line };

/** One of the whole list. `about` is rich: the days it is for, or what the plan says of it. */
export type ListedFile = Download & { about: string | null };

/** The GPX files of all days, with those of every version and of the other ways, then what else belongs to the plan. One that several days share is there once. */
export function filesOf({ trip, head, days }: TripPlan): ListedFile[] {
  const ways = new Map<string, { file: Download; uses: string[] }>();
  const add = (file: Download | null, use: string) => {
    if (file === null) return;
    const key = file.file?.id ?? `${file.name} ${file.line}`;
    const there = ways.get(key);
    if (there === undefined) ways.set(key, { file, uses: [use] });
    else there.uses.push(use);
  };
  for (const day of days) {
    const [title, on] = [day.title ?? trip.name, dayText(day.day)];
    add(gpxFileOf(day.route, title), on);
    for (const way of day.versions) add(gpxFileOf(way.route, way.title ?? `${title}, ${way.name}`), `${on}, ${way.name}`);
    for (const way of day.otherWays) add(gpxFileOf(way.route, `${title}, ${way.name}`), `${on}, ${way.name}`);
  }
  return [
    ...[...ways.values()].map(({ file, uses }) => ({ ...file, about: uses.join(' · ') })),
    ...head.files.filter(({ file }) => !ways.has(file.id)).map(({ name, note, file }) => ({ name, file, line: '', about: note })),
  ];
}

const ENDING = /\.[a-z][a-z0-9]{1,4}$/i;
/** In the plan a file has a title, which may have no ending: then it gets the one the file has in the hub. */
async function withEnding(token: string, name: string, id: string): Promise<string> {
  if (ENDING.test(name)) return name;
  const inHub = await getFile(token, id);
  if (inHub === null) throw new Error(`${name} is no longer in the hub.`);
  return name + (ENDING.exec(inHub.name)?.[0] ?? '');
}

/** A file of the hub to the last byte. */
export async function saveFile(token: string, { name, file, line }: Download): Promise<void> {
  if (file === null) return save(new Blob([gpxOf(name.replace(/\.gpx$/i, ''), [decoded(line)])], { type: 'application/gpx+xml' }), name);
  const whole = await withEnding(token, name, file.id);
  save(await downloadFile(token, file.id), whole);
}

function save(bytes: Blob, name: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(bytes);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

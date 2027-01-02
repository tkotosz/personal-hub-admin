import { afterEach, expect, test, vi } from 'vitest';
import type { PlanDay, PlanRoute, TripPlan } from '../api.ts';
import { filesOf, gpxFileOf } from './files.ts';
import { saveFile } from './hubFiles.ts';

const route = (more: Partial<PlanRoute>) => ({ line: 'line', fileName: null, file: null, ...more }) as PlanRoute;
const day = (number: number, more: Partial<PlanDay>) => ({ number, day: `2031-06-${String(number).padStart(2, '0')}`, title: null, route: null, versions: [], otherWays: [], ...more }) as unknown as PlanDay;

test('every way has its file with the days it is for, one that two days share is there once, and the other files come after them', () => {
  const shared = route({ fileName: 'mill.gpx', file: { id: 'f1' } });
  const plan = {
    trip: { name: 'To the mill' },
    head: { files: [{ name: 'The mill again', note: null, file: { id: 'f1' } }, { name: 'ticket.pdf', note: 'For **two**.', file: { id: 'f9' } }] },
    days: [
      day(1, { title: 'There', route: shared, versions: [{ name: 'Slow', title: null, route: route({ fileName: 'slow.gpx', file: { id: 'f2' } }) }, { name: 'Fast', title: null, route: null }] as PlanDay['versions'] }),
      day(2, { title: 'Back', route: shared, otherWays: [{ name: 'By the road', route: route({}) }, { name: 'By boat', route: route({ line: '' }) }] as PlanDay['otherWays'] }),
      day(12, { route: route({ line: 'other' }) }),
    ],
  } as unknown as TripPlan;
  expect(filesOf(plan).map(({ name, file, about }) => [name, file?.id, about])).toEqual([
    ['mill.gpx', 'f1', 'Sunday 1 June · Monday 2 June'],
    ['slow.gpx', 'f2', 'Sunday 1 June, Slow'],
    ['Back, By the road.gpx', undefined, 'Monday 2 June, By the road'],
    ['To the mill.gpx', undefined, 'Thursday 12 June'],
    ['ticket.pdf', 'f9', 'For **two**.'],
  ]);
  expect([gpxFileOf(null, 'x'), gpxFileOf(route({ line: '' }), 'x')]).toEqual([null, null]);
});

/** The hub with these files, by their ids: what they are called there. What is saved comes back. */
function hubWith(names: Record<string, string>) {
  const saved: { name: string; bytes: Blob }[] = [];
  let bytes: Blob;
  vi.stubGlobal('fetch', async (address: string, { body }: { body?: string }) => {
    if (body === undefined) return new Response(`of ${address.replace('/ids/', '')}`);
    const { id } = JSON.parse(body).variables;
    return Response.json({ data: { file: id in names ? { id, name: names[id] } : null } });
  });
  vi.stubGlobal('document', { createElement: () => ({ download: '', href: '', click() { saved.push({ name: this.download, bytes }); } }) });
  vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => { bytes = blob as Blob; return 'blob:1'; });
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  return saved;
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('a file whose title has no ending gets the one it has in the hub, and one that is gone is named', async () => {
  const saved = hubWith({ f0: 'To the mill, all of it.gpx', f9: 'ticket.pdf' });
  await saveFile('token', { name: 'To the mill, all of it', file: { id: 'f0' }, line: '' });
  await saveFile('token', { name: 'My ticket.pdf', file: { id: 'f9' }, line: '' });
  expect(saved.map(({ name }) => name)).toEqual(['To the mill, all of it.gpx', 'My ticket.pdf']);
  await expect(saveFile('token', { name: 'The boat', file: { id: 'gone' }, line: '' })).rejects.toThrow('The boat is no longer in the hub.');
});

test('a way without a file is saved as a GPX file of its line', async () => {
  const saved = hubWith({});
  await saveFile('token', { name: 'Back.gpx', file: null, line: '_p~iF~ps|U_ulLnnqC' });
  const text = await saved[0].bytes.text();
  expect([saved[0].name, text.match(/<trkpt/g)?.length, text.includes('<name>Back</name>')]).toEqual(['Back.gpx', 2, true]);
});

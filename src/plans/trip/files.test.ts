import { afterEach, expect, test, vi } from 'vitest';
import type { PlanDay, PlanRoute, TripPlan } from '../api.ts';
import { gpxFileOf, gpxFilesOf, saveAllGpx, saveFile } from './files.ts';
import { crc32, zipOf } from './zip.ts';

const route = (more: Partial<PlanRoute>) => ({ line: 'line', fileName: null, file: null, ...more }) as PlanRoute;
const day = (number: number, more: Partial<PlanDay>) => ({ number, title: null, route: null, versions: [], otherWays: [], ...more }) as unknown as PlanDay;

test('every way has its file by its day, a shared one only once, and a way without a file has its line', () => {
  const shared = route({ fileName: 'mill.gpx', file: { id: 'f1' } });
  const plan = {
    trip: { name: 'To the mill' },
    head: { files: [{ name: 'all.gpx', note: null, file: { id: 'f0' } }, { name: 'ticket.pdf', note: null, file: { id: 'f9' } }] },
    days: [
      day(1, { title: 'There', route: shared, versions: [{ name: 'Slow', title: null, route: route({ fileName: 'slow.gpx', file: { id: 'f2' } }) }, { name: 'Fast', title: null, route: null }] as PlanDay['versions'] }),
      day(2, { title: 'Back', route: shared, otherWays: [{ name: 'By the road', route: route({}) }, { name: 'By boat', route: route({ line: '' }) }] as PlanDay['otherWays'] }),
      day(12, { route: route({ line: 'other' }) }),
    ],
  } as unknown as TripPlan;
  expect(gpxFilesOf(plan).map(({ name, route: { file } }) => [name, file?.id])).toEqual([['00 all.gpx', 'f0'], ['01 mill.gpx', 'f1'], ['01 slow.gpx', 'f2'], ['02 Back, By the road.gpx', undefined], ['12 To the mill.gpx', undefined]]);
  expect([gpxFileOf(null, 'x'), gpxFileOf(route({ line: '' }), 'x')]).toEqual([null, null]);
});

/** The hub with these files, by their ids: what they are called there. One without a name is gone. What is saved comes back, with the names in a ZIP. */
function hubWith(names: Record<string, string | null>) {
  const saved: { name: string; bytes: Blob }[] = [];
  let bytes: Blob;
  vi.stubGlobal('fetch', async (address: string, { body }: { body?: string }) => {
    const id = body === undefined ? address.replace('/ids/', '') : JSON.parse(body).variables.id;
    const name = names[id] ?? null;
    if (body !== undefined) return Response.json({ data: { file: name === null ? null : { id, name } } });
    return name === null ? new Response('', { status: 404 }) : new Response(`of ${id}`);
  });
  vi.stubGlobal('document', { createElement: () => ({ download: '', href: '', click() { saved.push({ name: this.download, bytes }); } }) });
  vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => { bytes = blob as Blob; return 'blob:1'; });
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  const inZip = async () => [...Buffer.from(await saved[0].bytes.arrayBuffer()).toString('latin1').matchAll(/PK\x01\x02[\s\S]{42}([ -~]+?)(?=PK)/g)].map(([, name]) => name);
  return { saved, inZip };
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const planWith = (files: [name: string, id: string][], days: PlanDay[] = []) => ({ trip: { name: 'To the mill' }, head: { files: files.map(([name, id]) => ({ name, note: null, file: { id } })) }, days }) as unknown as TripPlan;
const gpx = (id: string, fileName: string) => route({ fileName, file: { id } });

test('a file whose title has no ending gets the one it has in the hub: in the ZIP when it is a GPX file, and saved on its own', async () => {
  const { saved, inZip } = hubWith({ f0: 'To the mill, all of it.gpx', f1: 'mill.gpx', f8: 'Boat.pdf', f9: 'ticket.pdf' });
  await saveAllGpx('token', planWith([['To the mill, all of it', 'f0'], ['Boat, 2 p.m.', 'f8'], ['ticket.pdf', 'f9']], [day(1, { route: gpx('f1', 'mill.gpx') })]));
  expect([saved[0].name, await inZip()]).toEqual(['To the mill.zip', ['00 To the mill, all of it.gpx', '01 mill.gpx']]);
  await saveFile('token', { name: 'To the mill, all of it', file: { id: 'f0' } });
  await saveFile('token', { name: 'My ticket.pdf', file: { id: 'f9' } });
  expect(saved.slice(1).map(({ name }) => name)).toEqual(['To the mill, all of it.gpx', 'My ticket.pdf']);
});

test('a slash or a colon in a title makes no folder in the ZIP', async () => {
  const { inZip } = hubWith({ f0: 'out.gpx', f1: 'mill.gpx' });
  await saveAllGpx('token', planWith([['Mon/Tue: the ride out', 'f0']], [day(1, { route: gpx('f1', 'mill\\old.GPX') })]));
  expect(await inZip()).toEqual(['00 Mon Tue the ride out.gpx', '01 mill old.gpx']);
});

test('no two files in the ZIP have one name, also when a name has a number already', async () => {
  const { inZip } = hubWith({ f1: 'day.gpx', f2: 'day (2).gpx', f3: 'day.gpx', f4: 'Day.gpx' });
  await saveAllGpx('token', planWith([], [day(1, { route: gpx('f1', 'day.gpx'), otherWays: [gpx('f2', 'day (2).gpx'), gpx('f3', 'day.gpx'), gpx('f4', 'Day.gpx')].map((one) => ({ name: 'Another', route: one })) as PlanDay['otherWays'] })]));
  expect(await inZip()).toEqual(['01 day.gpx', '01 day (2).gpx', '01 day (3).gpx', '01 Day (4).gpx']);
});

test('the ZIP has the files that arrived, and the missing ones are named', async () => {
  const plan = planWith([['The whole way', 'gone']], [day(1, { route: gpx('f1', 'there.gpx') }), day(2, { route: gpx('lost', 'back.gpx') })]);
  const some = hubWith({ f1: 'there.gpx' });
  await expect(saveAllGpx('token', plan)).rejects.toThrow(/without .*The whole way \(.+\), 02 back\.gpx \(.+\)/);
  expect(await some.inZip()).toEqual(['01 there.gpx']);
  const none = hubWith({});
  await expect(saveAllGpx('token', plan)).rejects.toThrow(/01 there\.gpx/);
  expect(none.saved).toEqual([]);
});

test('a ZIP has its files to the last byte, with their names and sums', async () => {
  expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  const files = [['01 mill.gpx', '<gpx/>'], ['02 Dömper.gpx', 'a longer text\n']].map(([name, text]) => ({ name, bytes: new TextEncoder().encode(text) }));
  const zip = Buffer.from(await zipOf(files).arrayBuffer());
  const end = zip.length - 22;
  expect([zip.readUInt32LE(end), zip.readUInt16LE(end + 10)]).toEqual([0x06054b50, 2]);
  let at = zip.readUInt32LE(end + 16);
  for (const { name, bytes } of files) {
    const [method, sum, size, nameSize, start] = [zip.readUInt16LE(at + 10), zip.readUInt32LE(at + 16), zip.readUInt32LE(at + 24), zip.readUInt16LE(at + 28), zip.readUInt32LE(at + 42)];
    expect([zip.readUInt32LE(at), method, sum, size, zip.toString('utf8', at + 46, at + 46 + nameSize)]).toEqual([0x02014b50, 0, crc32(bytes), bytes.length, name]);
    const body = start + 30 + zip.readUInt16LE(start + 26);
    expect([zip.readUInt32LE(start), zip.subarray(body, body + size).equals(Buffer.from(bytes))]).toEqual([0x04034b50, true]);
    at += 46 + nameSize;
  }
  expect(at).toBe(end);
});

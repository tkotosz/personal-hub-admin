import { expect, test } from 'vitest';
import type { PlanDay, PlanRoute, TripPlan } from '../api.ts';
import { gpxFileOf, gpxFilesOf } from './files.ts';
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

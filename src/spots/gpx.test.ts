import { describe, expect, it } from 'vitest';
import { decoded } from '../activities/polyline.ts';
import type { Coordinate } from '../activities/trackMap.ts';
import { encodedLines, fewer, gpxFileName, gpxOf, linesOf } from './gpx.ts';

const file = (content: string) => `<?xml version="1.0"?>\n<gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1">${content}</gpx>`;
const point = (tag: string, latitude: number, longitude: number) => `<${tag} lat="${latitude}" lon="${longitude}"><ele>120.5</ele><time>2026-05-01T08:00:00Z</time></${tag.split(' ')[0]}>`;

describe('a GPX file', () => {
  it('has a line for each part of its tracks, longitude first', () => {
    const track = `<trk><name>A</name><trkseg>${point('trkpt', 45, 5)}${point('trkpt', 45.1, 5.1)}</trkseg><trkseg>${point('trkpt', 46, 6)}${point('trkpt', 46.1, -6.1)}</trkseg></trk>`;
    expect(linesOf(file(track))).toEqual([[[5, 45], [5.1, 45.1]], [[6, 46], [-6.1, 46.1]]]);
    expect(encodedLines(file(track)).map(decoded)).toEqual(linesOf(file(track)));
  });

  it('gives its routes only when it has no track', () => {
    const route = `<rte><name>B</name>${point('rtept', 45, 5)}${point('rtept', 45.2, 5.2)}</rte>`;
    expect(linesOf(file(route))).toEqual([[[5, 45], [5.2, 45.2]]]);
    expect(linesOf(file(`${route}<trk><trkseg>${point('trkpt', 1, 2)}${point('trkpt', 3, 4)}</trkseg></trk>`))).toEqual([[[2, 1], [4, 3]]]);
    // a track of one point is none
    expect(linesOf(file(`${route}<trk><trkseg>${point('trkpt', 1, 2)}</trkseg></trk>`))).toEqual([[[5, 45], [5.2, 45.2]]]);
  });

  it('is read however it is written', () => {
    expect(linesOf(`<g:gpx xmlns:g="x"><g:trk><g:trkseg>\n<g:trkpt lon='5' lat='45'/><g:trkpt\n  lat = "45.1"\n  lon = "5.1" /></g:trkseg></g:trk></g:gpx>`)).toEqual([[[5, 45], [5.1, 45.1]]]);
    // the words of a name or a comment are no points
    expect(linesOf(file(`<!-- <trkseg><trkpt lat="1" lon="1"/><trkpt lat="2" lon="2"/></trkseg> --><trk><name><![CDATA[<trkseg><trkpt lat="1" lon="1"/><trkpt lat="2" lon="2"/>]]></name></trk>`))).toEqual([]);
  });

  it('may have points that are none, and places where nobody moved', () => {
    const points = [point('trkpt', 45, 5), point('trkpt', 45, 5), point('trkpt', 95, 5), '<trkpt lat="" lon="5"/>', '<trkpt lon="5"/>', point('trkpt', 45.000001, 5), point('trkpt', 45.1, 5)];
    expect(linesOf(file(`<trk><trkseg>${points.join('')}</trkseg><trkseg>${point('trkpt', 46, 6).repeat(3)}</trkseg></trk>`))).toEqual([[[5, 45], [5, 45.1]]]);
  });

  it('without a line gives none', () => {
    for (const text of ['', 'A made-up text.', file(''), file('<wpt lat="45" lon="5"/><wpt lat="46" lon="5"/>'), file('<trk><trkseg/></trk>')]) expect(encodedLines(text), text).toEqual([]);
  });
});

describe('a line with very many points', () => {
  const bends = Array.from({ length: 5000 }, (_, i): Coordinate => [5 + i * 0.0001, 45 + 0.01 * Math.sin(i / 200)]);

  it('gets simpler, and keeps its ends and its shape', () => {
    const [line] = fewer([bends], 300);
    expect(line.length).toBeLessThanOrEqual(300);
    expect(line.length).toBeGreaterThan(20);
    expect([line[0], line.at(-1)]).toEqual([bends[0], bends.at(-1)]);
    expect(Math.max(...line.map(([, north]) => north))).toBeCloseTo(45.01, 3);
  });

  it('stays as it is when it has few enough', () => {
    expect(fewer([bends], 5000)[0]).toBe(bends);
  });

  it('that ends where it starts keeps its way there', () => {
    const loop = Array.from({ length: 721 }, (_, i): Coordinate => [5 + 0.1 * Math.sin((i * Math.PI) / 360), 45 + 0.1 * Math.cos((i * Math.PI) / 360)]);
    expect(fewer([loop], 100)[0].length).toBeGreaterThan(10);
  });
});

describe('a GPX file to download', () => {
  const lines: Coordinate[][] = [[[5, 45], [5.12345, 45.1]], [[-0.00001, 0], [6, -46]]];

  it('gives the same lines when it is read again', () => {
    expect(linesOf(gpxOf('A <ride> & "back"\u0007', lines))).toEqual(lines);
  });

  it('has the name as XML wants it', () => {
    const text = gpxOf('Salt & <Smoke>\u0007', lines);
    expect(text).toContain('<trk><name>Salt &amp; &lt;Smoke&gt;</name>');
    expect(text.match(/<trkseg>/g)).toHaveLength(2);
  });

  it('is called as the place, without what a file name can not have', () => {
    expect(gpxFileName('Copper Kettle Road')).toBe('Copper Kettle Road.gpx');
    expect(gpxFileName('  ../a/b: "c"?  ')).toBe('a b c.gpx');
    expect(gpxFileName('???')).toBe('route.gpx');
    expect(gpxFileName('Château du Brouillard')).toBe('Château du Brouillard.gpx');
  });
});

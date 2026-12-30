import { encoded } from '../activities/polyline.ts';
import type { Coordinate } from '../activities/trackMap.ts';

/** GPX files, read and written on the device: without a browser's XML, so unit-tested. */

/** The hub keeps a line to 10 meters: more points than these only take longer to send. */
const MOST_POINTS = 50_000;
const METERS_PER_DEGREE = 111_195;

/** The lines of a GPX file for the service, encoded; none when there is no line in it. */
export const encodedLines = (file: string): string[] => fewer(linesOf(file), MOST_POINTS).map(encoded);

/**
 * The lines of a GPX file: its tracks, each part between two pauses a line of its own; without one its routes. Prefixes of
 * namespaces and whatever else is in the file do not matter, so what most programs write can be read.
 */
export function linesOf(file: string): Coordinate[][] {
  const tracks: Coordinate[][] = [];
  const routes: Coordinate[][] = [];
  const text = file.replace(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>/g, '');
  for (const [, tag, attributes] of text.matchAll(/<(?:[\w.-]+:)?(trkseg|trkpt|rte|rtept)(?=[\s/>])((?:[^>"']|"[^"]*"|'[^']*')*)>/g)) {
    const lines = tag.startsWith('trk') ? tracks : routes;
    if (tag === 'trkseg' || tag === 'rte') lines.push([]);
    else {
      const place = placeOf(attributes);
      if (place !== null) lines.at(-1)?.push(place);
    }
  }
  const drawn = tracks.map(moving).filter(isLine);
  return drawn.length > 0 ? drawn : routes.map(moving).filter(isLine);
}

function placeOf(attributes: string): Coordinate | null {
  const [latitude, longitude] = ['lat', 'lon'].map((name) => Number.parseFloat(new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)`).exec(attributes)?.[1] ?? ''));
  return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? [longitude, latitude] : null;
}

const isLine = (line: Coordinate[]) => line.length > 1;
const rounded = (degrees: number) => Math.round(degrees * 1e5);
/** Without the points where it stood still: a part with nothing else is no line. */
const moving = (line: Coordinate[]) => line.filter(([east, north], i) => i === 0 || rounded(east) !== rounded(line[i - 1][0]) || rounded(north) !== rounded(line[i - 1][1]));

/** The lines as they are, or simpler, as little as needed, when they have more points than `most`. */
export function fewer(lines: Coordinate[][], most: number): Coordinate[][] {
  let kept = lines;
  for (let meters = 2; meters < 5000 && kept.reduce((sum, line) => sum + line.length, 0) > most; meters *= 2) kept = lines.map((line) => simpler(line, meters));
  return kept;
}

/** The line without the points nearer to it than `meters` (Ramer, Douglas and Peucker). */
function simpler(line: Coordinate[], meters: number): Coordinate[] {
  const kept = new Set([0, line.length - 1]);
  const parts = [[0, line.length - 1]];
  for (let part = parts.pop(); part !== undefined; part = parts.pop()) {
    const [first, last] = part;
    const [west, south] = line[first];
    // on a flat map in meters around the start of the part
    const eastward = METERS_PER_DEGREE * Math.cos((south * Math.PI) / 180);
    const [dx, dy] = [(line[last][0] - west) * eastward, (line[last][1] - south) * METERS_PER_DEGREE];
    const squared = dx * dx + dy * dy;
    let [farthest, away] = [0, meters];
    for (let i = first + 1; i < last; i++) {
      const x = (line[i][0] - west) * eastward;
      const y = (line[i][1] - south) * METERS_PER_DEGREE;
      const share = squared === 0 ? 0 : Math.max(0, Math.min(1, (x * dx + y * dy) / squared));
      const distance = Math.hypot(x - share * dx, y - share * dy);
      if (distance > away) [farthest, away] = [i, distance];
    }
    if (farthest > 0) {
      kept.add(farthest);
      parts.push([first, farthest], [farthest, last]);
    }
  }
  return line.filter((_, i) => kept.has(i));
}

const NAMES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };
/** A text as XML allows it: some control characters are not, not even written otherwise. */
const escaped = (text: string) => text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>]/g, (c) => NAMES[c]);

/** A GPX file with one track, each line a part of it. */
export function gpxOf(name: string, lines: Coordinate[][]): string {
  const parts = lines.map((line) => `<trkseg>\n${line.map(([longitude, latitude]) => `<trkpt lat="${latitude.toFixed(5)}" lon="${longitude.toFixed(5)}"/>\n`).join('')}</trkseg>\n`);
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Personal Hub" xmlns="http://www.topografix.com/GPX/1/1">
<metadata><name>${escaped(name)}</name></metadata>
<trk><name>${escaped(name)}</name>
${parts.join('')}</trk>
</gpx>
`;
}

/** A name for the file, without what a phone or a computer does not allow in one. */
export const gpxFileName = (name: string): string => `${name.replace(/[\u0000-\u001f\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+/, '').slice(0, 80).trim() || 'route'}.gpx`;

import type { Coordinate } from '../activities/trackMap.ts';

/** Borders as rings, and what is worked out from them. */

export type Ring = Coordinate[];

/** Rings as polygons: an outer ring first, then its holes. A ring inside an odd number of others is a hole of the smallest of them. */
export function polygonsOf(rings: Ring[]): Ring[][] {
  const boxes = rings.map(boxOf);
  // a country has hundreds of islands: most pairs are told apart by their boxes
  const around = rings.map((ring, i) => rings.filter((other, j) => other !== ring && doMeet(boxes[i], boxes[j]) && isInside(ring, other)));
  const found = new Map<Ring, Ring[]>(rings.filter((_, i) => around[i].length % 2 === 0).map((ring) => [ring, [ring]]));
  rings.forEach((ring, i) => {
    if (around[i].length % 2 === 0) return;
    // The smallest ring around it has the most rings around itself.
    const outer = around[i].reduce((a, b) => (around[rings.indexOf(b)].length > around[rings.indexOf(a)].length ? b : a));
    found.get(outer)?.push(ring);
  });
  return [...found.values()];
}

export type Box = { west: number; south: number; east: number; north: number };

export function boxOf(ring: Ring): Box {
  const box = { west: Infinity, south: Infinity, east: -Infinity, north: -Infinity };
  for (const [x, y] of ring) {
    box.west = Math.min(box.west, x);
    box.south = Math.min(box.south, y);
    box.east = Math.max(box.east, x);
    box.north = Math.max(box.north, y);
  }
  return box;
}

/** Whether two boxes have a place in common, or are at most so many degrees apart. */
export const doMeet = (a: Box, b: Box, apart = 0): boolean =>
  a.west - apart <= b.east && b.west - apart <= a.east && a.south - apart <= b.north && b.south - apart <= a.north;

/** Whether a ring lies in another: most of its points do, as the two may share some. */
function isInside(ring: Ring, other: Ring): boolean {
  return ring.filter((point) => holds(other, point)).length * 2 > ring.length;
}

function holds(ring: Ring, [x, y]: Ring[number]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [[xi, yi], [xj, yj]] = [ring[i], ring[j]];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** The rings as lines, what two of them share only once: drawn twice, a see-through line is brighter there. */
export function linesOnce(rings: Ring[]): Ring[] {
  const drawn = new Set<string>();
  const lines: Ring[] = [];
  for (const ring of rings) {
    let line: Ring = [];
    for (let i = 0; i < ring.length; i++) {
      const ends = [ring[i], ring[(i + 1) % ring.length]];
      const [from, to] = ends.map(String);
      if (from === to) continue; // a closed ring's last corner is its first
      const key = from < to ? `${from} ${to}` : `${to} ${from}`;
      if (drawn.has(key)) {
        line = [];
        continue;
      }
      drawn.add(key);
      if (line.length === 0) lines.push((line = [ends[0]]));
      line.push(ends[1]);
    }
  }
  return lines;
}

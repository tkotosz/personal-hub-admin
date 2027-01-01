/** How the heights of a day, or of all days in a row, are laid out: pure, so unit-tested. */

/** Places along a way: how far each is, and how high. */
export type Heights = { along: number[]; heights: number[] };

/** The lines of height: where the lowest is and how far apart they are, and what is at the top of the drawing. */
export function levelsOf(heights: number[]): { from: number; to: number; step: number } {
  const lowest = heights.reduce((a, b) => Math.min(a, b));
  const highest = heights.reduce((a, b) => Math.max(a, b));
  const range = highest - lowest;
  const step = range > 1400 ? 1000 : range > 600 ? 500 : range > 220 ? 200 : 100;
  const from = Math.floor(lowest / step) * step;
  // a flat day looks flat, and there is always a second line
  return { from, to: Math.max(highest * 1.02, from + step * 1.15), step };
}

/** Kilometers between two numbers below the heights, so that each has 90 pixels or so. */
export function stepOf(kilometers: number, width: number): number {
  const each = kilometers / (width / 90);
  return each > 50 ? 100 : each > 20 ? 50 : each > 9 ? 20 : each > 4 ? 10 : each > 1.5 ? 5 : 2;
}

/** The place nearest to this many meters along the way. */
export function nearest(along: number[], meters: number): number {
  let [low, high] = [0, along.length - 1];
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (along[middle] < meters) low = middle;
    else high = middle;
  }
  return meters - along[low] <= along[high] - meters ? low : high;
}

export type Name = { x: number; text: string };
export type NameAt = Name & { left: number; row: number };
/** Names above the heights in two rows; one that fits in neither is left out. They never leave the drawing. */
export function namesAt(names: Name[], left: number, right: number): NameAt[] {
  const ends = [-Infinity, -Infinity];
  return names.flatMap((name) => {
    const width = name.text.length * 6.8;
    const start = Math.max(left, Math.min(name.x - width / 2, right - width));
    const row = ends.findIndex((end) => start > end + 8);
    if (row < 0) return [];
    ends[row] = start + width;
    return [{ ...name, left: start, row }];
  });
}

export type Part = { number: number; from: number; to: number };
/** The days one after the other, and where each of them begins and ends. */
export function joined(days: (Heights & { number: number })[]): Heights & { parts: Part[] } {
  const all: Heights & { parts: Part[] } = { along: [], heights: [], parts: [] };
  let from = 0;
  for (const { number, along, heights } of days) {
    for (const meters of along) all.along.push(from + meters);
    all.heights.push(...heights);
    const to = from + (along.at(-1) ?? 0);
    all.parts.push({ number, from, to });
    from = to;
  }
  return all;
}

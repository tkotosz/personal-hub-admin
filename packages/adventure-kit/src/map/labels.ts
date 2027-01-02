/** Where names go beside the lines they belong to: pure, so unit-tested. Everything is in pixels of the map. */
export type Point = { x: number; y: number };
export type Rect = { left: number; top: number; right: number; bottom: number };
/** `isLast`: it gets a place only after all others (`placesFor`). */
export type Label = { points: Point[]; width: number; height: number; isLast?: boolean };

/** Between the line and its name. */
const GAP = 12;
/** Between two names. */
const APART = 4;
/** The sides of a line a name can be on, the best first. */
const SIDES: [x: number, y: number][] = [[0, -1], [0, 1], [1, 0], [-1, 0], [1, -1], [-1, -1], [1, 1], [-1, 1]];

const areOver = (a: Rect, b: Rect, apart = 0): boolean => a.left < b.right + apart && b.left < a.right + apart && a.top < b.bottom + apart && b.top < a.bottom + apart;
const isIn = ({ x, y }: Point, r: Rect): boolean => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;

/** The part of a straight line that is in the room, or null. */
function partIn(from: Point, to: Point, room: Rect): [Point, Point] | null {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  let [start, end] = [0, 1];
  // for each edge: how fast the line goes out over it, and how far inside of it the line begins
  for (const [out, inside] of [[-dx, from.x - room.left], [dx, room.right - from.x], [-dy, from.y - room.top], [dy, room.bottom - from.y]]) {
    if (out === 0 && inside < 0) return null;
    if (out < 0) start = Math.max(start, inside / out);
    if (out > 0) end = Math.min(end, inside / out);
  }
  const at = (part: number): Point => ({ x: from.x + dx * part, y: from.y + dy * part });
  return start > end ? null : [at(start), at(end)];
}

/**
 * What of a line is in the room, as points at most so many pixels apart, so that none passes under a name unseen. Only there:
 * up close, a line runs on for a million pixels outside of it.
 */
export function closePoints(line: Point[], room: Rect, step = 8): Point[] {
  return line.flatMap((point, i) => {
    if (i === 0) return isIn(point, room) ? [point] : [];
    const part = partIn(line[i - 1], point, room);
    if (part === null) return [];
    const [from, to] = part;
    const parts = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / step));
    return Array.from({ length: parts }, (_, n) => ({ x: from.x + ((to.x - from.x) * (n + 1)) / parts, y: from.y + ((to.y - from.y) * (n + 1)) / parts }));
  });
}

/** Of the points of a line, no more than these are tried for a name. */
const TRIED = 60;

/**
 * A place for each name, in the order they are given: at the outermost point of its line that is in `room`, on the side where it
 * covers the least of all lines. `at` is the point it belongs to, `middle` the middle of the name. Null when there is no room
 * beside those placed before it, or nothing of its line is in sight.
 * One that `isLast` changes nothing for the others: they neither wait for it nor keep clear of its line. It may stand anywhere
 * along its line when there is no room at the outermost points.
 */
export function placesFor(labels: Label[], room: Rect): ({ at: Point; middle: Point } | null)[] {
  const [others, last] = [labels.filter((l) => !l.isLast), labels.filter((l) => l.isLast)];
  const taken: Rect[] = [];
  const placeOf = ({ points, width, height }: Label, lines: Point[], isLast: boolean) => {
    const seen = points.filter((p) => isIn(p, room));
    if (seen.length === 0) return null;
    const bestOf = (startsAt: (x: number, y: number) => Point[]) => {
      let best: { at: Point; middle: Point; rect: Rect; cost: number } | null = null;
      for (const [rank, [x, y]] of SIDES.entries()) {
        for (const at of startsAt(x, y)) {
          const middle = { x: at.x + x * (GAP + width / 2), y: at.y + y * (GAP + height / 2) };
          const rect = { left: middle.x - width / 2, right: middle.x + width / 2, top: middle.y - height / 2, bottom: middle.y + height / 2 };
          const isOutside = rect.left < room.left || rect.right > room.right || rect.top < room.top || rect.bottom > room.bottom;
          if (isOutside || taken.some((t) => areOver(rect, t, APART))) continue;
          const cost = lines.filter((p) => isIn(p, rect)).length * 2 + rank;
          if (best === null || cost < best.cost) best = { at, middle, rect, cost };
        }
      }
      return best;
    };
    const every = Math.ceil(seen.length / TRIED);
    const best = bestOf((x, y) => [seen.reduce((a, b) => (b.x * x + b.y * y > a.x * x + a.y * y ? b : a))]) ?? (isLast ? bestOf(() => seen.filter((_, i) => i % every === 0)) : null);
    if (best === null) return null;
    taken.push(best.rect);
    return { at: best.at, middle: best.middle };
  };
  const [lines, all] = [others, labels].map((some) => some.flatMap((l) => l.points));
  const places = new Map([...others.map((l) => [l, placeOf(l, lines, false)] as const), ...last.map((l) => [l, placeOf(l, all, true)] as const)]);
  return labels.map((l) => places.get(l)!);
}

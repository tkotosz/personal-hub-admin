/** Signs on a map that would cover each other: pure, so unit-tested. */

/** The middle of a sign and its size, in pixels. */
export type SignBox = { x: number; y: number; width: number; height: number };

const GAP = 3;
const STEP = 4;
/** Inward, then ever more to one side and to the other, never outward: the side of the map would cut the sign. */
const TURNS = [0, 1, -1, 2, -2, 3, -3, 4, -4].map((eighth) => (eighth * Math.PI) / 8);

const overlap = (a: SignBox, b: SignBox) => Math.abs(a.x - b.x) < (a.width + b.width) / 2 + GAP && Math.abs(a.y - b.y) < (a.height + b.height) / 2 + GAP;

/**
 * How far each sign moves so that none covers another: the first of them stays where it is, a later one goes to the nearest free
 * place toward the middle of all.
 */
export function setApart(signs: SignBox[]): [x: number, y: number][] {
  const middleOf = (side: 'x' | 'y') => signs.reduce((sum, sign) => sum + sign[side], 0) / signs.length;
  const middle = { x: middleOf('x'), y: middleOf('y') };
  const set: SignBox[] = [];
  return signs.map((sign) => {
    const inward = Math.atan2(middle.y - sign.y, middle.x - sign.x);
    for (let away = 0; ; away += STEP) {
      for (const turn of TURNS) {
        const moved = { ...sign, x: sign.x + Math.round(Math.cos(inward + turn) * away), y: sign.y + Math.round(Math.sin(inward + turn) * away) };
        if (set.some((other) => overlap(moved, other))) continue;
        set.push(moved);
        return [moved.x - sign.x, moved.y - sign.y];
      }
    }
  });
}

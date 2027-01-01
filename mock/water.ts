/** Invented lakes: water that exists nowhere, and ways around it. The mocks of personal-hub-admin and of personal-hub-site have the same file, so both show the same. */
export type Point = [latitude: number, longitude: number];
export type Water = {
  /** Closed lines. */
  outline: Point[][];
  /** Around it from one share of the way to another: 0 to 1 is once around, 1 to 0 the other way. `sway`: no two rides go quite the same way. */
  way(from: number, to: number, sway?: number): Point[];
};
type Shape = {
  at: Point;
  loopKilometers: number;
  /** How many times longer than wide. */
  stretch: number;
  /** In degrees. */
  turn: number;
  /** Another number, other bays. */
  bays: number;
  /** A dam or a bridge cuts it in two: the outline has two lines. */
  isCut?: boolean;
};

const KILOMETERS_PER_DEGREE = 111.195;
/** The way is as far from the water as this share of half the lake's width. */
const ASHORE = 0.14;

export function water({ at: [latitude, longitude], loopKilometers, stretch, turn, bays, isCut = false }: Shape): Water {
  const [cos, sin] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
  const east = KILOMETERS_PER_DEGREE * Math.cos((latitude * Math.PI) / 180);
  /** In half widths of the lake, from its middle. */
  const shore = (share: number, ashore: number): [number, number] => {
    const angle = share * 2 * Math.PI;
    const bay = 1 + 0.09 * Math.sin(3 * angle + bays) + 0.05 * Math.sin(5 * angle + 2 * bays) + (ashore === 0 ? 0.02 * Math.sin(17 * angle + bays) : 0);
    const [x, y] = [(stretch * bay + ashore) * Math.cos(angle), (bay + ashore) * Math.sin(angle)];
    return [x * cos - y * sin, x * sin + y * cos];
  };
  const steps = Math.round(60 + loopKilometers * 1.5);
  const around = Array.from({ length: steps + 1 }, (_, i) => shore(i / steps, ASHORE));
  const size = loopKilometers / around.reduce((sum, [x, y], i) => (i === 0 ? 0 : sum + Math.hypot(x - around[i - 1][0], y - around[i - 1][1])), 0);
  const placed = ([x, y]: [number, number]): Point => [latitude + (y * size) / KILOMETERS_PER_DEGREE, longitude + (x * size) / east];
  const ring = (from: number, to: number): Point[] => {
    const count = Math.round(steps * (to - from));
    const line = Array.from({ length: count + 1 }, (_, i) => placed(shore(from + ((to - from) * i) / count, 0)));
    return [...line, line[0]];
  };
  return {
    outline: isCut ? [ring(0.27, 0.73), ring(0.77, 1.23)] : [ring(0, 1)],
    way: (from, to, sway = 0) => {
      const count = Math.max(2, Math.round(steps * Math.abs(to - from)));
      return Array.from({ length: count + 1 }, (_, i) => {
        const share = from + ((to - from) * i) / count;
        return placed(shore(share, ASHORE + 0.03 * Math.sin(sway * 7 + share * 40) * Math.sign(sway)));
      });
    },
  };
}

import { useMemo, type CSSProperties } from 'react';
import { decoded } from '../map/polyline.ts';
import type { LakeWater } from './types.ts';

const KILOMETERS_PER_DEGREE = 111.195;

/** In kilometers, from the upper left corner of all that is drawn. `water` and `way` are paths of an SVG. */
export type DrawnLake = { width: number; height: number; water: string; way: string };

/** Every lake at the same scale, also one far in the north: kilometers, and not what a map makes of them. */
export function drawnLake({ outline, way }: LakeWater): DrawnLake {
  const [shores, ways] = [outline.map(decoded), way.map(decoded)];
  const all = [...shores, ...ways].flat();
  if (all.length === 0) return { width: 0, height: 0, water: '', way: '' };
  const range = (values: number[]) => values.reduce(([least, most], one) => [Math.min(least, one), Math.max(most, one)], [Infinity, -Infinity]);
  const [[west, east], [south, north]] = [range(all.map(([longitude]) => longitude)), range(all.map(([, latitude]) => latitude))];
  const perDegreeEast = KILOMETERS_PER_DEGREE * Math.cos((((south + north) / 2) * Math.PI) / 180);
  const path = (lines: typeof shores, end: string) =>
    lines.map((line) => `M${line.map(([longitude, latitude]) => `${((longitude - west) * perDegreeEast).toFixed(3)} ${((north - latitude) * KILOMETERS_PER_DEGREE).toFixed(3)}`).join('L')}${end}`).join('');
  return { width: (east - west) * perDegreeEast, height: (north - south) * KILOMETERS_PER_DEGREE, water: path(shores, 'Z'), way: path(ways, '') };
}

type Props = {
  lake: LakeWater & { sums: { count: number } };
  color: string;
  /** How long a kilometer is: pixels, or a length of CSS such as `var(--km)`. The same for all lakes that are seen together. */
  perKilometer: number | string;
};

/** A lake and the way around it, which is dashed while it is still to ride. */
export function LakeDrawing({ lake, color, perKilometer }: Props) {
  const { outline, way, sums } = lake;
  const drawn = useMemo(() => drawnLake({ outline, way }), [outline, way]);
  const length = (kilometers: number) => (typeof perKilometer === 'number' ? `${kilometers * perKilometer}px` : `calc(${kilometers.toFixed(3)} * ${perKilometer})`);
  return (
    <svg
      className={sums.count > 0 ? 'lake-drawing' : 'lake-drawing ahead'} viewBox={`0 0 ${drawn.width.toFixed(3)} ${drawn.height.toFixed(3)}`}
      style={{ '--wide': length(drawn.width), height: length(drawn.height), '--lake': color } as CSSProperties} aria-hidden="true"
    >
      <path className="water" d={drawn.water} />
      <path className="way" d={drawn.way} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

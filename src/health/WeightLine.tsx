import type { TrendPoint } from './api.ts';
import { kilograms, place } from './chart.ts';

const WIDTH = 300;
const HEIGHT = 64;

/** The weight as a line alone, for Home: its first and its last value beside it, the page has the rest. */
export function WeightLine({ points }: { points: TrendPoint[] }) {
  if (points.length < 2) return <p className="muted empty">Not enough weigh-ins in this time</p>;
  const values = points.map((p) => p.averageKilograms);
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const [first, last] = [points[0], points[points.length - 1]];
  const y = (value: number) => 6 + (high === low ? 0.5 : (high - value) / (high - low)) * (HEIGHT - 12);
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${(place(p.startsOn, first.startsOn, last.startsOn) * WIDTH).toFixed(1)} ${y(p.averageKilograms).toFixed(1)}`).join(' ');
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} width="100%" height={HEIGHT} preserveAspectRatio="none" role="img" aria-label={`From ${kilograms(first.averageKilograms)} to ${kilograms(last.averageKilograms)}`}>
        <path d={path} className="line" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="ends">
        <span>{kilograms(first.averageKilograms)}</span>
        <b>{kilograms(last.averageKilograms)}</b>
      </div>
    </div>
  );
}

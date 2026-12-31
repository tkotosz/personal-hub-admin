import { count } from '@tkotosz/adventure-kit/words';
import { counted } from '../trips/words.ts';
import type { Pace } from './way.ts';
import { kilometers } from './words.ts';

const WIDTH = 440;
const HEIGHT = 190;
const DAY_MS = 86_400_000;
const yearOf = (day: number) => new Date(day * DAY_MS).getUTCFullYear();

/** What was done over time, and on at the same pace. */
export function PaceChart({ pace, meters, end, color }: { pace: Pace; meters: number; end: string | null; color: string }) {
  const { steps, today, perOuting, outingsLeft } = pace;
  const [from, until] = [steps[0].day, pace.end];
  const done = steps.at(-1)!.meters;
  const x = (day: number) => ((day - from) / (until - from)) * WIDTH;
  const y = (m: number) => HEIGHT - (m / meters) * (HEIGHT - 14);
  const line = steps.map((s, i) => `L${x(s.day).toFixed(1)} ${y(steps[i - 1]?.meters ?? 0).toFixed(1)}L${x(s.day).toFixed(1)} ${y(s.meters).toFixed(1)}`).join('');
  const all = Array.from({ length: yearOf(until) - yearOf(from) }, (_, i) => yearOf(from) + 1 + i);
  // at most eight fit side by side
  const years = all.filter((_, i) => i % Math.ceil(all.length / 8) === 0);
  const when = yearOf(until);
  return (
    <section className="trail-pace" data-chapter={-1} aria-label="The pace">
      <h2>
        {end === null ? 'Finished' : end} in {when}, at this pace
      </h2>
      <p className="muted">
        {counted(steps.length, 'outing', 'outings')} so far, about {kilometers(perOuting)} each. The rest is about {count(outingsLeft)} more like these.
      </p>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT + 24}`} role="img" aria-label={`${kilometers(done)} so far, ${kilometers(meters)} in ${when} at this pace`}>
        {years.map((year) => {
          const at = x(Date.UTC(year, 0, 1) / DAY_MS);
          return (
            <g key={year}>
              <line x1={at} x2={at} y1={HEIGHT} y2={HEIGHT + 5} stroke="#4a4e58" />
              {at < WIDTH - 30 && <text x={at + 4} y={HEIGHT + 18}>{year}</text>}
            </g>
          );
        })}
        <line x1="0" x2={WIDTH} y1={HEIGHT} y2={HEIGHT} stroke="#33363e" />
        <line x1={x(today)} y1={y(done)} x2={WIDTH} y2={y(meters)} stroke={color} strokeWidth="2" strokeDasharray="2 6" strokeLinecap="round" />
        <path d={`M0 ${HEIGHT}${line}L${x(today).toFixed(1)} ${y(done).toFixed(1)}`} fill="none" stroke={color} strokeWidth="3" strokeLinejoin="round" />
        <circle cx={x(today)} cy={y(done)} r="5" fill="#fff" />
        {/* beside the point, or in the corner below the line when there is no room */}
        {x(today) < WIDTH - 80 ? (
          <text className="big" x={x(today) + 12} y={y(done) + 16}>{kilometers(done)}</text>
        ) : (
          <text className="big" x={WIDTH} y={y(done) + 34} textAnchor="end">{kilometers(done)}</text>
        )}
        <text className="big" x={WIDTH} y={y(meters) - 6} textAnchor="end">{kilometers(meters)}</text>
      </svg>
    </section>
  );
}

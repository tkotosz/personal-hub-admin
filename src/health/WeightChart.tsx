import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { Period, TrendPoint } from './api.ts';
import { dots, gridValues, MEASURES, monthTicks, periodName, place, type Measure } from './chart.ts';

const HEIGHT = 220;
const LEFT = 34;
const RIGHT = 12;
const TOP = 10;
const BOTTOM = 24;

/** The drawing's width: the box's own, so that text and lines keep their size on every screen. */
function useWidth(): [React.RefObject<HTMLDivElement | null>, number] {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(340);
  useEffect(() => {
    if (box.current === null) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(200, entry.contentRect.width)));
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);
  return [box, width];
}

/**
 * One measure over time as a line, with its own scale (it does not start at zero: a weight's
 * changes would not show). A finger, the mouse or the arrow keys pick a point and read it.
 */
export function WeightChart({ points, by, measure }: { points: TrendPoint[]; by: Period; measure: Measure }) {
  const [box, width] = useWidth();
  const [picked, setPicked] = useState<number | null>(null);
  const { label, unit } = MEASURES[measure];
  const all = dots(points, measure);
  useEffect(() => setPicked(null), [points, measure]);
  if (all.length === 0) return <p className="muted empty">Nothing measured in this time.</p>;

  const values = all.map((d) => d.value);
  const grid = gridValues(Math.min(...values), Math.max(...values));
  const [first, last] = [all[0].day, all[all.length - 1].day];
  const x = (day: string) => LEFT + place(day, first, last) * (width - LEFT - RIGHT);
  const y = (value: number) => TOP + (1 - (value - grid[0]) / (grid[grid.length - 1] - grid[0])) * (HEIGHT - TOP - BOTTOM);
  const path = all.map((d, i) => `${i === 0 ? 'M' : 'L'}${x(d.day).toFixed(1)} ${y(d.value).toFixed(1)}`).join(' ');
  // between two renders the points may have become fewer
  const at = picked === null ? null : (all[picked] ?? null);

  const pick = (event: PointerEvent<SVGSVGElement>) => {
    const px = event.clientX - event.currentTarget.getBoundingClientRect().left;
    setPicked(all.reduce((best, d, i) => (Math.abs(x(d.day) - px) < Math.abs(x(all[best].day) - px) ? i : best), 0));
  };
  const onKey = (event: KeyboardEvent) => {
    const moved = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (moved === undefined) return;
    event.preventDefault();
    setPicked((now) => Math.min(all.length - 1, Math.max(0, now === null ? all.length - 1 : now + moved)));
  };

  return (
    <div className="chart" ref={box}>
      <svg
        width={width}
        height={HEIGHT}
        role="img"
        tabIndex={0}
        aria-label={`${label} from ${periodName(first, by)} to ${periodName(last, by)}: ${values[0].toFixed(1)} to ${values[values.length - 1].toFixed(1)} ${unit}`}
        onPointerDown={pick}
        onPointerMove={pick}
        onPointerLeave={(event) => event.pointerType === 'mouse' && setPicked(null)}
        onKeyDown={onKey}
        onBlur={() => setPicked(null)}
      >
        {grid.map((value) => (
          <g key={value}>
            <line x1={LEFT} x2={width - RIGHT} y1={y(value)} y2={y(value)} className="gridline" />
            <text x={LEFT - 6} y={y(value) + 3.5} textAnchor="end">
              {value}
            </text>
          </g>
        ))}
        {monthTicks(first, last, Math.floor((width - LEFT) / 52)).map((tick) => (
          <text key={tick.day} x={x(tick.day)} y={HEIGHT - 6} textAnchor="middle">
            {tick.label}
          </text>
        ))}
        {all.length > 1 && <path d={path} className="line" />}
        {all.length === 1 && <circle cx={x(first)} cy={y(values[0])} r="4" className="dot" />}
        {at !== null && (
          <>
            <line x1={x(at.day)} x2={x(at.day)} y1={TOP} y2={HEIGHT - BOTTOM} className="crosshair" />
            <circle cx={x(at.day)} cy={y(at.value)} r="4.5" className="dot" />
          </>
        )}
      </svg>
      {at !== null && (
        // on the side of the chart the point is not on, so that a finger does not hide it
        <div className="tip" role="status" style={x(at.day) < width / 2 ? { right: RIGHT } : { left: LEFT }}>
          <b>
            {at.value.toFixed(1)} {unit}
          </b>
          <span>{periodName(at.day, by)}</span>
          {measure === 'weight' && at.point.count > 1 && (
            <span>
              {at.point.lowestKilograms.toFixed(1)} to {at.point.highestKilograms.toFixed(1)}, {at.point.count} times
            </span>
          )}
        </div>
      )}
    </div>
  );
}

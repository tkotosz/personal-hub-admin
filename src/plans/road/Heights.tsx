import { count } from '@tkotosz/adventure-kit/words';
import { useLayoutEffect, useRef, useState } from 'react';
import type { PlanRoute } from '../api.ts';

const LEFT = 44;
const RIGHT = 16;
const LETTER = 7.2;

/** The heights of a way with its towns and where it is unpaved. `at`: the kilometer one is at, marked with its height; null when it is not known. */
export function Heights({ route, at }: { route: PlanRoute; at: number | null }) {
  const box = useRef<HTMLDivElement>(null);
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const element = box.current!;
    const measure = () => setSize({ width: element.clientWidth, height: element.clientHeight });
    measure();
    const watching = new ResizeObserver(measure);
    watching.observe(element);
    return () => watching.disconnect();
  }, []);

  const { heights } = route;
  const along = route.alongMeters.map((meters) => meters / 1000);
  const length = along.at(-1) ?? 0;
  const [low, high] = [Math.min(...heights), Math.max(...heights)];
  const gap = high - low > 1400 ? 1000 : high - low > 600 ? 500 : high - low > 220 ? 200 : 100;
  const bottom = height - 30;
  const top = route.towns.length > 0 ? 44 : 26;
  const from = Math.floor(low / gap) * gap;
  const to = Math.max(high * 1.02, from + gap * 1.15);
  const x = (km: number) => LEFT + (km / length) * (width - LEFT - RIGHT);
  const y = (meters: number) => bottom - ((meters - from) / (to - from)) * (bottom - top);
  const nearest = (km: number) => along.reduce((best, one, i) => (Math.abs(one - km) < Math.abs(along[best] - km) ? i : best), 0);
  const line = along.map((km, i) => `${x(km).toFixed(1)} ${y(heights[i]).toFixed(1)}`).join('L');

  const perMark = length / (width / 90);
  const step = perMark > 20 ? 50 : perMark > 9 ? 20 : perMark > 4 ? 10 : 5;
  const marks = Array.from({ length: Math.ceil(length / step) }, (_, i) => i * step).filter((km) => km < length - step * 0.3);
  const grid = Array.from({ length: Math.floor((to - from) / gap) + 1 }, (_, i) => from + i * gap);

  // two rows of names; what has no room in either is left out
  const ends = [-99, -99];
  const towns = route.towns.flatMap(({ name, alongMeters }) => {
    const wide = name.length * LETTER;
    const left = Math.min(Math.max(x(alongMeters / 1000) - wide / 2, LEFT), width - RIGHT - wide);
    const row = ends.findIndex((end) => left > end + 8);
    if (row < 0) return [];
    ends[row] = left + wide;
    return [{ name, left, row, km: alongMeters / 1000 }];
  });
  const here = at === null ? null : nearest(at);

  return (
    <div className="heights" ref={box}>
      {width > 0 && length > 0 && (
        <>
          <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Heights from ${count(low)} to ${count(high)} m`}>
            {grid.map((meters) => (
              <g key={meters}>
                <path d={`M${LEFT} ${y(meters)}H${width - RIGHT}`} stroke="var(--line)" />
                <text x={LEFT - 7} y={y(meters) + 4} textAnchor="end">
                  {count(meters)}
                </text>
              </g>
            ))}
            <path d={`M${x(0)} ${bottom}L${line}L${x(length)} ${bottom}Z`} fill="var(--c)" fillOpacity=".17" stroke="none" />
            <path d={`M${line}`} stroke="var(--c)" strokeWidth="2" />
            {route.unpaved.map(({ fromMeters, toMeters }) => (
              <rect key={fromMeters} x={x(fromMeters / 1000)} y={bottom + 3} width={Math.max(1.5, x(toMeters / 1000) - x(fromMeters / 1000))} height="5" fill="var(--ground)" stroke="none" />
            ))}
            {marks.map((km) => (
              <text key={km} x={x(km)} y={height - 6} textAnchor={km === 0 ? 'start' : 'middle'}>
                {km === 0 ? 'km 0' : km}
              </text>
            ))}
            {towns.map(({ name, left, row, km }) => (
              <g key={`${name} ${km}`}>
                <text className="town" x={left} y={13 + row * 15}>
                  {name}
                </text>
                <path d={`M${x(km)} ${17 + row * 15}V${y(heights[nearest(km)]) - 3}`} stroke="var(--muted)" strokeOpacity=".5" strokeWidth="1" />
              </g>
            ))}
            {here !== null && <path d={`M${x(along[here])} ${top - 12}V${bottom + 8}`} stroke="var(--text)" strokeWidth="2" />}
          </svg>
          {here !== null && (
            <span className="tip" style={{ left: `clamp(46px, ${x(along[here])}px, ${width - 46}px)` }}>
              km {Math.round(along[here])}, {count(heights[here])} m
            </span>
          )}
        </>
      )}
    </div>
  );
}

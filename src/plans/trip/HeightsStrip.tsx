import { count } from '@tkotosz/adventure-kit/words';
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import type { PlanStretch, PlanTown } from '../api.ts';
import { levelsOf, namesAt, nearest, stepOf, type Heights, type Part } from './heights.ts';

export type Dot = { meters: number; color: string };
type Props = {
  of: Heights;
  /** Stretches without asphalt, as bars below. */
  unpaved?: PlanStretch[];
  towns?: PlanTown[];
  dots?: Dot[];
  /** The days, when it is the whole trip: then they stand below it, and no kilometers. `label`: under it; `about`: what the cursor says. */
  parts?: (Part & { label: string; about: string })[];
  /** How far the place under the pointer is, null when there is none. */
  onPoint?: (meters: number | null) => void;
  onPick?: (meters: number) => void;
};

const [LEFT, RIGHT, BELOW] = [44, 16, 30];

/** The heights along a way, with its towns, what is along it and where it is not paved. For the eye: everything in it is in the text, too. */
export function HeightsStrip({ of, unpaved = [], towns = [], dots = [], parts, onPoint, onPick }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 });
  const [pointed, setPointed] = useState<number | null>(null);
  useEffect(() => {
    const resized = new ResizeObserver(([entry]) => setSize({ width: Math.round(entry.contentRect.width), height: Math.round(entry.contentRect.height) }));
    resized.observe(box.current!);
    return () => resized.disconnect();
  }, []);

  const meters = Math.max(1, of.along.at(-1) ?? 0);
  const top = towns.length > 0 ? 44 : 26;
  const bottom = height - BELOW;
  const levels = useMemo(() => levelsOf(of.heights), [of]);
  const x = (at: number) => LEFT + (at / meters) * (width - LEFT - RIGHT);
  const y = (high: number) => bottom - ((high - levels.from) / (levels.to - levels.from)) * (bottom - top);
  const heightAt = (at: number) => of.heights[nearest(of.along, at)];

  // drawn again with the size and the content, not with every step of the mouse
  const drawing = useMemo(() => {
    if (width === 0) return null;
    const line = of.along.map((at, i) => `${x(at).toFixed(1)} ${y(of.heights[i]).toFixed(1)}`).join('L');
    const step = stepOf(meters / 1000, width);
    return (
      <>
        {Array.from({ length: Math.floor((levels.to - levels.from) / levels.step) + 1 }, (_, i) => levels.from + i * levels.step).map((level) => (
          <g key={level}>
            <path className="plan-level" d={`M${LEFT} ${y(level)}H${width - RIGHT}`} />
            <text x={LEFT - 7} y={y(level) + 4} textAnchor="end">{count(level)}</text>
          </g>
        ))}
        <path className="plan-ground" d={`M${x(0)} ${bottom}L${line}L${x(meters)} ${bottom}Z`} />
        <path className="plan-line" d={`M${line}`} />
        {unpaved.map(({ fromMeters, toMeters }) => (
          <rect key={fromMeters} className="plan-unpaved" x={x(fromMeters)} y={bottom + 3} width={Math.max(1.5, x(toMeters) - x(fromMeters))} height={5} />
        ))}
        {parts === undefined &&
          Array.from({ length: Math.ceil(meters / 1000 / step) }, (_, i) => i * step)
            .filter((kilometer) => kilometer === 0 || kilometer < meters / 1000 - step * 0.3)
            .map((kilometer) => (
              <text key={kilometer} x={x(kilometer * 1000)} y={height - 6} textAnchor={kilometer === 0 ? 'start' : 'middle'}>{kilometer === 0 ? 'km 0' : kilometer}</text>
            ))}
        {parts?.map(({ number, from, to, label }) => (
          <g key={number}>
            <path className="plan-level" d={`M${x(from)} ${top - 16}V${bottom}`} />
            {x(to) - x(from) >= 42 && <text className="loud" x={(x(from) + x(to)) / 2} y={height - 9} textAnchor="middle">{label}</text>}
          </g>
        ))}
        {namesAt(towns.map(({ alongMeters, name }) => ({ x: x(alongMeters), text: name })), LEFT, width - RIGHT).map(({ x: at, text, left, row }, i) => (
          <g key={i}>
            <text className="loud" x={left} y={13 + row * 15}>{text}</text>
            <path className="plan-town" d={`M${at} ${17 + row * 15}V${y(heightAt(((at - LEFT) / (width - LEFT - RIGHT)) * meters)) - 3}`} />
          </g>
        ))}
        {dots.map(({ meters: at, color }, i) => (
          <circle key={i} className="plan-dot" cx={x(at)} cy={y(heightAt(at))} r={3.5} fill={color} />
        ))}
      </>
    );
  }, [of, unpaved, towns, dots, parts, width, height]);

  const at = (e: PointerEvent | React.MouseEvent) => {
    const share = (e.clientX - box.current!.getBoundingClientRect().left - LEFT) / (width - LEFT - RIGHT);
    return Math.max(0, Math.min(1, share)) * meters;
  };
  const point = (to: number | null) => {
    setPointed(to);
    onPoint?.(to);
  };
  const place = pointed === null ? null : nearest(of.along, pointed);
  const about = () => {
    if (pointed === null || place === null) return '';
    const part = parts?.find(({ to }) => pointed <= to);
    const high = `${count(of.heights[place])} m`;
    if (part !== undefined) return `${part.about}, ${high}`;
    return `km ${Math.round(pointed / 1000)}, ${high}${unpaved.some(({ fromMeters, toMeters }) => pointed >= fromMeters && pointed <= toMeters) ? ', unpaved' : ''}`;
  };
  const share = place === null ? 0 : x(of.along[place]) / width;

  return (
    <div ref={box} className={onPick === undefined ? 'plan-heights' : 'plan-heights leads'} aria-hidden="true" onPointerMove={(e) => point(at(e))} onPointerLeave={() => point(null)} onClick={(e) => onPick?.(at(e))}>
      <svg viewBox={`0 0 ${width} ${height}`}>
        {drawing}
        {place !== null && <path className="plan-cursor" d={`M${x(of.along[place])} ${top - 12}V${bottom + 8}`} />}
      </svg>
      {place !== null && (
        // never beyond the edges: as much of it is left of the place as of the drawing
        <span className="plan-place" style={{ left: `${share * 100}%`, translate: `-${share * 100}%` }}>
          {about()}
        </span>
      )}
    </div>
  );
}

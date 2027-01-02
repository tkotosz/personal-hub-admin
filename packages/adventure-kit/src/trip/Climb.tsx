import { useId, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { count } from '../words/format.ts';
import { clock } from '../words/weather.ts';
import { heightAt, staysBelow, timesBelow, type Spot, type Top, type Way } from './way.ts';
import { farOn } from './words.ts';

type Props = {
  way: Way;
  top: Top;
  /** The first town. */
  start: string | null;
  /** The moments of the day with a place on the way. */
  spots: Spot[];
  /** The one that is read. */
  read: number | null;
  timeZone: string | undefined;
  /** The place under the mouse or the finger, in meters from the start; null: none is. */
  onPoint: (meters: number | null) => void;
  onMoment: (moment: number) => void;
};

/** Of the height of the picture: the lowest place still has some ground under it. */
const GROUND = 9;
/** Between a place and the words above it, in pixels. */
const ABOVE = 12;

/** The heights of the day from its start to its end, as a trail has them: with the names of where it began and of its top, its times below, and the way to each. */
export function Climb({ way, top, start, spots, read, timeZone, onPoint, onMoment }: Props) {
  const shape = useRef<HTMLDivElement>(null);
  const startName = useRef<HTMLSpanElement>(null);
  const topName = useRef<HTMLSpanElement>(null);
  const color = useId();
  /** Of the drawing, in pixels. */
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 });
  const [names, setNames] = useState({ start: 0, high: 0, top: 0 });
  const [pointed, setPointed] = useState<number | null>(null);
  useLayoutEffect(() => {
    const measure = () => setSize({ width: shape.current!.clientWidth, height: shape.current!.clientHeight });
    measure();
    const resized = new ResizeObserver(measure);
    resized.observe(shape.current!);
    return () => resized.disconnect();
  }, []);
  useLayoutEffect(() => {
    // they are not there while a place is pointed at
    if (startName.current !== null && topName.current !== null) setNames({ start: startName.current.offsetWidth, high: startName.current.offsetHeight, top: topName.current.offsetWidth });
  }, [width, start, top]);

  const point = (meters: number | null) => {
    setPointed(meters);
    onPoint(meters);
  };
  const metersAt = (e: MouseEvent) => {
    const { left, width: wide } = shape.current!.getBoundingClientRect();
    return Math.min(1, Math.max(0, (e.clientX - left) / wide)) * way.meters;
  };
  /** To the moment that is nearest to where it was clicked. */
  const open = (e: MouseEvent) => {
    if (spots.length === 0 || (e.target as Element).closest('button') !== null) return;
    const meters = metersAt(e);
    onMoment(spots.reduce((best, spot) => (Math.abs(spot.meters - meters) < Math.abs(best.meters - meters) ? spot : best)).moment);
  };

  const level = (meters: number) => 100 - GROUND - ((meters - way.lowest) / (way.highest - way.lowest)) * (100 - GROUND);
  const lines = useMemo(
    () => way.parts.filter((p) => p.heights.length > 0).map((p) => p.heights.map((h, i) => `${(((p.startsAt + (i / (p.heights.length - 1)) * p.meters) / way.meters) * 1000).toFixed(1)} ${(level(h) * 10).toFixed(1)}`)),
    [way],
  );
  const times = useMemo(() => timesBelow(spots, way, width), [spots, way, width]);
  const share = (meters: number) => `${(100 * meters) / way.meters}%`;
  /** Never beyond the edges: as much of it is left of the place as of the way. */
  const within = (meters: number) => ({ left: share(meters), translate: `-${share(meters)}` });
  const first = heightAt(way, 0);
  /** Its name stands on the line, also when the summit is a little higher or lower. */
  const topHeight = heightAt(way, top.meters) ?? way.highest;
  const pixels = (meters: number) => (meters / (way.highest - way.lowest)) * (1 - GROUND / 100) * height;
  /** Whether the line, or the name of the top, would run through the name of the start: then it is left out. */
  const isCrossed = (from: number) => {
    const isTopNear = (top.meters / way.meters) * (width - names.top) < names.start && pixels(topHeight - from) < names.high;
    return isTopNear || !staysBelow(way, from + ABOVE / pixels(1), (names.start / width) * way.meters);
  };
  const hasStart = first !== null && (height === 0 || !isCrossed(first));
  const shown = pointed ?? spots.find((s) => s.moment === read)?.meters ?? null;
  const pointedHeight = pointed === null ? null : heightAt(way, pointed);
  const says = [...(first === null ? [] : [`${count(first)} m at the start`]), `${count(top.height)} m ${top.name === null ? 'at the highest place' : `on ${top.name}`}`, `${farOn(way.meters, way.meters)} in all`].join(', ');

  return (
    <div className="trail-strip trip-climb" role="group" aria-label="The day along the way" onPointerMove={(e) => point(metersAt(e))} onPointerLeave={() => point(null)} onClick={open}>
      <div ref={shape} className="trip-climb-shape" role="img" aria-label={`Heights along the way: ${says}`}>
        <svg viewBox="0 0 1000 1000" preserveAspectRatio="none">
          <defs>
            <linearGradient id={color} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="1000">
              <stop offset="0" stopColor="var(--day)" stopOpacity=".95" />
              <stop offset="1" stopColor="var(--day)" stopOpacity=".5" />
            </linearGradient>
          </defs>
          {lines.map((points, i) => (
            <path key={i} fill={`url(#${color})`} d={`M${points[0].split(' ')[0]} 1000L${points.join('L')}L${points.at(-1)!.split(' ')[0]} 1000Z`} />
          ))}
        </svg>
        {pointed === null && (
          <>
            <span ref={startName} className="trip-climb-name" style={{ bottom: `${100 - level(first ?? way.lowest)}%`, visibility: hasStart ? undefined : 'hidden' }}>
              {start} <b>{count(first ?? way.lowest)} m</b>
            </span>
            <span ref={topName} className="trip-climb-name is-top" style={{ ...within(top.meters), bottom: `${100 - level(topHeight)}%` }}>
              {top.name} <b>{count(top.height)} m</b>
            </span>
          </>
        )}
      </div>
      {shown !== null && <i className="trail-cursor" style={{ left: share(shown) }} />}
      {pointed !== null && (
        <span className="trail-place" style={within(pointed)}>
          {[farOn(way.meters, pointed), ...(pointedHeight === null ? [] : [`${count(pointedHeight)} m`])].join(', ')}
        </span>
      )}
      <div className="trail-marks">
        {times.map(({ moment, at, left }) => (
          <button key={moment} type="button" className="done" style={{ left }} aria-label={`The day at ${clock(at, timeZone!)}`} aria-pressed={moment === read} onClick={() => onMoment(moment)}>
            {clock(at, timeZone!)}
          </button>
        ))}
      </div>
    </div>
  );
}

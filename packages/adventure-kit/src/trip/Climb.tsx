import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { Picture, type PhotoShown } from '../ui/pictures.tsx';
import { kilometers } from '../words/adventures.ts';
import { count } from '../words/format.ts';
import { grouped, heightAt, type Top, type Way } from './way.ts';

type Props = {
  way: Way;
  top: Top;
  /** The first town. */
  start: string | null;
  photos: PhotoShown[];
  mainId: string | null | undefined;
  /** The place under the mouse or the finger, in meters from the start; null: none is. */
  onPoint: (meters: number | null) => void;
  onPhotos: (ids: string[]) => void;
};

/** Of the height of the picture: the lowest place still has some ground under it. */
const GROUND = 9;

/** The heights of the whole day across the page, with the names of where it began and of its top, and the photos below where they were taken. */
export function Climb({ way, top, start, photos, mainId, onPoint, onPhotos }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const shape = useRef<HTMLDivElement>(null);
  const color = useId();
  const [width, setWidth] = useState(0);
  const [pointed, setPointed] = useState<number | null>(null);
  useLayoutEffect(() => {
    const element = box.current!;
    setWidth(element.clientWidth);
    const resized = new ResizeObserver(() => setWidth(element.clientWidth));
    resized.observe(element);
    return () => resized.disconnect();
  }, []);

  const point = (meters: number | null) => {
    setPointed(meters);
    onPoint(meters);
  };
  const pointAt = (e: PointerEvent) => {
    const { left, width: wide } = shape.current!.getBoundingClientRect();
    point(Math.min(1, Math.max(0, (e.clientX - left) / wide)) * way.meters);
  };
  // after a touch it stays until the next one elsewhere
  const isPointed = pointed !== null;
  const end = useRef(point);
  end.current = point;
  useEffect(() => {
    if (!isPointed) return;
    const elsewhere = (e: Event) => !shape.current!.contains(e.target as Node) && end.current(null);
    addEventListener('pointerdown', elsewhere);
    return () => removeEventListener('pointerdown', elsewhere);
  }, [isPointed]);

  const level = (height: number) => 100 - GROUND - ((height - way.lowest) / (way.highest - way.lowest)) * (100 - GROUND);
  const lines = useMemo(
    () => way.parts.filter((p) => p.heights.length > 0).map((p) => p.heights.map((h, i) => `${(((p.startsAt + (i / (p.heights.length - 1)) * p.meters) / way.meters) * 1000).toFixed(1)} ${(level(h) * 10).toFixed(1)}`)),
    [way],
  );
  const share = (meters: number) => `${(100 * meters) / way.meters}%`;
  /** Never beyond the edges: as much of it is left of the place as of the way. */
  const within = (meters: number) => ({ left: share(meters), translate: `-${share(meters)}` });
  const first = heightAt(way, 0);
  const startWords = [start, first === null ? null : `${count(first)} m`];
  // the two names would meet: that of the start stands below
  const isStartBelow = top.meters < 0.35 * way.meters || (first !== null && level(first) < 50);
  const groups = useMemo(() => grouped(photos, way, width), [photos, way, width]);
  const pointedHeight = pointed === null ? null : heightAt(way, pointed);
  const says = [...(first === null ? [] : [`${count(first)} m at the start`]), `${count(top.height)} m ${top.name === null ? 'at the highest place' : `on ${top.name}`}`, `${kilometers(way.meters)} in all`].join(', ');

  return (
    <div ref={box} className="trip-climb">
      <div
        ref={shape}
        className="trip-climb-shape"
        role="img"
        aria-label={`Heights along the way: ${says}`}
        onPointerDown={pointAt}
        onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons > 0) && pointAt(e)}
        onPointerLeave={(e) => e.pointerType === 'mouse' && point(null)}
        // the page is scrolled
        onPointerCancel={() => point(null)}
      >
        <div>
          <svg viewBox="0 0 1000 1000" preserveAspectRatio="none">
            <defs>
              <linearGradient id={color} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="1000">
                <stop offset="0" stopColor="var(--day)" stopOpacity=".85" />
                <stop offset="1" stopColor="var(--day)" stopOpacity=".28" />
              </linearGradient>
            </defs>
            {lines.map((points, i) => (
              <path key={i} fill={`url(#${color})`} d={`M${points[0].split(' ')[0]} 1000L${points.join('L')}L${points.at(-1)!.split(' ')[0]} 1000Z`} />
            ))}
            {lines.map((points, i) => (
              <path key={i} className="trip-climb-line" d={`M${points.join('L')}`} />
            ))}
          </svg>
          {groups.map(({ meters }) => (
            <i key={meters} className="trip-climb-stem" style={{ left: share(meters), top: `${level(heightAt(way, meters) ?? way.lowest)}%` }} />
          ))}
          {first !== null && <i className="trip-climb-dot" style={{ ...within(0), top: `${level(first)}%` }} />}
          <i className="trip-climb-dot" style={{ ...within(top.meters), top: `${level(top.height > way.highest ? way.highest : top.height)}%` }} />
          {pointed === null ? (
            <>
              {!isStartBelow && (
                <span className="trip-climb-name" style={{ bottom: `${100 - level(first ?? way.lowest)}%` }}>
                  {startWords[0]}
                  <b>{startWords[1]}</b>
                </span>
              )}
              <span className="trip-climb-name is-top" style={{ ...within(top.meters), bottom: '100%', textAlign: top.meters > 0.65 * way.meters ? 'right' : top.meters < 0.35 * way.meters ? 'left' : 'center' }}>
                {top.name}
                <b>{count(top.height)} m</b>
              </span>
            </>
          ) : (
            <>
              <i className="trip-climb-cursor" style={{ left: share(pointed) }} />
              {pointedHeight !== null && <i className="trip-climb-dot" style={{ left: share(pointed), translate: '-50%', top: `${level(pointedHeight)}%` }} />}
              <span className="trip-climb-name is-here" style={{ ...within(pointed), bottom: '100%' }}>
                <b>{[kilometers(pointed), ...(pointedHeight === null ? [] : [`${count(pointedHeight)} m`])].join(', ')}</b>
              </span>
            </>
          )}
        </div>
      </div>
      <div className="trip-climb-ends">
        <span>{['0 km', ...(isStartBelow ? startWords : [])].filter((word) => word !== null).join(' · ')}</span>
        <span>{kilometers(way.meters)}</span>
      </div>
      {groups.length > 0 && (
        <div className="trip-climb-photos">
          <svg aria-hidden="true">
            {groups.map(({ left, meters }) => (
              <line key={meters} x1={(meters / way.meters) * width} y1="0" x2={left} y2="34" />
            ))}
          </svg>
          {groups.map((group) => {
            const all = group.photos.length;
            return (
              <button key={group.photos[0].id} type="button" style={{ left: group.left }} aria-label={all === 1 ? 'Photo' : `${all} photos`} onClick={() => onPhotos(group.photos.map((p) => p.id))}>
                <Picture photo={group.photos.find((p) => p.id === mainId) ?? group.photos[0]} alt="" />
                {all > 1 && <em>{all}</em>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

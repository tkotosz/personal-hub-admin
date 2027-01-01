import { useEffect, useMemo, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { kilometers } from '../words/adventures.ts';
import { count } from '../words/format.ts';
import type { TrailOnMap } from './trailMap.ts';
import { columnsOf, spotAt, type Spot, type StageOnWay, type Way } from './way.ts';
import { whereText } from './words.ts';

type Props = {
  way: Way;
  color: string;
  /** The numbers of the stages that are read. */
  lit: number[];
  /** The numbers of the stages that are planned. */
  planned: number[];
  doneMeters: number;
  /** `walked` or `ridden`. */
  doneWord: string;
  onMap: RefObject<TrailOnMap | null>;
  onStage: (number: number) => void;
};

/** The heights of the whole trail from its start to its end: what was done in its color, and the way to every stage. */
export function Strip({ way, color, lit, planned, doneMeters, doneWord, onMap, onStage }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [pointed, setPointed] = useState<Spot | null>(null);
  useEffect(() => {
    const resized = new ResizeObserver(([entry]) => setSize({ width: Math.round(entry.contentRect.width), height: Math.round(entry.contentRect.height) }));
    resized.observe(canvas.current!);
    return () => resized.disconnect();
  }, []);
  const columns = useMemo(() => columnsOf(way, size.width), [way, size.width]);

  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context || size.width === 0) return;
    const { width, height } = size;
    canvas.current!.width = width * devicePixelRatio;
    canvas.current!.height = height * devicePixelRatio;
    context.scale(devicePixelRatio, devicePixelRatio);
    // room above for what is under the mouse
    const head = Math.min(26, height * 0.25);
    columns.forEach(({ height: meters, stage, isWalked }, x) => {
      // a thin gap where a stage begins
      if (x > 0 && columns[x - 1].stage !== stage) return;
      const isLit = lit.includes(stage.number);
      context.globalAlpha = isWalked && lit.length > 0 && !isLit ? 0.5 : 1;
      // what is planned has stripes in the color of what is done
      const isStripe = x % 4 === 0 && planned.includes(stage.number);
      context.fillStyle = isWalked || isStripe ? color : isLit ? '#c9cdd6' : '#3b3f49';
      // the lowest place still has some ground under it
      const tall = 4 + ((meters - way.lowest) / (way.highest - way.lowest)) * (height - head - 4);
      context.fillRect(x, height - tall, 1, tall);
    });
  }, [columns, size, lit, planned, color, way]);

  const at = (e: PointerEvent | React.MouseEvent) => {
    const { left, width } = box.current!.getBoundingClientRect();
    return spotAt(way, ((e.clientX - left) / width) * way.meters);
  };
  const point = (spot: Spot | null) => {
    setPointed(spot);
    onMap.current?.dot(spot === null ? null : spot.stage.line[spot.point]);
  };
  const share = (meters: number) => `${(100 * meters) / way.meters}%`;
  /** Over a place, and never beyond the edges: as much of the label is left of the place as of the trail. */
  const within = (meters: number) => ({ left: share(meters), translate: `-${share(meters)}` });
  const [firstDone, lastDone] = [way.stages.find((s) => s.isDone), way.stages.findLast((s) => s.isDone)];
  const middle = firstDone && lastDone ? (firstDone.startsAt + lastDone.startsAt + lastDone.distanceMeters) / 2 : null;

  return (
    <div
      ref={box}
      className="trail-strip"
      role="group"
      aria-label="Stages"
      onPointerMove={(e) => point(at(e))}
      onPointerLeave={() => point(null)}
      onClick={(e) => (e.target as Element).closest('button') === null && onStage(at(e).stage.number)}
    >
      <canvas ref={canvas} aria-hidden="true" />
      <div className="trail-marks">
        {way.stages.map((s) => (
          <Mark key={s.number} stage={s} isLit={lit.includes(s.number)} isPlanned={planned.includes(s.number)} left={share(s.startsAt)} width={share(s.distanceMeters)} onStage={onStage} />
        ))}
      </div>
      {pointed === null && middle !== null && (
        <span className="trail-so-far" style={within(middle)}>
          {kilometers(doneMeters)} {doneWord}
        </span>
      )}
      {pointed !== null && (
        <>
          <i className="trail-cursor" style={{ left: share(pointed.meters) }} />
          <span className="trail-place" style={within(pointed.meters)}>
            {whereText(way, pointed)}, {count(pointed.stage.heights[pointed.point])} m. {way.stages[0].number === 1 && `Stage ${pointed.stage.number}: `}
            {pointed.stage.name}
          </span>
        </>
      )}
    </div>
  );
}

function Mark({ stage, isLit, isPlanned, left, width, onStage }: { stage: StageOnWay; isLit: boolean; isPlanned: boolean; left: string; width: string; onStage: (number: number) => void }) {
  return (
    <button type="button" className={stage.isDone ? 'done' : isPlanned ? 'planned' : ''} style={{ left, width }} aria-label={`Stage ${stage.number}, ${stage.name}${isPlanned ? ', planned' : ''}`} aria-pressed={isLit} onClick={() => onStage(stage.number)}>
      {stage.number}
    </button>
  );
}

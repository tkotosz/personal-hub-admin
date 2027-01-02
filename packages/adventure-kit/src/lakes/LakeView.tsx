import { Fragment, useCallback, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { decoded } from '../map/polyline.ts';
import type { OnMap } from '../map/types.ts';
import { MapCredits } from '../ui/Credits.tsx';
import { Facts } from '../ui/Facts.tsx';
import { Gallery } from '../ui/Gallery.tsx';
import { useFullScreen } from '../ui/MapFrame.tsx';
import { PicturesFrom, type Pictures } from '../ui/pictures.tsx';
import { useOver } from '../ui/useOver.ts';
import { useReading } from '../ui/useReading.ts';
import { useStay } from '../ui/useStay.ts';
import { Viewer } from '../ui/Viewer.tsx';
import { spanOf } from '../words/adventures.ts';
import { LAKE_COLOR } from './colors.ts';
import { LakePage } from './LakePage.tsx';
import { LakesMap, pointsOf, wayOnMap } from './LakesMap.tsx';
import type { LakeShown, LapOf, LapPhotoOf, LapShown } from './types.ts';
import { aboutLake, lakeFacts, lapLabel, lapText, lapTime, slidesOf } from './words.ts';

/** What only the owner has on a lake. */
export type LakeTools<T extends LakeShown = LakeShown> = {
  /** What a lap is known by, whatever else comes into the lake. */
  lapKey(lap: LapOf<T>): string;
  /** Of the lap that was touched, such as its photos, and that it was no lap. */
  underLap(lap: LapOf<T>): ReactNode;
  /** Below the title and the line of text. */
  underHead: ReactNode;
  /** Below the laps and their photos: what was no lap. */
  leftOut: ReactNode;
};

type Props<T extends LakeShown> = {
  lake: T;
  /** Such as Around Mirror Lake. */
  title: string;
  pictures: Pictures<LapPhotoOf<T>>;
  /** Over the page: the way back, and for the owner what is done with the lake. */
  bar: ReactNode;
  /** Null for everyone else: then there is nothing of the owner's. */
  tools: LakeTools<T> | null;
  /** Its color where the app shows it elsewhere, too. */
  color?: string;
  /** Below the credits. */
  foot?: ReactNode;
};

/**
 * One lake with every time it was ridden around: a bar for each lap, what there is to say of the one that is touched, and their photos.
 * The map shows that lap, or the one whose photos are read: what was done last counts. The name over its photos is marked.
 */
export function LakeView<T extends LakeShown>({ lake, title, pictures, bar, tools, color = LAKE_COLOR, foot }: Props<T>) {
  const { isWide, ...full } = useFullScreen(false);
  const page = useRef<HTMLDivElement>(null);
  const stuck = useRef<HTMLDivElement>(null);
  const [touched, setTouched] = useState<string | null>(null);
  const [read, setRead] = useState<string | null>(null);
  /** How often the map was asked for the whole lake again. */
  const [asked, setAsked] = useState(0);
  const [viewed, view, closeViewer] = useOver<string>();

  const laps = useMemo(() => lake.laps.map((lap: LapOf<T>, i) => ({ lap, key: tools === null ? String(i) : tools.lapKey(lap) })), [lake.laps, tools === null]);
  const lineAt = useCallback(() => (stuck.current?.offsetHeight ?? 0) + innerHeight * 0.2, []);
  const stay = useStay();
  useReading(
    page,
    lineAt,
    (at) => {
      if (!stay.isOn()) setRead(at === null ? null : (laps[at]?.key ?? null));
    },
    'chapter',
  );
  const touch = (key: string, bar: HTMLElement) => {
    const { top } = bar.getBoundingClientRect();
    flushSync(() => {
      setTouched(key === touched ? null : key);
      setRead(null);
    });
    // the bar stays under the finger when the words of another lap go from above it, and its own words come into the window
    scrollBy({ top: bar.getBoundingClientRect().top - top, behavior: 'instant' });
    page.current?.querySelector('article.lake-lap')?.scrollIntoView({ behavior: 'instant', block: 'nearest' });
    stay.begin(null);
  };

  // a single one is the way that is drawn, and all there is to tell
  const isOne = laps.length === 1;
  const open = isOne ? laps[0] : laps.find(({ key }) => key === touched);
  const onMap = isOne ? undefined : (laps.find(({ key }) => key === read) ?? open);
  const content = useMemo((): OnMap => {
    const way = { id: 'way', name: title, note: null, color, ...wayOnMap(lake) };
    // white and over the way, which steps back
    const lap = onMap && { id: 'lap', name: onMap.lap.name, note: null, color: '#ffffff', done: onMap.lap.route.map(decoded), ahead: [] };
    return { adventures: { adventures: lap === undefined ? [way] : [way, lap], unlit: lap === undefined ? [] : ['way'], hasLabels: false, onOpen: () => undefined } };
  }, [lake, title, color, onMap]);
  const focus = useMemo(() => ({ key: `${onMap?.key} ${asked}`, points: [...pointsOf(lake), ...(onMap?.lap.route ?? []).flatMap(decoded)] }), [lake, onMap, asked]);

  const words = open !== undefined && (
    <article className="lake-lap" aria-label={open.lap.name}>
      <b>{open.lap.name}</b>
      <p>{lapText(open.lap)}</p>
      {open.lap.notFastestBecause !== null && <p>* {open.lap.notFastestBecause}</p>}
      {tools?.underLap(open.lap)}
    </article>
  );
  const hint = laps.length > 1 && <p className="lake-lap">Time in the saddle. Touch a lap to see it on the map.{laps.some(({ lap }) => lap.notFastestBecause !== null) && ' * It does not count as the fastest.'}</p>;
  const map = <LakesMap content={content} focus={focus} isWide={isWide} full={full} label="Map of the lake" whole={{ says: 'Whole lake', isPart: false, onWhole: () => setAsked(asked + 1) }} />;
  return (
    <PicturesFrom pictures={pictures}>
      <LakePage className="lake" page={page} stuck={stuck} isWide={isWide} color={color} bar={bar} map={map}>
        <h1>{title}</h1>
        {lake.text !== null && <p className="trail-text">{lake.text}</p>}
        <p className="trail-about">{lake.sums.count === 0 ? `${aboutLake(lake)} Still to ride.` : aboutLake(lake)}</p>
        {tools?.underHead}
        {lake.sums.count > 0 && <Facts facts={lakeFacts(lake.sums)} className="trail-facts" />}
        {/* on the phone the end of the bars may be below the window: there the words are right below the bar that is touched */}
        {!isWide && hint}
        {laps.length > 1 && <Laps laps={laps} touched={open?.key} onTouch={touch} words={isWide ? null : words} />}
        {(isWide || isOne) && (words || hint)}
        {laps.map(({ lap, key }, at) => lap.photos.length > 0 && (
          <section key={key} data-chapter={at} aria-label={`Photos of ${lap.name}`} aria-current={key === onMap?.key || undefined}>
            <h2>{lap.name}</h2>
            <p className="trail-about">{spanOf(lap.from, lap.to)}</p>
            <Gallery photos={lap.photos} mainId={undefined} isWide={isWide} onPhoto={({ id }) => view(id)} />
          </section>
        ))}
        {tools?.leftOut}
        <MapCredits also="shores" />
        {foot}
      </LakePage>
      {viewed !== null && <Viewer of="lake" slides={slidesOf(lake.laps)} first={viewed} coverId={null} tools={null} onClose={closeViewer} />}
    </PicturesFrom>
  );
}

type LapsProps = { laps: { lap: LapShown; key: string }[]; touched: string | undefined; onTouch: (key: string, bar: HTMLElement) => void; /** Below the one that is touched. */ words: ReactNode };

/** A bar for each lap, as long as it took, the first one first. */
function Laps({ laps, touched, onTouch, words }: LapsProps) {
  const longest = Math.max(1, ...laps.map(({ lap }) => lap.durationSeconds));
  const yearOf = (at: number) => laps[at]?.lap.from.slice(0, 4);
  return (
    <div className="lake-laps" role="group" aria-label="The laps">
      {laps.map(({ lap, key }, i) => (
        <Fragment key={key}>
          <button type="button" className={lap.isFastest ? 'fastest' : undefined} aria-label={lapLabel(lap)} aria-pressed={key === touched} onClick={({ currentTarget }) => onTouch(key, currentTarget)}>
            <span>{yearOf(i) !== yearOf(i - 1) && yearOf(i)}</span>
            <i style={{ '--part': lap.durationSeconds / longest } as CSSProperties} />
            <span>{lapTime(lap)}</span>
          </button>
          {key === touched && words}
        </Fragment>
      ))}
    </div>
  );
}

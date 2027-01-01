import { useCallback, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { decoded } from '../map/polyline.ts';
import type { PhotoOnMap } from '../map/types.ts';
import { Credits } from '../ui/Credits.tsx';
import { Facts } from '../ui/Facts.tsx';
import { useFullScreen } from '../ui/MapFrame.tsx';
import { locatedOf, PicturesFrom, type PhotoShown, type Pictures } from '../ui/pictures.tsx';
import { useOver } from '../ui/useOver.ts';
import { useReading } from '../ui/useReading.ts';
import { Viewer, type PhotoTools } from '../ui/Viewer.tsx';
import { WithLinks } from '../ui/WithLinks.tsx';
import { counted, kilometers, percent, TRAIL_COLORS } from '../words/adventures.ts';
import { today } from '../words/days.ts';
import { count } from '../words/format.ts';
import { ChapterView, NO_CHAPTER } from './Chapter.tsx';
import { PaceChart } from './PaceChart.tsx';
import { Strip } from './Strip.tsx';
import type { Look, OnTrailMap, TrailOnMap } from './trailMap.ts';
import { TrailMap } from './TrailMap.tsx';
import type { OutingOf, OutingShown, StageShown, TrailPhotoOf, TrailShown } from './types.ts';
import { chaptersOf, climbAhead, doneMetersOf, doneShares, goesOnAt, nextStage, paceOf, spotAt, stampsOf, wayOf, type StageOnWay } from './way.ts';
import { DONE_WORD, endOf, factsOf, POINTS_PASSED, shapeOf, slidesOf, STAMPS } from './words.ts';

/** The activity the owner is asked about that is shown on the map, and the way to show another, or none. */
export type Showing = { shown: string | null; onShow: (id: string | null) => void };

/** What only the owner has on a trail: what stands below an outing, what is asked about, and what is done with a photo. */
export type TrailTools<T extends TrailShown = TrailShown> = PhotoTools & {
  /** What an outing is known by, whatever else comes into the trail. */
  outingKey(outing: OutingOf<T>): string;
  underOuting(outing: OutingOf<T>): ReactNode;
  asked: {
    /** What may be part of the trail; each can be shown on the map. */
    routes: { id: string; route: string[] }[];
    /** Above the chapters. */
    likely(showing: Showing): ReactNode;
    /** Below everything else. */
    others(showing: Showing): ReactNode;
  };
};

type Props<T extends TrailShown> = {
  trail: T;
  pictures: Pictures<TrailPhotoOf<T>>;
  /** Over the page: the way back, and for the owner what is done with the trail. */
  bar: ReactNode;
  /** Null for everyone else: then there is no button, form, link or word of the owner's. */
  tools: TrailTools<T> | null;
  /** Its color where the app shows it elsewhere, too; else the one all trails of its kind have. */
  color?: string;
  /** What is planned on it, for the owner only: everyone else's page leaves it out. `stages`: their numbers; `part` tells about it. */
  planned?: { stages: number[]; part: ReactNode };
  /** Below the credits. */
  foot?: ReactNode;
};

const NOTHING_ASKED: TrailTools['asked']['routes'] = [];
const NOTHING_PLANNED: number[] = [];

/**
 * A trail on one page: how far it is, what comes next, what was done in the order of the stages, and what is ahead. The heights of the
 * whole trail are the way around. On a phone they and the map stay on top; on wide screens the map is on the right and the
 * heights are at the bottom.
 */
export function TrailView<T extends TrailShown>({ trail, pictures, bar, tools, color = TRAIL_COLORS[trail.kind], planned, foot }: Props<T>) {
  const { isWide, ...full } = useFullScreen(true);
  const [chosen, setLook] = useState<Look>(null);
  const [viewed, view, closeViewer] = useOver<{ ids: string[]; first: string }>();
  const page = useRef<HTMLDivElement>(null);
  const stuck = useRef<HTMLDivElement>(null);
  const onMap = useRef<TrailOnMap | null>(null);

  const plannedStages = planned?.stages ?? NOTHING_PLANNED;

  const way = useMemo(() => wayOf(trail.stages), [trail.stages]);
  const chapters = useMemo(() => chaptersOf(way, trail.outings), [way, trail.outings]);
  const next = nextStage(way, trail.outings);
  const ahead = way.stages.filter((s) => !s.isDone);
  const stamps = useMemo(() => stampsOf(chapters, trail.stamps), [chapters, trail.stamps]);
  // the owner's trail changes while it is open; everyone else's outings are known by their place
  const keys = useMemo(() => new Map<OutingShown, string>(trail.outings.map((o, i) => [o, tools === null ? String(i) : tools.outingKey(o)])), [trail.outings, tools === null]);
  const keyOf = (outing: OutingShown): string => keys.get(outing)!;
  const chapterWith = (outing: string) => chapters.find((c) => c.outings.some((o) => keyOf(o) === outing));
  const asked = tools?.asked.routes ?? NOTHING_ASKED;
  // an answer or another line may have taken away what was looked at
  const isThere = (one: NonNullable<Look>) =>
    one.what === 'chapter' ? chapterWith(one.outing) !== undefined : one.what === 'stage' ? way.stages.some((s) => s.number === one.number) : asked.some((a) => a.id === one.id);
  const look = chosen !== null && isThere(chosen) ? chosen : null;
  const read = look?.what === 'chapter' ? chapterWith(look.outing) : undefined;

  const lineAt = useCallback(() => (stuck.current?.offsetHeight ?? 0) + innerHeight * 0.2, []);
  const goTo = useReading(
    page,
    lineAt,
    (at) => {
      const chapter = at === null ? undefined : chapters[at];
      if (chapter === undefined) setLook((now) => (now?.what === 'chapter' ? null : now)); // between the chapters the map stays with what was asked for there
      else if (chapter !== read) setLook({ what: 'chapter', outing: keyOf(chapter.outings.at(-1)!) });
    },
    'chapter',
  );
  /** To a stage from the heights, the map or a list. One without a chapter has no place of its own but in the list. */
  const openStage = (number: number) => {
    const at = chapters.findIndex((c) => c.stages.some((s) => s.number === number));
    if (at !== -1) {
      // the map may have been moved away from it
      if (chapters[at] === read) onMap.current?.show(look);
      return goTo(at);
    }
    setLook({ what: 'stage', number });
    if (!isWide) page.current?.querySelector(`[data-ahead="${number}"]`)?.scrollIntoView({ block: 'start' });
  };
  /** From the map, whose numbers go when a chapter is read: the focus goes along. */
  const openFromMap = (number: number) => {
    openStage(number);
    const at = chapters.findIndex((c) => c.stages.some((s) => s.number === number));
    page.current?.querySelector<HTMLElement>(`[data-chapter="${at}"].trail-chapter`)?.focus({ preventScroll: true });
  };
  const showWhole = () => {
    setLook(null);
    goTo(null);
  };

  const content = useMemo((): OnTrailMap => {
    const isBegun = trail.stages.some((s) => s.doneParts.length > 0);
    const spot = next === null || !isBegun ? null : spotAt(way, goesOnAt(next));
    return {
      color,
      stages: way.stages,
      stamps: trail.stamps,
      chapters: chapters.map((c) => ({ outings: c.outings.map((o) => keys.get(o)!), numbers: c.stages.map((s) => s.number), photos: photosOnMap(c.outings, pictures) })),
      here: spot && spot.stage.line[spot.point],
      asked: new Map(asked.map((a) => [a.id, a.route.map(decoded).filter((line) => line.length > 1)])),
    };
  }, [way, chapters, keys, trail, asked, next, color, pictures]);
  const lit = useMemo(() => (look?.what === 'stage' ? [look.number] : (read?.stages.map((s) => s.number) ?? [])), [look, read]);
  const showing: Showing = { shown: look?.what === 'asked' ? look.id : null, onShow: (id) => setLook(id === null ? null : { what: 'asked', id }) };
  const stampWords = tools === null ? POINTS_PASSED : STAMPS;
  const facts = factsOf(trail, stampWords);
  const pace = paceOf(trail, today());
  const allPhotos = chapters.flatMap((c) => c.outings.flatMap((o) => o.photos.map((p) => ({ ...p, day: o.day, isMain: p.photo.id === o.mainPhotoId }))));

  const map = <TrailMap content={content} look={look} isWide={isWide} full={full} onMap={onMap} onStage={openFromMap} onWhole={showWhole} onPhotos={(ids) => view({ ids, first: ids[0] })} />;
  const strip = <Strip way={way} color={color} lit={lit} planned={plannedStages} doneMeters={trail.doneMeters} doneWord={DONE_WORD[trail.kind]} onMap={onMap} onStage={openStage} />;
  const story = (
    <main>
      {isWide && bar}
      <h1>{trail.name}</h1>
      {trail.text !== null && (
        <p className="trail-text">
          <WithLinks text={trail.text} />
        </p>
      )}
      <HowFar trail={trail} planned={plannedStages} />
      {facts.length > 0 && <Facts facts={facts} className="trail-facts" />}
      {next === null ? <p className="trail-finished">All of it is done.</p> : <Next stage={next} onStage={openStage} />}
      {planned?.part}
      {tools?.asked.likely(showing)}
      {chapters.map((c, at) => (
        <ChapterView
          key={keyOf(c.outings[0])}
          chapter={c}
          at={at}
          stamps={stamps.get(c) ?? []}
          stampWords={stampWords}
          isWide={isWide}
          keyOf={keyOf}
          underOuting={tools === null ? null : (outing) => tools.underOuting(outing)}
          onPhoto={(first) => view({ ids: c.outings.flatMap((o) => o.photos.map((p) => p.photo.id)), first })}
        />
      ))}
      {pace !== null && <PaceChart pace={pace} meters={trail.distanceMeters} end={endOf(way)} color={color} />}
      {ahead.length > 0 && <Ahead stages={ahead} isAll={ahead.length === way.stages.length} lit={lit} planned={plannedStages} onStage={openStage} />}
      {tools?.asked.others(showing)}
      <Credits />
      {foot}
    </main>
  );

  return (
    <PicturesFrom pictures={pictures}>
      <div ref={page} className={isWide ? 'trail wide' : 'trail phone'} style={{ '--trail': color } as CSSProperties}>
        {!isWide && (
          <div ref={stuck} className="trail-stuck">
            {bar}
            {map}
            {strip}
          </div>
        )}
        {story}
        {isWide && (
          <>
            <aside>{map}</aside>
            {strip}
          </>
        )}
        {viewed !== null && <Viewer of="trail" slides={slidesOf(allPhotos.filter((p) => viewed.ids.includes(p.photo.id)), way, trail.timeZone)} first={viewed.first} coverId={trail.cover?.id ?? null} tools={tools} onClose={closeViewer} />}
      </div>
    </PicturesFrom>
  );
}

const photosOnMap = (outings: OutingShown[], pictures: Pictures<PhotoShown>): PhotoOnMap[] =>
  locatedOf(outings.flatMap((o) => o.photos.map((p) => p.photo)), pictures);

function HowFar({ trail, planned }: { trail: TrailShown; planned: number[] }) {
  const { doneMeters, distanceMeters, officialMeters, stages } = trail;
  return (
    <>
      <div className="trail-done">
        <b>{percent(doneMeters, distanceMeters)}</b>
        <span>
          {count(doneMeters / 1000)} of {kilometers(distanceMeters)}
          {officialMeters !== null && ` (officially ${count(officialMeters / 1000)})`}
          <br />
          {count(stages.filter((s) => s.isDone).length)} of {counted(stages.length, 'stage', 'stages')}
        </span>
      </div>
      <StageBar stages={stages} planned={planned} />
    </>
  );
}

/** The whole trail in one row, a piece for each stage, as long as the stage is. The words above it say the same. */
function StageBar({ stages, planned }: { stages: StageShown[]; planned: number[] }) {
  return (
    <div className="trail-stages" aria-hidden="true">
      {stages.map((s) => (
        <span key={s.number} className={planned.includes(s.number) ? 'planned' : undefined} style={{ flexGrow: s.distanceMeters }}>
          {doneShares(s).map(({ from, to }) => (
            <i key={from} style={{ left: `${from * 100}%`, width: `${(to - from) * 100}%` }} />
          ))}
        </span>
      ))}
    </div>
  );
}

const aboutStage = (stage: StageOnWay): string => {
  const done = doneMetersOf(stage);
  return `${kilometers(stage.distanceMeters)}, ${count(stage.climbMeters)} m up${done >= 1000 ? `, ${kilometers(done)} of it done` : ''}`;
};

function Heights({ stage }: { stage: StageOnWay }) {
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path d={shapeOf(stage.heights)} />
    </svg>
  );
}

function Next({ stage, onStage }: { stage: StageOnWay; onStage: (number: number) => void }) {
  return (
    <button type="button" className="trail-next" onClick={() => onStage(stage.number)}>
      <small>Next, stage {stage.number}</small>
      <strong>{stage.name}</strong>
      <small>{aboutStage(stage)}</small>
      <Heights stage={stage} />
    </button>
  );
}

function Ahead({ stages, isAll, lit, planned, onStage }: { stages: StageOnWay[]; isAll: boolean; lit: number[]; planned: number[]; onStage: (number: number) => void }) {
  const left = stages.reduce((sum, s) => sum + s.distanceMeters - doneMetersOf(s), 0);
  return (
    <section className="trail-ahead" data-chapter={NO_CHAPTER} aria-label="Still to come">
      <h2>{isAll ? 'The stages' : 'Still to come'}</h2>
      <p className="muted">
        {counted(stages.length, 'stage', 'stages')}, {kilometers(left)} and {count(stages.reduce((sum, s) => sum + climbAhead(s), 0))} m up
      </p>
      {stages.map((s) => (
        <button key={s.number} type="button" data-ahead={s.number} aria-pressed={lit.includes(s.number)} onClick={() => onStage(s.number)}>
          <span>{s.number}</span>
          <span>
            {s.name}
            {planned.includes(s.number) && <small>Planned</small>}
          </span>
          <Heights stage={s} />
          <span>{kilometers(s.distanceMeters - doneMetersOf(s))}</span>
        </button>
      ))}
    </section>
  );
}

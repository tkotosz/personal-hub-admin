import { useCallback, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { decoded } from '../activities/polyline.ts';
import { Pictures, type LoadPicture } from '../trips/pictures.tsx';
import { Credits } from '../trips/TripView.tsx';
import { useReading } from '../trips/useReading.ts';
import { Viewer, type PhotoTools, type Slide } from '../trips/Viewer.tsx';
import { counted } from '../trips/words.ts';
import { shortDay, today } from '../ui/days.ts';
import { count } from '../ui/format.ts';
import { useOver } from '../ui/useOver.ts';
import { WithLinks } from '../ui/WithLinks.tsx';
import { clock } from '../weather/words.ts';
import type { Trail, TrailPhoto, TrailStage } from './api.ts';
import { Asked, Others, type AskedTools } from './Asked.tsx';
import { ChapterView, NO_CHAPTER, type ChapterTools } from './Chapter.tsx';
import { PaceChart } from './PaceChart.tsx';
import { Strip } from './Strip.tsx';
import type { Look, OnTrailMap, TrailOnMap } from './trailMap.ts';
import { TrailMap } from './TrailMap.tsx';
import { chaptersOf, climbAhead, doneMetersOf, doneShares, goesOnAt, nextStage, paceOf, spotAt, stampsOf, wayOf, type StageOnWay, type Way } from './way.ts';
import { COLORS, dayIn, DONE_WORD, endOf, factsOf, kilometers, percent, shapeOf, whereText } from './words.ts';

const wide = matchMedia('(min-width: 900px)');
const onWidth = (changed: () => void) => {
  wide.addEventListener('change', changed);
  return () => wide.removeEventListener('change', changed);
};

type Tools = AskedTools & ChapterTools & PhotoTools;

/**
 * A trail on one page: how far it is, what comes next, what was done in the order of the stages, and what is ahead. The heights of the
 * whole trail are the way around. On a phone they and the map stay on top; on wide screens the map is on the right and the
 * heights are at the bottom.
 */
export function TrailView({ trail, load, bar, tools }: { trail: Trail; load: LoadPicture; bar: ReactNode; tools: Tools }) {
  const isWide = useSyncExternalStore(onWidth, () => wide.matches);
  const [chosen, setLook] = useState<Look>(null);
  const [viewed, view, closeViewer] = useOver<{ ids: string[]; first: string }>();
  const page = useRef<HTMLDivElement>(null);
  const stuck = useRef<HTMLDivElement>(null);
  const onMap = useRef<TrailOnMap | null>(null);

  const way = useMemo(() => wayOf(trail.stages), [trail.stages]);
  const chapters = useMemo(() => chaptersOf(way, trail.outings), [way, trail.outings]);
  const next = nextStage(way, trail.outings);
  const ahead = way.stages.filter((s) => !s.isDone);
  const color = COLORS[trail.kind];
  const stamps = useMemo(() => stampsOf(chapters, trail.stamps), [chapters, trail.stamps]);
  const chapterWith = (outing: string) => chapters.find((c) => c.outings.some((o) => o.activity.id === outing));
  // an answer or another line may have taken away what was looked at
  const isThere = (one: NonNullable<Look>) =>
    one.what === 'chapter' ? chapterWith(one.outing) !== undefined : one.what === 'stage' ? way.stages.some((s) => s.number === one.number) : trail.asked.some((a) => a.id === one.id);
  const look = chosen !== null && isThere(chosen) ? chosen : null;
  const read = look?.what === 'chapter' ? chapterWith(look.outing) : undefined;

  const lineAt = useCallback(() => (stuck.current?.offsetHeight ?? 0) + innerHeight * 0.2, []);
  const goTo = useReading(
    page,
    lineAt,
    (at) => {
      const chapter = at === null ? undefined : chapters[at];
      if (chapter === undefined) setLook((now) => (now?.what === 'chapter' ? null : now)); // between the chapters the map stays with what was asked for there
      else if (chapter !== read) setLook({ what: 'chapter', outing: chapter.outings.at(-1)!.activity.id });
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
  const show = (id: string | null) => setLook(id === null ? null : { what: 'asked', id });

  const content = useMemo((): OnTrailMap => {
    const isBegun = trail.stages.some((s) => s.doneParts.length > 0);
    const spot = next === null || !isBegun ? null : spotAt(way, goesOnAt(next));
    return {
      color,
      stages: way.stages,
      stamps: trail.stamps,
      chapters: chapters.map((c) => ({ outings: c.outings.map((o) => o.activity.id), numbers: c.stages.map((s) => s.number), photos: c.outings.flatMap((o) => o.photos).flatMap(located) })),
      here: spot && spot.stage.line[spot.point],
      asked: new Map(trail.asked.map((a) => [a.id, a.route.map(decoded).filter((line) => line.length > 1)])),
    };
  }, [way, chapters, trail, next, color]);
  const lit = useMemo(() => (look?.what === 'stage' ? [look.number] : (read?.stages.map((s) => s.number) ?? [])), [look, read]);
  const [likely, others] = [trail.asked.filter((a) => a.isLikely), trail.asked.filter((a) => !a.isLikely)];
  const asking = { tools, shown: look?.what === 'asked' ? look.id : null, onShow: show };
  const pace = paceOf(trail, today());
  const allPhotos = chapters.flatMap((c) => c.outings.flatMap((o) => o.photos));

  const map = <TrailMap content={content} look={look} isWide={isWide} onMap={onMap} onStage={openFromMap} onWhole={showWhole} onPhotos={(ids) => view({ ids, first: ids[0] })} />;
  const strip = <Strip way={way} color={color} lit={lit} doneMeters={trail.doneMeters} doneWord={DONE_WORD[trail.kind]} onMap={onMap} onStage={openStage} />;
  const story = (
    <main>
      {isWide && bar}
      <h1>{trail.name}</h1>
      {trail.text !== null && (
        <p className="trail-text">
          <WithLinks text={trail.text} />
        </p>
      )}
      <HowFar trail={trail} />
      {next === null ? <p className="trail-finished">All of it is done.</p> : <Next stage={next} onStage={openStage} />}
      <Asked asked={likely} {...asking} />
      {chapters.map((c, at) => (
        <ChapterView key={c.outings[0].activity.id} chapter={c} at={at} stamps={stamps.get(c) ?? []} coverId={trail.cover?.id ?? null} tools={tools} onPhoto={(first) => view({ ids: c.outings.flatMap((o) => o.photos.map((p) => p.photo.id)), first })} />
      ))}
      {pace !== null && <PaceChart pace={pace} meters={trail.distanceMeters} end={endOf(way)} color={color} />}
      {ahead.length > 0 && <Ahead stages={ahead} isAll={ahead.length === way.stages.length} lit={lit} onStage={openStage} />}
      <Others asked={others} declined={trail.declined} timeZone={trail.timeZone} {...asking} />
      <Credits />
    </main>
  );

  return (
    <Pictures load={load}>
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
    </Pictures>
  );
}

const located = ({ photo: { id, thumbnail, position } }: TrailPhoto) => (position === null ? [] : [{ id, thumbnail, at: [position.longitude, position.latitude] as [number, number] }]);

/** `Stage 2, km 34, Fri 1 May at 09:12` */
function slidesOf(photos: TrailPhoto[], way: Way, timeZone: string): Slide[] {
  return photos.map(({ photo, stage, alongMeters }) => {
    const on = way.stages.find((s) => s.number === stage);
    const where = on === undefined || alongMeters === null ? '' : `${way.stages[0].number === 1 ? `Stage ${stage}, ` : ''}${whereText(way, { stage: on, meters: alongMeters })}, `;
    const day = dayIn(timeZone, photo.takenAt);
    return { photo, about: `${where}${shortDay(day)} ${day.slice(0, 4)} at ${clock(photo.takenAt, timeZone)}` };
  });
}

function HowFar({ trail }: { trail: Trail }) {
  const { doneMeters, distanceMeters, officialMeters, stages } = trail;
  const facts = factsOf(trail);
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
      <StageBar stages={stages} />
      {facts.length > 0 && (
        <div className="trail-facts">
          {facts.map((f) => (
            <div key={f.text}>
              <b>{f.number}</b>
              <span>{f.text}</span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

/** The whole trail in one row, a piece for each stage, as long as the stage is. The words above it say the same. */
function StageBar({ stages }: { stages: TrailStage[] }) {
  return (
    <div className="trail-stages" aria-hidden="true">
      {stages.map((s) => (
        <span key={s.number} style={{ flexGrow: s.distanceMeters }}>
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

function Ahead({ stages, isAll, lit, onStage }: { stages: StageOnWay[]; isAll: boolean; lit: number[]; onStage: (number: number) => void }) {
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
          <span>{s.name}</span>
          <Heights stage={s} />
          <span>{kilometers(s.distanceMeters - doneMetersOf(s))}</span>
        </button>
      ))}
    </section>
  );
}

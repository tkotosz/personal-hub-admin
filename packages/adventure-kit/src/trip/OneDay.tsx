import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Credits } from '../ui/Credits.tsx';
import { Facts } from '../ui/Facts.tsx';
import { ICONS } from '../ui/icons.tsx';
import { useFullScreen } from '../ui/MapFrame.tsx';
import { PicturesFrom } from '../ui/pictures.tsx';
import { useOver } from '../ui/useOver.ts';
import { useReading } from '../ui/useReading.ts';
import { Viewer } from '../ui/Viewer.tsx';
import { WithLinks } from '../ui/WithLinks.tsx';
import { spanOf } from '../words/adventures.ts';
import { sportName } from '../words/format.ts';
import { Climb } from './Climb.tsx';
import { Clock } from './Clock.tsx';
import { Places } from './Day.tsx';
import { dayColor } from './dayColors.ts';
import { TripMap } from './TripMap.tsx';
import type { TripOnMap } from './tripMap.ts';
import type { TripProps } from './TripView.tsx';
import type { TripShown } from './types.ts';
import { momentsOf, placeAt, spotsOf, topOf, wayOf } from './way.ts';
import { numbersOfOneDay, slidesOf, summitsOf, weatherOf } from './words.ts';

const NOTHING: string[] = [];
const ignore = () => {};
const COLOR = { '--trail': dayColor(1), '--day': dayColor(1) } as CSSProperties;

/**
 * A trip of one day, laid out as a trail is (../trail/trail.css): in place of the stages it has the day by the clock. On wide screens that is
 * on the left, the map on the right and the heights at the bottom; on a phone the map and the heights stay on top. The moment that is read
 * is marked on both.
 */
export function OneDay<T extends TripShown>({ trip, pictures, bar, tools, foot, planned }: TripProps<T>) {
  const { isWide, ...full } = useFullScreen(true);
  const [viewed, view, closeViewer] = useOver<{ ids: string[]; first: string }>();
  /** The moment that is read: its place in the list. */
  const [read, setRead] = useState<number | null>(null);
  const page = useRef<HTMLDivElement>(null);
  const stuck = useRef<HTMLDivElement>(null);
  const onMap = useRef<TripOnMap>(null);
  const day = trip.days[0];
  const way = useMemo(() => wayOf(day), [day]);
  const top = useMemo(() => way && topOf(way, day.summits), [way, day]);
  const moments = useMemo(() => momentsOf(day, trip.timeZone), [day, trip.timeZone]);
  const spots = useMemo(() => (way === null ? [] : spotsOf(moments, way)), [moments, way]);
  const lineAt = useCallback(() => (stuck.current?.offsetHeight ?? 0) + innerHeight * 0.2, []);
  const goTo = useReading(page, lineAt, setRead, 'chapter');
  const readAt = spots.find((s) => s.moment === read)?.meters ?? null;

  /** The place under the mouse or the finger, else that of the moment that is read. */
  const dot = useCallback((meters: number | null) => {
    const at = meters ?? readAt;
    onMap.current?.dot(way === null || at === null ? null : placeAt(way, at));
  }, [way, readAt]);
  useEffect(() => dot(null), [dot]);

  const { far, long, facts } = numbersOfOneDay(trip);
  const map = <TripMap trip={trip} pictures={pictures} planned={planned ?? NOTHING} day={day.number} pointed={null} isWide={isWide} isOneDay full={full} onMap={onMap} onReady={() => dot(null)} onDay={ignore} onWhole={ignore} onPoint={ignore} onPhotos={(ids) => view({ ids, first: ids[0] })} />;
  const climb = way && top && <Climb way={way} top={top} start={day.towns[0]?.name ?? null} spots={spots} read={read} timeZone={trip.timeZone} onPoint={dot} onMoment={goTo} />;
  const [activity] = day.activities;
  const title = day.title === null || day.title === trip.name ? 'The day' : day.title;

  return (
    <PicturesFrom pictures={pictures}>
      <div ref={page} className={`trail one-day ${isWide ? 'wide' : 'phone'}`} style={COLOR}>
        {!isWide && (
          <div ref={stuck} className="trail-stuck">
            {bar}
            {map}
            {climb}
          </div>
        )}
        <main>
          {isWide && bar}
          <h1>{trip.name}</h1>
          <p className="trail-about">{[spanOf(trip.from, trip.to), ...weatherOf(day)].join(' · ')}</p>
          {trip.text !== null && (
            <p className="trail-text">
              <WithLinks text={trip.text} />
            </p>
          )}
          {(far !== null || long !== null) && (
            <div className="trail-done">
              {far !== null && <b>{far}</b>}
              {long !== null && <span>{long}</span>}
            </div>
          )}
          {facts.length > 0 && <Facts facts={facts} className="trail-facts" />}
          <section aria-label={title}>
            <h2>{title}</h2>
            {day.note !== null ? (
              <p className="trip-note">
                <WithLinks text={day.note} />
              </p>
            ) : (
              tools?.noNote(day)
            )}
            <Clock day={day} moments={moments} read={read} timeZone={trip.timeZone} way={way} top={top} isWide={isWide} tools={tools} onPhoto={(photo) => view({ ids: day.photos.map((p) => p.id), first: photo.id })} />
          </section>
          {(day.towns.length > 0 || day.summits.length > 0) && (
            <div className="trip-places">
              <Places what="Towns" sign={ICONS.pin} names={day.towns.map((t) => t.name)} />
              <Places what="Summits" sign={ICONS.summit} names={summitsOf(day)} />
            </div>
          )}
          {tools !== null && day.activities.length === 1 && <p className="trip-only">{tools.activity(activity, activity.name || sportName(activity.sport))}</p>}
          {tools?.underDay(day)}
          <Credits />
          {foot}
        </main>
        {isWide && (
          <>
            <aside>{map}</aside>
            {climb}
          </>
        )}
        {viewed !== null && <Viewer of="trip" slides={slidesOf(trip, viewed.ids)} first={viewed.first} coverId={trip.cover?.id ?? null} tools={tools} onClose={closeViewer} />}
      </div>
    </PicturesFrom>
  );
}

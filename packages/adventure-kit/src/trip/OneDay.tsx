import { useMemo, useRef } from 'react';
import { Credits } from '../ui/Credits.tsx';
import { Facts } from '../ui/Facts.tsx';
import { ICONS } from '../ui/icons.tsx';
import { useFullScreen } from '../ui/MapFrame.tsx';
import { Picture, PicturesFrom } from '../ui/pictures.tsx';
import { useOver } from '../ui/useOver.ts';
import { Viewer } from '../ui/Viewer.tsx';
import { WithLinks } from '../ui/WithLinks.tsx';
import { spanOf } from '../words/adventures.ts';
import { sportName } from '../words/format.ts';
import { Climb } from './Climb.tsx';
import { Clock } from './Clock.tsx';
import { Places } from './Day.tsx';
import { inDayColor } from './dayColors.ts';
import { TripMap } from './TripMap.tsx';
import type { TripOnMap } from './tripMap.ts';
import type { TripProps } from './TripView.tsx';
import type { TripShown } from './types.ts';
import { placeAt, topOf, wayOf } from './way.ts';
import { numbersOfOneDay, slidesOf, summitsOf, weatherOf } from './words.ts';

const NOTHING: string[] = [];
const ignore = () => {};

/**
 * A trip of one day: the climb across the whole page, and the day by the clock. On wide screens the map is beside the name, so it is in view
 * while the heights are touched; on a phone it is right below them.
 */
export function OneDay<T extends TripShown>({ trip, pictures, bar, tools, foot, planned }: TripProps<T>) {
  const { isWide, ...full } = useFullScreen(false);
  const [viewed, view, closeViewer] = useOver<{ ids: string[]; first: string }>();
  const onMap = useRef<TripOnMap>(null);
  const day = trip.days[0];
  const way = useMemo(() => wayOf(day), [day]);
  const top = useMemo(() => way && topOf(way, day.summits), [way, day]);
  const numbers = numbersOfOneDay(trip);
  const show = (ids: string[]) => view({ ids, first: ids[0] });

  const heading = (
    <div className="trip-heading">
      <h1>{trip.name}</h1>
      <p className="trip-sub">{[spanOf(trip.from, trip.to), ...weatherOf(day)].join(' · ')}</p>
    </div>
  );
  const text = trip.text !== null && (
    <p className="trip-text">
      <WithLinks text={trip.text} />
    </p>
  );
  const facts = numbers.length > 0 && <Facts facts={numbers} className="trip-sums" />;
  const map = <TripMap trip={trip} pictures={pictures} planned={planned ?? NOTHING} day={day.number} pointed={null} isWide={isWide} isOneDay full={full} onMap={onMap} onDay={ignore} onWhole={ignore} onPoint={ignore} onPhotos={show} />;
  const climb = way && top && (
    <Climb way={way} top={top} start={day.towns[0]?.name ?? null} photos={day.photos} mainId={day.mainPhotoId} onPoint={(meters) => onMap.current?.dot(meters === null ? null : placeAt(way, meters))} onPhotos={show} />
  );
  const [activity] = day.activities;
  const title = day.title === null || day.title === trip.name ? 'The day' : day.title;

  return (
    <PicturesFrom pictures={pictures}>
      <div className={`trip one-day ${isWide ? 'wide' : 'phone'}`} style={inDayColor(1)}>
        <main>
          {isWide ? (
            <>
              <div className="trip-top">
                <div>
                  {bar}
                  {trip.cover === null ? (
                    heading
                  ) : (
                    <div className="trip-cover">
                      <Picture photo={trip.cover} isLarge alt="" />
                      {heading}
                    </div>
                  )}
                  {text}
                  {facts}
                </div>
                {map}
              </div>
              {climb}
            </>
          ) : (
            <>
              {bar}
              {heading}
              {text}
              {climb}
              {facts}
              {map}
            </>
          )}
          <div className="trip-told">
            <section aria-label={title}>
              <h2>{title}</h2>
              {day.note !== null ? (
                <p className="trip-note">
                  <WithLinks text={day.note} />
                </p>
              ) : (
                tools?.noNote(day)
              )}
              <Clock day={day} timeZone={trip.timeZone} way={way} top={top} isWide={isWide} tools={tools} onPhoto={(photo) => view({ ids: day.photos.map((p) => p.id), first: photo.id })} />
            </section>
            {(day.towns.length > 0 || day.summits.length > 0 || tools !== null) && (
              <div className="trip-beside">
                <div className="trip-places">
                  <Places what="Towns" sign={ICONS.pin} names={day.towns.map((t) => t.name)} />
                  <Places what="Summits" sign={ICONS.summit} names={summitsOf(day)} />
                </div>
                {tools !== null && day.activities.length === 1 && <p className="trip-only">{tools.activity(activity, activity.name || sportName(activity.sport))}</p>}
                {tools?.underDay(day)}
              </div>
            )}
          </div>
          <Credits />
          {foot}
        </main>
        {viewed !== null && <Viewer of="trip" slides={slidesOf(trip, viewed.ids)} first={viewed.first} coverId={trip.cover?.id ?? null} tools={tools} onClose={closeViewer} />}
      </div>
    </PicturesFrom>
  );
}

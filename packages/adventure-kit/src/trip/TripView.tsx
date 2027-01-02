import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Credits } from '../ui/Credits.tsx';
import { Facts } from '../ui/Facts.tsx';
import { useFullScreen } from '../ui/MapFrame.tsx';
import { Picture, PicturesFrom, type PhotoShown, type Pictures } from '../ui/pictures.tsx';
import { useOver } from '../ui/useOver.ts';
import { useReading } from '../ui/useReading.ts';
import { Viewer, type PhotoTools } from '../ui/Viewer.tsx';
import { WithLinks } from '../ui/WithLinks.tsx';
import { spanOf } from '../words/adventures.ts';
import { Day, type DaySlots } from './Day.tsx';
import { OneDay } from './OneDay.tsx';
import { Ribbon } from './Ribbon.tsx';
import { TripMap } from './TripMap.tsx';
import type { TripOnMap } from './tripMap.ts';
import type { ActivityOf, DayOf, PhotoOf, TripShown } from './types.ts';
import { isOneDay } from './way.ts';
import { slidesOf, totalsOf } from './words.ts';

/** What only the owner has: what stands in a day, and what is done with a photo. */
export type TripTools<T extends TripShown = TripShown> = PhotoTools & DaySlots<DayOf<T>, ActivityOf<T>>;

export type TripProps<T extends TripShown> = {
  trip: T;
  pictures: Pictures<PhotoOf<T>>;
  /** Over the page: the way back, and for the owner what is done with the trip. */
  bar: ReactNode;
  /** Null for everyone else: then there is no button, form, link or word of the owner's. */
  tools: TripTools<T> | null;
  /** Below the credits. */
  foot?: ReactNode;
  /** Encoded lines of the ways that were planned: under the routes, pale and dashed, with a button that hides them. Keep the list: another one is drawn again. */
  planned?: string[];
};

const NOTHING: string[] = [];

/** A trip on one page; one of a single day has a page of its own kind. Everything it shows is in `trip` and `pictures`. */
export function TripView<T extends TripShown>(props: TripProps<T>) {
  return isOneDay(props.trip) ? <OneDay {...props} /> : <Days {...props} />;
}

/** On a phone the map stays on top and follows the day that is read; on wide screens the days are on the left and the map on the right. */
function Days<T extends TripShown>({ trip, pictures, bar, tools, foot, planned }: TripProps<T>) {
  const { isWide, ...full } = useFullScreen(true);
  const [day, setDay] = useState<number | null>(null);
  /** The day the mouse is on, on the map or on the heights. */
  const [pointed, setPointed] = useState<number | null>(null);
  const [viewed, view, closeViewer] = useOver<{ ids: string[]; first: string }>();
  const page = useRef<HTMLDivElement>(null);
  const stuck = useRef<HTMLDivElement>(null);
  const onMap = useRef<TripOnMap>(null);
  const lineAt = useCallback(() => (stuck.current === null ? innerHeight * 0.35 : stuck.current.offsetHeight + 90), []);
  const goTo = useReading(page, lineAt, setDay);

  const map = <TripMap trip={trip} pictures={pictures} planned={planned ?? NOTHING} day={day} pointed={pointed} isWide={isWide} isOneDay={false} full={full} onMap={onMap} onDay={goTo} onWhole={() => goTo(null)} onPoint={setPointed} onPhotos={(ids) => view({ ids, first: ids[0] })} />;
  const ribbon = <Ribbon days={trip.days} day={day} pointed={pointed} onDay={goTo} onPoint={setPointed} />;
  const heading = (
    <div className="trip-heading">
      <h1>{trip.name}</h1>
      <p className="trip-sub">{spanOf(trip.from, trip.to)}</p>
    </div>
  );
  const story = (
    <>
      {trip.text !== null && (
        <p className="trip-text">
          <WithLinks text={trip.text} />
        </p>
      )}
      <Facts facts={totalsOf(trip)} className="trip-totals" />
      <div className="trip-days">
        {trip.days.map((d) => (
          <Day key={d.day} trip={trip} day={d} isWide={isWide} isRead={d.number === day} tools={tools} onDay={goTo} onPhoto={(photo: PhotoShown) => view({ ids: d.photos.map((p) => p.id), first: photo.id })} />
        ))}
      </div>
      <Credits />
      {foot}
    </>
  );

  return (
    <PicturesFrom pictures={pictures}>
      <div ref={page} className={isWide ? 'trip wide' : 'trip phone'}>
        {isWide ? (
          <>
            <main>
              {bar}
              {trip.cover === null ? (
                heading
              ) : (
                <div className="trip-cover">
                  <Picture photo={trip.cover} isLarge alt="" />
                  {heading}
                </div>
              )}
              {story}
            </main>
            <aside>
              {map}
              <div className="trip-over-map">{ribbon}</div>
            </aside>
          </>
        ) : (
          <>
            <div ref={stuck} className="trip-stuck">
              {bar}
              {map}
              {ribbon}
            </div>
            <main>
              {heading}
              {story}
            </main>
          </>
        )}
        {viewed !== null && <Viewer of="trip" slides={slidesOf(trip, viewed.ids)} first={viewed.first} coverId={trip.cover?.id ?? null} tools={tools} onClose={closeViewer} />}
      </div>
    </PicturesFrom>
  );
}

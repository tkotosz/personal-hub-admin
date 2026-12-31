import { useCallback, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { shortDay } from '../ui/days.ts';
import { WithLinks } from '../ui/WithLinks.tsx';
import { clock } from '../weather/words.ts';
import type { Trip, TripPhoto } from './api.ts';
import { Day, Facts, type DayTools } from './Day.tsx';
import { Picture, Pictures, type LoadPicture } from './pictures.tsx';
import { Ribbon } from './Ribbon.tsx';
import './trip.css';
import { TripMap } from './TripMap.tsx';
import { useOver } from '../ui/useOver.ts';
import { useReading } from './useReading.ts';
import { Viewer, type PhotoTools, type Slide } from './Viewer.tsx';
import { spanOf, totalsOf } from './words.ts';

const wide = matchMedia('(min-width: 900px)');
const onWidth = (changed: () => void) => {
  wide.addEventListener('change', changed);
  return () => wide.removeEventListener('change', changed);
};

/**
 * A trip on one page. On a phone the map stays on top and follows the day that is read; on wide screens the days are on the left
 * and the map on the right. Everything it shows is in `trip`, and large pictures come from `load`: what only the owner has is in
 * `tools`, null for everyone else.
 */
export function TripView({ trip, load, bar, tools }: { trip: Trip; load: LoadPicture; bar: ReactNode; tools: (DayTools & PhotoTools) | null }) {
  const isWide = useSyncExternalStore(onWidth, () => wide.matches);
  const [day, setDay] = useState<number | null>(null);
  /** The day the mouse is on, on the map or on the heights. */
  const [pointed, setPointed] = useState<number | null>(null);
  const [viewed, view, closeViewer] = useOver<{ ids: string[]; first: string }>();
  const page = useRef<HTMLDivElement>(null);
  const stuck = useRef<HTMLDivElement>(null);
  const lineAt = useCallback(() => (stuck.current === null ? innerHeight * 0.35 : stuck.current.offsetHeight + 90), []);
  const goTo = useReading(page, lineAt, setDay);

  const map = <TripMap trip={trip} day={day} pointed={pointed} isWide={isWide} onDay={goTo} onWhole={() => setDay(null)} onPoint={setPointed} onPhotos={(ids) => view({ ids, first: ids[0] })} />;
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
          <Day key={d.day} trip={trip} day={d} isWide={isWide} isRead={d.number === day} tools={tools} onDay={goTo} onPhoto={(photo: TripPhoto) => view({ ids: d.photos.map((p) => p.id), first: photo.id })} />
        ))}
      </div>
      <Credits />
    </>
  );

  return (
    <Pictures load={load}>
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
    </Pictures>
  );
}

const slidesOf = (trip: Trip, ids: string[]): Slide[] =>
  trip.days.flatMap((day) => day.photos.filter((p) => ids.includes(p.id)).map((photo) => ({ photo, about: `Day ${day.number}, ${shortDay(day.day)} at ${clock(photo.takenAt, trip.timeZone)}` })));

/** The licenses ask for these names wherever the data is shown. */
export function Credits() {
  const link = (href: string, text: string) => (
    <a href={href} target="_blank" rel="noreferrer">
      {text}
    </a>
  );
  return (
    <footer className="trip-credits">
      Map: {link('https://openfreemap.org/', 'OpenFreeMap')} © {link('https://www.openmaptiles.org/', 'OpenMapTiles')}, towns and summits too: © {link('https://www.openstreetmap.org/copyright', 'OpenStreetMap contributors')}.{' '}
      {link('https://open-meteo.com/', 'Weather data by Open-Meteo.com')}
    </footer>
  );
}

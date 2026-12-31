import { useState, type ReactNode } from 'react';
import { Facts } from '../ui/Facts.tsx';
import { ICONS } from '../ui/icons.tsx';
import { mosaicOf } from '../ui/mosaic.ts';
import { Picture, type PhotoShown } from '../ui/pictures.tsx';
import { SportSign } from '../ui/SportSign.tsx';
import { WithLinks } from '../ui/WithLinks.tsx';
import { km, sportName } from '../words/format.ts';
import { inDayColor } from './dayColors.ts';
import type { ActivityShown, DayShown, TripShown } from './types.ts';
import { aboutDay, firstSummits, firstTowns, numbersOf, titleOf } from './words.ts';

/** What only the owner has in a day, drawn by the app. */
export type DaySlots<D extends DayShown = DayShown, A extends ActivityShown = ActivityShown> = {
  /** Where the note would be. */
  noNote(day: D): ReactNode;
  /** The name of one of several activities: a link to it. */
  activity(activity: A, name: string): ReactNode;
  underDay(day: D): ReactNode;
};

type Props = { trip: TripShown; day: DayShown; isWide: boolean; isRead: boolean; tools: DaySlots | null; onDay: (day: number) => void; onPhoto: (photo: PhotoShown) => void };

/** A day of the trip: what it was, its note, photos and numbers, what was new, and for the owner what can be changed. */
export function Day({ trip, day, isWide, isRead, tools, onDay, onPhoto }: Props) {
  const numbers = numbersOf(day);
  return (
    <section className={isRead ? 'trip-day on' : 'trip-day'} data-day={day.number} style={inDayColor(day.number)} aria-label={`Day ${day.number}`}>
      <button type="button" className="trip-day-sign" aria-label={`Show day ${day.number} on the map`} onClick={() => onDay(day.number)}>
        {day.sport === null ? ICONS.rest : <SportSign sport={day.sport} />}
      </button>
      <div>
        <p className="trip-which">Day {day.number}</p>
        <div>
          <h2>{titleOf(day)}</h2>
          <p className="trip-sub">{aboutDay(day, trip.timeZone)}</p>
        </div>
        {day.note !== null ? (
          <p className="trip-note">
            <WithLinks text={day.note} />
          </p>
        ) : (
          tools?.noNote(day)
        )}
        {day.photos.length > 0 && (isWide ? <Mosaic photos={day.photos} coverId={trip.cover?.id ?? null} onPhoto={onPhoto} /> : <Strip photos={day.photos} onPhoto={onPhoto} />)}
        {numbers.length > 0 && <Facts facts={numbers} className="trip-numbers" />}
        {day.activities.length > 1 && <Activities day={day} tools={tools} />}
        <Firsts day={day} />
        {tools?.underDay(day)}
      </div>
    </section>
  );
}

/** Each of several activities by name; one alone is the day itself. */
function Activities({ day, tools }: { day: DayShown; tools: DaySlots | null }) {
  return (
    <ul className="trip-activities" aria-label={`Activities of day ${day.number}`}>
      {day.activities.map((a, i) => (
        <li key={i}>
          <SportSign sport={a.sport} />
          {tools === null ? <span>{a.name || sportName(a.sport)}</span> : tools.activity(a, a.name || sportName(a.sport))}
          {a.distanceMeters > 0 && <span className="trip-far">{km(a.distanceMeters)}</span>}
        </li>
      ))}
    </ul>
  );
}

function Firsts({ day }: { day: DayShown }) {
  const [isAll, setIsAll] = useState(false);
  const [summits, towns] = [firstSummits(day), firstTowns(day)];
  if (summits.length === 0 && towns === null) return null;
  return (
    <div className="trip-firsts">
      {summits.map((text) => (
        <div key={text}>
          <i className="up" aria-hidden="true">▲</i>
          <span>{text}</span>
        </div>
      ))}
      {towns !== null && (
        <div>
          <i aria-hidden="true">★</i>
          <span>
            {towns.text}
            {towns.more.length > 0 &&
              (isAll ? (
                `, ${towns.more.join(', ')}`
              ) : (
                <>
                  {' and '}
                  <button type="button" onClick={() => setIsAll(true)}>
                    {towns.more.length} more
                  </button>
                </>
              ))}
          </span>
        </div>
      )}
    </div>
  );
}

function Shot({ photo, isLarge = false, more = 0, onPhoto }: { photo: PhotoShown; isLarge?: boolean; more?: number; onPhoto: (photo: PhotoShown) => void }) {
  return (
    <button type="button" className="trip-shot" aria-label={photo.caption ?? (photo.isVideo ? 'Video' : 'Photo')} onClick={() => onPhoto(photo)}>
      <Picture photo={photo} isLarge={isLarge} alt="" />
      {photo.isVideo && more === 0 && <span className="trip-video" aria-hidden="true">▶</span>}
      {more > 0 && <em>+{more}</em>}
    </button>
  );
}

/** One large photo and up to four beside it; the last one says how many more there are. */
function Mosaic({ photos, coverId, onPhoto }: { photos: PhotoShown[]; coverId: string | null; onPhoto: (photo: PhotoShown) => void }) {
  const { large, beside, more } = mosaicOf(photos, coverId)!;
  return (
    <div className={`trip-mosaic beside-${beside.length}`}>
      <Shot photo={large} isLarge onPhoto={onPhoto} />
      {beside.map((p, i) => (
        // it stands for itself, too
        <Shot key={p.id} photo={p} isLarge={beside.length < 4} more={more > 0 && i === beside.length - 1 ? more + 1 : 0} onPhoto={onPhoto} />
      ))}
    </div>
  );
}

function Strip({ photos, onPhoto }: { photos: PhotoShown[]; onPhoto: (photo: PhotoShown) => void }) {
  return (
    <div className="trip-strip">
      {photos.map((p) => (
        <Shot key={p.id} photo={p} onPhoto={onPhoto} />
      ))}
    </div>
  );
}

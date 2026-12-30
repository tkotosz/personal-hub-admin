import { useState } from 'react';
import { SportSign } from '../activities/SportSign.tsx';
import { Link } from '../explore/LevelPage.tsx';
import { km, sportName } from '../ui/format.ts';
import { WithLinks } from '../ui/parts.tsx';
import type { Trip, TripDay, TripPhoto } from './api.ts';
import { inDayColor } from './dayColors.ts';
import { ICONS } from './icons.tsx';
import { Picture } from './pictures.tsx';
import { aboutDay, firstSummits, firstTowns, mosaicOf, numbersOf, photosText, titleOf, type Fact } from './words.ts';

/** What only the owner has on a day. */
export type DayTools = {
  /** The day whose photos are being saved. */
  saving: number | null;
  onEdit: (day: TripDay) => void;
  onPick: (day: TripDay) => void;
  navigate: (to: string) => void;
};

type Props = { trip: Trip; day: TripDay; isWide: boolean; isRead: boolean; tools: DayTools | null; onDay: (day: number) => void; onPhoto: (photo: TripPhoto) => void };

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
          tools !== null && (
            <button type="button" className="trip-add-note" onClick={() => tools.onEdit(day)}>
              Write something about this day
            </button>
          )
        )}
        {day.photos.length > 0 && (isWide ? <Mosaic photos={day.photos} coverId={trip.cover?.id ?? null} onPhoto={onPhoto} /> : <Strip photos={day.photos} onPhoto={onPhoto} />)}
        {numbers.length > 0 && <Facts facts={numbers} className="trip-numbers" />}
        {day.activities.length > 1 && <Activities day={day} tools={tools} />}
        <Firsts day={day} />
        {tools !== null && (
          <div className="trip-tools">
            {day.photoCount > 0 ? (
              <button type="button" disabled={tools.saving === day.number} onClick={() => tools.onPick(day)}>
                {tools.saving === day.number ? 'Saving the photos…' : photosText(day)}
              </button>
            ) : (
              <span>{photosText(day)}</span>
            )}
            <button type="button" onClick={() => tools.onEdit(day)}>Edit the day</button>
            {day.activities.length === 1 && (
              <Link className="" to={activityAddress(day.activities[0].id)} navigate={tools.navigate}>
                Open the activity
              </Link>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

const activityAddress = (id: string): string => `/activities?activity=${encodeURIComponent(id)}`;

export function Facts({ facts, className }: { facts: Fact[]; className: string }) {
  return (
    <div className={className}>
      {facts.map((f) => (
        <div key={f.text}>
          <b>{f.number}</b>
          <span>{f.text}</span>
        </div>
      ))}
    </div>
  );
}

/** Each of several activities by name; one alone is the day itself. */
function Activities({ day, tools }: { day: TripDay; tools: DayTools | null }) {
  return (
    <ul className="trip-activities" aria-label={`Activities of day ${day.number}`}>
      {day.activities.map((a) => (
        <li key={a.id}>
          <SportSign sport={a.sport} />
          {tools === null ? <span>{a.name || sportName(a.sport)}</span> : <Link className="" to={activityAddress(a.id)} navigate={tools.navigate}>{a.name || sportName(a.sport)}</Link>}
          {a.distanceMeters > 0 && <span className="trip-far">{km(a.distanceMeters)}</span>}
        </li>
      ))}
    </ul>
  );
}

function Firsts({ day }: { day: TripDay }) {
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

function Shot({ photo, isLarge = false, more = 0, onPhoto }: { photo: TripPhoto; isLarge?: boolean; more?: number; onPhoto: (photo: TripPhoto) => void }) {
  return (
    <button type="button" className="trip-shot" aria-label={photo.caption ?? (photo.isVideo ? 'Video' : 'Photo')} onClick={() => onPhoto(photo)}>
      <Picture photo={photo} isLarge={isLarge} alt="" />
      {photo.isVideo && more === 0 && <span className="trip-video" aria-hidden="true">▶</span>}
      {more > 0 && <em>+{more}</em>}
    </button>
  );
}

/** One large photo and up to four beside it; the last one says how many more there are. */
function Mosaic({ photos, coverId, onPhoto }: { photos: TripPhoto[]; coverId: string | null; onPhoto: (photo: TripPhoto) => void }) {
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

function Strip({ photos, onPhoto }: { photos: TripPhoto[]; onPhoto: (photo: TripPhoto) => void }) {
  return (
    <div className="trip-strip">
      {photos.map((p) => (
        <Shot key={p.id} photo={p} onPhoto={onPhoto} />
      ))}
    </div>
  );
}

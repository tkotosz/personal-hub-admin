import { useState, type ReactNode } from 'react';
import { Facts } from '../ui/Facts.tsx';
import { Gallery } from '../ui/Gallery.tsx';
import { ICONS } from '../ui/icons.tsx';
import type { PhotoShown } from '../ui/pictures.tsx';
import { SportSign } from '../ui/SportSign.tsx';
import { WithLinks } from '../ui/WithLinks.tsx';
import { km, sportName } from '../words/format.ts';
import { inDayColor } from './dayColors.ts';
import type { ActivityShown, DayShown, TripShown } from './types.ts';
import { aboutDay, firstFew, numbersOf, summitsOf, titleOf } from './words.ts';

/** What only the owner has in a day, drawn by the app. */
export type DaySlots<D extends DayShown = DayShown, A extends ActivityShown = ActivityShown> = {
  /** Where the note would be. */
  noNote(day: D): ReactNode;
  /** The name of an activity: a link to it. */
  activity(activity: A, name: string): ReactNode;
  underDay(day: D): ReactNode;
};

type Props = { trip: TripShown; day: DayShown; isWide: boolean; isRead: boolean; tools: DaySlots | null; onDay: (day: number) => void; onPhoto: (photo: PhotoShown) => void };

/** A day of the trip: what it was, its note, photos and numbers, the towns and summits it came to, and for the owner what can be changed. */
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
        <Gallery photos={day.photos} mainId={day.mainPhotoId} isWide={isWide} onPhoto={onPhoto} />
        {numbers.length > 0 && <Facts facts={numbers} className="trip-numbers" />}
        {day.activities.length > (tools === null ? 1 : 0) && <Activities day={day} tools={tools} />}
        {(day.towns.length > 0 || day.summits.length > 0) && (
          <div className="trip-places">
            <Places what="Towns" sign={ICONS.pin} names={day.towns.map((t) => t.name)} />
            <Places what="Summits" sign={ICONS.summit} names={summitsOf(day)} />
          </div>
        )}
        {tools?.underDay(day)}
      </div>
    </section>
  );
}

/** Each of several activities by name. One alone is the day itself: only the owner sees it, as the link to it. */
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

/** The towns or the summits of a day on one line, in the order they were reached: `Lower Whistle · Upper Whistle`. */
export function Places({ what, sign, names }: { what: 'Towns' | 'Summits'; sign: ReactNode; names: string[] }) {
  const [isAll, setIsAll] = useState(false);
  if (names.length === 0) return null;
  const { shown, more } = firstFew(names);
  return (
    <div className={what.toLowerCase()}>
      {sign}
      <ul aria-label={what}>
        {(isAll ? names : shown).map((name, i) => (
          <li key={i}>{name}</li>
        ))}
        {more.length > 0 && !isAll && (
          <li>
            <button type="button" onClick={() => setIsAll(true)}>
              {more.length} more
            </button>
          </li>
        )}
      </ul>
    </div>
  );
}

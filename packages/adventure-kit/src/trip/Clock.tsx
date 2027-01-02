import { Gallery } from '../ui/Gallery.tsx';
import type { PhotoShown } from '../ui/pictures.tsx';
import { SportSign } from '../ui/SportSign.tsx';
import { shortDay } from '../words/days.ts';
import { count, km, sportName } from '../words/format.ts';
import { clock, dayAt } from '../words/weather.ts';
import type { DaySlots } from './Day.tsx';
import type { ActivityShown, DayShown } from './types.ts';
import { endsOnTop, heightAt, momentsOf, sharesRow, type Top, type Way } from './way.ts';
import { farOn } from './words.ts';

type Props = { day: DayShown; timeZone: string | undefined; way: Way | null; top: Top | null; isWide: boolean; tools: DaySlots | null; onPhoto: (photo: PhotoShown) => void };

/** The day by the clock of the place: when it set off, its photos when they were taken, and when it arrived. Without times the photos alone. */
export function Clock({ day, timeZone, way, top, isWide, tools, onPhoto }: Props) {
  const moments = momentsOf(day, timeZone);
  if (moments.length === 0) return null;
  // after that it is where it ended
  const end = moments.findIndex((m) => m.what === 'end');
  const arrived = way !== null && top?.name != null && endsOnTop(way, top) ? `Arrived at the top, ${top.name}` : 'Arrived';
  const dayOf = (at: string | null) => (at === null ? day.day : dayAt(new Date(at), timeZone!));
  const inRow = sharesRow(moments);
  return (
    <ol className={moments.some((m) => m.at !== null) ? 'trip-clock' : 'trip-clock untimed'}>
      {moments.map((moment, i) => (
        <li key={i} className={['is-' + moment.what, ...(inRow[i] === null ? [] : ['is-single', inRow[i] % 2 === 0 ? 'is-left' : 'is-right'])].join(' ')}>
          {moment.at !== null && <time dateTime={moment.at}>{clock(moment.at, timeZone!)}</time>}
          <div>
            {moment.what === 'start' && (day.activities.length === 1 ? <b>Set off</b> : <Named activity={moment.activity} tools={tools} />)}
            {moment.what === 'end' && <b>{arrived}</b>}
            {/* it went on past midnight */}
            {moment.at !== null && dayOf(moment.at) !== dayOf(moments[i - 1]?.at ?? null) && <p className="trip-where">{shortDay(dayOf(moment.at))}</p>}
            {moment.what === 'photos' && (
              <>
                {moment.at !== null && (end === -1 || i < end) && <Where photo={moment.photos[0]} way={way} all={day.distanceMeters} />}
                <Gallery photos={moment.photos} mainId={day.mainPhotoId} isWide={isWide} onPhoto={onPhoto} />
              </>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

function Named({ activity, tools }: { activity: ActivityShown; tools: DaySlots | null }) {
  const name = activity.name || sportName(activity.sport);
  return (
    <span className="trip-named">
      <SportSign sport={activity.sport} />
      <b>{tools === null ? name : tools.activity(activity, name)}</b>
      {activity.distanceMeters > 0 && <span className="trip-far">{km(activity.distanceMeters)}</span>}
    </span>
  );
}

/** `after 38 km, at 104 m`, as far as it is known. */
function Where({ photo: { alongMeters }, way, all }: { photo: PhotoShown; way: Way | null; all: number }) {
  if (alongMeters == null) return null;
  const height = way && heightAt(way, alongMeters);
  const parts = [...(alongMeters < 500 ? [] : [`after ${farOn(all, alongMeters)}`]), ...(height === null ? [] : [`at ${count(height)} m`])];
  return parts.length === 0 ? null : <p className="trip-where">{parts.join(', ')}</p>;
}

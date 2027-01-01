import { decoded, type Coordinate } from '@tkotosz/adventure-kit/map';
import { ICONS, MapBox, type LoadMap } from '@tkotosz/adventure-kit/ui';
import { weekday } from '@tkotosz/adventure-kit/words';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PlanPointKind, TripPlan } from '../api.ts';
import type { Trip } from '../../trips/api.ts';
import { joined, nearest } from './heights.ts';
import { HeightsStrip } from './HeightsStrip.tsx';
import type { DayLine, PlanMap, PlanOnMap } from './planMap.ts';
import { POINT_KINDS } from './signs.tsx';
import { asChosen, type DayAsChosen } from './words.ts';

type Props = {
  plan: TripPlan;
  /** What was ridden, once the trip began and it is known. */
  trip: Trip | null;
  color: string;
  lighter: string;
  day: DayAsChosen | null;
  /** The day the mouse is on in the list. */
  pointed: number | null;
  /** The place in `otherWays` of the one that is shown. */
  other: number | null;
  kinds: ReadonlySet<PlanPointKind>;
  isWide: boolean;
  onDay: (number: number) => void;
};

const NONE: Coordinate[] = [];
export const shortLabel = (day: string): string => `${weekday(day).slice(0, 3)} ${Number(day.slice(8))}`;
/** Where a sight is on the page. */
export const sightId = (place: number): string => `plan-sight-${place}`;
export const pictureOf = (webp: string): string => `data:image/webp;base64,${webp}`;

/** The map with the days or with one of them, and its heights below it. */
export function Stage({ plan, trip, color, lighter, day, pointed, other, kinds, isWide, onDay }: Props) {
  const [withPlanned, setWithPlanned] = useState(true);
  const map = useRef<PlanMap | null>(null);
  const lines = useMemo(() => new Map(plan.days.map((one) => [one.number, decoded(asChosen(one).route?.line ?? '')])), [plan.days]);
  const days = useMemo(
    () =>
      plan.days.flatMap((one): DayLine[] => {
        const planned = lines.get(one.number)!;
        const ridden = (trip?.days.find(({ number }) => number === one.number)?.activities ?? []).flatMap((activity) => activity.route.map(decoded)).filter((line) => line.length > 1);
        if (planned.length < 2 && ridden.length === 0) return [];
        return [{ number: one.number, label: String(Number(one.day.slice(8))), title: `${shortLabel(one.day)}, ${asChosen(one).title ?? 'nothing planned'}`, planned, ridden }];
      }),
    [plan.days, lines, trip],
  );
  const line = (day && lines.get(day.number)) ?? NONE;
  const otherLine = useMemo(() => (other === null ? NONE : decoded(day?.otherWays[other]?.route.line ?? '')), [day, other]);
  const content = useMemo((): PlanOnMap => {
    const end = line.at(-1);
    return {
      color, lighter, days, day: day?.number ?? null, pointed, other: otherLine, withPlanned,
      points: (day?.route?.points ?? []).filter(({ kind }) => kinds.has(kind)),
      sights: (day?.sights ?? []).flatMap(({ name, latitude, longitude, picture }, place) => (latitude === null || longitude === null ? [] : [{ name, at: [longitude, latitude] as Coordinate, picture: picture == null ? null : pictureOf(picture), place }])),
      night: day?.night && end !== undefined ? { name: day.night.name, at: end } : null,
    };
  }, [color, lighter, days, day, pointed, line, otherLine, kinds, withPlanned]);

  // as they are when the map is there
  const latest = useRef({ content, onDay });
  latest.current = { content, onDay };
  const load = useCallback<LoadMap>(async () => {
    const { showPlan } = await import('./planMap.ts');
    return (container, onFailed) => {
      const onSight = (place: number) => document.getElementById(sightId(place))?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      const shown = showPlan(container, latest.current.content, isWide, { onDay: (number) => latest.current.onDay(number), onSight }, onFailed);
      map.current = shown;
      return () => {
        map.current = null;
        shown.remove();
      };
    };
  }, [isWide]);
  useEffect(() => {
    map.current?.draw(content);
  }, [content]);

  const isRidden = days.some(({ number, ridden }) => ridden.length > 0 && (day === null || day.number === number));
  return (
    <div className="plan-stage">
      <div className="plan-map">
        {days.length === 0 ? (
          <p className="plan-no-map">No line yet.</p>
        ) : (
          <MapBox load={load} height="100%" label="Map of the trip" fallback={<p className="plan-no-map">The map can't be shown now.</p>} />
        )}
        {days.length > 0 && (
          <div className="trip-map-tools">
            {isRidden && (
              <button type="button" className="trip-chip" aria-pressed={withPlanned} onClick={() => setWithPlanned(!withPlanned)}>
                Planned
              </button>
            )}
            <button type="button" className="trip-chip icon" aria-label={day === null ? 'The whole trip' : 'The whole day'} onClick={() => map.current?.fit()}>
              {ICONS.whole}
            </button>
          </div>
        )}
      </div>
      {day === null ? isWide && <OfTrip plan={plan} onDay={onDay} /> : <OfDay day={day} kinds={kinds} onPoint={(place) => map.current?.dot(place === null ? null : line[place])} />}
    </div>
  );
}

/** The heights of all days in a row: also the way to a day. */
function OfTrip({ plan, onDay }: { plan: TripPlan; onDay: (number: number) => void }) {
  const row = useMemo(() => {
    const days = plan.days.map(asChosen);
    const all = joined(days.flatMap(({ number, route }) => (route === null || route.heights.length < 2 ? [] : [{ number, along: route.alongMeters, heights: route.heights }])));
    return {
      of: all,
      parts: all.parts.map((part) => {
        const day = days.find(({ number }) => number === part.number)!;
        return { ...part, label: shortLabel(day.day), about: day.title ?? shortLabel(day.day) };
      }),
    };
  }, [plan.days]);
  if (row.parts.length === 0) return null;
  return <HeightsStrip {...row} onPick={(meters) => onDay(row.parts.find(({ to }) => meters <= to)!.number)} />;
}

function OfDay({ day, kinds, onPoint }: { day: DayAsChosen; kinds: ReadonlySet<PlanPointKind>; onPoint: (place: number | null) => void }) {
  const { route } = day;
  const dots = useMemo(() => (route?.points ?? []).filter(({ kind }) => kinds.has(kind)).map(({ kind, alongMeters }) => ({ meters: alongMeters, color: POINT_KINDS[kind].color })), [route, kinds]);
  const of = useMemo(() => ({ along: route?.alongMeters ?? [], heights: route?.heights ?? [] }), [route]);
  if (route === null || of.heights.length < 2) return null;
  return <HeightsStrip of={of} unpaved={route.unpaved} towns={route.towns} dots={dots} onPoint={(meters) => onPoint(meters === null ? null : nearest(of.along, meters))} />;
}

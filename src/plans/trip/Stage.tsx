import { decoded, type Coordinate } from '@tkotosz/adventure-kit/map';
import { ICONS, MapBox, type LoadMap } from '@tkotosz/adventure-kit/ui';
import { weekday } from '@tkotosz/adventure-kit/words';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PlanDrive, PlanPointKind, TripPlan } from '../api.ts';
import type { Trip } from '../../trips/api.ts';
import { shownKinds, type Along } from './along.ts';
import { lineOfDrive, stopsOf } from './drives.ts';
import { joined, nearest } from './heights.ts';
import { HeightsStrip } from './HeightsStrip.tsx';
import type { DayLine, PlanMap, PlanOnMap } from './planMap.ts';
import { POINT_KINDS, Sign } from './signs.tsx';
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
  /** What is along the way of the open day, and what of it is not shown. */
  along: Along;
  hidden: ReadonlySet<PlanPointKind>;
  isWide: boolean;
  onDay: (number: number) => void;
};

const NONE: Coordinate[] = [];
const NO_DRIVES: PlanDrive[] = [];
export const shortLabel = (day: string): string => `${weekday(day).slice(0, 3)} ${Number(day.slice(8))}`;
export const pictureOf = (webp: string): string => `data:image/webp;base64,${webp}`;

/** Leads from a sign on the map to its item in the list, which stands out for a moment. */
function showItem(id: string): void {
  const item = document.getElementById(id);
  item?.focus({ preventScroll: true });
  item?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  const lit = { backgroundColor: 'color-mix(in srgb, var(--plan) 34%, transparent)' };
  item?.animate([lit, { ...lit, offset: 0.6 }, { backgroundColor: 'transparent' }], 2600);
}

/** The map with the days or with one of them, and its heights below it. */
export function Stage({ plan, trip, color, lighter, day, pointed, other, along, hidden, isWide, onDay }: Props) {
  const [withPlanned, setWithPlanned] = useState(true);
  const [withDrives, setWithDrives] = useState(true);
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
  const drives = day?.drives ?? NO_DRIVES;
  const content = useMemo((): PlanOnMap => {
    const end = line.at(-1);
    const shownDrives = withDrives ? drives : NO_DRIVES;
    return {
      color, lighter, days, day: day?.number ?? null, pointed, other: otherLine, withPlanned,
      places: [...along.onTheWay, ...along.elsewhere].flatMap((place) => {
        const [kind] = shownKinds(place, hidden);
        if (kind === undefined || place.at === null) return [];
        const isPin = place.isSight && kind === 'SIGHT';
        return [{ id: place.id, name: place.name, kind, alongMeters: place.alongMeters, at: place.at, isPin, picture: isPin && place.picture !== null ? pictureOf(place.picture) : null }];
      }),
      drives: shownDrives.map(lineOfDrive),
      stops: stopsOf(shownDrives).map(({ name, latitude, longitude }) => ({ name, at: [longitude, latitude] })),
      night: day?.night && end !== undefined ? { name: day.night.name, at: end } : null,
    };
  }, [color, lighter, days, day, pointed, line, otherLine, along, hidden, drives, withPlanned, withDrives]);

  // as they are when the map is there
  const latest = useRef({ content, onDay });
  latest.current = { content, onDay };
  const load = useCallback<LoadMap>(async () => {
    const { showPlan } = await import('./planMap.ts');
    return (container, onFailed) => {
      const shown = showPlan(container, latest.current.content, isWide, { onDay: (number) => latest.current.onDay(number), onPlace: showItem }, onFailed);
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
            {drives.length > 0 && (
              <button type="button" className="trip-chip plan-drives" aria-pressed={withDrives} onClick={() => setWithDrives(!withDrives)}>
                <Sign name="car" /> By car
              </button>
            )}
            <button type="button" className="trip-chip icon" aria-label={day === null ? 'The whole trip' : 'The whole day'} onClick={() => map.current?.fit()}>
              {ICONS.whole}
            </button>
          </div>
        )}
      </div>
      {day === null ? isWide && <OfTrip plan={plan} onDay={onDay} /> : <OfDay day={day} along={along} hidden={hidden} onPoint={(place) => map.current?.dot(place === null ? null : line[place])} />}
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

function OfDay({ day, along, hidden, onPoint }: { day: DayAsChosen; along: Along; hidden: ReadonlySet<PlanPointKind>; onPoint: (place: number | null) => void }) {
  const { route } = day;
  const dots = useMemo(() => along.onTheWay.flatMap((place) => shownKinds(place, hidden).slice(0, 1).map((kind) => ({ meters: place.alongMeters!, color: POINT_KINDS[kind].color }))), [along, hidden]);
  const of = useMemo(() => ({ along: route?.alongMeters ?? [], heights: route?.heights ?? [] }), [route]);
  if (route === null || of.heights.length < 2) return null;
  return <HeightsStrip of={of} unpaved={route.unpaved} towns={route.towns} dots={dots} onPoint={(meters) => onPoint(meters === null ? null : nearest(of.along, meters))} />;
}

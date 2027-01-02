import { decoded, type Coordinate } from '@tkotosz/adventure-kit/map';
import { MapFrame, type FullScreen, type LoadMap } from '@tkotosz/adventure-kit/ui';
import { weekday } from '@tkotosz/adventure-kit/words';
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { PlanDrive, TripPlan } from '../api.ts';
import type { Trip } from '../../trips/api.ts';
import type { Along } from './along.ts';
import { homeOf, legsOf, stopsOf } from './drives.ts';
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
  /** What is shown of what is along the way of the open day. */
  along: Along;
  isWide: boolean;
  full: FullScreen;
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
export function Stage({ plan, trip, color, lighter, day, pointed, other, along, isWide, full, onDay }: Props) {
  const [withPlanned, setWithPlanned] = useState(true);
  const [withDrives, setWithDrives] = useState(true);
  /** Whether the map was moved by hand: then there is a way back to the whole, too. */
  const [isMoved, setIsMoved] = useState(false);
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
  const legs = useMemo(() => legsOf(drives, line, homeOf(plan.days)), [drives, line, plan.days]);
  const content = useMemo((): PlanOnMap => {
    const end = line.at(-1);
    return {
      isFull: full.isFull, color, lighter, days, day: day?.number ?? null, pointed, other: otherLine, withPlanned,
      places: [...along.onTheWay, ...along.elsewhere].flatMap(({ id, name, kinds: [kind], alongMeters, at, isSight, picture }) => (at === null ? [] : [{ id, name, kind, alongMeters, at, isPin: isSight, picture: picture && pictureOf(picture) }])),
      withDrives,
      legs,
      stops: stopsOf(drives).map(({ name, latitude, longitude }) => ({ name, at: [longitude, latitude] })),
      night: day?.night && end !== undefined ? { name: day.night.name, at: end } : null,
    };
  }, [full.isFull, color, lighter, days, day, pointed, line, otherLine, along, drives, legs, withPlanned, withDrives]);

  // as they are when the map is there
  const latest = useRef({ content, onDay, full });
  latest.current = { content, onDay, full };
  /** The item that was tapped while the map filled the window. */
  const behind = useRef<string | null>(null);
  const load = useCallback<LoadMap>(async () => {
    const { showPlan } = await import('./planMap.ts');
    return (container, onFailed) => {
      const onPlace = (id: string) => {
        if (!latest.current.full.isFull) return showItem(id);
        // its item is on the page, which can't be read before the map is back in it
        behind.current = id;
        latest.current.full.close();
      };
      const shown = showPlan(container, latest.current.content, isWide, { onDay: (number) => latest.current.onDay(number), onPlace, onMoved: setIsMoved }, onFailed);
      map.current = shown;
      return () => {
        map.current = null;
        setIsMoved(false);
        shown.remove();
      };
    };
  }, [isWide]);
  // before the map tells its new size
  useLayoutEffect(() => {
    map.current?.draw(content);
  }, [content]);
  useLayoutEffect(() => {
    if (full.isFull || behind.current === null) return;
    showItem(behind.current);
    behind.current = null;
  }, [full.isFull]);

  const hasMap = days.length > 0 || drives.length > 0;
  const isRidden = days.some(({ number, ridden }) => ridden.length > 0 && (day === null || day.number === number));
  return (
    <div className="plan-stage">
      <div className="plan-map">
        {!hasMap ? (
          <p className="plan-no-map">No line yet.</p>
        ) : (
          <MapFrame full={full} load={load} label="Map of the trip" fallback={<p className="plan-no-map">The map can't be shown now.</p>}>
            {(day !== null || isMoved) && (
              <button type="button" className="trip-chip" onClick={() => map.current?.fit()}>
                {day === null ? 'Whole trip' : 'Whole day'}
              </button>
            )}
            {isRidden && (
              <button type="button" className="trip-chip" aria-pressed={withPlanned} onClick={() => setWithPlanned(!withPlanned)}>
                Planned
              </button>
            )}
            {drives.length > 0 && (
              <button type="button" className="trip-chip plan-drives" aria-pressed={withDrives} onClick={() => setWithDrives(!withDrives)}>
                <Sign name="TRAVEL" /> Travel
              </button>
            )}
          </MapFrame>
        )}
      </div>
      {day === null ? isWide && <OfTrip plan={plan} onDay={onDay} /> : <OfDay day={day} along={along} onPoint={(place) => map.current?.dot(place === null ? null : line[place])} />}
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

function OfDay({ day, along, onPoint }: { day: DayAsChosen; along: Along; onPoint: (place: number | null) => void }) {
  const { route } = day;
  const dots = useMemo(() => along.onTheWay.map(({ alongMeters, kinds: [kind] }) => ({ meters: alongMeters!, color: POINT_KINDS[kind].color })), [along]);
  const of = useMemo(() => ({ along: route?.alongMeters ?? [], heights: route?.heights ?? [] }), [route]);
  if (route === null || of.heights.length < 2) return null;
  return <HeightsStrip of={of} unpaved={route.unpaved} towns={route.towns} dots={dots} onPoint={(meters) => onPoint(meters === null ? null : nearest(of.along, meters))} />;
}

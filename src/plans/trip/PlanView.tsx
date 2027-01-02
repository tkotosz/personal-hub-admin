import { ICONS, useFullScreen } from '@tkotosz/adventure-kit/ui';
import { today as dayNow } from '@tkotosz/adventure-kit/words';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type TouchEvent } from 'react';
import type { DoneOuting } from '../../trails/api.ts';
import type { PlanPictures, PlanPointKind, PlanTodo, TripPlan } from '../api.ts';
import { colorOf } from '../color.ts';
import { withPictures } from '../shape.ts';
import { alongTheWay, withoutKinds } from './along.ts';
import { DayStory } from './DayStory.tsx';
import type { Download } from './files.ts';
import { Overview } from './Overview.tsx';
import './plan.css';
import { Sign } from './signs.tsx';
import { Stage } from './Stage.tsx';
import { asChosen, lighterOf, type Done } from './words.ts';

/** What only the owner can do and see on the plan of a trip. */
export type OwnersTools = {
  /** What was done on it and is part of its trail: its photos and notes are there. */
  outings: DoneOuting[];
  /** The page with the photos and notes of the trip; null while there is none. */
  storyAddress: string | null;
  storyAddressOf: (day: number) => string;
  onTick: (todo: PlanTodo, isDone: boolean) => void;
  onDaysOff: (areApproved: boolean) => void;
  /** Makes this version the plan of the day. */
  onVersion: (day: number, version: number) => void;
};

type Props = {
  plan: TripPlan;
  /** The number of the day that is open; null: the trip as a whole. */
  number: number | null;
  /** The trip as it was done; null until it is there. */
  trip: Done | null;
  /** The page of the trip: its days are below it. */
  address: string;
  /** Of the sights; undefined until they are there. */
  pictures: PlanPictures | undefined;
  /** Null for a guest. */
  owner: OwnersTools | null;
  /** The bar above the trip; null for none. */
  bar: ReactNode;
  /** What went wrong. */
  notes: ReactNode;
  busy: boolean;
  navigate: (to: string) => void;
  onFile: (file: Download) => void;
};

/** A way farther than this across the window, and not up or down, is a swipe to another day. */
const SWIPE = { across: 80, along: 50 };
const NOTHING: ReadonlySet<PlanPointKind> = new Set();

/** The plan of a trip and each of its days beside one map: the owner's page (`PlanPage`), and what guests of a shared trip see (`src/guest/`). */
export function PlanView({ plan, number, trip, address, pictures, owner, bar, notes, busy, navigate, onFile }: Props) {
  const { id, name, state } = plan.trip;
  // the sights of a day are on the page; the trip's days are pages of their own
  const { isWide, ...full } = useFullScreen(number !== null);
  /** Of what is along the way. */
  const [hidden, setHidden] = useState(NOTHING);
  const [pointed, setPointed] = useState<number | null>(null);
  /** The other way that is shown, by the number of its day: another day has none yet. */
  const [other, setOther] = useState<{ number: number; place: number } | null>(null);
  /** The version a guest looks at, which is not the plan: of this day only, and until another one is opened. */
  const [looked, setLooked] = useState<{ number: number; version: number } | null>(null);
  const story = useRef<HTMLElement>(null);
  const openDay = plan.days.find((day) => day.number === number);
  const version = looked !== null && looked.number === number ? looked.version : openDay?.chosen;
  const day = useMemo(() => (openDay === undefined ? null : asChosen({ ...(pictures === undefined ? openDay : withPictures(openDay, pictures)), chosen: version! })), [openDay, pictures, version]);
  const shownPlan = useMemo(() => (version === openDay?.chosen ? plan : { ...plan, days: plan.days.map((one) => (one.number === number ? { ...one, chosen: version! } : one)) }), [plan, openDay, number, version]);
  const along = useMemo(() => alongTheWay(day?.route?.points ?? [], day?.sights ?? []), [day]);
  const shown = useMemo(() => withoutKinds(along, hidden), [along, hidden]);
  const [before, after] = day === null ? [] : [-1, 1].map((by) => plan.days.find((one) => one.number === day.number + by));
  const otherPlace = other !== null && other.number === day?.number ? other.place : null;
  const today = dayNow();
  const done = trip?.days.find((one) => one.number === number && one.distanceMeters > 0) ?? null;

  // a reader goes on where the page does
  useEffect(() => {
    story.current?.focus({ preventScroll: true });
    setPointed(null);
    setLooked(null);
  }, [number]);

  const turnKind = (kind: PlanPointKind) => setHidden(hidden.has(kind) ? new Set([...hidden].filter((one) => one !== kind)) : new Set([...hidden, kind]));
  const color = colorOf(plan.head.color, id);
  const openOnMap = (to: number) => {
    navigate(`${address}/day/${to}`);
    // the day took the place of its step in the history
    if (full.isFull) full.open();
  };
  const stage = <Stage plan={shownPlan} trip={trip} color={color} lighter={lighterOf(color)} day={day} pointed={pointed} other={otherPlace} along={shown} isWide={isWide} full={full} onDay={openOnMap} />;
  // beside the page where there is room, else between its parts; without a line or a way by car there is no map to look at
  const hasLine = (day !== null && day.drives.length > 0) || plan.days.some((one) => (asChosen(one).route?.line ?? '') !== '') || trip?.days.some((one) => one.activities.some((activity) => activity.route.length > 0));
  const between = isWide || !hasLine ? null : stage;

  /** On a phone a swipe leads to the day before or after. */
  const from = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = ({ target, touches }: TouchEvent) => {
    from.current = touches.length > 1 || (target as Element).closest('.plan-stage') !== null ? null : { x: touches[0].clientX, y: touches[0].clientY };
  };
  const onTouchEnd = ({ changedTouches }: TouchEvent) => {
    if (from.current === null || day === null) return;
    const { clientX, clientY } = changedTouches[0];
    const [across, along] = [clientX - from.current.x, clientY - from.current.y];
    const to = across < 0 ? after : before;
    if (Math.abs(across) > SWIPE.across && Math.abs(along) < SWIPE.along && to !== undefined) navigate(`${address}/day/${to.number}`);
  };

  return (
    <div className={`plan ${isWide ? 'wide' : 'phone'}`} style={{ '--plan': color } as CSSProperties}>
      <main ref={story} tabIndex={-1} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        {(day !== null || bar !== null) && (
          <nav className="trip-bar" aria-label="Trip">
            {day === null ? (
              bar
            ) : (
              <>
                <BackToTrip address={address} name={name} navigate={navigate} />
                <span className="spacer" />
                {[[before, 'left', 'The day before'] as const, [after, 'right', 'The next day'] as const].map(
                  ([to, sign, label]) =>
                    to !== undefined && (
                      <a
                        key={sign}
                        className="btn plan-step"
                        href={`${address}/day/${to.number}`}
                        aria-label={label}
                        onClick={(e) => {
                          e.preventDefault();
                          navigate(`${address}/day/${to.number}`);
                        }}
                      >
                        <Sign name={sign} />
                      </a>
                    ),
                )}
              </>
            )}
          </nav>
        )}
        {notes}
        {number !== null && day === null ? (
          <p className="plan-empty">The trip has no such day.</p>
        ) : day === null ? (
          <Overview plan={plan} trip={trip} address={address} owner={owner} today={today} busy={busy} stage={between} navigate={navigate} onFile={onFile} onPointed={setPointed} />
        ) : (
          <DayStory
            plan={plan}
            day={day}
            done={done}
            address={address}
            owner={owner}
            planned={openDay!.chosen}
            isOver={state === 'FINISHED' || day.day < today}
            busy={busy}
            stage={between}
            other={otherPlace}
            along={along}
            shown={shown}
            hidden={hidden}
            navigate={navigate}
            onVersion={(to) => (owner === null ? setLooked({ number: day.number, version: to }) : owner.onVersion(day.number, to))}
            onOther={(place) => setOther(place === null ? null : { number: day.number, place })}
            onKind={turnKind}
            onFile={onFile}
          />
        )}
      </main>
      {isWide && <aside>{stage}</aside>}
    </div>
  );
}

/** From a day to the trip: a step back when it was opened from there, so its list is where it was. */
function BackToTrip({ address, name, navigate }: { address: string; name: string; navigate: (to: string) => void }) {
  return (
    <a
      href={address}
      className="trip-back"
      onClick={(e) => {
        e.preventDefault();
        if (history.state?.from === address) history.back();
        else navigate(address);
      }}
    >
      {ICONS.back} <span>{name}</span>
    </a>
  );
}

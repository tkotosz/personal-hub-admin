import { ICONS, useFullScreen, useOver } from '@tkotosz/adventure-kit/ui';
import { today as dayNow } from '@tkotosz/adventure-kit/words';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type TouchEvent } from 'react';
import type { UserError } from '../../api.ts';
import { ADVENTURES, BackToAdventures } from '../../adventures/Back.tsx';
import { useKept } from '../../explore/useKept.ts';
import type { PageProps } from '../../shell/Shell.tsx';
import { SiteButton } from '../../site/SiteForm.tsx';
import { changeTrip, changeTripHead, loadTrip, removeTrip, shareTrip, stopSharingTrip, type Shown, type Trip, type TripChanges } from '../../trips/api.ts';
import type { DoneOuting } from '../../trails/api.ts';
import { ShareForm } from '../../trips/ShareForm.tsx';
import { dayHasItsOwn, hasItsOwn } from '../../trips/words.ts';
import '../../trips/trip.css';
import { ErrorNote, Sheet } from '../../ui/parts.tsx';
import { useApi } from '../../useApi.ts';
import { changeTripPlan, choosePlanVersion, loadPlanPictures, tickTripTodo, withPictures, type PlanPointKind, type TripPlan, type TripPlanChanges } from '../api.ts';
import { colorOf } from '../color.ts';
import { alongTheWay, withoutKinds } from './along.ts';
import { DayStory } from './DayStory.tsx';
import { saveFile, type Download } from './files.ts';
import { trailAddress } from './OnTrail.tsx';
import { Overview } from './Overview.tsx';
import './plan.css';
import { PlanForm, type PlanWords } from './PlanForm.tsx';
import { Sign } from './signs.tsx';
import { Stage } from './Stage.tsx';
import { asChosen, lighterOf } from './words.ts';

type Props = PageProps & {
  plan: TripPlan;
  /** The number of the day that is open; null: the trip as a whole. */
  number: number | null;
  /** What was done on it and is part of its trail: its photos and notes are there. */
  outings: DoneOuting[];
  /** Puts what a change made of the plan in its place. */
  keep: (change: (now: TripPlan) => TripPlan) => void;
  reload: () => Promise<unknown>;
};
type Over = 'edit' | 'share';

/** A way farther than this across the window, and not up or down, is a swipe to another day. */
const SWIPE = { across: 80, along: 50 };
const NOTHING: ReadonlySet<PlanPointKind> = new Set();

/** The plan of a trip (`/trips/<id>`) and each of its days (`/trips/<id>/day/<number>`), beside one map. */
export function PlanPage({ token, plan, number, outings, keep, reload, navigate, onSessionExpired }: Props) {
  const { id, name, state } = plan.trip;
  // the sights of a day are on the page; the trip's days are pages of their own
  const { isWide, ...full } = useFullScreen(number !== null);
  const own = useKept<Trip | null>(`trip ${id}`, () => loadTrip(token, id), onSessionExpired);
  const trip = own.value ?? null;
  const { busy, error, setError, run, succeeded } = useApi(onSessionExpired);
  const [over, open, close, isOpen] = useOver<Over>();
  /** Set when of a change in the form only a half was saved. */
  const [isHalfSaved, setIsHalfSaved] = useState(false);
  /** Of what is along the way. */
  const [hidden, setHidden] = useState(NOTHING);
  const [pointed, setPointed] = useState<number | null>(null);
  /** The other way that is shown, by the number of its day: another day has none yet. */
  const [other, setOther] = useState<{ number: number; place: number } | null>(null);
  const story = useRef<HTMLElement>(null);
  const address = `/trips/${encodeURIComponent(id)}`;
  const openDay = plan.days.find((day) => day.number === number);
  /** Asked for once a day shows some, and not again while the page is open. */
  const withSights = useRef(false);
  withSights.current ||= openDay !== undefined && openDay.sights.length > 0;
  const pictures = useKept(`plan pictures ${id}`, () => loadPlanPictures(token, id), onSessionExpired, withSights.current);
  const day = useMemo(() => (openDay === undefined ? null : asChosen(pictures.value === undefined ? openDay : withPictures(openDay, pictures.value))), [openDay, pictures.value]);
  const along = useMemo(() => alongTheWay(day?.route?.points ?? [], day?.sights ?? []), [day]);
  const shown = useMemo(() => withoutKinds(along, hidden), [along, hidden]);
  const [before, after] = day === null ? [] : [-1, 1].map((by) => plan.days.find((one) => one.number === day.number + by));
  const otherPlace = other !== null && other.number === day?.number ? other.place : null;
  const today = dayNow();
  const ownAddress = `${address}?view=done`;
  const trailPage = plan.head.trail !== null && outings.length > 0 ? trailAddress(plan.head.trail) : null;
  const hasOwn = trip !== null && hasItsOwn(trip, outings);
  const done = trip?.days.find((one) => one.number === number && one.distanceMeters > 0) ?? null;

  // a reader goes on where the page does
  useEffect(() => {
    story.current?.focus({ preventScroll: true });
    setPointed(null);
  }, [number]);

  /** Makes a change and puts what came back into the plan; whether it worked. */
  const change = async <T,>(action: () => Promise<{ plan: T | null; userErrors: UserError[] }>, merge: (now: TripPlan, answer: T) => TripPlan): Promise<boolean> => {
    const answer = await run(action);
    if (!succeeded(answer)) return false;
    const { plan: made } = answer!;
    if (made !== null) keep((now) => merge(now, made));
    return true;
  };
  const changePlan = (changes: TripPlanChanges) => change(() => changeTripPlan(token, id, changes), (now, { head }) => ({ ...now, head, trip: { ...now.trip, plan: head } }));
  const turnTo = (next: Over) => {
    setError(null);
    setIsHalfSaved(false);
    open(next);
  };
  const closeWhenOpen = (one: Over) => isOpen(one) && close();

  const save = async ({ summary, areDatesSettled, isOnSite, text, ...words }: PlanWords) => {
    setIsHalfSaved(false);
    const planned: TripPlanChanges = {
      ...(summary !== plan.head.summary && { summary }),
      ...(areDatesSettled !== plan.head.areDatesSettled && { areDatesSettled }),
      ...(isOnSite !== plan.head.isOnSite && { isOnSite }),
    };
    const isPlanOther = Object.keys(planned).length > 0;
    if (isPlanOther && !(await changePlan(planned))) return;
    const changes: TripChanges = { ...(text !== null && text !== trip?.text && { text }) };
    const was = { name, from: plan.trip.from, to: plan.trip.to, timeZone: plan.timeZone };
    for (const key of ['name', 'from', 'to', 'timeZone'] as const) if (words[key] !== was[key]) changes[key] = words[key];
    if (Object.keys(changes).length > 0) {
      const areDaysOthers = Object.keys(changes).some((key) => key !== 'name' && key !== 'text');
      const answer = await run<{ trip: Partial<Trip> | null; userErrors: UserError[] }>(() => (areDaysOthers ? changeTrip : changeTripHead)(token, id, changes));
      if (!succeeded(answer)) return setIsHalfSaved(isPlanOther);
      own.keep((now) => now && { ...now, ...answer?.trip });
      await reload();
    }
    closeWhenOpen('edit');
  };
  const sharing = async (action: () => Promise<{ trip: Pick<Trip, 'share'> | null; userErrors: UserError[] }>): Promise<boolean> => {
    const answer = await run(action);
    if (!succeeded(answer)) return false;
    own.keep((now) => now && { ...now, share: answer?.trip?.share ?? null });
    return true;
  };
  const share = (shown: Shown) => sharing(() => shareTrip(token, id, shown));
  const stopSharing = async () => {
    if (await sharing(() => stopSharingTrip(token, id))) closeWhenOpen('share');
  };
  const remove = async () => {
    if (succeeded(await run(() => removeTrip(token, id)))) navigate(ADVENTURES);
  };
  const turnKind = (kind: PlanPointKind) => setHidden(hidden.has(kind) ? new Set([...hidden].filter((one) => one !== kind)) : new Set([...hidden, kind]));
  const download = (file: Download) => void run(() => saveFile(token, file));

  const color = colorOf(plan.head.color, id);
  const openOnMap = (to: number) => {
    navigate(`${address}/day/${to}`);
    // the day took the place of its step in the history
    if (full.isFull) full.open();
  };
  const stage = <Stage plan={plan} trip={trip} color={color} lighter={lighterOf(color)} day={day} pointed={pointed} other={otherPlace} along={shown} isWide={isWide} full={full} onDay={openOnMap} />;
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
        <nav className="trip-bar" aria-label="Trip">
          {day === null ? <BackToAdventures navigate={navigate} /> : <BackToTrip address={address} name={name} navigate={navigate} />}
          <span className="spacer" />
          {day === null ? (
            <>
              {trip !== null && (trip.site !== null || outings.length > 0) && <SiteButton isOn={trip.site !== null} onClick={() => navigate(ownAddress)} />}
              <button type="button" className="btn plan-share" disabled={trip === null} onClick={() => turnTo('share')}>
                {ICONS.share} {trip?.share == null ? 'Share' : 'Shared'}
              </button>
              <button type="button" className="btn" onClick={() => turnTo('edit')}>
                {ICONS.pen} Edit
              </button>
            </>
          ) : (
            [[before, 'left', 'The day before'] as const, [after, 'right', 'The next day'] as const].map(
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
            )
          )}
        </nav>
        {over === null && <ErrorNote message={error} />}
        {own.error !== null && <ErrorNote message={own.error} onRetry={() => void own.reload()} />}
        {pictures.error !== null && <ErrorNote message={`The pictures are missing: ${pictures.error}`} onRetry={() => void pictures.reload()} />}
        {number !== null && day === null ? (
          <p className="plan-empty">The trip has no such day.</p>
        ) : day === null ? (
          <Overview
            plan={plan}
            trip={trip}
            outings={outings}
            today={today}
            busy={busy}
            stage={between}
            storyAddress={state === 'PLANNED' && !hasOwn ? null : hasOwn ? ownAddress : (trailPage ?? ownAddress)}
            navigate={navigate}
            onTick={(todo, isDone) => void change(() => tickTripTodo(token, id, todo.id, isDone), (now, { head }) => ({ ...now, head: { ...now.head, ...head } }))}
            onDaysOff={(areDaysOffApproved) => void changePlan({ areDaysOffApproved })}
            onFile={download}
            onPointed={setPointed}
          />
        ) : (
          <DayStory
            plan={plan}
            day={day}
            done={done}
            storyAddress={trailPage !== null && done !== null && !dayHasItsOwn(done, outings) ? trailPage : ownAddress}
            isOver={state === 'FINISHED' || day.day < today}
            busy={busy}
            stage={between}
            other={otherPlace}
            along={along}
            shown={shown}
            hidden={hidden}
            navigate={navigate}
            onVersion={(version) => void change(() => choosePlanVersion(token, id, day.number, version), (_, made) => made)}
            onOther={(place) => setOther(place === null ? null : { number: day.number, place })}
            onKind={turnKind}
            onFile={download}
          />
        )}
      </main>
      {isWide && <aside>{stage}</aside>}
      {over === 'edit' && (
        <Sheet title="Edit the trip" onClose={close}>
          <PlanForm plan={plan} text={trip?.text ?? null} busy={busy} onSave={(words) => void save(words)} onRemove={() => void remove()} />
          <ErrorNote message={error !== null && isHalfSaved ? `${error} The rest is saved: only the name, the dates and the text about the trip are as they were.` : error} />
        </Sheet>
      )}
      {over === 'share' && trip !== null && (
        <Sheet title="Share the trip" onClose={close}>
          <ShareForm name={name} share={trip.share} hasPlan busy={busy} onShare={(shown) => void share(shown)} onStop={() => void stopSharing()} />
          <ErrorNote message={error} />
        </Sheet>
      )}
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

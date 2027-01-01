import { Picture, PicturesFrom } from '@tkotosz/adventure-kit/ui';
import { count, counted, daysText, kilometers, percent, spanOf, today, TRAIL_COLORS } from '@tkotosz/adventure-kit/words';
import { useState } from 'react';
import { useAvailable } from '../available.ts';
import { useKept } from '../explore/useKept.ts';
import { downloadFile } from '../files/api.ts';
import { loadSpots, type Spot } from '../ideas/api.ts';
import { changeTripPlan, loadTripYear, setDaysOffAllowance, tickTripTodo, type PlanPeriod, type TripPlanHead, type YearTrip } from '../plans/api.ts';
import { moveTrip } from '../plans/move.ts';
import { Calendar } from '../plans/year/Calendar.tsx';
import { NewTripSheet } from '../plans/year/NewTripSheet.tsx';
import { NextToDo } from '../plans/year/NextToDo.tsx';
import { NextTrip, PlannedTrips } from '../plans/year/PlannedTrips.tsx';
import { Someday } from '../plans/year/Someday.tsx';
import '../plans/year/year.css';
import { withHead, withTick, type Task } from '../plans/year/year.ts';
import { YearSum } from '../plans/year/YearSum.tsx';
import type { PageProps } from '../shell/Shell.tsx';
import { createTrail, loadTrailOutings } from '../trails/api.ts';
import { NewTrailForm, putLine, type TrailWords } from '../trails/TrailForm.tsx';
import { tent } from '../trips/sign.tsx';
import { Link } from '../ui/Link.tsx';
import { ErrorNote, PageHead, Sheet } from '../ui/parts.tsx';
import { usePictures } from '../ui/pictures.ts';
import { useApi } from '../useApi.ts';
import { loadAdventures, type Adventure } from './api.ts';
import { ADVENTURES } from './Back.tsx';

/** The year in the address (`?year=2028`), else the one of today. */
const yearIn = (search: URLSearchParams, day: string): number => Number(/^\d{4}$/.exec(search.get('year') ?? '')?.[0] ?? day.slice(0, 4));

/**
 * Adventures (`/adventures`): a year with its trips, days off and free weekends, what is next to do for them, the ideas the owner
 * dreams of, and below it every trip and trail that is under way or finished, the latest first.
 */
export function AdventuresPage({ token, search, navigate, onSessionExpired }: PageProps) {
  const now = today();
  const shown = yearIn(search, now);
  const hasIdeas = useAvailable().queries.has('spots');
  const { value, error: yearError, reload: reloadYear, keep } = useKept(`trip year ${shown}`, () => loadTripYear(token, shown), onSessionExpired);
  const { value: adventures, error, reload } = useKept('adventures', () => loadAdventures(token), onSessionExpired);
  const { value: ideas, error: ideasError, reload: reloadIdeas } = useKept('spots', () => loadSpots(token), onSessionExpired, hasIdeas);
  // a finished outing stands on the page of its trail: which ones do, the trails tell
  const mayBeOnTrail = (a: Adventure) => a.trail === null && a.isPlanned && a.state === 'FINISHED';
  const begun = (adventures ?? []).filter((a) => a.trail !== null && a.trail.doneMeters > 0).map((a) => a.id).sort();
  const isAsked = begun.length > 0 && adventures?.some(mayBeOnTrail) === true;
  const { value: outings, error: outingsError } = useKept(`outings ${begun.join()}`, () => loadTrailOutings(token, begun), onSessionExpired, isAsked);
  /** Until that is known it is not shown; when it can't be known it is. */
  const isOnTrail = (a: Adventure) => isAsked && mayBeOnTrail(a) && (outings === undefined ? outingsError === null : outings.some(({ tripId }) => tripId === a.id));
  const { busy, error: problem, setError, run, succeeded } = useApi(onSessionExpired);
  const pictures = usePictures((fileId) => downloadFile(token, fileId));
  const [making, setMaking] = useState<'trip' | 'trail' | Spot | null>(null);
  const [lit, setLit] = useState<string | null>(null);
  const start = (what: 'trip' | 'trail' | Spot) => {
    setError(null);
    setMaking(what);
  };
  const makeTrail = async ({ file, ...words }: TrailWords) => {
    const answer = await run(async () => createTrail(token, { ...words, fileId: await putLine(token, file) }));
    if (succeeded(answer) && answer?.trail) navigate(`/trails/${answer.trail.id}`);
  };

  // a tick shows at once, and is taken back when the hub did not keep it
  const tick = async (task: Task, isDone: boolean) => {
    keep((year) => withTick(year, task, isDone));
    if (!succeeded(await run(() => tickTripTodo(token, task.trip.id, task.todo.id, isDone)))) keep((year) => withTick(year, task, !isDone));
  };
  const approve = async ({ id }: YearTrip, areDaysOffApproved: boolean) => {
    const put = (is: boolean) => keep((year) => withHead(year, id, (): Partial<TripPlanHead> => ({ areDaysOffApproved: is })));
    put(areDaysOffApproved);
    if (!succeeded(await run(() => changeTripPlan(token, id, { areDaysOffApproved })))) put(!areDaysOffApproved);
  };
  const allow = async (days: number) => {
    const isKept = succeeded(await run(() => setDaysOffAllowance(token, shown, days)));
    if (isKept) keep((year) => ({ ...year, daysOffAllowance: days }));
    return isKept;
  };
  const move = async (trip: YearTrip, to: PlanPeriod) => {
    succeeded(await run(() => moveTrip(token, trip, to)));
    // also when only the dates were kept
    await Promise.all([reloadYear(), reload()]);
  };

  const year = value?.year === shown ? value : undefined;
  const trips = year?.trips ?? [];
  const planned = trips.filter((trip) => trip.from > now);
  const cards = adventures?.filter((a) => (a.trail !== null || a.state !== 'PLANNED') && !isOnTrail(a));

  return (
    <>
      <PageHead title="Adventures">
        <Link className="btn" to="/map" navigate={navigate}>
          On the map
        </Link>
        <button className="btn year-wide" onClick={() => start('trail')}>
          New trail
        </button>
        <button className="btn primary" onClick={() => start('trip')}>
          New trip
        </button>
      </PageHead>
      <div className="year-pick" role="group" aria-label="Year">
        <Link className="btn small" to={`${ADVENTURES}?year=${shown - 1}`} navigate={navigate}>
          ‹ {shown - 1}
        </Link>
        <h2>{shown}</h2>
        <Link className="btn small" to={`${ADVENTURES}?year=${shown + 1}`} navigate={navigate}>
          {shown + 1} ›
        </Link>
      </div>
      <ErrorNote message={yearError} onRetry={() => void reloadYear()} />
      {year === undefined && yearError === null && <p className="muted">Loading…</p>}
      {year !== undefined && <YearSum key={shown} year={year} today={now} busy={busy} onAllowance={allow} />}
      {making === null && <ErrorNote message={problem} />}
      {year !== undefined && shown === Number(now.slice(0, 4)) && <NextTrip trips={trips} today={now} navigate={navigate} />}
      <div className="year-columns">
        <div>
          {year !== undefined && <Calendar key={shown} year={shown} trips={trips} today={now} lit={lit} onLight={setLit} navigate={navigate} />}
          <PlannedTrips trips={planned} today={now} lit={lit} onLight={setLit} busy={busy} onMove={(trip, to) => void move(trip, to)} navigate={navigate} />
        </div>
        <div>
          <NextToDo key={shown} trips={trips} today={now} onTick={(task, isDone) => void tick(task, isDone)} onApprove={(trip, is) => void approve(trip, is)} navigate={navigate} />
          {ideasError !== null && <ErrorNote message={`The ideas are missing: ${ideasError}`} onRetry={() => void reloadIdeas()} />}
          {ideas !== undefined && <Someday ideas={ideas} onPlan={start} navigate={navigate} />}
        </div>
      </div>
      <section aria-label="Under way and finished">
        <div className="year-head">
          <h2>Under way and finished</h2>
          <button className="btn small year-narrow" onClick={() => start('trail')}>
            New trail
          </button>
        </div>
        <ErrorNote message={error} onRetry={() => void reload()} />
        {adventures === undefined && error === null && <p className="muted">Loading…</p>}
        {adventures?.length === 0 && (
          <p className="page-note">No adventures yet. Give a trip its name and dates: its activities, photos, weather, towns and summits come by themselves. A trail is a long way done in many outings: it starts with a GPX file of its stages.</p>
        )}
        <PicturesFrom pictures={pictures}>
          <div className="trips">
            {cards?.map((a) => (
              <Link key={a.id} className="trip-card" to={`${a.trail === null ? '/trips' : '/trails'}/${a.id}`} navigate={navigate}>
                <span className="trip-card-cover">{a.cover === null ? tent : <Picture photo={a.cover} isLarge alt="" />}</span>
                <b>{a.name}</b>
                {a.trail === null ? <TripLine trip={a} /> : <TrailLine trail={a.trail} isOnSite={a.isOnSite} />}
              </Link>
            ))}
          </div>
        </PicturesFrom>
      </section>
      {making === 'trail' && (
        <Sheet title="New trail" onClose={() => setMaking(null)}>
          <NewTrailForm busy={busy} onSave={(words) => void makeTrail(words)} />
          <ErrorNote message={problem} />
        </Sheet>
      )}
      {making !== null && making !== 'trail' && <NewTripSheet token={token} idea={making === 'trip' ? null : making} onClose={() => setMaking(null)} navigate={navigate} onSessionExpired={onSessionExpired} />}
    </>
  );
}

function TripLine({ trip: { from, to, state, isShared, isOnSite } }: { trip: Adventure }) {
  if (from === null || to === null) return null;
  return (
    <span className="muted">
      {spanOf(from, to)} · {daysText(from, to)}
      {state === 'ONGOING' && ' · under way'}
      {isShared && ' · shared'}
      {isOnSite && ' · on my site'}
    </span>
  );
}

function TrailLine({ trail: { kind, distanceMeters, doneMeters, stageCount, doneStageCount }, isOnSite }: { trail: NonNullable<Adventure['trail']>; isOnSite: boolean }) {
  return (
    <>
      <span className="trail-bar" style={{ color: TRAIL_COLORS[kind] }} aria-hidden="true">
        <i style={{ width: percent(doneMeters, distanceMeters) }} />
      </span>
      <span className="muted">
        {percent(doneMeters, distanceMeters)} of {kilometers(distanceMeters)} · {count(doneStageCount)} of {counted(stageCount, 'stage', 'stages')}
        {isOnSite && ' · on my site'}
      </span>
    </>
  );
}

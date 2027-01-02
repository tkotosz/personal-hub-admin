import { ICONS, useOver } from '@tkotosz/adventure-kit/ui';
import { useRef, useState } from 'react';
import type { UserError } from '../../api.ts';
import { ADVENTURES, BackToAdventures } from '../../adventures/Back.tsx';
import { useKept } from '../../explore/useKept.ts';
import type { PageProps } from '../../shell/Shell.tsx';
import { SiteButton } from '../../site/SiteForm.tsx';
import { changeTrip, changeTripHead, loadTrip, removeTrip, shareTrip, stopSharingTrip, type Shown, type Trip, type TripChanges } from '../../trips/api.ts';
import type { DoneOuting } from '../../trails/api.ts';
import { ShareForm } from '../../trips/ShareForm.tsx';
import { dayHasItsOwn, guestsSeePlan, hasItsOwn } from '../../trips/words.ts';
import '../../trips/trip.css';
import { ErrorNote, Sheet } from '../../ui/parts.tsx';
import { useApi } from '../../useApi.ts';
import { changeTripPlan, choosePlanVersion, loadPlanPictures, tickTripTodo, type TripPlan, type TripPlanChanges } from '../api.ts';
import { saveFile } from './hubFiles.ts';
import { trailAddress } from './OnTrail.tsx';
import { PlanForm, type PlanWords } from './PlanForm.tsx';
import { PlanView, type OwnersTools } from './PlanView.tsx';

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

/** The plan of a trip (`/trips/<id>`) and each of its days (`/trips/<id>/day/<number>`) for the owner: what `PlanView` shows, and how it is changed and shared. */
export function PlanPage({ token, plan, number, outings, keep, reload, navigate, onSessionExpired }: Props) {
  const { id, name, state } = plan.trip;
  const own = useKept<Trip | null>(`trip ${id}`, () => loadTrip(token, id), onSessionExpired);
  const trip = own.value ?? null;
  const { busy, error, setError, run, succeeded } = useApi(onSessionExpired);
  const [over, open, close, isOpen] = useOver<Over>();
  /** Set when of a change in the form only a half was saved. */
  const [isHalfSaved, setIsHalfSaved] = useState(false);
  const address = `/trips/${encodeURIComponent(id)}`;
  const openDay = plan.days.find((day) => day.number === number);
  /** Asked for once a day shows some, and not again while the page is open. */
  const withSights = useRef(false);
  withSights.current ||= openDay !== undefined && openDay.sights.length > 0;
  const pictures = useKept(`plan pictures ${id}`, () => loadPlanPictures(token, id), onSessionExpired, withSights.current);
  const ownAddress = `${address}?view=done`;
  const trailPage = plan.head.trail !== null && outings.length > 0 ? trailAddress(plan.head.trail) : null;
  const hasOwn = trip !== null && hasItsOwn(trip, outings);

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

  const owner: OwnersTools = {
    outings,
    storyAddress: state === 'PLANNED' && !hasOwn ? null : hasOwn ? ownAddress : (trailPage ?? ownAddress),
    storyAddressOf: (on) => {
      const done = trip?.days.find((day) => day.number === on);
      return trailPage !== null && done !== undefined && !dayHasItsOwn(done, outings) ? trailPage : ownAddress;
    },
    onTick: (todo, isDone) => void change(() => tickTripTodo(token, id, todo.id, isDone), (now, { head }) => ({ ...now, head: { ...now.head, ...head } })),
    onDaysOff: (areDaysOffApproved) => void changePlan({ areDaysOffApproved }),
    onVersion: (day, version) => void change(() => choosePlanVersion(token, id, day, version), (_, made) => made),
  };
  return (
    <>
      <PlanView
        plan={plan}
        number={number}
        trip={trip}
        address={address}
        pictures={pictures.value}
        owner={owner}
        busy={busy}
        navigate={navigate}
        onFile={(file) => void run(() => saveFile(token, file))}
        bar={
          <>
            <BackToAdventures navigate={navigate} />
            <span className="spacer" />
            {trip !== null && (trip.site !== null || outings.length > 0) && <SiteButton isOn={trip.site !== null} onClick={() => navigate(ownAddress)} />}
            <button type="button" className="btn plan-share" disabled={trip === null} onClick={() => turnTo('share')}>
              {ICONS.share} {trip?.share == null ? 'Share' : 'Shared'}
            </button>
            <button type="button" className="btn" onClick={() => turnTo('edit')}>
              {ICONS.pen} Edit
            </button>
          </>
        }
        notes={
          <>
            {over === null && <ErrorNote message={error} />}
            {own.error !== null && <ErrorNote message={own.error} onRetry={() => void own.reload()} />}
            {pictures.error !== null && <ErrorNote message={`The pictures are missing: ${pictures.error}`} onRetry={() => void pictures.reload()} />}
          </>
        }
      />
      {over === 'edit' && (
        <Sheet title="Edit the trip" onClose={close}>
          <PlanForm plan={plan} text={trip?.text ?? null} busy={busy} onSave={(words) => void save(words)} onRemove={() => void remove()} />
          <ErrorNote message={error !== null && isHalfSaved ? `${error} The rest is saved: only the name, the dates and the text about the trip are as they were.` : error} />
        </Sheet>
      )}
      {over === 'share' && trip !== null && (
        <Sheet title="Share the trip" onClose={close}>
          <ShareForm name={name} share={trip.share} isPlanShown={guestsSeePlan(plan, trip)} busy={busy} onShare={(shown) => void share(shown)} onStop={() => void stopSharing()} />
          <ErrorNote message={error} />
        </Sheet>
      )}
    </>
  );
}

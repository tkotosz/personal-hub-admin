import { getNameState, resendActivityName, TARGET_LABEL, type Activity } from './api.ts';
import type { UserError } from '../api.ts';

/** What is known of an activity's name on Strava and Ride with GPS: where it still has to go, and where the activity is. */
export type NameState = Pick<Activity, 'pendingTitlePushes' | 'links'>;

const LOOK_EVERY_MS = 2000;
/** The hub sends a name within a few seconds; what takes longer is tried again later. */
const LOOKS = 8;

const names = (targets: string[]) => targets.map((t) => TARGET_LABEL[t] ?? t).join(' and ');

/** How sending the name to these places went, in words. */
export function howItWent(targets: string[], { pendingTitlePushes, links }: NameState): string {
  const waiting = targets.filter((t) => pendingTitlePushes.some((p) => p.target === t));
  const settled = targets.filter((t) => !waiting.includes(t));
  // a place that turned out not to have the activity is no longer owed its name either
  const isThere = (t: string) => links[t as keyof NameState['links']] !== null;
  const sent = settled.filter(isThere);
  const missing = settled.filter((t) => !isThere(t));
  return [
    sent.length > 0 && `Name sent to ${names(sent)}.`,
    missing.length > 0 && `The activity is not on ${names(missing)}.`,
    waiting.length > 0 && `Still to send to ${names(waiting)}: the hub tries again by itself.`,
  ]
    .filter((part) => part !== false)
    .join(' ');
}

/**
 * Has the hub send the activity's name again, and waits until it went out or `LOOKS` looks are
 * over, or the page is closed (`isOpen`).
 */
export async function sendAgain(token: string, id: string, isOpen: () => boolean): Promise<{ state: NameState | null; words: string; userErrors: UserError[] }> {
  const { activity, userErrors } = await resendActivityName(token, id);
  if (activity === null) return { state: null, words: '', userErrors };
  const targets = activity.pendingTitlePushes.map((p) => p.target);
  let state: NameState = activity;
  for (let look = 0; look < LOOKS && state.pendingTitlePushes.length > 0 && isOpen(); look++) {
    await new Promise((resolve) => setTimeout(resolve, LOOK_EVERY_MS));
    state = (await getNameState(token, id)) ?? state;
  }
  return { state, words: howItWent(targets, state), userErrors };
}

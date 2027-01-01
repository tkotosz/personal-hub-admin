import { day } from '@tkotosz/adventure-kit/words';
import { graphql, type UserError } from '../api.ts';

/**
 * A store's coupon: a memory of the brain service, valid over its days (both included), with its
 * barcode and conditions. It is open while it was not used and its last day is not over.
 */
export type CouponProperties = {
  barcode?: string;
  barcode_format?: string;
  /** In forints. */
  minimum_spend?: number;
  /** true: the store takes no copies; false: a till has taken it from the phone; left out: not known. */
  paper_only?: boolean;
  /** `YYYY-MM-DD` */
  used_on?: string;
};

export type ListedCoupon = { id: string; title: string; happenedFrom: string | null; happenedTo: string | null; properties: CouponProperties };

export type Coupon = ListedCoupon & {
  kind: string;
  deletedAt: string | null;
  notes: { id: string; text: string }[];
  links: { type: string; other: { kind: string; title: string } }[];
};

/** The coupons not over yet; `to` leaves out those that start after it. */
export const COUPONS = 'query Coupons($from: DateTime!, $to: DateTime) { brainMemories(kind: COUPON, happenedFrom: $from, happenedTo: $to, first: 100) { nodes { id title happenedFrom happenedTo properties } } }';

/** A coupon's page: its reminder's link opens it too, so the address never changes. */
export const couponPath = (id: string) => `/coupons/${id.replace(/^owner\//, '')}`;

/** The memory a coupon's page shows: every coupon is one of the owner's memories. */
export const couponId = (path: string) => `owner/${path.slice('/coupons/'.length)}`;

export async function loadCoupons(token: string, now: Date): Promise<ListedCoupon[]> {
  return (await graphql<{ brainMemories: { nodes: ListedCoupon[] } }>(token, COUPONS, { from: now.toISOString() })).brainMemories.nodes;
}

/** null when there is no such coupon. */
export async function loadCoupon(token: string, id: string): Promise<Coupon | null> {
  const { brainMemory } = await graphql<{ brainMemory: Coupon | null }>(
    token,
    'query Coupon($id: ID!) { brainMemory(id: $id) { id kind title deletedAt happenedFrom happenedTo properties notes { id text } links { type other { kind title } } } }',
    { id },
  );
  return brainMemory === null || brainMemory.kind !== 'COUPON' || brainMemory.deletedAt !== null ? null : brainMemory;
}

/**
 * Marks a coupon used and stops its alerts. Safe to repeat: a coupon already used keeps its day, and
 * its reminder is withdrawn again without effect.
 */
export async function markCouponUsed(token: string, id: string, now: Date): Promise<{ userErrors: UserError[] }> {
  // read again: the change replaces the properties as a whole, the barcode with them
  const coupon = await loadCoupon(token, id);
  if (coupon === null) return { userErrors: [{ path: null, code: 'NOT_FOUND', message: 'There is no such coupon any more.' }] };
  if (coupon.properties.used_on === undefined) {
    const { changeBrainMemory } = await graphql<{ changeBrainMemory: { userErrors: UserError[] } }>(
      token,
      'mutation UseCoupon($input: ChangeBrainMemoryInput!) { changeBrainMemory(input: $input) { userErrors { path code message } } }',
      { input: { memoryId: id, properties: { ...coupon.properties, used_on: usedDay(coupon, now) }, reason: 'used the coupon' } },
    );
    if (changeBrainMemory.userErrors.length > 0) return changeBrainMemory;
  }
  try {
    const { withdrawAutomationReminder } = await graphql<{ withdrawAutomationReminder: { userErrors: UserError[] } }>(
      token,
      // set at revision 0, withdrawn at 1
      'mutation StopCouponAlerts($key: String!) { withdrawAutomationReminder(key: $key, sourceRevision: 1) { userErrors { path code message } } }',
      { key: `coupon:${id}` },
    );
    // the answer when the coupon has no reminder: nothing to stop
    const userErrors = withdrawAutomationReminder.userErrors.filter((e) => e.path?.join('.') !== 'sourceRevision');
    if (userErrors.length === 0) return { userErrors };
    throw new Error(userErrors.map((e) => e.message).join(' '));
  } catch (error) {
    throw new Error(`The coupon is marked used, but its alerts could not be stopped. Try again. (${error instanceof Error ? error.message : String(error)})`, { cause: error });
  }
}

/** Today, or its last day when it is marked used afterwards. */
export function usedDay(coupon: ListedCoupon, now: Date): string {
  const today = day(now);
  const last = coupon.happenedTo === null ? today : day(new Date(coupon.happenedTo));
  return last < today ? last : today;
}

const started = (c: ListedCoupon, now: Date) => c.happenedFrom === null || new Date(c.happenedFrom) <= now;
const over = (c: ListedCoupon, now: Date) => c.happenedTo !== null && new Date(c.happenedTo) < now;

/** The open ones: those valid now, then those that start later; the soonest to end first in both. */
export function openCoupons(coupons: ListedCoupon[], now: Date): { valid: ListedCoupon[]; later: ListedCoupon[] } {
  const end = (c: ListedCoupon) => (c.happenedTo === null ? Infinity : Date.parse(c.happenedTo));
  const open = coupons.filter((c) => c.properties.used_on === undefined && !over(c, now)).sort((a, b) => (end(a) === end(b) ? 0 : end(a) - end(b)));
  return { valid: open.filter((c) => started(c, now)), later: open.filter((c) => !started(c, now)) };
}

const shortDay = (moment: string) => new Date(moment).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

/** `Fri, 18 Dec – Thu, 31 Dec` */
export function validDays({ happenedFrom, happenedTo }: ListedCoupon): string {
  if (happenedFrom === null) return happenedTo === null ? 'no days given' : `until ${shortDay(happenedTo)}`;
  return happenedTo === null ? `from ${shortDay(happenedFrom)}` : `${shortDay(happenedFrom)} – ${shortDay(happenedTo)}`;
}

/** Where it stands: `last day`, `9 days left`, `starts in 3 days`, `used on …`, `over`. */
export function standing(coupon: ListedCoupon, now: Date): { text: string; tone: 'ok' | 'warn' | 'plain' } {
  if (coupon.properties.used_on !== undefined) return { text: `used on ${shortDay(`${coupon.properties.used_on}T12:00:00`)}`, tone: 'plain' };
  if (over(coupon, now)) return { text: 'over', tone: 'plain' };
  const days = (moment: string) => Math.round((Date.parse(`${day(new Date(moment))}T00:00:00Z`) - Date.parse(`${day(now)}T00:00:00Z`)) / 86_400_000);
  const inWords = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;
  if (!started(coupon, now)) return { text: `starts in ${inWords(days(coupon.happenedFrom!))}`, tone: 'plain' };
  if (coupon.happenedTo === null) return { text: 'valid', tone: 'ok' };
  const left = days(coupon.happenedTo);
  return left === 0 ? { text: 'last day', tone: 'warn' } : { text: `${inWords(left)} left`, tone: left <= 2 ? 'warn' : 'ok' };
}

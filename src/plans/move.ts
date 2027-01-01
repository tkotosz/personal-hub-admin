import type { UserError } from '../api.ts';
import { changeTripHead } from '../trips/api.ts';
import { changeTripPlan, type PlanPeriod, type YearTrip } from './api.ts';

/**
 * Makes one of its other dates the dates of a trip. Those it had become its other ones, so it can be moved back. Two changes: when
 * only the first is kept, the trip is moved and its other dates are as before, so it is loaded again in any case.
 */
export async function moveTrip(token: string, { id, from, to, plan }: YearTrip, other: PlanPeriod): Promise<{ userErrors: UserError[] }> {
  const otherDates = (plan?.otherDates ?? []).map((one) => (one.from === other.from && one.to === other.to ? { from, to, note: null } : one));
  const moved = await changeTripHead(token, id, { from: other.from, to: other.to });
  return moved.userErrors.length > 0 ? moved : changeTripPlan(token, id, { otherDates });
}

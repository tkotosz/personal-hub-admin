import { graphql, type UserError } from '../api.ts';

/** One time on the scale; what the scale did not measure is null. */
export type WeighIn = {
  id: string;
  measuredAt: string;
  /** The owner's local day, `2026-12-21`. */
  day: string;
  weightKilograms: number;
  bmi: number | null;
  bodyFatPercent: number | null;
  bodyWaterPercent: number | null;
  muscleMassKilograms: number | null;
  boneMassKilograms: number | null;
};

export type WeighInPage = { nodes: WeighIn[]; pageInfo: { hasNextPage: boolean; endCursor: string | null }; totalCount: number };

/** A day, a week (from Monday) or a month with a weigh-in in it, by its first day. */
export type TrendPoint = {
  startsOn: string;
  count: number;
  averageKilograms: number;
  lowestKilograms: number;
  highestKilograms: number;
  bodyFatPercent: number | null;
  muscleMassKilograms: number | null;
};

export type HealthStatus = {
  lastSuccessAt: string | null;
  problem: { message: string; whatToDo: string } | null;
  historyRead: boolean;
  syncAsked: boolean;
};

export type Period = 'DAY' | 'WEEK' | 'MONTH';

export const TREND_POINT = 'startsOn count averageKilograms lowestKilograms highestKilograms bodyFatPercent muscleMassKilograms';
const WEIGH_IN = 'id measuredAt day weightKilograms bmi bodyFatPercent bodyWaterPercent muscleMassKilograms boneMassKilograms';
const WEIGH_INS = `nodes { ${WEIGH_IN} } pageInfo { hasNextPage endCursor } totalCount`;
const STATUS = 'lastSuccessAt problem { message whatToDo } historyRead syncAsked';

/** The newest weigh-ins and how the sync stands. */
export async function getHealth(token: string): Promise<{ weighIns: WeighInPage; healthStatus: HealthStatus }> {
  return graphql(token, `query Health { weighIns(first: 20) { ${WEIGH_INS} } healthStatus { ${STATUS} } }`);
}

export async function moreWeighIns(token: string, after: string | null): Promise<WeighInPage> {
  return (await graphql<{ weighIns: WeighInPage }>(token, `query MoreWeighIns($after: String) { weighIns(first: 50, after: $after) { ${WEIGH_INS} } }`, { after })).weighIns;
}

/** The oldest first; `from` null is everything. */
export async function getTrend(token: string, by: Period, from: string | null): Promise<TrendPoint[]> {
  return (await graphql<{ weightTrend: TrendPoint[] }>(token, `query WeightTrend($by: WeightTrendPeriod!, $from: DateTime) { weightTrend(by: $by, from: $from) { ${TREND_POINT} } }`, { by, from })).weightTrend;
}

export async function syncHealth(token: string, wholeHistory: boolean): Promise<{ status: HealthStatus | null; userErrors: UserError[] }> {
  const data = await graphql<{ syncHealth: { status: HealthStatus | null; userErrors: UserError[] } }>(
    token,
    `mutation SyncHealth($wholeHistory: Boolean) { syncHealth(wholeHistory: $wholeHistory) { status { ${STATUS} } userErrors { path code message } } }`,
    { wholeHistory },
  );
  return data.syncHealth;
}

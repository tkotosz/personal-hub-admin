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

export type Page<T> = { nodes: T[]; pageInfo: { hasNextPage: boolean; endCursor: string | null }; totalCount: number };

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

/** A night's sleep, on the day of waking up; what the watch did not measure is null. */
export type Night = {
  id: string;
  day: string;
  bedtime: string;
  wakeTime: string;
  asleepMinutes: number;
  napMinutes: number;
  deepMinutes: number | null;
  lightMinutes: number | null;
  remMinutes: number | null;
  awakeMinutes: number | null;
  score: number | null;
};

export type SleepPoint = { startsOn: string; count: number; averageMinutes: number; shortestMinutes: number; longestMinutes: number; deepMinutes: number | null; remMinutes: number | null; score: number | null };

/** A day's heart rate in beats a minute, with the heart rate variability (ms) of the night that ended on it. */
export type HeartDay = {
  id: string;
  day: string;
  resting: number | null;
  lowest: number;
  highest: number;
  hrv: { lastNight: number; weekly: number | null; usualFrom: number | null; usualTo: number | null; status: 'BALANCED' | 'UNBALANCED' | 'LOW' | 'POOR' | null } | null;
};

export type HeartPoint = { startsOn: string; count: number; averageResting: number | null; lowestResting: number | null; highestResting: number | null; averageHrv: number | null };

export type HealthStatus = {
  lastSuccessAt: string | null;
  problem: { message: string; whatToDo: string } | null;
  historyRead: boolean;
  syncAsked: boolean;
};

export type Period = 'DAY' | 'WEEK' | 'MONTH';

export const TREND_POINT = 'startsOn count averageKilograms lowestKilograms highestKilograms bodyFatPercent muscleMassKilograms';
const WEIGH_IN = 'id measuredAt day weightKilograms bmi bodyFatPercent bodyWaterPercent muscleMassKilograms boneMassKilograms';
const NIGHT = 'id day bedtime wakeTime asleepMinutes napMinutes deepMinutes lightMinutes remMinutes awakeMinutes score';
export const SLEEP_POINT = 'startsOn count averageMinutes shortestMinutes longestMinutes deepMinutes remMinutes score';
export const HEART_DAY = 'id day resting lowest highest hrv { lastNight weekly usualFrom usualTo status }';
const HEART_POINT = 'startsOn count averageResting lowestResting highestResting averageHrv';
const PAGE = 'pageInfo { hasNextPage endCursor } totalCount';
const STATUS = 'lastSuccessAt problem { message whatToDo } historyRead syncAsked';

export async function getStatus(token: string): Promise<HealthStatus> {
  return (await graphql<{ healthStatus: HealthStatus }>(token, `query Health { healthStatus { ${STATUS} } }`)).healthStatus;
}

/** A page, the newest first: 20 to begin with, 50 with each one after. */
const size = (after: string | null): number => (after === null ? 20 : 50);

export async function getWeighIns(token: string, after: string | null): Promise<Page<WeighIn>> {
  return (await graphql<{ weighIns: Page<WeighIn> }>(token, `query WeighIns($first: Int, $after: String) { weighIns(first: $first, after: $after) { nodes { ${WEIGH_IN} } ${PAGE} } }`, { first: size(after), after })).weighIns;
}

export async function getNights(token: string, after: string | null): Promise<Page<Night>> {
  return (await graphql<{ nights: Page<Night> }>(token, `query Nights($first: Int, $after: String) { nights(first: $first, after: $after) { nodes { ${NIGHT} } ${PAGE} } }`, { first: size(after), after })).nights;
}

export async function getHeartDays(token: string, after: string | null): Promise<Page<HeartDay>> {
  return (await graphql<{ heartDays: Page<HeartDay> }>(token, `query HeartDays($first: Int, $after: String) { heartDays(first: $first, after: $after) { nodes { ${HEART_DAY} } ${PAGE} } }`, { first: size(after), after })).heartDays;
}

/** The trends have the oldest first; `from` is the first day, null for everything. */
export async function getTrend(token: string, by: Period, from: string | null): Promise<TrendPoint[]> {
  const moment = from === null ? null : new Date(`${from}T00:00:00`).toISOString();
  return (await graphql<{ weightTrend: TrendPoint[] }>(token, `query WeightTrend($by: WeightTrendPeriod!, $from: DateTime) { weightTrend(by: $by, from: $from) { ${TREND_POINT} } }`, { by, from: moment })).weightTrend;
}

export async function getSleepTrend(token: string, by: Period, from: string | null): Promise<SleepPoint[]> {
  return (await graphql<{ sleepTrend: SleepPoint[] }>(token, `query SleepTrend($by: WeightTrendPeriod!, $from: String) { sleepTrend(by: $by, from: $from) { ${SLEEP_POINT} } }`, { by, from })).sleepTrend;
}

export async function getHeartTrend(token: string, by: Period, from: string | null): Promise<HeartPoint[]> {
  return (await graphql<{ heartTrend: HeartPoint[] }>(token, `query HeartTrend($by: WeightTrendPeriod!, $from: String) { heartTrend(by: $by, from: $from) { ${HEART_POINT} } }`, { by, from })).heartTrend;
}

export async function syncHealth(token: string, wholeHistory: boolean): Promise<{ status: HealthStatus | null; userErrors: UserError[] }> {
  const data = await graphql<{ syncHealth: { status: HealthStatus | null; userErrors: UserError[] } }>(
    token,
    `mutation SyncHealth($wholeHistory: Boolean) { syncHealth(wholeHistory: $wholeHistory) { status { ${STATUS} } userErrors { path code message } } }`,
    { wholeHistory },
  );
  return data.syncHealth;
}

import { graphql, type UserError } from '../api.ts';
import type { AdventureState } from '../trails/api.ts';

/**
 * What is planned for a trip. Texts marked rich may have links and bold words in them: `Rich` in `text.tsx` shows them. Times are
 * minutes since midnight of their day (1470 is 0:30 of the next), distances are meters, and days are numbers, so they move with
 * the trip.
 */

/** `note` is rich. `due`: 2027-01-15; `dueText`: how that day is said, null for the day itself. `isHard`: missing it breaks the plan. */
export type PlanTodo = { id: string; what: string; note: string | null; due: string | null; dueText: string | null; isHard: boolean; phone: string | null; isDone: boolean };
/** Both rich. */
export type PlanNote = { what: string; note: string | null };
/** `note` and `state` are rich. */
export type PlanTicket = { what: string; note: string | null; state: string | null };
export type PlanWeather = { place: string; heightMeters: number | null; dayAndNight: string | null; coldestNight: string | null; dryDays: string | null };
/** A file that belongs to the plan: the line of the whole trip, a ticket, the old itinerary. */
export type PlanFile = { name: string; note: string | null; file: { id: string } };
export type PlanTrail = { id: string; name: string };
/** Other days it could be on, such as two weeks later if the weather is bad. */
export type PlanPeriod = { from: string; to: string; note: string | null };

/** What was planned for the trip as a whole. */
export type TripPlanHead = {
  /** One sentence: why, or from where to where. */
  summary: string | null;
  /** Such as #45c4e6. Null: the app gives it one. */
  color: string | null;
  /** How the nights are spent, such as Tent or Rooms. */
  sleep: string | null;
  people: string | null;
  /** False while the dates are only a possibility. */
  areDatesSettled: boolean;
  otherDates: PlanPeriod[];
  /** Numbers of the days that need a day off work. */
  daysOff: number[];
  areDaysOffApproved: boolean;
  /** What to know before asking for them. */
  daysOffNote: string | null;
  /** Numbers of the days the owner works from there. */
  workDays: number[];
  todos: PlanTodo[];
  tickets: PlanTicket[];
  weather: PlanWeather[];
  /** The trail it is an outing on. */
  trail: PlanTrail | null;
  /** The numbers of the stages of that trail it is for. */
  stages: number[];
  /** Found in the itinerary it was brought over from, and not taken over. */
  leftBehind: string[];
  files: PlanFile[];
  isOnSite: boolean;
};

export type YearTrip = {
  id: string;
  name: string;
  from: string;
  to: string;
  state: AdventureState;
  /** Null for a trip nothing was planned for. */
  plan: TripPlanHead | null;
  /** These and the outline are as planned, also once the trip is over: 0 and none without a plan. */
  rideDayCount: number;
  distanceMeters: number;
  climbMeters: number;
  /** The ways of its days, each simplified to a small outline (encoded lines). */
  outline: string[];
};

/** `daysOffAllowance`: null until the owner said how many they have. The first trip first. */
export type TripYear = { year: number; daysOffAllowance: number | null; trips: YearTrip[] };

export type PlanDayKind = 'RIDE' | 'HIKE' | 'TRAVEL' | 'REST' | 'WORK';
export type PlanStretch = { fromMeters: number; toMeters: number };
export type PlanFact = { name: string; value: string };
export type PlanTown = { alongMeters: number; name: string };
export type PlanPointKind = 'WATER' | 'BAKERY' | 'SHOP' | 'CAMP' | 'SIGHT' | 'SWIM' | 'BIKE' | 'FERRY' | 'TUNNEL' | 'STAMP' | 'SHELTER' | 'WARNING' | 'PARKING' | 'FOOD' | 'VIEW';
export type PlanPoint = {
  alongMeters: number;
  kind: PlanPointKind;
  name: string;
  latitude: number;
  longitude: number;
  /** How far beside the way. */
  offMeters: number | null;
  /** In OpenStreetMap's words: Mo-Fr 07:00-19:00; Sa 08:00-13:00. */
  opening: string | null;
  note: string | null;
  url: string | null;
};

/** `line`, `alongMeters` and `heights` have as many points each, or are empty: a way without a line yet. */
export type PlanRoute = {
  distanceMeters: number;
  climbMeters: number;
  /** Encoded. */
  line: string;
  /** How far each point is, ferries not counted. */
  alongMeters: number[];
  heights: number[];
  unpaved: PlanStretch[];
  facts: PlanFact[];
  towns: PlanTown[];
  points: PlanPoint[];
  /** The name of its file for the bike computer. */
  fileName: string | null;
  /** That file as it was planned, with every point: `line` is only for showing. */
  file: { id: string } | null;
};

/**
 * MOVING moves when the day runs late. FIXED, a ferry or a train, does not wait. CLOSES and OPENS: a road or a place does. AIM is
 * something to aim for, such as over the top by noon.
 */
export type PlanTimeKind = 'MOVING' | 'FIXED' | 'CLOSES' | 'OPENS' | 'AIM';
export type PlanTime = {
  at: number;
  kind: PlanTimeKind;
  what: string;
  note: string | null;
  /** How long one stays, such as 2.5 h. */
  stay: string | null;
  alongMeters: number | null;
  /** The rest is for a fixed one. When one has to be there. */
  beThereBy: number | null;
  /** How long the way there is, in minutes. */
  wayMinutes: number | null;
  /** The place in `times` one leaves from, counted from 0. */
  leaveFrom: number | null;
  /** When one is ready to go, when that is no place in `times`. */
  readyAt: number | null;
  /** The way there is the rest of the ride: worked out from where one is. */
  isRestOfRide: boolean;
  arrivesAt: number | null;
  /** Why one has to be there that early. */
  why: string | null;
  /** What to do when it was missed. */
  ifMissed: string | null;
  phone: string | null;
  /** Where the time is from, while it is not confirmed. */
  source: string | null;
  /** What speaks against it. */
  doubt: string | null;
  /** For OPENS: when it does. */
  opensAt: number | null;
};

/** `text` is rich; `season`: late March to 1 November. */
export type PlanNight = { name: string; text: string | null; url: string | null; phone: string | null; season: string | null; isBooked: boolean };
/** A version of another day, counted from 0. */
export type PlanPairing = { day: number; version: number };

/** One way the day can go. What is null is as on the day. */
export type PlanVersion = {
  name: string;
  times: PlanTime[];
  /** Whether the last time is the arrival at the place for the night. */
  endsThere: boolean;
  title: string | null;
  timesNote: string | null;
  route: PlanRoute | null;
  night: PlanNight | null;
  /** Choosing it chooses these on other days. */
  goesWith: PlanPairing[];
};

export type PlanOtherWay = { name: string; when: string | null; minutes: number | null; route: PlanRoute };
export type PlanStep = { what: string; note: string | null; length: string | null };
/** A ride (`rideMeters`, `to`) or a ferry (`ferry`, with its departures, or about every so many minutes). */
export type PlanLeg = { minutes: number; rideMeters: number | null; to: string | null; ferry: string | null; everyMinutes: number | null; departures: number[] };
/** What to do when the plan falls through: the steps, and the legs to work out when one arrives. */
export type PlanBackup = { title: string; text: string | null; steps: PlanStep[]; legs: PlanLeg[]; note: string | null; tooLate: string | null };
export type PlanSight = {
  name: string;
  where: string | null;
  text: string | null;
  url: string | null;
  latitude: number | null;
  longitude: number | null;
  /** Where on the way it is, or where one leaves the way for it. Null: not on the way, such as one to see after the hike. */
  alongMeters: number | null;
  /** How far from the way. */
  offMeters: number | null;
  /** Rich: who took the picture. */
  credit: string | null;
  /** WebP in Base64, null without one. Left out until somebody asks for the pictures (`loadPlanPictures`). */
  picture?: string | null;
};

/** `what`: what is done there, such as Leave the first car. */
export type PlanStop = { name: string; what: string | null; latitude: number; longitude: number };
/** A way by car around the day, such as To the start. At least two stops. `line` is encoded, empty when nobody looked it up; the map only says from where to where. */
export type PlanDrive = { name: string; stops: PlanStop[]; minutes: number | null; distanceMeters: number | null; line: string };
/** A page about the day elsewhere, such as the official one of its stage. */
export type PlanLink = { name: string; url: string; note: string | null };

export type PlanDay = {
  number: number;
  day: string;
  /** Counted up with each change, 0 while nothing was planned; sent back with a change. Not one of `versions`. */
  version: number;
  kind: PlanDayKind;
  /** Null: nothing was planned. */
  title: string | null;
  /** A few words for the list of days: the one thing to know. */
  brief: string | null;
  /** Rich. */
  lead: string | null;
  /** Such as Stages 11 and 12. */
  label: string | null;
  /** The one its times are in, when it is not the trip's. */
  timeZone: string | null;
  route: PlanRoute | null;
  /** The ways the day can go; none without times. */
  versions: PlanVersion[];
  /** The place in `versions` of the one that is the plan. */
  chosen: number;
  /** Rich. */
  timesNote: string | null;
  night: PlanNight | null;
  /** Good to know. */
  notes: PlanNote[];
  /** What to look out for, such as no water on the way. */
  warnings: PlanNote[];
  /** In the order they are driven. */
  drives: PlanDrive[];
  links: PlanLink[];
  otherWays: PlanOtherWay[];
  backup: PlanBackup | null;
  sights: PlanSight[];
};

/** A trip with everything that is planned for it: an empty head and empty days where nothing was. */
export type TripPlan = { trip: YearTrip; timeZone: string; head: TripPlanHead; days: PlanDay[] };

/** What is left out stays as it is. Lists are given whole, and null empties a text. A todo without an id is a new one. */
export type TripPlanChanges = Partial<Omit<TripPlanHead, 'trail' | 'todos' | 'files'>> & { todos?: (Omit<PlanTodo, 'id'> & { id?: string })[]; files?: PlanFileInput[]; trailId?: string | null };
/** A file of the hub, or a new one: the text of a GPX file, which the hub then keeps. Without both, the file that is there stays. */
type FileInput = { fileId?: string; gpx?: string };
export type PlanFileInput = Omit<PlanFile, 'file'> & FileInput;
type Drawn = 'distanceMeters' | 'climbMeters' | 'line' | 'alongMeters' | 'heights';
/** Without a line it is drawn from a new file, else it keeps the line, the heights and the distances it has. A `gpx` needs a `fileName`. */
export type PlanRouteInput = Omit<PlanRoute, Drawn | 'file'> & Partial<Pick<PlanRoute, Drawn>> & FileInput;
/** A whole day. A sight without a picture keeps the one of that name. */
export type PlanDayInput = Omit<PlanDay, 'number' | 'day' | 'version' | 'route' | 'versions' | 'otherWays'> & {
  route: PlanRouteInput | null;
  versions: (Omit<PlanVersion, 'route'> & { route: PlanRouteInput | null })[];
  otherWays: (Omit<PlanOtherWay, 'route'> & { route: PlanRouteInput })[];
};

/** `plan` is what was asked for of it, null when nothing changed. */
export type PlanAnswer<T> = { plan: T | null; userErrors: UserError[] };

const TODO = 'id what note due dueText isHard phone isDone';
const HEAD = `summary color sleep people areDatesSettled daysOff areDaysOffApproved daysOffNote workDays leftBehind isOnSite otherDates { from to note }
  todos { ${TODO} } tickets { what note state }
  weather { place heightMeters dayAndNight coldestNight dryDays } files { name note file { id } } trail { id name } stages`;
const YEAR_TRIP = `id name from to state rideDayCount distanceMeters climbMeters outline plan { ${HEAD} }`;
const ROUTE = `distanceMeters climbMeters line alongMeters heights fileName file { id } unpaved { fromMeters toMeters } facts { name value } towns { alongMeters name }
  points { alongMeters kind name latitude longitude offMeters opening note url }`;
const NIGHT = 'name text url phone season isBooked';
const TIME = 'at kind what note stay alongMeters beThereBy wayMinutes leaveFrom readyAt isRestOfRide arrivesAt why ifMissed phone source doubt opensAt';
const DAY = `number day version kind title brief lead label timeZone chosen timesNote route { ${ROUTE} } night { ${NIGHT} } notes { what note } warnings { what note }
  drives { name minutes distanceMeters line stops { name what latitude longitude } } links { name url note }
  versions { name endsThere title timesNote times { ${TIME} } route { ${ROUTE} } night { ${NIGHT} } goesWith { day version } }
  otherWays { name when minutes route { ${ROUTE} } }
  backup { title text note tooLate steps { what note length } legs { minutes rideMeters to ferry everyMinutes departures } }
  sights { name where text url latitude longitude alongMeters offMeters credit }`;
const PLAN = `timeZone trip { ${YEAR_TRIP} } head { ${HEAD} } days { ${DAY} }`;
const ERRORS = 'userErrors { path code message }';

export async function loadTripYear(token: string, year: number): Promise<TripYear> {
  return (await graphql<{ tripYear: TripYear }>(token, `query TripYear($year: Int!) { tripYear(year: $year) { year daysOffAllowance trips { ${YEAR_TRIP} } } }`, { year })).tripYear;
}

const rising = (of: PlanRoute | null): PlanRoute | null => of && { ...of, points: of.points.toSorted((a, b) => a.alongMeters - b.alongMeters) };
/** The hub keeps points and departures as they were given, so one added later stands at the end: here they come by kilometer and by time. */
const inOrder = (plan: TripPlan): TripPlan => ({
  ...plan,
  days: plan.days.map((day) => ({
    ...day, route: rising(day.route), versions: day.versions.map((version) => ({ ...version, route: rising(version.route) })), otherWays: day.otherWays.map((way) => ({ ...way, route: rising(way.route)! })),
    backup: day.backup && { ...day.backup, legs: day.backup.legs.map((leg) => ({ ...leg, departures: leg.departures.toSorted((a, b) => a - b) })) },
  })),
});
const answerInOrder = ({ plan, userErrors }: PlanAnswer<TripPlan>): PlanAnswer<TripPlan> => ({ plan: plan && inOrder(plan), userErrors });

/** Null when there is no such trip. Without the pictures of its sights, which are most of a long plan: several megabytes. */
export async function loadTripPlan(token: string, id: string): Promise<TripPlan | null> {
  const { tripPlan } = await graphql<{ tripPlan: TripPlan | null }>(token, `query TripPlan($id: ID!) { tripPlan(id: $id) { ${PLAN} } }`, { id });
  return tripPlan && inOrder(tripPlan);
}

/** The sights of each day, only with what shows which picture is whose. */
export type PlanPictures = { number: number; sights: Required<Pick<PlanSight, 'name' | 'picture'>>[] }[];
export async function loadPlanPictures(token: string, id: string): Promise<PlanPictures> {
  return (await graphql<{ tripPlan: { days: PlanPictures } | null }>(token, 'query PlanPictures($id: ID!) { tripPlan(id: $id) { days { number sights { name picture } } } }', { id })).tripPlan?.days ?? [];
}
/** No two sights of a day have the same name. */
export function withPictures<T extends Pick<PlanDay, 'number' | 'sights'>>(day: T, pictures: PlanPictures): T {
  const own = pictures.find(({ number }) => number === day.number)?.sights;
  return { ...day, sights: day.sights.map((sight) => ({ ...sight, picture: own?.find(({ name }) => name === sight.name)?.picture ?? null })) };
}

/** One mutation with an input; `asks` is what of the plan comes back. */
async function change<T>(token: string, field: string, input: object, asks: string): Promise<PlanAnswer<T>> {
  const type = field.charAt(0).toUpperCase() + field.slice(1);
  const data = await graphql<Record<string, PlanAnswer<T>>>(token, `mutation ${type}($input: ${type}Input!) { ${field}(input: $input) { plan { ${asks} } ${ERRORS} } }`, { input });
  return data[field];
}

/** Its days stay as they are, so they are not asked for. */
export const changeTripPlan = (token: string, tripId: string, changes: TripPlanChanges) => change<Pick<TripPlan, 'head'>>(token, 'changeTripPlan', { tripId, ...changes }, `head { ${HEAD} }`);

/** `version` is the one of the day that was read: the code CHANGED says that it is another one by now. */
export const saveTripPlanDay = async (token: string, tripId: string, { number, version }: Pick<PlanDay, 'number' | 'version'>, day: PlanDayInput) =>
  answerInOrder(await change<TripPlan>(token, 'saveTripPlanDay', { tripId, number, version, day }, PLAN));

/** Gives a day, or the one of its `versions` at this place, the way in a GPX file of the hub. */
export const drawTripPlanDay = async (token: string, tripId: string, number: number, version: number | null, fileId: string) =>
  answerInOrder(await change<TripPlan>(token, 'drawTripPlanDay', { tripId, number, version, fileId }, PLAN));

/** What goes with it is chosen on other days, too, so the whole plan comes back. */
export async function choosePlanVersion(token: string, tripId: string, number: number, version: number): Promise<PlanAnswer<TripPlan>> {
  const query = `mutation ChoosePlanVersion($tripId: ID!, $number: Int!, $version: Int!) { choosePlanVersion(tripId: $tripId, number: $number, version: $version) { plan { ${PLAN} } ${ERRORS} } }`;
  return answerInOrder((await graphql<{ choosePlanVersion: PlanAnswer<TripPlan> }>(token, query, { tripId, number, version })).choosePlanVersion);
}

export async function tickTripTodo(token: string, tripId: string, todoId: string, isDone: boolean): Promise<PlanAnswer<{ head: Pick<TripPlanHead, 'todos'> }>> {
  const query = `mutation TickTripTodo($tripId: ID!, $todoId: ID!, $isDone: Boolean!) { tickTripTodo(tripId: $tripId, todoId: $todoId, isDone: $isDone) { plan { head { todos { ${TODO} } } } ${ERRORS} } }`;
  return (await graphql<{ tickTripTodo: PlanAnswer<{ head: Pick<TripPlanHead, 'todos'> }> }>(token, query, { tripId, todoId, isDone })).tickTripTodo;
}

export type DaysOffAnswer = { year: Pick<TripYear, 'daysOffAllowance'> | null; userErrors: UserError[] };
export async function setDaysOffAllowance(token: string, year: number, days: number): Promise<DaysOffAnswer> {
  const query = `mutation SetDaysOffAllowance($year: Int!, $days: Int!) { setDaysOffAllowance(year: $year, days: $days) { year { daysOffAllowance } ${ERRORS} } }`;
  return (await graphql<{ setDaysOffAllowance: DaysOffAnswer }>(token, query, { year, days })).setDaysOffAllowance;
}

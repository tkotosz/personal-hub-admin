import type { PlanDay, PlanTime } from '../api.ts';

/**
 * What is chosen on the road for one day; kept in the browser and never sent. `late`: by how many minutes, said at `lateAt`. `km`:
 * where one is, said at `kmAt`. `onTheWay`: the fixed time one has left for. Minutes are of the day, as in the plan.
 */
export type DayChoice = {
  /** By its name, so that a plan that was changed meanwhile never gives another one. `insteadOf`: what the plan had then. */
  version?: { name: string; insteadOf: string };
  late?: number;
  lateAt?: number;
  km?: number;
  kmAt?: number;
  onTheWay?: string;
};
/** By the day, such as 2027-05-06. */
export type DayChoices = Record<string, DayChoice>;

/** A day as it goes by what was chosen: title, way, night and times are those of the version. */
export type RoadDay = PlanDay & { times: PlanTime[]; endsThere: boolean; picked: number };

/** The version chosen on the road, for as long as the plan itself has not chosen another one since. */
function pickedOf(day: PlanDay, choice: DayChoice | undefined): number {
  const own = choice?.version;
  if (own === undefined || own.insteadOf !== day.versions[day.chosen]?.name) return day.chosen;
  const at = day.versions.findIndex((version) => version.name === own.name);
  return at < 0 ? day.chosen : at;
}

export const roadDays = (days: PlanDay[], choices: DayChoices): RoadDay[] =>
  days.map((day) => {
    const picked = pickedOf(day, choices[day.day]);
    const version = day.versions[picked];
    return {
      ...day, picked, times: version?.times ?? [], endsThere: version?.endsThere ?? false,
      title: version?.title ?? day.title, timesNote: version?.timesNote ?? day.timesNote, route: version?.route ?? day.route, night: version?.night ?? day.night,
    };
  });

/** What changes when a version is chosen: the day starts on time again, and what goes with it is chosen on the other days. */
export function choosing(days: PlanDay[], day: PlanDay, version: number): DayChoices {
  const changes: DayChoices = {};
  const choose = (of: PlanDay | undefined, at: number, more: DayChoice = {}) => {
    const [chosen, instead] = [of?.versions[at], of?.versions[of.chosen]];
    if (of !== undefined && chosen !== undefined && instead !== undefined) changes[of.day] = { version: { name: chosen.name, insteadOf: instead.name }, ...more };
  };
  for (const pair of day.versions[version]?.goesWith ?? []) choose(days.find((other) => other.number === pair.day), pair.version);
  choose(day, version, { late: undefined, lateAt: undefined, onTheWay: undefined });
  return changes;
}

/** Each day keeps what is not changed. */
export function withChoices(now: DayChoices, changes: DayChoices): DayChoices {
  return { ...now, ...Object.fromEntries(Object.entries(changes).map(([day, change]) => [day, { ...now[day], ...change }])) };
}

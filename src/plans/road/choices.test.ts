import { expect, it } from 'vitest';
import { choosing, roadDays, withChoices, type DayChoices } from './choices.ts';
import { at, day, route, time, version } from './made.ts';

const days = [
  day(1, { title: 'To the mill', route: route(40), versions: [version('Short', [time(at(8), 'Leave')], { goesWith: [{ day: 2, version: 0 }] }), version('Long', [time(at(7), 'Leave')], { title: 'To the pass', route: route(60), goesWith: [{ day: 2, version: 1 }] })] }),
  day(2, { versions: [version('Early', []), version('Late', [])] }),
];

it('a version has its own title and way, the rest is as on the day', () => {
  expect(roadDays(days, {})[0]).toMatchObject({ picked: 0, title: 'To the mill', route: { distanceMeters: 40_000 }, times: [{ at: at(8) }] });
  const chosen = roadDays(days, withChoices({}, choosing(days, days[0], 1)));
  expect(chosen[0]).toMatchObject({ picked: 1, title: 'To the pass', route: { distanceMeters: 60_000 }, times: [{ at: at(7) }] });
  expect(chosen[1].picked).toBe(1);
});

it('choosing starts the day on time again, and keeps the kilometer', () => {
  const before: DayChoices = { '2031-06-01': { late: 30, lateAt: 500, km: 12, kmAt: 500, onTheWay: 'Boat' } };
  const after = withChoices(before, choosing(days, days[0], 1));
  expect(JSON.parse(JSON.stringify(after))).toEqual({ '2031-06-01': { km: 12, kmAt: 500, version: { name: 'Long', insteadOf: 'Short' } }, '2031-06-02': { version: { name: 'Late', insteadOf: 'Early' } } });
});

it('what was chosen on the road gives way when the plan itself has chosen since, or does not have it any more', () => {
  const choices = withChoices({}, choosing(days, days[0], 1));
  expect(roadDays([{ ...days[0], versions: [version('Another', []), ...days[0].versions], chosen: 1 }], choices)[0].picked).toBe(2);
  expect(roadDays([{ ...days[0], versions: [days[0].versions[0], version('Another', [])] }], choices)[0].picked).toBe(0);
  const three = [{ ...days[0], versions: [...days[0].versions, version('Third', [])], chosen: 2 }];
  expect(roadDays(three, choices)[0].picked).toBe(2);
});

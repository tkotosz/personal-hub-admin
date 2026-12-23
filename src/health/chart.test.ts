import { describe, expect, it } from 'vitest';
import type { HeartPoint, SleepPoint, TrendPoint } from './api.ts';
import { dots, gridValues, HEART_MEASURES, isRange, monthChange, monthTicks, periodName, place, rangeDay, rangeStart, signed, SLEEP_MEASURES, usual, WEIGHT_MEASURES } from './chart.ts';

const point = (startsOn: string, averageKilograms: number, bodyFatPercent: number | null = null): TrendPoint => ({
  startsOn,
  count: 1,
  averageKilograms,
  lowestKilograms: averageKilograms,
  highestKilograms: averageKilograms,
  bodyFatPercent,
  muscleMassKilograms: null,
});

describe('the chart', () => {
  it('knows its ranges and where they start', () => {
    expect([isRange('1y'), isRange('2y'), isRange(null), isRange('toString')]).toEqual([true, false, false, false]);
    expect(rangeStart('all', new Date())).toBeNull();
    expect(rangeStart('3m', new Date(2026, 11, 21, 9))).toBe(new Date(2026, 8, 21).toISOString());
    expect([rangeDay('3m', new Date(2026, 11, 21, 9)), rangeDay('all', new Date())]).toEqual(['2026-09-21', null]);
  });

  it('leaves out the points without the measure', () => {
    expect(dots([point('2026-12-01', 70), point('2026-12-02', 70, 18)], WEIGHT_MEASURES.fat).map((d) => [d.day, d.value])).toEqual([['2026-12-02', 18]]);
  });

  it('draws round lines around the values', () => {
    expect(gridValues(70.2, 72.9)).toEqual([70, 71, 72, 73]);
    expect(gridValues(70, 70)).toEqual([70, 70.2, 70.4]);
    expect(gridValues(60.4, 88)).toEqual([60, 70, 80, 90]);
  });

  it('names as many months as fit, January by its year', () => {
    expect(monthTicks('2026-10-15', '2027-02-03', 6)).toEqual([
      { day: '2026-11-01', label: 'Nov' },
      { day: '2026-12-01', label: 'Dec' },
      { day: '2027-01-01', label: '2027' },
      { day: '2027-02-01', label: 'Feb' },
    ]);
    expect(monthTicks('2024-01-01', '2026-12-01', 5).map((t) => t.label)).toEqual(['2024', '2025', '2026']);
  });

  it('places days by time, not by their number', () => {
    expect(['2026-12-01', '2026-12-02', '2026-12-11'].map((d) => place(d, '2026-12-01', '2026-12-11'))).toEqual([0, 0.1, 1]);
    expect(place('2026-12-01', '2026-12-01', '2026-12-01')).toBe(0.5);
  });

  it('names what a point stands for', () => {
    expect([periodName('2026-12-21', 'DAY'), periodName('2026-12-21', 'WEEK'), periodName('2026-12-01', 'MONTH')]).toEqual(['21 Dec 2026', 'Week of 21 Dec 2026', 'Dec 2026']);
  });
});

describe('the change in 4 weeks', () => {
  it('compares two averages of 7 days', () => {
    const change = monthChange([point('2026-11-10', 90), point('2026-11-18', 72), point('2026-11-22', 74), point('2026-12-15', 71), point('2026-12-20', 73)]);
    expect(change).toBeCloseTo(-1);
  });

  it('is not known without a weigh-in in both', () => {
    expect(monthChange([])).toBeNull();
    expect(monthChange([point('2026-12-20', 73)])).toBeNull();
  });

  it('is said with its sign', () => {
    expect([signed(-0.62), signed(1.2), signed(0.04), signed(-0.04)]).toEqual(['−0.6', '+1.2', '±0.0', '±0.0']);
  });
});

const sleepPoint = (startsOn: string, averageMinutes: number, more: Partial<SleepPoint> = {}): SleepPoint => ({ startsOn, count: 1, averageMinutes, shortestMinutes: averageMinutes, longestMinutes: averageMinutes, deepMinutes: null, remMinutes: null, score: null, ...more });
const heartPoint = (more: Partial<HeartPoint>): HeartPoint => ({ startsOn: '2026-12-14', count: 1, averageResting: null, lowestResting: null, highestResting: null, averageHrv: null, ...more });

describe('what a point of sleep or heart rate says', () => {
  it('draws hours and reads hours and minutes', () => {
    const [dot] = dots([sleepPoint('2026-12-14', 431)], SLEEP_MEASURES.asleep);
    expect(dot.value).toBeCloseTo(7.183);
    expect([SLEEP_MEASURES.asleep.text(dot.value), SLEEP_MEASURES.asleep.text(6.999)]).toEqual(['7h 11m', '7h 00m']);
  });

  it('tells the span of a period with several', () => {
    const week = sleepPoint('2026-12-14', 431, { count: 7, shortestMinutes: 45, longestMinutes: 500 });
    expect([SLEEP_MEASURES.asleep.more(week), SLEEP_MEASURES.asleep.more(sleepPoint('2026-12-14', 431))]).toEqual(['45m to 8h 20m, 7 nights', null]);
    expect(HEART_MEASURES.resting.more(heartPoint({ count: 7, averageResting: 52.3, lowestResting: 50, highestResting: 55 }))).toBe('50 to 55, 7 days');
  });

  it('leaves out what was not measured', () => {
    expect(dots([sleepPoint('2026-12-14', 431)], SLEEP_MEASURES.deep)).toEqual([]);
    expect(dots([heartPoint({ averageHrv: 58.3 })], HEART_MEASURES.resting)).toEqual([]);
  });
});

describe('the usual of 4 weeks', () => {
  it('is the average of the 28 days up to the last one', () => {
    const points = [sleepPoint('2026-11-22', 60), sleepPoint('2026-11-23', 420), sleepPoint('2026-12-20', 480)];
    expect(usual(points, SLEEP_MEASURES.asleep)).toBe(7.5);
  });

  it('is not known without any', () => {
    expect([usual([], SLEEP_MEASURES.asleep), usual([sleepPoint('2026-12-20', 480)], SLEEP_MEASURES.score)]).toEqual([null, null]);
  });
});

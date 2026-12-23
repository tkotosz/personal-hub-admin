import { describe, expect, it } from 'vitest';
import type { TrendPoint } from './api.ts';
import { dots, gridValues, isRange, monthChange, monthTicks, periodName, place, rangeStart, signed } from './chart.ts';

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
  });

  it('leaves out the points without the measure', () => {
    expect(dots([point('2026-12-01', 70), point('2026-12-02', 70, 18)], 'fat').map((d) => [d.day, d.value])).toEqual([['2026-12-02', 18]]);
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

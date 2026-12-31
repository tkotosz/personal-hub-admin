import { describe, expect, it } from 'vitest';
import { asPeak, countryName, countryPath, heightSteps, inOrder, newPerYear, ofHeight, stillToReach, summitPath, withPeak, withSummit, type Peak, type VisitedSummit } from './api.ts';

const summit = (id: string, elevationMeters: number | null, dayCount: number, firstDay: string): VisitedSummit => ({
  id, kind: 'PEAK', name: id, elevationMeters, latitude: 47, longitude: 19, dayCount, activityCount: dayCount, firstDay, ignoresPhotos: false,
});
const SUMMITS = [
  summit('low', 210, 3, '2025-05-01'),
  summit('unknown', null, 3, '2026-02-01'),
  summit('high', 940, 1, '2026-01-10'),
];
const ids = (summits: VisitedSummit[]) => summits.map((s) => s.id);

describe('summits', () => {
  it('are ordered by the first visit, the height or the visits', () => {
    expect(ids(inOrder(SUMMITS, 'newest'))).toEqual(['unknown', 'high', 'low']);
    expect(ids(inOrder(SUMMITS, 'highest'))).toEqual(['high', 'low', 'unknown']);
    expect(ids(inOrder(SUMMITS, 'visits'))).toEqual(['unknown', 'low', 'high']);
  });

  it('are counted by the year they were new in', () => {
    expect(newPerYear(SUMMITS)).toEqual([{ year: 2026, count: 2 }, { year: 2025, count: 1 }]);
    expect(newPerYear([])).toEqual([]);
  });

  it('move to those the owner was not on, and back', () => {
    const all = { summits: SUMMITS, denied: [], summitsStatus: { countries: [], activitiesWithoutPeaksAround: [] } };
    const denied = withSummit(all, { ...SUMMITS[2], firstDay: null, ignoresPhotos: true });
    expect([ids(denied.summits), denied.denied.map((s) => s.id)]).toEqual([['low', 'unknown'], ['high']]);
    const back = withSummit(denied, SUMMITS[2]);
    expect([ids(back.summits), back.denied]).toEqual([['low', 'unknown', 'high'], []]);
  });

  it("keep the slash of OpenStreetMap's id out of the address", () => {
    expect(summitPath('node/7')).toBe('/map/summits?summit=node%2F7');
  });

  it('have an address with the year of the list they were opened from', () => {
    expect(summitPath('node/7', 2025)).toBe('/map/summits?summit=node%2F7&year=2025');
  });
});

const peak = (name: string, elevationMeters: number | null, isReached = false): Peak => ({ id: name, name, elevationMeters, latitude: 47, longitude: 19, isReached });
const names = (peaks: Peak[]) => peaks.map((p) => p.name);

describe("a country's peaks", () => {
  const PEAKS = [peak('unknown', null), peak('low', 210), peak('b', 700), peak('reached', 800, true), peak('a', 700)];

  it('still to reach are the highest first, those of unknown height last', () => {
    expect(names(stillToReach(PEAKS))).toEqual(['a', 'b', 'low', 'unknown']);
  });

  it('of a least height leave out those of unknown height', () => {
    expect(names(ofHeight(PEAKS, null))).toHaveLength(5);
    expect(names(ofHeight(PEAKS, 700))).toEqual(['b', 'reached', 'a']);
  });

  it('have heights to choose from that suit the highest', () => {
    expect(heightSteps([])).toEqual([]);
    expect(heightSteps([peak('hill', 330), peak('unknown', null)])).toEqual([]);
    expect(heightSteps(PEAKS)).toEqual([500, 700]);
    expect(heightSteps([peak('high', 2400)])).toEqual([1000, 1500, 2000]);
    expect(heightSteps([peak('highest', 4100)])).toEqual([1000, 2000, 3000]);
  });

  it('keep the opened one among them, and stay the same list when it is there already', () => {
    expect(withPeak(PEAKS, undefined)).toBe(PEAKS);
    expect(withPeak(PEAKS, peak('low', 210))).toBe(PEAKS);
    const opened = asPeak(SUMMITS[2]);
    expect(names(withPeak(ofHeight(PEAKS, 700), opened))).toEqual(['b', 'reached', 'a', 'high']);
    expect(opened.isReached).toBe(true);
  });

  it('have an address with the height and the opened one', () => {
    expect(countryPath('HU')).toBe('/map/summits?country=HU');
    expect(countryPath('HU', 500, 'node/7')).toBe('/map/summits?country=HU&height=500&summit=node%2F7');
    expect(countryName('HU')).toBe('Hungary');
  });
});

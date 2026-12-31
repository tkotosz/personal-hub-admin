import { encoded } from '@tkotosz/adventure-kit/map';
import { describe, expect, it } from 'vitest';
import type { Candidate, Trail, TrailOuting, TrailStage, TrailStamp } from './api.ts';
import { aheadParts, chaptersOf, climbAhead, columnsOf, doneMetersOf, doneShares, goesOnAt, isWalked, nextStage, paceOf, spotAt, stampsOf, wayOf, withDone } from './way.ts';
import { aboutCandidate, aboutChapter, datesOf, endOf, factsOf, listed, percent, rowsOf, shapeOf, stagesText, titleOf, whereText } from './words.ts';

const HEIGHTS = [100, 110, 120, 130, 140, 150, 140, 130, 120, 110, 100];
/** 10 km with a point at every kilometer. */
const stage = (number: number, more: Partial<TrailStage> = {}): TrailStage => ({
  number, name: `Place ${number} – Place ${number + 1}`, distanceMeters: 10_000, climbMeters: 50, isDone: false, doneParts: [],
  route: encoded(HEIGHTS.map((_, i) => [5 + number + i / 10, 45])), heights: HEIGHTS, ...more,
});
const outing = (id: string, day: string, stages: number[], more: Partial<TrailOuting> = {}): TrailOuting => ({
  activity: { id, sport: 'hiking', name: id, startedAt: `${day}T08:00:00Z`, durationSeconds: 3600, distanceMeters: 10_000, elevationGainMeters: 100 },
  day, note: null, stages, onTrailMeters: 10_000, towns: [], summits: [], photos: [], photoCount: 0, ...more,
});
const DONE = { isDone: true, doneParts: [{ from: 0, to: 10 }] };

describe('the way', () => {
  const way = wayOf([stage(1, DONE), stage(2, { doneParts: [{ from: 0, to: 4 }, { from: 7, to: 8 }] }), stage(3)]);

  it('leads from a place in meters to a stage and its nearest point', () => {
    expect([0, 4_900, 10_000, 29_999, 99_999, -5].map((m) => [spotAt(way, m).stage.number, spotAt(way, m).point])).toEqual([[1, 0], [1, 5], [2, 0], [3, 10], [3, 10], [1, 0]]);
  });

  it('knows what is done and what is ahead, without gaps between them', () => {
    const [first, second, third] = way.stages;
    expect(aheadParts(first)).toEqual([]);
    expect(aheadParts(second)).toEqual([{ from: 4, to: 7 }, { from: 8, to: 10 }]);
    expect(aheadParts(third)).toEqual([{ from: 0, to: 10 }]);
    expect([4, 5, 7, 9].map((p) => isWalked(second, p))).toEqual([true, false, true, false]);
    expect(doneMetersOf(first)).toBe(10_000);
    expect(doneMetersOf(second)).toBeCloseTo((7 / 11) * 10_000);
    expect(doneMetersOf(third)).toBe(0);
    expect([first, second, third].map(doneShares)).toEqual([[{ from: 0, to: 1 }], [{ from: 0, to: 0.4 }, { from: 0.7, to: 0.8 }], []]);
    // up to the fifth point and down again
    expect([climbAhead(first), climbAhead(second), climbAhead(third)]).toEqual([0, 10, 50]);
  });

  it('is drawn in columns as high as the highest point in each', () => {
    const columns = columnsOf(way, 6);
    expect(columns.map((c) => c.stage.number)).toEqual([1, 1, 2, 2, 3, 3]);
    expect(columns.map((c) => c.height)).toEqual([150, 150, 150, 150, 150, 150]);
    expect(columns.map((c) => c.isWalked)).toEqual([true, true, true, false, false, false]);
    expect(columnsOf(way, 0)).toEqual([]);
    // more columns than points: none is empty
    expect(columnsOf(way, 300).every((c) => c.height >= 100)).toBe(true);
  });

  it('looks flat when it is flat', () => {
    expect(way.highest - way.lowest).toBe(200);
  });
});

describe('the chapters', () => {
  const way = wayOf([stage(1), stage(2), stage(3), stage(4)]);

  it('join a stage of several outings and the stages of one, in the order of the stages', () => {
    const chapters = chaptersOf(way, [outing('a', '2026-01-01', [3]), outing('b', '2026-02-01', [1]), outing('c', '2026-03-01', [1, 2]), outing('d', '2026-04-01', [])]);
    expect(chapters.map((c) => [c.stages.map((s) => s.number), c.outings.map((o) => o.activity.id)])).toEqual([[[1, 2], ['b', 'c']], [[3], ['a']], [[], ['d']]]);
  });

  it('join two that a later outing brings together', () => {
    const [only, ...others] = chaptersOf(way, [outing('a', '2026-01-01', [1]), outing('b', '2026-02-01', [2]), outing('c', '2026-03-01', [2, 1])]);
    expect([only.stages.map((s) => s.number), only.outings.length, others.length]).toEqual([[1, 2], 3, 0]);
  });

  it('stay apart when each outing ends in the middle of a stage, and share it', () => {
    const numbers = (...outings: number[][]) => chaptersOf(way, outings.map((stages, i) => outing(`o${i}`, `2026-0${i + 1}-01`, stages))).map((c) => [c.stages.map((s) => s.number).join(), c.outings.length]);
    expect(numbers([1], [1, 2], [2, 3], [3, 4])).toEqual([['1,2', 2], ['2,3', 1], ['3,4', 1]]);
    // one on the stage they share is told with the later of both
    expect(numbers([1, 2], [2, 3], [2])).toEqual([['1,2', 1], ['2,3', 2]]);
    // two that begin on the same stage: the shorter one first
    expect(numbers([1, 2, 4], [1, 3])).toEqual([['1,3', 1], ['1,2,4', 1]]);
  });

  it('have the stamps of their days, rather than those of their stages', () => {
    const stamp = (name: string, stage: number, stampedOn: string | null) => ({ name, stage, stampedOn }) as TrailStamp;
    const chapters = chaptersOf(way, [outing('a', '2026-01-01', [1, 2]), outing('b', '2026-02-01', [2, 3])]);
    const got = stampsOf(chapters, [stamp('mill', 1, '2026-01-01'), stamp('shared', 2, '2026-02-01'), stamp('end of a stage nobody was on', 4, '2026-02-01'), stamp('ahead', 4, null)]);
    expect(chapters.map((c) => got.get(c)!.map((s) => s.name))).toEqual([['mill'], ['shared', 'end of a stage nobody was on']]);
  });

  it('are named after their stages', () => {
    const title = (...names: string[]) => titleOf({ stages: wayOf(names.map((name, i) => stage(i + 1, { name }))).stages, outings: [] });
    expect(title('Mill – Harbor')).toBe('Mill – Harbor');
    expect(title('Mill – Harbor', 'Harbor – Ferry')).toBe('Mill – Harbor – Ferry');
    expect(title('Mill – Harbor', 'Hill - Ferry')).toBe('Mill – Harbor, Hill - Ferry');
    expect(title('Mill', 'Ferry')).toBe('Mill, Ferry');
    expect(title()).toBe('Not on the trail as it is drawn now');
  });

  it('say how far and when', () => {
    const [chapter] = chaptersOf(wayOf([stage(1, DONE), stage(2, DONE)]), [outing('a', '2026-04-18', [1]), outing('b', '2026-04-19', [1, 2])]);
    expect(aboutChapter(chapter)).toBe('20 km, 100 m up. 18 to 19 April 2026');
    const [begun] = chaptersOf(wayOf([stage(1, { doneParts: [{ from: 0, to: 4 }] })]), [outing('a', '2026-04-18', [1])]);
    expect(aboutChapter(begun)).toBe('5 of 10 km. 18 April 2026');
  });
});

describe('what comes next', () => {
  it('is the first stage not done after the latest outing, else the first one left', () => {
    const next = (stages: TrailStage[], ...outings: TrailOuting[]) => nextStage(wayOf(stages), outings)?.number ?? null;
    expect(next([stage(1), stage(2)])).toBe(1);
    expect(next([stage(1), stage(2, DONE), stage(3)], outing('a', '2026-01-01', [2]))).toBe(3);
    expect(next([stage(1), stage(2, DONE)], outing('a', '2026-01-01', [2]))).toBe(1);
    expect(next([stage(1), stage(2), stage(3)], outing('a', '2026-01-01', [2]))).toBe(2);
    expect(next([stage(1, DONE)], outing('a', '2026-01-01', [1]))).toBeNull();
  });

  it('goes on behind a part that was gone around', () => {
    // points 100 meters apart
    const fine = (...doneParts: { from: number; to: number }[]) => goesOnAt(wayOf([stage(1, { heights: Array.from({ length: 101 }, () => 100), doneParts })]).stages[0]);
    expect(fine({ from: 0, to: 20 }, { from: 24, to: 60 })).toBe(6_000);
    expect(fine({ from: 2, to: 60 })).toBe(6_000);
    expect(fine({ from: 0, to: 20 }, { from: 31, to: 60 })).toBe(2_000);
  });

  it('goes on behind what was done from its beginning', () => {
    const { stages } = wayOf([stage(1), stage(2, { doneParts: [{ from: 0, to: 4 }] }), stage(3, { doneParts: [{ from: 5, to: 10 }] })]);
    expect(stages.map(goesOnAt)).toEqual([0, 14_000, 20_000]);
  });
});

describe('the pace', () => {
  const trail = { state: 'ONGOING' as const, distanceMeters: 100_000, doneMeters: 20_000, outings: [outing('a', '2025-01-01', [1]), outing('b', '2025-07-01', [2], { onTrailMeters: 30_000 })] };

  it('goes on as it went so far', () => {
    const pace = paceOf(trail, '2026-01-01')!;
    expect(pace.steps.map((s) => s.meters)).toEqual([5_000, 20_000]);
    expect(pace.end - pace.today).toBe(4 * 365);
    expect([pace.perOuting, pace.outingsLeft]).toEqual([10_000, 8]);
  });

  it('says nothing after less than half a year, before the first outing and at the end', () => {
    expect(paceOf(trail, '2025-06-01')?.today).toBe(Date.parse('2025-07-01') / 86_400_000);
    expect(paceOf({ ...trail, outings: trail.outings.slice(0, 1) }, '2025-06-01')).toBeNull();
    expect(paceOf({ ...trail, outings: [] }, '2026-01-01')).toBeNull();
    expect(paceOf({ ...trail, state: 'FINISHED' }, '2026-01-01')).toBeNull();
  });
});

describe('the words', () => {
  it('sets the small photos in full rows of at most four', () => {
    expect([0, 1, 2, 4, 5, 6, 7, 9, 10, 13].map(rowsOf)).toEqual([[], [1], [2], [4], [2, 3], [3, 3], [3, 4], [3, 3, 3], [3, 3, 4], [3, 3, 3, 4]]);
  });

  it('never call a begun trail 0% or an unfinished one 100%', () => {
    expect([percent(0, 100), percent(0.1, 100), percent(26.4, 100), percent(99.9, 100), percent(100, 100), percent(5, 0)]).toEqual(['0%', '1%', '26%', '99%', '100%', '0%']);
  });

  it('list things, stages and days', () => {
    expect([listed([]), listed([1]), listed([1, 2, 5])]).toEqual(['', '1', '1, 2 and 5']);
    expect([stagesText([4]), stagesText([4, 5]), stagesText([])]).toEqual(['Stage 4', 'Stages 4 and 5', 'Beside the trail']);
    expect(datesOf(['2025-10-04', '2025-10-18'])).toBe('4 and 18 October 2025');
    expect(datesOf(['2026-03-03', '2026-02-28', '2026-03-03'])).toBe('28 February and 3 March 2026');
    expect(datesOf(['2025-12-30', '2026-02-01'])).toBe('30 December 2025 and 1 February 2026');
    expect(datesOf([])).toBe('');
  });

  it('count kilometers from the start, or from the stage when the first ones are missing', () => {
    const [whole, late] = [wayOf([stage(1), stage(2)]), wayOf([stage(6), stage(7)])];
    expect(whereText(whole, spotAt(whole, 14_000))).toBe('km 14');
    expect(whereText(late, spotAt(late, 14_000))).toBe('km 4 of stage 7');
    // the end of a stage is not the start of the next
    expect(whereText(late, { stage: late.stages[0], meters: 10_000 })).toBe('km 10 of stage 6');
    expect([whole, wayOf([stage(1, { name: 'Mill' })]), wayOf([stage(1, { name: 'Mill – Owl Rock – Harbor' })])].map(endOf)).toEqual(['Place 3', null, 'Harbor']);
  });

  it('tell the numbers there are', () => {
    const stamp = { name: 'S', latitude: 0, longitude: 0, stage: 1, alongMeters: 0, stampedOn: null };
    const one = outing('a', '2026-01-01', [1], { summits: [{ name: 'Owl Rock', elevationMeters: 548 }], towns: [{ name: 'Mill', isFirst: true }, { name: 'Ferry', isFirst: false }] });
    expect(factsOf({ stamps: [stamp, { ...stamp, stampedOn: '2026-01-01' }], outings: [one, one] })).toEqual([
      { number: '1', text: 'of 2 stamps' },
      { number: '200', text: 'meters up' },
      { number: '1', text: 'summit' },
      { number: '2', text: 'new towns' },
    ]);
    expect(factsOf({ stamps: [], outings: [] })).toEqual([]);
  });

  it('say why an activity is asked about', () => {
    expect(aboutCandidate({ share: 0.976, stages: [2, 3] } as Candidate)).toBe('98% of it on the trail, stages 2 and 3');
  });

  it('draw the heights of a stage, and none without two', () => {
    expect(shapeOf(HEIGHTS)).toMatch(/^M0 100L0\.0 88\.0L.*L100\.0 88\.0L100 100Z$/);
    expect(shapeOf([5])).toBe('');
  });
});

it('an answer changes what is done and leaves the line', () => {
  const trail = { name: 'T', stages: [stage(1), stage(2)], stamps: [{ name: 'S', stampedOn: null }], outings: [] } as unknown as Trail;
  const after = withDone(trail, { state: 'ONGOING', doneMeters: 10_000, cover: null, outings: [], asked: [], declined: [], stages: [{ number: 1, ...DONE }, { number: 2, isDone: false, doneParts: [] }], stamps: [{ stampedOn: '2026-01-01' }] });
  expect([after.name, after.doneMeters, after.stages[0].isDone, after.stages[0].route === trail.stages[0].route, after.stamps[0]]).toEqual(['T', 10_000, true, true, { name: 'S', stampedOn: '2026-01-01' }]);
});

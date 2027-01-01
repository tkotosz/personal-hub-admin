import { expect, test } from 'vitest';
import type { PlanPoint, PlanSight } from '../api.ts';
import { alongTheWay, withoutKinds } from './along.ts';

const point = (km: number, kind: PlanPoint['kind'], name: string, more: Partial<PlanPoint> = {}): PlanPoint => ({ alongMeters: km * 1000, kind, name, latitude: 45 + km / 100, longitude: 5, offMeters: null, opening: null, note: null, url: null, ...more });
const sight = (name: string, more: Partial<PlanSight> = {}): PlanSight => ({ name, where: null, text: null, url: null, latitude: null, longitude: null, alongMeters: null, offMeters: null, credit: null, picture: null, ...more });
const told = ({ onTheWay, elsewhere }: ReturnType<typeof alongTheWay>) => [onTheWay, elsewhere].map((places) => places.map(({ name, alongMeters, kinds }) => `${alongMeters === null ? '' : `${alongMeters / 1000} `}${name}: ${kinds.join(' ')}`));
/** So many meters north of a kilometer. */
const north = (km: number, meters: number) => ({ latitude: 45 + km / 100 + meters / 111_195, longitude: 5 });

test('points and sights are one list in the order of the way, and what is not on the way comes last', () => {
  const along = alongTheWay([point(12, 'FOOD', 'Inn'), point(3, 'WATER', 'Ford')], [sight('Museum', north(40, 0)), sight('Stone', { alongMeters: 7000, offMeters: 250 })]);
  expect(told(along)).toEqual([['3 Ford: WATER', '7 Stone: SIGHT', '12 Inn: FOOD'], ['Museum: SIGHT']]);
  expect([...along.onTheWay, ...along.elsewhere].map(({ id }) => id)).toEqual(['plan-place-0', 'plan-place-1', 'plan-place-2', 'plan-place-3']);
});

test('a sight named as a point takes its place and what is known of it', () => {
  const points = [point(5, 'VIEW', 'The Lookout', { opening: 'Mo-Su', note: 'Windy.', url: 'https://point.example.com', offMeters: 90 })];
  const { onTheWay, elsewhere } = alongTheWay(points, [sight(' the lookout', { text: 'Three bends.' })]);
  expect([onTheWay, elsewhere]).toEqual([[{ id: 'plan-place-0', name: ' the lookout', kinds: ['SIGHT', 'VIEW'], alongMeters: 5000, offMeters: 90, opening: 'Mo-Su', note: 'Windy.', url: 'https://point.example.com', where: null, text: 'Three bends.', at: [5, 45.05], picture: null, isSight: true, point: expect.objectContaining({ name: 'The Lookout', kinds: ['VIEW'] }) }], []]);
  // what the sight says itself goes first
  expect(alongTheWay(points, [sight('The Lookout', { alongMeters: 4800, url: 'https://sight.example.com' })]).onTheWay).toMatchObject([{ alongMeters: 4800, url: 'https://sight.example.com' }]);
});

test('a sight is the point within 60 m, when that is one for sights', () => {
  const near = (kind: PlanPoint['kind'], meters: number) => told(alongTheWay([point(5, kind, 'Here')], [sight('Chapel', north(5, meters))]));
  expect(near('SIGHT', 55)).toEqual([['5 Chapel: SIGHT'], []]);
  expect(near('VIEW', 55)).toEqual([['5 Chapel: SIGHT VIEW'], []]);
  expect(near('VIEW', 65)).toEqual([['5 Here: VIEW'], ['Chapel: SIGHT']]);
  expect(near('WATER', 5)).toEqual([['5 Here: WATER'], ['Chapel: SIGHT']]);
});

test('no two sights are the same point: the one with its name has it, then the nearest free one is taken', () => {
  const points = [point(5, 'VIEW', 'Tower'), point(5.3, 'VIEW', 'Bench', north(5, 30))];
  expect(told(alongTheWay(points, [sight('Chapel', north(5, 2)), sight('Tower', north(5, 0))]))).toEqual([['5 Tower: SIGHT VIEW', '5.3 Chapel: SIGHT VIEW'], []]);
});

test('a kind that is hidden is not shown, and without the sights one that is a point, too, is only that point', () => {
  const along = alongTheWay([point(5, 'VIEW', 'Edge'), point(4.9, 'WATER', 'Ford'), point(8, 'SIGHT', 'Chapel')], [sight('The Sea of Fog', { ...north(5, 20), alongMeters: 4800, text: 'White.' }), sight('Museum')]);
  const without = (...kinds: PlanPoint['kind'][]) => told(withoutKinds(along, new Set(kinds)));
  expect(without()).toEqual([['4.8 The Sea of Fog: SIGHT VIEW', '4.9 Ford: WATER', '8 Chapel: SIGHT'], ['Museum: SIGHT']]);
  expect(without('VIEW')).toEqual([['4.8 The Sea of Fog: SIGHT', '4.9 Ford: WATER', '8 Chapel: SIGHT'], ['Museum: SIGHT']]);
  expect(without('SIGHT')).toEqual([['4.9 Ford: WATER', '5 Edge: VIEW'], []]);
  expect(without('SIGHT', 'VIEW')).toEqual([['4.9 Ford: WATER'], []]);
  // it is the same item on the page, and says nothing of the sight
  expect(withoutKinds(along, new Set(['SIGHT'])).onTheWay[1]).toMatchObject({ id: along.onTheWay[0].id, text: null, isSight: false });
});

// Every loader and change runs against the snapshot of the composed admin API and the made-up plans: a field the API does not
// have fails here, and so does a mock that does not answer as the service would.
import { readFileSync } from 'node:fs';
import { decoded } from '@tkotosz/adventure-kit/map';
import { makeExecutableSchema } from '@graphql-tools/schema';
import { graphql } from 'graphql';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { planMutations, planQueries, planTypes } from '../../mock/plans.ts';
import { trailQueries } from '../../mock/trails.ts';
import { tripMutations } from '../../mock/trips.ts';
import { loadTrail, loadTrailOutings } from '../trails/api.ts';
import { changeTripHead, createTrip, removeTrip } from '../trips/api.ts';
import { withPictures } from './shape.ts';
import { changeTripPlan, choosePlanVersion, drawTripPlanDay, loadPlanPictures, loadTripPlan, loadTripYear, saveTripPlanDay, setDaysOffAllowance, tickTripTodo, type PlanDay, type PlanDayInput, type PlanRoute } from './api.ts';
import { moveTrip } from './move.ts';

const schema = makeExecutableSchema({ typeDefs: readFileSync(new URL('../../schema/admin.graphql', import.meta.url), 'utf8'), resolvers: { Query: { ...trailQueries, ...planQueries }, Mutation: { ...tripMutations, ...planMutations }, ...planTypes } });
beforeAll(() => {
  // the token is the session
  vi.stubGlobal('fetch', async (_: string, { headers, body }: { headers: { authorization: string }; body: string }) => {
    const { query, variables } = JSON.parse(body);
    return Response.json(await graphql({ schema, source: query, variableValues: variables, contextValue: { session: headers.authorization, origin: '' } }));
  });
});
afterAll(() => vi.unstubAllGlobals());

const planOf = async (session: string, id = 'lantern-coast') => (await loadTripPlan(session, id))!;
/** As the page would send it back: without what the day says of itself, its lines and its pictures. */
function inputOf({ number: _n, day: _d, version: _v, ...day }: PlanDay): PlanDayInput {
  const bare = ({ line: _l, alongMeters: _a, heights: _h, file: _f, ...route }: PlanRoute) => route;
  return {
    ...day, route: day.route && bare(day.route), versions: day.versions.map((v) => ({ ...v, route: v.route && bare(v.route) })),
    otherWays: day.otherWays.map((o) => ({ ...o, route: bare(o.route) })),
  };
}

test('the year has its trips by date, also one that ends in the next', async () => {
  const year = await loadTripYear('year', 2027);
  expect(year.trips.map((t) => [t.id, t.state, t.plan !== null])).toEqual([
    ['geese', 'FINISHED', true], ['lantern-coast', 'ONGOING', true], ['quince', 'PLANNED', true], ['kettle-hill', 'PLANNED', true], ['marmalade', 'PLANNED', true], ['tin-bridge', 'PLANNED', false], ['fog', 'PLANNED', true],
  ]);
  expect(year.trips[1]).toMatchObject({ rideDayCount: 3, plan: { color: '#45c4e6' } });
  expect((await loadTripYear('year', 2028)).trips.map((t) => t.id)).toEqual(['fog']);
  expect((await setDaysOffAllowance('year', 2028, 27)).userErrors).toEqual([]);
  expect([year.daysOffAllowance, (await loadTripYear('year', 2028)).daysOffAllowance, (await loadTripYear('year', 2026)).daysOffAllowance]).toEqual([25, 27, null]);
  expect((await setDaysOffAllowance('year', 2028, -1)).userErrors[0].code).toBe('INVALID');
});

test('a plan has every day, and its ways hold together', async () => {
  const { days } = await planOf('read');
  expect(days.map((d) => [d.number, d.day, d.kind])).toEqual([[1, '2027-05-04', 'TRAVEL'], [2, '2027-05-05', 'RIDE'], [3, '2027-05-06', 'RIDE'], [4, '2027-05-07', 'HIKE'], [5, '2027-05-08', 'RIDE'], [6, '2027-05-09', 'TRAVEL']]);
  const routes = days.flatMap((d) => [d.route, ...d.versions.map((v) => v.route), ...d.otherWays.map((o) => o.route)]).filter((r) => r !== null);
  for (const { line, alongMeters, heights, distanceMeters, points, towns } of routes.filter((r) => r.line !== '')) {
    expect([alongMeters.length, heights.length, alongMeters.at(-1)]).toEqual([decoded(line).length, decoded(line).length, distanceMeters]);
    for (const { alongMeters: at, name } of [...points, ...towns]) expect(at, name).toBeLessThanOrEqual(distanceMeters);
  }
  for (const d of days) for (const v of d.versions) for (const t of v.times) expect(t.alongMeters ?? 0, `${d.number}: ${t.what}`).toBeLessThanOrEqual((v.route ?? d.route)?.distanceMeters ?? 0);
  expect(await loadTripPlan('read', 'gone')).toBeNull();
  const empty = await planOf('read', 'tin-bridge');
  expect([empty.trip.plan, empty.head.summary, empty.days.map((d) => [d.version, d.kind])]).toEqual([null, null, [[0, 'REST'], [0, 'REST']]]);
  // what was done is not told here, also when nothing was planned
  expect(await planOf('read', 'kettle')).toMatchObject({ trip: { state: 'FINISHED', plan: null, rideDayCount: 0, distanceMeters: 0, climbMeters: 0, outline: [] } });
  expect((await planOf('read', 'geese')).trip).toMatchObject({ state: 'FINISHED', rideDayCount: 2, outline: [expect.any(String), expect.any(String)] });
});

test('points and departures come in the order of the way and of the day, however they were given', async () => {
  const before = await planOf('order');
  const day = before.days[2];
  const input = inputOf(day);
  const turned = { ...input, route: input.route && { ...input.route, points: input.route.points.toReversed() }, backup: day.backup && { ...day.backup, legs: day.backup.legs.map((leg) => ({ ...leg, departures: leg.departures.toReversed() })) } };
  expect(day.route!.points.length).toBeGreaterThan(2);
  expect(day.backup!.legs.some(({ departures }) => departures.length > 1)).toBe(true);
  const { plan, userErrors } = await saveTripPlanDay('order', 'lantern-coast', day, turned);
  expect(userErrors).toEqual([]);
  for (const { days } of [plan!, await planOf('order')]) expect([days[2].route!.points, days[2].backup]).toEqual([day.route!.points, day.backup]);
});

test('a trip that moves takes its plan along, one that gets shorter keeps what was planned for the days it lost', async () => {
  const before = await planOf('move');
  await changeTripHead('move', 'lantern-coast', { from: '2027-06-01', to: '2027-06-03' });
  const moved = await planOf('move');
  expect([moved.trip.state, moved.trip.plan!.daysOff, moved.trip.rideDayCount]).toEqual(['PLANNED', [1, 2, 3], 2]);
  expect(moved.days).toEqual(before.days.slice(0, 3).map((day, i) => ({ ...day, day: `2027-06-0${i + 1}` })));
  expect((await choosePlanVersion('move', 'lantern-coast', 5, 0)).userErrors).toMatchObject([{ path: ['number'], code: 'NOT_FOUND' }]);
  await changeTripHead('move', 'lantern-coast', { from: before.trip.from, to: before.trip.to });
  const isAsked = { areDaysOffApproved: false };
  expect(await planOf('move'), 'as before, but for the approval of its days off').toEqual({ ...before, head: { ...before.head, ...isAsked }, trip: { ...before.trip, plan: { ...before.trip.plan, ...isAsked } } });
});

test('a version brings the other day along, and a todo is ticked', async () => {
  const chosen = await choosePlanVersion('choose', 'lantern-coast', 2, 1);
  expect(chosen.plan!.days.map((d) => d.chosen)).toEqual([0, 1, 1, 0, 0, 0]);
  expect(chosen.plan!.days.map((d) => d.version)).toEqual([1, 4, 3, 1, 4, 1]);
  for (const day of [2, 4]) expect((await choosePlanVersion('choose', 'lantern-coast', day, 7)).userErrors).toMatchObject([{ path: ['version'], code: 'NOT_FOUND' }]);
  expect((await planOf('another')).days[1].chosen).toBe(0);
  expect((await tickTripTodo('choose', 'lantern-coast', 'stove', true)).plan!.head.todos.find((t) => t.id === 'stove')!.isDone).toBe(true);
  expect((await tickTripTodo('choose', 'lantern-coast', 'gone', true)).userErrors).toMatchObject([{ path: ['todoId'], code: 'NOT_FOUND' }]);
});

test('what is left out of a plan stays, null empties a text, and a new todo gets an id', async () => {
  const before = (await planOf('change')).head;
  const { plan } = await changeTripPlan('change', 'lantern-coast', { summary: null, daysOff: [1], trailId: 'lantern', todos: [{ what: 'New', note: null, due: null, dueText: null, isHard: false, phone: null, isDone: false }] });
  expect(plan!.head).toEqual({ ...before, summary: null, daysOff: [1], trail: { id: 'lantern', name: 'The Lantern Way' }, todos: [{ ...before.todos[1], id: expect.stringMatching(/.{36}/), what: 'New', due: null, dueText: null }] });
  expect((await changeTripPlan('change', 'gone', {})).userErrors).toMatchObject([{ path: ['input', 'tripId'], code: 'NOT_FOUND' }]);
});

test('files are given by their id or as the text of a GPX file, and stay when they are left out', async () => {
  const before = (await planOf('files')).head.files;
  const files = [{ name: before[0].name, note: 'Another note' }, { name: 'Ferry.pdf', note: null, fileId: 'ferry' }, { name: 'whole.gpx', note: null, gpx: '<gpx/>' }];
  expect((await changeTripPlan('files', 'lantern-coast', { files })).plan!.head.files).toEqual([
    { ...before[0], note: 'Another note' }, { name: 'Ferry.pdf', note: null, file: { id: 'ferry' } }, { name: 'whole.gpx', note: null, file: { id: expect.any(String) } },
  ]);
  const day = (await planOf('files')).days[2];
  const { distanceMeters: _d, climbMeters: _c, ...route } = inputOf(day).route!;
  const saved = async (version: number, file: object) => (await saveTripPlanDay('files', 'lantern-coast', { number: 3, version }, { ...inputOf(day), route: { ...route, ...file } })).plan!.days[2].route;
  expect(await saved(2, {})).toEqual(day.route);
  const drawn = (await saved(3, { fileId: 'another' }))!;
  expect([drawn.file, drawn.towns, drawn.line !== day.route!.line, drawn.alongMeters.at(-1)]).toEqual([{ id: 'another' }, day.route!.towns, true, drawn.distanceMeters]);
  expect(await saved(4, { gpx: '<gpx/>', fileName: 'new.gpx' })).toEqual({ ...drawn, fileName: 'new.gpx', file: { id: expect.stringContaining('new.gpx') } });
});

test('the stages of an outing are those of its trail, and another trail leaves none', async () => {
  const change = async (changes: Parameters<typeof changeTripPlan>[2]) => {
    const { plan, userErrors } = await changeTripPlan('stages', 'quince', changes);
    return plan === null ? userErrors.map(({ path, code }) => [...path!, code]) : [plan.head.trail?.id ?? null, plan.head.stages];
  };
  expect(await change({ stages: [1] })).toEqual([['input', 'stages', 'NOT_FOUND']]);
  expect(await change({ trailId: 'lantern', stages: [6, 5, 6] })).toEqual(['lantern', [5, 6]]);
  expect(await change({ trailId: 'lantern' })).toEqual(['lantern', [5, 6]]);
  // one its line does not have yet
  expect(await change({ stages: [7] })).toEqual(['lantern', [7]]);
  expect(await change({ trailId: 'goose' })).toEqual(['goose', []]);
  expect(await change({ trailId: null })).toEqual([null, []]);
});

test('a trail knows what is planned on it, and on which trip an outing was done', async () => {
  const trail = (await loadTrail('trail', 'lantern'))!;
  expect(trail.planned).toEqual([{ tripId: 'kettle-hill', name: 'Over Kettle Hill', from: '2027-08-21', to: '2027-08-22', stages: [4, 5] }]);
  expect(trail.outings.map(({ day, tripId }) => [day, tripId])).toContainEqual(['2026-03-08', 'owl-rock']);
  expect(trail.outings.filter(({ tripId }) => tripId !== null)).toHaveLength(1);
  expect((await loadTrail('trail', 'goose'))!.planned).toEqual([]);
  expect((await loadTrailOutings('trail', ['goose', 'gone', 'lantern'])).filter(({ tripId }) => tripId !== null)).toEqual([{ activity: { id: 'w3' }, stages: [2, 3], onTrailMeters: expect.any(Number), tripId: 'owl-rock' }]);
  expect(await loadTrailOutings('trail', ['gone'])).toEqual([]);
});

test('a trip moves to one of its other dates, and its own become the other ones', async () => {
  const outing = async () => (await loadTripYear('move', 2027)).trips.find((t) => t.id === 'kettle-hill')!;
  const before = await outing();
  expect(await moveTrip('move', before, before.plan!.otherDates[0])).toMatchObject({ userErrors: [] });
  const moved = await outing();
  expect([moved.from, moved.to, moved.plan!.otherDates]).toEqual(['2027-09-04', '2027-09-05', [{ from: '2027-08-21', to: '2027-08-22', note: null }]]);
  expect((await moveTrip('move', { ...moved, id: 'gone' }, moved.plan!.otherDates[0])).userErrors[0].code).toBe('NOT_FOUND');
});

test('days off that were approved are to be asked for again once the trip has other dates', async () => {
  const hills = async () => (await loadTripYear('approved', 2027)).trips.find((t) => t.id === 'marmalade')!;
  await changeTripPlan('approved', 'marmalade', { areDaysOffApproved: true });
  await changeTripHead('approved', 'marmalade', { name: 'Marmalade Mountains' });
  const before = await hills();
  expect(before.plan!.areDaysOffApproved).toBe(true);
  await moveTrip('approved', before, before.plan!.otherDates[0]);
  expect((await hills()).plan).toMatchObject({ areDaysOffApproved: false, daysOff: [1, 4] });
});

test('a day is saved whole, keeps the lines and pictures that were left out, and is refused when it was changed', async () => {
  const [before, pictures] = [(await planOf('save')).days, await loadPlanPictures('save', 'lantern-coast')];
  expect(withPictures(before[3], pictures).sights.map(({ name, picture }) => [name, picture !== null])).toEqual([['The old lighthouse', true], ['Whistling Arch', true], ['The Soup House', false]]);
  for (const day of [before[1], before[3]]) {
    const { plan } = await saveTripPlanDay('save', 'lantern-coast', day, { ...inputOf(day), title: 'Another title' });
    expect(plan!.days[day.number - 1]).toEqual({ ...day, title: 'Another title', version: day.version + 1 });
    expect((await saveTripPlanDay('save', 'lantern-coast', day, inputOf(day))).userErrors).toMatchObject([{ path: ['input', 'version'], code: 'CHANGED' }]);
  }
  expect(await loadPlanPictures('save', 'lantern-coast')).toEqual(pictures);
  expect(await loadPlanPictures('save', 'gone')).toEqual([]);
});

test('warnings, drives, links and where a sight is on the way are saved with a day', async () => {
  const day = (await planOf('by car', 'kettle-hill')).days[0];
  expect([day.warnings.length, day.drives.map(({ stops, line }) => [stops.length, line !== '']), day.links.length]).toEqual([3, [[3, true]], 2]);
  const [drive] = day.drives;
  const changes = { warnings: [{ what: 'Ice', note: null }], drives: [{ ...drive, name: 'Around', line: '' }], links: [], sights: [{ ...day.sights[0], alongMeters: 900, offMeters: 40 }] };
  expect((await saveTripPlanDay('by car', 'kettle-hill', day, { ...inputOf(day), ...changes })).userErrors).toEqual([]);
  expect((await planOf('by car', 'kettle-hill')).days[0]).toEqual({ ...day, ...changes, version: day.version + 1 });
});

test('a way is drawn for a day and for one of its versions', async () => {
  const before = (await planOf('draw')).days;
  const ofDay = (await drawTripPlanDay('draw', 'lantern-coast', 4, null, 'file')).plan!.days[3];
  expect([ofDay.route!.line !== '', ofDay.route!.facts, ofDay.route!.file, ofDay.version]).toEqual([true, before[3].route!.facts, { id: 'file' }, 2]);
  const empty = (await drawTripPlanDay('draw', 'tin-bridge', 1, null, 'file')).plan!;
  expect([ofDay.kind, empty.days[0].kind, empty.trip.rideDayCount]).toEqual(['HIKE', 'RIDE', 1]);
  const ofVersion = (await drawTripPlanDay('draw', 'lantern-coast', 2, 1, 'file')).plan!.days[1];
  expect([ofVersion.route, ofVersion.versions[1].route!.line]).toEqual([before[1].route, ofDay.route!.line]);
  expect((await drawTripPlanDay('draw', 'lantern-coast', 4, null, 'damaged')).userErrors).toMatchObject([{ path: ['input', 'fileId'], code: 'NO_GPX' }]);
});

test('a trip from an idea has a plan with it, one from a name has none, and a removed one leaves the year', async () => {
  const dates = { from: '2029-04-07', to: '2029-04-08', timeZone: 'Europe/Paris' };
  const { trip } = await createTrip('new', { ...dates, name: 'From an idea', ideaIds: ['copper'], areDatesSettled: false });
  await createTrip('new', { ...dates, name: 'From a name' });
  const { trips } = await loadTripYear('new', 2029);
  expect(trips.map((t) => [t.name, t.plan?.areDatesSettled]).sort()).toEqual([['From a name', undefined], ['From an idea', false]]);
  await removeTrip('new', trip!.id);
  expect((await loadTripYear('new', 2029)).trips).toHaveLength(1);
});

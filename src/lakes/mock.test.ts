// The made-up lakes against the snapshot of the composed admin API: a field the mock does not answer fails here.
import { readFileSync } from 'node:fs';
import { makeExecutableSchema } from '@graphql-tools/schema';
import { graphql } from 'graphql';
import { describe, expect, it } from 'vitest';
import { lakeForSite, lakeMutations, lakeQueries, photosOfLap } from '../../mock/lakes.ts';
import { siteMutations } from '../../mock/site.ts';
import { spotQueries } from '../../mock/spots.ts';
import { findForSite } from '../../mock/trails.ts';

const LAP = `id name title from to dayCount startsAt endsAt activityIds distanceMeters durationSeconds elevationGainMeters rideMeters route isFastest notFastestBecause isByHand isOffSite photoCount
  photos { id takenAt isVideo caption alongMeters width height thumbnailPath position { latitude longitude } large { id } }`;
const LAKE = `id name loopMeters timeZone text outline way hasPage siteSlug spot { id name note been } site { url slug withNotes source { name } }
  sums { count distanceMeters durationSeconds fastestSeconds elevationGainMeters firstFrom firstTo lastTo rideMeters } laps { ${LAP} } leftOut { ${LAP} }`;
const PAYLOAD = `{ lake { ${LAKE} } userErrors { path code message } }`;

const schema = makeExecutableSchema({
  typeDefs: readFileSync(new URL('../../schema/admin.graphql', import.meta.url), 'utf8'),
  resolvers: { Query: { ...lakeQueries, spots: spotQueries.spots }, Mutation: { ...lakeMutations, ...siteMutations(lakeForSite) } },
});
type Answer = any;
async function ask(session: string, source: string, variableValues: Record<string, unknown> = {}): Promise<Answer> {
  const { data, errors } = await graphql({ schema, source, variableValues, contextValue: { session, origin: 'http://localhost' } });
  expect(errors).toBeUndefined();
  return data;
}
const change = async (session: string, name: string, input: object): Promise<Answer> =>
  (await ask(session, `mutation ($input: ${name[0].toUpperCase()}${name.slice(1)}Input!) { ${name}(input: $input) ${PAYLOAD} }`, { input }))[name];
const codes = ({ userErrors }: Answer) => userErrors.map((one: Answer) => [one.path.at(-1), one.code]);
const mirror = async (session: string) => (await ask(session, `{ lake(id: "mirror-lake") { ${LAKE} } }`)).lake;

describe('the lakes of the mock API', () => {
  it('has lakes of every kind, the longest loop first', async () => {
    const { lakes } = await ask('all', `{ lakes { title text isOnSite siteUrl lakes { ${LAKE} } } }`);
    const loops = lakes.lakes.map((one: Answer) => one.loopMeters);
    expect(loops).toEqual(loops.toSorted((a: number, b: number) => b - a));
    expect(lakes.lakes.map((one: Answer) => [one.name, one.sums.count])).toEqual([
      ['Mirror Lake', 9], ['Lantern Lake', 1], ['Umbrella Water', 0], ['Kettle Pond', 2], ['Three Geese Reservoir', 0], ['Fog Mere', 1], ['Marmalade Lake', 0], ['Quince Pond', 0],
    ]);
    expect(lakes.lakes.filter(({ id }: Answer) => findForSite('all', id) !== null), 'a trip or a trail has its id').toEqual([]);
    expect(lakes.lakes.filter((one: Answer) => one.way.length === 0).map((one: Answer) => one.id)).toEqual(['marmalade-lake']);
    expect(lakes.lakes.find((one: Answer) => one.id === 'fog-mere').sums).toMatchObject({ fastestSeconds: null, elevationGainMeters: null, rideMeters: 128_200 });
  });

  it('has laps of every kind around Mirror Lake', async () => {
    const { laps, leftOut, sums } = await mirror('laps');
    expect(laps[0]).toMatchObject({ from: '2021-06-14', to: '2021-06-18', dayCount: 5, isFastest: false });
    expect(laps[0].photos).toHaveLength(3);
    expect(laps.filter((one: Answer) => one.isFastest).map((one: Answer) => one.id)).toEqual(['lap-mirror-7']);
    expect(sums.fastestSeconds).toBe(laps.find((one: Answer) => one.isFastest).durationSeconds);
    expect(laps.filter((one: Answer) => one.notFastestBecause !== null)).toHaveLength(1);
    expect(laps.filter((one: Answer) => one.rideMeters !== null)).toHaveLength(1);
    expect(leftOut).toHaveLength(1);
  });

  it('keeps what is said about a lap', async () => {
    const of = { lakeId: 'mirror-lake' };
    expect((await change('say', 'changeLap', { ...of, lapId: 'lap-mirror-7', notFastestBecause: 'The wind pushed me.' })).lake.laps.find((one: Answer) => one.isFastest).id).toBe('lap-mirror-9');
    expect((await change('say', 'changeLap', { ...of, lapId: 'lap-mirror-10', isLap: true })).lake.sums.count).toBe(10);
    expect((await change('say', 'changeLap', { ...of, lapId: 'lap-mirror-10', isLap: false })).lake.leftOut).toHaveLength(1);
    expect((await change('say', 'addLap', { ...of, activityIds: ['ride-mirror-night'] })).lake.laps.find((one: Answer) => one.from === '2025-07-19').isByHand).toBe(true);
    expect((await change('say', 'chooseLapPhotos', { ...of, lapId: 'lap-mirror-4', photoIds: ['2023-09-02-1'] })).lake.laps.find((one: Answer) => one.id === 'lap-mirror-4').photos).toHaveLength(1);
  });

  it('refuses as trips does', async () => {
    const of = { lakeId: 'mirror-lake' };
    expect(codes(await change('no', 'addLap', { ...of, activityIds: ['ride-mirror-2'] }))).toEqual([['activityIds', 'ALREADY_IN_LAP']]);
    expect(codes(await change('no', 'addLap', { ...of, activityIds: ['elsewhere'] }))).toEqual([['activityIds', 'NOT_FOUND']]);
    expect(codes(await change('no', 'changeLap', { ...of, lapId: 'lap-mirror-2', notFastestBecause: 'x'.repeat(201) }))).toEqual([['notFastestBecause', 'TOO_LONG']]);
    expect(codes(await change('no', 'chooseLapPhotos', { ...of, lapId: 'lap-mirror-2', photoIds: ['elsewhere'] }))).toEqual([['photoIds', 'NOT_OF_LAP']]);
    await change('no', 'addLap', { ...of, activityIds: ['ride-mirror-night', 'ride-mirror-10'] });
    expect(codes(await change('no', 'changeLap', { ...of, lapId: 'lap-mirror-10', isLap: true }))).toEqual([['isLap', 'ALREADY_IN_LAP']]);
    expect(codes(await change('no', 'saveLake', { name: 'Teacup Lake' }))).toEqual([['loopMeters', 'MISSING']]);
  });

  it('shows the list and a page on the site', async () => {
    const save = (input: object, session = 'site') => ask(session, 'mutation ($input: SaveLakeListInput!) { saveLakeList(input: $input) { lakes { title text isOnSite siteUrl } userErrors { path code } } }', { input });
    expect((await save({ title: 'My lakes', isOnSite: true })).saveLakeList.lakes).toEqual({ title: 'My lakes', text: null, isOnSite: true, siteUrl: 'https://example.org/lakes' });
    expect(codes((await save({ title: 'My lakes', isOnSite: true }, 'site-none')).saveLakeList)).toEqual([['isOnSite', 'NO_SITE']]);
    const show = async (id: string) => (await ask('site', 'mutation ($input: ShowOnSiteInput!) { showOnSite(input: $input) { site { slug withNotes } userErrors { path code } } }', { input: { id, withNotes: false } })).showOnSite;
    expect(codes(await show('kettle-pond'))).toEqual([['id', 'NO_PAGE']]);
    expect((await show('mirror-lake')).site).toEqual({ slug: 'around-mirror-lake', withNotes: true });
    expect((await mirror('site')).site.slug).toBe('around-mirror-lake');
    expect((await change('site', 'saveLake', { id: 'mirror-lake', hasPage: false })).lake.site).toBeNull();
  });

  it('puts a lake on the list and takes it off', async () => {
    const { lake } = await change('new', 'saveLake', { name: 'Teacup Lake', loopMeters: 12_000, timeZone: 'Europe/Paris', fileId: 'file' });
    expect(lake).toMatchObject({ name: 'Teacup Lake', loopMeters: 12_000, laps: [] });
    const remove = async () => (await ask('new', 'mutation ($id: ID!) { removeLake(id: $id) { removedId userErrors { path code } } }', { id: lake.id })).removeLake;
    expect((await remove()).removedId).toBe(lake.id);
    expect(codes(await remove())).toEqual([['id', 'NOT_FOUND']]);
  });

  it('has photos for the picker of a lap, and the places to visit', async () => {
    const [first] = (await mirror('photos')).laps;
    expect(photosOfLap(first.startsAt)).toHaveLength(first.photoCount);
    const { lake, spots } = await ask('photos', '{ lake(id: "geese-reservoir") { spot { id note } } spots { id } }');
    expect(lake.spot.id).toBe('geese-reservoir');
    expect(spots.map((one: Answer) => one.id)).not.toContain('geese-reservoir');
  });
});

import { expect, test } from 'vitest';
import { SessionExpired } from '../api.ts';
import { numbersOf, partlyText, stateOf, switchParts, toSwitch, type SitePlaces, type SiteRoutes } from './map.ts';

const routes: SiteRoutes = { isShown: true, routeCount: 1240, renewedAt: '2026-05-01T02:30:00Z' };
const places: SitePlaces = { isShown: true, countryCount: 5, townCount: 70, summitCount: 12, renewedAt: '2026-05-02T02:00:00Z' };
const [noRoutes, noPlaces] = [{ ...routes, isShown: false, routeCount: 0, renewedAt: null }, { ...places, isShown: false, renewedAt: null }];
const now = new Date('2026-05-02T02:20:00Z');

test('two halves are one switch: on, off, partly, or not known', () => {
  expect(stateOf({ routes, places })).toBe('on');
  expect(stateOf({ routes: noRoutes, places: noPlaces })).toBe('off');
  expect(stateOf({ routes, places: noPlaces })).toBe('partly');
  expect(stateOf({ routes, places: null })).toBe('unknown');
  expect(stateOf({ routes }), 'the service of the other does not run').toBe('on');
});

test('only what is not so already is switched, and what is not known', () => {
  expect(toSwitch({ routes, places: noPlaces }, true)).toEqual(['places']);
  expect(toSwitch({ routes, places: noPlaces }, false)).toEqual(['routes']);
  expect(toSwitch({ routes: noRoutes, places: null }, false)).toEqual(['places']);
  expect(toSwitch({ places }, false)).toEqual(['places']);
  expect(partlyText({ routes, places: noPlaces })).toBe('The routes are on your site, the places are not.');
  expect(partlyText({ routes: noRoutes, places })).toBe('The places are on your site, the routes are not.');
});

test('one half that fails does not hold up the other', async () => {
  const asked: string[] = [];
  const problems = await switchParts(['routes', 'places'], (part) => {
    asked.push(part);
    return part === 'routes' ? Promise.reject(new Error('no answer')) : Promise.resolve({ userErrors: [] });
  });
  expect([asked, problems]).toEqual([['routes', 'places'], { routes: 'no answer' }]);
  const refused = { path: null, code: 'X', message: 'Not now.' };
  expect(await switchParts(['places'], async () => ({ userErrors: [refused] }))).toEqual({ places: 'Not now.' });
  await expect(switchParts(['routes', 'places'], () => Promise.reject(new SessionExpired()))).rejects.toThrow(SessionExpired);
});

test('how much is on it, and when it was made', () => {
  expect(numbersOf({ routes, places }, now)).toEqual([['Routes', '1 240'], ['Countries', '5'], ['Towns', '70'], ['Summits', '12'], ['Routes last changed', 'yesterday'], ['Places last made', '20 min ago']]);
  expect(numbersOf({ routes: noRoutes, places: { ...places, countryCount: 0, townCount: 0, summitCount: 0, renewedAt: null } }, now).at(-1)).toEqual(['Places last made', 'not yet, in some minutes']);
  expect(numbersOf({ routes: noRoutes, places: noPlaces }, now)).toEqual([]);
  expect(numbersOf({ routes: null, places: null }, now)).toEqual([]);
});

import { describe, expect, it } from 'vitest';
import { isOnMap, pickedPath, viewOf } from './addresses.ts';
import { movedTo } from './moved.ts';

describe('the views', () => {
  it.each([
    ['/map', 'all'],
    ['/map/places', 'places'],
    ['/map/places/FR/123', 'places'],
    ['/map/places/towns', 'places'],
    ['/map/routes', 'routes'],
    ['/map/summits', 'summits'],
    ['/map/visit', null],
    ['/map/elsewhere', null],
    ['/map/placesque', null],
    ['/maps', null],
  ])('of %s: %s', (path, view) => {
    expect(viewOf(path)).toBe(view);
  });

  it('are on the map also with an address that is none', () => {
    expect(isOnMap('/map/elsewhere')).toBe(true);
    expect(isOnMap('/maps')).toBe(false);
  });

  it('keep what was picked in the address', () => {
    expect(pickedPath(['a1', 'a2'])).toBe('/map/routes?picked=a1%2Ca2');
  });
});

describe('addresses from before the one map', () => {
  it.each([
    ['/explore', '/map/places'],
    ['/explore/', '/map/places'],
    ['/explore?sport=hiking&min=5', '/map/places?sport=hiking&min=5'],
    ['/explore/FR/123', '/map/places/FR/123'],
    ['/explore/towns?order=name', '/map/places/towns?order=name'],
    ['/towns', '/map/places/towns'],
    ['/towns?town=relation%2F123', '/map/places/towns/123'],
    ['/summits', '/map/summits'],
    ['/summits?country=HU&summit=node%2F7', '/map/summits?country=HU&summit=node%2F7'],
    ['/activities/map?sport=hiking', '/map/routes?sport=hiking'],
    ['/places?place=falls', '/adventures/ideas?place=falls'],
    ['/map/visit?near=falls&within=100', '/adventures/ideas?near=falls&within=100'],
    ['/trips', '/adventures'],
    ['/trips/kettle', null],
    ['/activities', null],
    ['/explorers', null],
    ['/map/places', null],
  ])('%s leads to %s', (before, now) => {
    const { pathname, searchParams } = new URL(before, 'https://hub.example');
    expect(movedTo(pathname, searchParams)).toBe(now);
  });
});

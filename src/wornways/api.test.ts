// Unit tests of what the video editor is given, and of its video as a request to the hub.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { editorActivity, forgetEditor, renderRequest } from './api.ts';

const RIDE = {
  id: 'a1',
  name: 'Morning loop',
  sport: 'road_biking',
  startedAt: '2027-01-04T08:00:00Z',
  distanceMeters: 6900,
  filePath: 'activities/2027/a1.fit',
  ends: { start: { latitude: 47.51, longitude: 19.08 }, end: { latitude: 47.52, longitude: 19.09 } },
};

afterEach(() => vi.unstubAllGlobals());

describe("the editor's activities", () => {
  it('have the start and the end of their route', () => {
    expect(editorActivity(RIDE)).toEqual([
      {
        id: 'a1',
        name: 'Morning loop',
        sport: 'road_biking',
        startTime: Date.UTC(2027, 0, 4, 8),
        distanceM: 6900,
        start: { lat: 47.51, lon: 19.08 },
        end: { lat: 47.52, lon: 19.09 },
        version: 'activities/2027/a1.fit',
        filePath: 'activities/2027/a1.fit',
      },
    ]);
  });

  it('leave out those without a route or a file', () => {
    expect(editorActivity({ ...RIDE, ends: null })).toEqual([]);
    expect(editorActivity({ ...RIDE, filePath: null })).toEqual([]);
  });
});

describe('a video for the hub to make', () => {
  const listed = editorActivity(RIDE);

  it('has its main settings as fields and the rest by name, as text', () => {
    const settings = { preset: 'recap', from: '2027-01', to: '2027-01', duration: '24.4', size: 'square', camera: 'follow', 'totals-card': false, 'trail-width': '3' };
    expect(renderRequest({ activities: ['a2', 'a1'], settings, timeZone: 'Europe/Budapest' }, listed)).toEqual({
      activityIds: ['a2', 'a1'],
      timeZone: 'Europe/Budapest',
      notify: true,
      preset: 'recap',
      from: '2027-01',
      to: '2027-01',
      durationSeconds: 24,
      size: 'square',
      camera: 'follow',
      settings: [
        { name: 'totals-card', value: 'false' },
        { name: 'trail-width', value: '3' },
      ],
    });
  });

  it('is called by the name of its only activity', () => {
    expect(renderRequest({ activities: ['a1'], settings: {}, timeZone: 'UTC' }, listed)).toEqual({ title: 'Morning loop', activityIds: ['a1'], timeZone: 'UTC', notify: true, settings: [] });
  });
});

it('at logout only what the editor kept is removed', async () => {
  const kept = new Set(['wornways-host-tracks', 'wornways-tiles', 'something-else']);
  const caches = { keys: async () => [...kept], delete: async (name: string) => kept.delete(name) };
  vi.stubGlobal('window', { caches });
  vi.stubGlobal('caches', caches);
  await forgetEditor();
  expect([...kept]).toEqual(['something-else']);
});

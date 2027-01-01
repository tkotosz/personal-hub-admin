import { expect, it } from 'vitest';
import type { Candidate, Trail } from './api.ts';
import { aboutCandidate, photosShown, withDone, withMainPhotos } from './words.ts';

it('says why an activity is asked about', () => {
  expect(aboutCandidate({ share: 0.976, stages: [2, 3] } as Candidate)).toBe('98% of it on the trail, stages 2 and 3');
});

it('an answer changes what is done and leaves the line', () => {
  const trail = { name: 'T', stages: [{ number: 1, route: 'a' }, { number: 2, route: 'b' }], stamps: [{ name: 'S', stampedOn: null }], outings: [] } as unknown as Trail;
  const after = withDone(trail, { siteSlug: 'the-lantern-way-2026', state: 'ONGOING', doneMeters: 10_000, cover: null, outings: [], asked: [], declined: [], stages: [{ number: 1, isDone: true, doneParts: [{ from: 0, to: 10 }] }, { number: 2, isDone: false, doneParts: [] }], stamps: [{ stampedOn: '2026-01-01' }] });
  expect([after.name, after.doneMeters, after.stages[0].isDone, after.stages[0].route, after.stamps[0]]).toEqual(['T', 10_000, true, 'a', { name: 'S', stampedOn: '2026-01-01' }]);
});

it('a main photo comes to its outing and changes nothing else', () => {
  const trail = { cover: { id: 'p' }, outings: [{ activity: { id: 'a' }, note: 'N', mainPhotoId: 'p' }, { activity: { id: 'b' }, mainPhotoId: null }] } as unknown as Trail;
  const after = withMainPhotos(trail, { outings: [{ activity: { id: 'a' }, mainPhotoId: null }, { activity: { id: 'b' }, mainPhotoId: 'q' }] });
  expect([after.outings.map((o) => o.mainPhotoId), after.outings[0].note, after.cover]).toEqual([[null, 'q'], 'N', { id: 'p' }]);
});

it('knows the photos the page shows, also once an answer took an outing away', () => {
  const outing = (...ids: string[]) => ({ photos: ids.map((id) => ({ photo: { id } })) });
  const trail = { stages: [], stamps: [], outings: [outing('p', 'q'), outing(), outing('r')] } as unknown as Trail;
  expect(photosShown(trail)).toEqual(['p', 'q', 'r']);
  expect(photosShown(withDone(trail, { stages: [], stamps: [], outings: [outing('r')] } as never))).toEqual(['r']);
});

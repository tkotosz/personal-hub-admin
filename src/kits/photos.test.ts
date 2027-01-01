import { describe, expect, it } from 'vitest';
import type { KitPhoto } from './api.ts';
import { inWords, middleOf, photoPath, withoutPhoto, withPhoto, withTitle } from './photos.ts';

const photo = (fileId: string, title: string | null = null): KitPhoto => ({ fileId, path: `inventory/kits/k/${fileId}.jpg`, name: `${fileId}.jpg`, mediaType: 'image/jpeg', size: 900, title, width: 400, height: 200, outlines: [] });
const [left, right, front] = [photo('left', 'From the left'), photo('right'), photo('front')];

it("keeps a photo in the kit's own folder, whatever its name", () => {
  expect(photoPath('k1', 'left.jpg')).toBe('inventory/kits/k1/left.jpg');
  expect(photoPath('k1', '../a/b.jpg')).toBe('inventory/kits/k1/-a-b.jpg');
});

describe('the photos are changed as they are now', () => {
  it('has at most two', () => {
    expect(withPhoto(right)([left])).toEqual([left, right]);
    expect(withPhoto(front)([left, right])).toBeNull();
  });
  it('has one only once when its answer was lost and it is added again', () => {
    const traced = { ...right, outlines: [{ bag: 'Roll', path: 'M1 1L9 9Z' }] };
    expect(withPhoto({ ...right, title: 'From the right' })([traced])).toEqual([{ ...traced, title: 'From the right' }]);
    expect(withPhoto(right)([left, traced])).toEqual([left, traced]);
  });
  it('keeps the outlines that came meanwhile', () => {
    const traced = { ...right, outlines: [{ bag: 'Roll', path: 'M1 1L9 9Z' }] };
    expect(withTitle('right', 'From the right')([left, traced])).toEqual([left, { ...traced, title: 'From the right' }]);
  });
  it('takes one off, and gives one that is gone no title', () => {
    expect(withoutPhoto('left')([left, right])).toEqual([right]);
    expect(withTitle('left', null)([])).toBeNull();
  });
  it('has nothing to do for one that is off already, as when the answer was lost', () => {
    const now = [right];
    expect(withoutPhoto('left')(now)).toBe(now);
  });
});

it('puts a name in the middle of its outline, and never off the photo', () => {
  expect(middleOf('M100 50L200 50L200 150L100 150Z', photo('a'))).toEqual([37.5, 50]);
  expect(middleOf('M100,50 C120.5,40 180,40 200 50 L150 100 Z', photo('a'))).toEqual([37.5, 35]);
  expect(middleOf('M-20 190L10 215L-40 215Z', photo('a'))).toEqual([0, 100]);
});

it('says in words what the service did not take', () => {
  for (const code of ['NOT_FOUND', 'KIT_CHANGED', 'TOO_MANY', 'INVALID_FILE', 'INVALID_SIZE', 'INVALID_OUTLINE', 'NO_SUCH_BAG', 'NAME_USED_TWICE']) {
    expect(inWords({ path: null, code, message: 'as it came' }).message, code).toMatch(/^[A-Z].{10,}\.$/);
  }
  expect(inWords({ path: null, code: 'NEWER', message: 'as it came' }).message).toBe('as it came');
});

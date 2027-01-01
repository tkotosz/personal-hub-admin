import { describe, expect, it } from 'vitest';
import { FITS, moved, zoomed } from './zoom.ts';

const box = { width: 400, height: 800 };
/** Fits with 400 x 200. */
const wide = { width: 4000, height: 2000 };

describe('zooming', () => {
  it('keeps what is under the fingers there', () => {
    const now = zoomed(FITS, 2, { x: 100, y: 0 }, wide, box);
    expect(now).toEqual({ scale: 2, x: -100, y: 0 });
    expect(zoomed(now, 0.5, { x: 100, y: 0 }, wide, box)).toEqual(FITS);
  });
  it('goes from what fits to eight times that', () => {
    expect(zoomed(FITS, 0.3, { x: 50, y: 50 }, wide, box)).toEqual(FITS);
    expect(zoomed(FITS, 100, { x: 0, y: 0 }, wide, box).scale).toBe(8);
  });
  it('leaves a side that is shorter than the box in the middle', () => {
    expect(zoomed(FITS, 3, { x: 0, y: 90 }, wide, box).y).toBe(0);
    expect(zoomed(FITS, 8, { x: 0, y: 90 }, wide, box).y).toBe(-400);
  });
});

describe('moving', () => {
  it('ends at the edge of the picture', () => {
    const now = zoomed(FITS, 2, { x: 0, y: 0 }, wide, box);
    expect(moved(now, { x: 60, y: 60 }, wide, box)).toEqual({ scale: 2, x: 60, y: 0 });
    expect(moved(now, { x: 999, y: 0 }, wide, box).x).toBe(200);
    expect(moved(FITS, { x: 30, y: 30 }, wide, box)).toEqual(FITS);
  });
});

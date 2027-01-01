import { describe, expect, it } from 'vitest';
import { linesOnce, polygonsOf, type Ring } from './shapes.ts';

const square = (from: number, to: number): Ring => [[from, from], [to, from], [to, to], [from, to], [from, from]];

describe('rings as polygons', () => {
  it('keep parts apart, a hole in the part around it, and a part inside a hole', () => {
    const [hole, whole, island, apart] = [square(2, 8), square(0, 10), square(4, 6), square(20, 30)];
    const found = polygonsOf([hole, whole, island, apart]);
    expect(found.map((rings) => rings.map((ring) => ring[0][0]))).toEqual([[0, 2], [4], [20]]);
  });
});

describe('the lines of the regions', () => {
  it('are drawn once where two of them meet', () => {
    // two squares side by side
    const lines = linesOnce([[[0, 0], [1, 0], [1, 1], [0, 1]], [[1, 0], [2, 0], [2, 1], [1, 1]]]);
    expect(lines).toEqual([[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]], [[1, 0], [2, 0], [2, 1], [1, 1]]]);
  });
});

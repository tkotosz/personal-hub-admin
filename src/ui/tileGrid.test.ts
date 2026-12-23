import { describe, expect, it } from 'vitest';
import { move } from './list.ts';
import { middleOf, placeFor, type Tile } from './tileGrid.ts';

const grid = { columns: 2, columnWidth: 100, columnGap: 10, rowGap: 10 };
const half: Tile = { span: 1, height: 50 };
const whole: Tile = { span: 2, height: 50 };

describe('middleOf', () => {
  it('puts tiles side by side and starts a new row for one that does not fit', () => {
    const tiles = [half, whole, half, { ...half, height: 70 }];
    expect(tiles.map((_, i) => middleOf(grid, tiles, i))).toEqual([
      { x: 50, y: 25 },
      { x: 105, y: 85 },
      { x: 50, y: 155 },
      { x: 160, y: 155 },
    ]);
  });
});

describe('placeFor', () => {
  it('leaves no gap above a whole tile, unless it was there already', () => {
    const second = { x: 105, y: 85 };
    expect(placeFor(grid, [whole, half, half, half], 0, second)).toBe(2);
    expect(placeFor(grid, [half, half, half, whole], 3, second)).toBe(2);
    expect(placeFor(grid, [half, whole, half, half], 1, second)).toBe(1);
  });

  it('never goes back to an earlier order while the pointer keeps its direction, whatever is dragged', () => {
    const start = [whole, whole, half, half, half, whole, half, half, { ...half, height: 90 }, half].map((tile, id) => ({ ...tile, id }));
    for (const id of start.keys()) {
      let tiles = start;
      let { x, y } = middleOf(grid, tiles, id);
      for (const goal of [500, 0, 500]) {
        const seen = new Set<string>();
        let last = '';
        while (Math.abs(goal - y) >= 1) {
          y += Math.sign(goal - y);
          const from = tiles.findIndex((tile) => tile.id === id);
          tiles = move(tiles, from, placeFor(grid, tiles, from, { x, y }));
          const order = tiles.map((tile) => tile.id).join();
          if (order === last) continue;
          expect(seen.has(order), `${id} came back to ${order}`).toBe(false);
          seen.add(order);
          last = order;
        }
      }
    }
  });
});

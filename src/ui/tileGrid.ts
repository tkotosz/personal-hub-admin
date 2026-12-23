import { move } from './list.ts';

/** A grid that fills its rows from the left; a tile that no longer fits starts a new row. */
export type Grid = { columns: number; columnWidth: number; columnGap: number; rowGap: number };
export type Tile = { span: number; height: number };
export type Point = { x: number; y: number };

/** The middle of the tile at `index`, from the grid's top left corner. */
export function middleOf(grid: Grid, tiles: Tile[], index: number): Point {
  let column = 0;
  let top = 0;
  let rowHeight = 0;
  let middle: { x: number; top: number } | null = null;
  for (const [i, tile] of tiles.entries()) {
    if (column + tile.span > grid.columns) {
      if (middle !== null) break;
      top += rowHeight + grid.rowGap;
      column = 0;
      rowHeight = 0;
    }
    const step = grid.columnWidth + grid.columnGap;
    if (i === index) middle = { x: column * step + (tile.span * step - grid.columnGap) / 2, top };
    rowHeight = Math.max(rowHeight, tile.height);
    column += tile.span;
  }
  return { x: middle!.x, y: middle!.top + rowHeight / 2 };
}

/**
 * Where the tile at `from` goes when its middle is dragged to `point`: to the place where it would lie nearest to it. That depends
 * on the point alone and not on where the other tiles happen to be just now, so they do not wobble. Several places can put it into
 * the same spot, some of them with a gap before it: it stays when it is in one of those, and otherwise takes the one without.
 */
export function placeFor(grid: Grid, tiles: Tile[], from: number, point: Point): number {
  const distances = tiles.map((_, to) => {
    const { x, y } = middleOf(grid, move(tiles, from, to), to);
    return Math.hypot(x - point.x, y - point.y);
  });
  const nearest = Math.min(...distances) + 1; // a pixel more or less is the same spot
  return distances[from] <= nearest ? from : distances.findLastIndex((distance) => distance <= nearest);
}

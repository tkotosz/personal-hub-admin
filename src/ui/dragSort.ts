import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { move } from './list.ts';
import { placeFor, type Grid, type Point, type Tile } from './tileGrid.ts';

/** How close to the top or bottom edge a drag scrolls. */
const EDGE_PX = 60;

/** What is dragged: the tiles in their order now, which of them it is, and from the pointer to its middle. */
type Drag = { layout: Grid; tiles: Tile[]; index: number; toMiddle: Point };

/**
 * Dragging tiles of a grid to another place, by finger or mouse. The grid keeps the pointer; the tile goes to the place nearest to
 * where the pointer has taken it (tileGrid.ts). Near the edges the page scrolls, or `area` when that is what scrolls.
 * Put `ref` and the `on…` handlers of `grid` on the grid, `data-index` on each tile, and `grab(index)` on what one drags it by.
 */
export function useDragSort(onMove: (from: number, to: number) => void, area?: RefObject<HTMLElement | null>) {
  const [dragging, setDragging] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const scroll = useRef<number | null>(null);
  useEffect(() => stopScrolling, []);

  function stopScrolling() {
    if (scroll.current !== null) cancelAnimationFrame(scroll.current);
    scroll.current = null;
  }
  const grab = (index: number) => (e: PointerEvent) => {
    e.preventDefault();
    if (ref.current === null) return;
    ref.current.setPointerCapture(e.pointerId);
    const { layout, tiles, middles } = measure(ref.current);
    drag.current = { layout, tiles, index, toMiddle: { x: middles[index].x - e.clientX, y: middles[index].y - e.clientY } };
    setDragging(index);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (drag.current === null || ref.current === null) return;
    const { layout, tiles, index, toMiddle } = drag.current;
    const corner = ref.current.getBoundingClientRect();
    const to = placeFor(layout, tiles, index, { x: e.clientX + toMiddle.x - corner.left, y: e.clientY + toMiddle.y - corner.top });
    if (to !== index) {
      drag.current = { ...drag.current, tiles: move(tiles, index, to), index: to };
      onMove(index, to);
      setDragging(to);
    }
    stopScrolling();
    const { top, bottom } = area?.current?.getBoundingClientRect() ?? { top: 0, bottom: innerHeight };
    const step = e.clientY < top + EDGE_PX ? -8 : e.clientY > bottom - EDGE_PX ? 8 : 0;
    if (step !== 0) {
      const tick = () => {
        (area?.current ?? window).scrollBy(0, step);
        scroll.current = requestAnimationFrame(tick);
      };
      scroll.current = requestAnimationFrame(tick);
    }
  };
  const drop = () => {
    drag.current = null;
    setDragging(null);
    stopScrolling();
  };
  return { dragging, grab, grid: { ref, onPointerMove, onPointerUp: drop, onPointerCancel: drop } };
}

/** The grid and its tiles as the browser laid them out, and the tiles' middles on the screen. */
function measure(element: HTMLElement) {
  const style = getComputedStyle(element);
  const widths = style.gridTemplateColumns.split(' ').map(parseFloat);
  const layout = { columns: widths.length, columnWidth: widths[0], columnGap: parseFloat(style.columnGap) || 0, rowGap: parseFloat(style.rowGap) || 0 };
  const boxes = [...element.querySelectorAll('[data-index]')].map((tile) => tile.getBoundingClientRect());
  const tiles = boxes.map(({ width, height }) => ({ span: Math.round((width + layout.columnGap) / (layout.columnWidth + layout.columnGap)), height }));
  return { layout, tiles, middles: boxes.map(({ left, top, width, height }) => ({ x: left + width / 2, y: top + height / 2 })) };
}

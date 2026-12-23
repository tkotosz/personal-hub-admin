import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';

/** How close to the top or bottom edge a drag scrolls. */
const EDGE_PX = 60;

/**
 * Dragging tiles of a grid to another place, by finger or mouse. The grid keeps the pointer; the tile goes to the place of the
 * tile whose middle is nearest to it, and follows it there. Near the edges the page scrolls, or `area` when that is what scrolls.
 * Put `ref` and the `on…` handlers of `grid` on the grid, `data-index` on each tile, and `grab(index)` on what one drags it by.
 */
export function useDragSort(onMove: (from: number, to: number) => void, area?: RefObject<HTMLElement | null>) {
  const [dragging, setDragging] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const scroll = useRef<number | null>(null);
  useEffect(() => stopScrolling, []);

  function stopScrolling() {
    if (scroll.current !== null) cancelAnimationFrame(scroll.current);
    scroll.current = null;
  }
  const grab = (index: number) => (e: PointerEvent) => {
    e.preventDefault();
    ref.current?.setPointerCapture(e.pointerId);
    setDragging(index);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (dragging === null || ref.current === null) return;
    let nearest = dragging;
    let best = Infinity;
    ref.current.querySelectorAll<HTMLElement>('[data-index]').forEach((el) => {
      const r = el.getBoundingClientRect();
      const distance = Math.hypot(r.left + r.width / 2 - e.clientX, r.top + r.height / 2 - e.clientY);
      if (distance < best) {
        best = distance;
        nearest = Number(el.dataset.index);
      }
    });
    if (nearest !== dragging) {
      onMove(dragging, nearest);
      setDragging(nearest);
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
    setDragging(null);
    stopScrolling();
  };
  return { dragging, grab, grid: { ref, onPointerMove, onPointerUp: drop, onPointerCancel: drop } };
}

import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';

/** How high the list lies over the map on a phone. */
export type Size = 'peek' | 'half' | 'full';
const SIZES: Size[] = ['peek', 'half', 'full'];
/** From here the list is beside the map (map.css has the same width). */
const WIDE = '(min-width: 900px)';

const PEEK = 86;
/** The top of the map stays in sight, and with it that there is one. */
const LEFT_OPEN = 56;
export const heightOf = (size: Size, room: number): number => Math.round(size === 'peek' ? PEEK : size === 'half' ? room * 0.46 : room - LEFT_OPEN);

/** The size whose height is nearest to where the list was let go. */
export const nearest = (height: number, room: number): Size => SIZES.reduce((a, b) => (Math.abs(heightOf(b, room) - height) < Math.abs(heightOf(a, room) - height) ? b : a));

/** A tap on the grip: one higher, and from the top all the way down. */
export const next = (size: Size): Size => SIZES[(SIZES.indexOf(size) + 1) % SIZES.length];

/** The list as a sheet over the map: pulled by its grip, resting at one of three heights. On a wide screen it only has its place. */
export function useSheet(page: RefObject<HTMLDivElement | null>, panel: RefObject<HTMLDivElement | null>) {
  const [size, setSize] = useState<Size>('half');
  const [room, setRoom] = useState(0);
  const [isWide, setIsWide] = useState(() => matchMedia(WIDE).matches);
  useEffect(() => {
    if (page.current === null) return;
    const observer = new ResizeObserver(([entry]) => {
      setRoom(entry.contentRect.height);
      setIsWide(matchMedia(WIDE).matches);
    });
    observer.observe(page.current);
    return () => observer.disconnect();
  }, [page]);

  const drag = useRef<{ from: number; height: number; moved: number } | null>(null);
  const letGo = () => {
    if (drag.current === null || panel.current === null) return;
    const { height, moved } = drag.current;
    drag.current = null;
    panel.current.classList.remove('dragged');
    panel.current.style.height = '';
    // a tap is a click, which also the keyboard makes
    if (Math.abs(moved) >= 6) setSize(nearest(height + moved, room));
  };
  const wasDragged = useRef(false);
  const grip = {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      drag.current = { from: e.clientY, height: heightOf(size, room), moved: 0 };
      wasDragged.current = false;
      e.currentTarget.setPointerCapture(e.pointerId);
      panel.current?.classList.add('dragged');
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      if (drag.current === null || panel.current === null) return;
      drag.current.moved = drag.current.from - e.clientY;
      wasDragged.current ||= Math.abs(drag.current.moved) >= 6;
      panel.current.style.height = `${Math.max(PEEK, Math.min(heightOf('full', room), drag.current.height + drag.current.moved))}px`;
    },
    onPointerUp: letGo,
    onPointerCancel: letGo,
    onClick: () => {
      if (!wasDragged.current) setSize(next(size));
    },
  };
  // Above the half there is hardly a map left to keep clear.
  const covered = isWide || room === 0 ? 0 : heightOf(size === 'full' ? 'half' : size, room);
  return { size, setSize, isWide, covered, height: isWide || room === 0 ? undefined : heightOf(size, room), grip };
}

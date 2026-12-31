import { useCallback, useEffect, useRef, type RefObject } from 'react';

/** Without the browser's word that the scrolling ended (it needs none, or it says none), a way to a day is over after this. */
const ARRIVED_MS = 1000;

/**
 * Tells which day is read while the page scrolls: the last one whose top is above a line, `lineAt` pixels down the window; null
 * above the first. Days are the elements with `data-day` in `page` (another `what`: with that, such as `data-chapter`). Gives the
 * way to a day: it is told at once, and the days passed on the way are not. The way to null leads to the top of the page.
 */
export function useReading(page: RefObject<HTMLElement | null>, lineAt: () => number, onRead: (day: number | null) => void, what: 'day' | 'chapter' = 'day'): (day: number | null) => void {
  const latest = useRef({ lineAt, onRead });
  latest.current = { lineAt, onRead };
  /** A timer while the page moves to a day by itself, else 0. */
  const arriving = useRef(0);
  const arrived = useCallback(() => {
    clearTimeout(arriving.current);
    arriving.current = 0;
  }, []);

  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      // asked for right before a way to a day began
      if (arriving.current !== 0) return;
      const line = readingLine(latest.current.lineAt(), innerHeight, scrollY, document.documentElement.scrollHeight - innerHeight);
      const days = [...(page.current?.querySelectorAll<HTMLElement>(`[data-${what}]`) ?? [])];
      const above = line === null ? undefined : days.findLast((d) => d.getBoundingClientRect().top < line);
      latest.current.onRead(above === undefined ? null : Number(above.dataset[what]));
    };
    const onScroll = () => {
      if (arriving.current !== 0) {
        clearTimeout(arriving.current);
        arriving.current = window.setTimeout(arrived, ARRIVED_MS);
        return;
      }
      if (frame === 0) frame = requestAnimationFrame(read);
    };
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('scrollend', arrived);
    return () => {
      removeEventListener('scroll', onScroll);
      removeEventListener('scrollend', arrived);
      cancelAnimationFrame(frame);
      arrived();
    };
  }, [page, arrived, what]);

  return useCallback(
    (day) => {
      latest.current.onRead(day);
      if (day === null && scrollY === 0) return;
      clearTimeout(arriving.current);
      arriving.current = window.setTimeout(arrived, ARRIVED_MS);
      const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
      if (day === null) scrollTo({ top: 0, behavior });
      else page.current?.querySelector(`[data-${what}="${day}"]`)?.scrollIntoView({ behavior, block: 'start' });
    },
    [page, arrived, what],
  );
}

/**
 * How far down the window the line is that says which day is read: a day whose top is above it. It is at `at`, and moves to the
 * bottom over the last screen, so that the last days get their turn although the page can't scroll further. Null on a page
 * that does not scroll.
 */
export function readingLine(at: number, height: number, scrolled: number, most: number): number | null {
  if (most <= 0) return null;
  const way = Math.min(height - at, most);
  return at + (height - at) * Math.max(0, Math.min(1, 1 - (most - scrolled) / way));
}

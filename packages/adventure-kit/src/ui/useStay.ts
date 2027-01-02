import { useEffect, useMemo, useRef } from 'react';

/** How far the page may be from where it was sent, in windows, before what is read there counts again. */
const AWAY = 1 / 3;

/**
 * What was touched stays, whatever the page reads on the way to it and right beside it, until someone scrolls on from there.
 * `begin` tells where the page goes (null: it stays where it is), before it goes there; `isOn` whether it still is so.
 */
export function useStay(): { begin: (target: Element | null) => void; isOn: () => boolean } {
  /** Where the page goes to, and how near it has come. */
  const stay = useRef<{ goal: number; nearest: number } | null>(null);
  useEffect(() => {
    // each move counts, also those of which nothing is read
    const onScroll = () => {
      if (stay.current !== null) stay.current = nearer(stay.current.goal, stay.current.nearest, scrollY, innerHeight);
    };
    addEventListener('scroll', onScroll, { passive: true });
    return () => removeEventListener('scroll', onScroll);
  }, []);
  return useMemo(
    () => ({
      begin: (target) => {
        const most = Math.max(0, document.documentElement.scrollHeight - innerHeight);
        const goal = target === null ? scrollY : Math.max(0, Math.min(most, scrollY + target.getBoundingClientRect().top - Number.parseFloat(getComputedStyle(target).scrollMarginTop)));
        stay.current = { goal, nearest: Math.abs(goal - scrollY) };
      },
      isOn: () => stay.current !== null,
    }),
    [],
  );
}

/** The same with the page at `scrolled`; null once it is farther away than it has been, by more than `AWAY` of the window's height. */
export function nearer(goal: number, nearest: number, scrolled: number, height: number): { goal: number; nearest: number } | null {
  const now = Math.abs(goal - scrolled);
  return now > nearest + height * AWAY ? null : { goal, nearest: Math.min(nearest, now) };
}

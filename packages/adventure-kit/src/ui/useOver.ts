import { useCallback, useEffect, useRef, useState } from 'react';

/** What lies over the page right now, the one opened last on top: Back closes only that. */
const layers: object[] = [];

/**
 * What lies over the page (the photos, a form), null when nothing does. Opening it adds a step to the browser's history, so
 * the phone's Back closes it instead of leaving the page; the shell puts a page that is opened from it in the place of that step.
 * `isOpen` tells, once something was saved, whether its form is still the one that is open. `onClosed` is told what was closed,
 * by Back too: for what saves itself however it is closed. `turn` puts another in the place of the open one, which is closed
 * with it. One can lie over another: each has its own `useOver`.
 */
export function useOver<T>(onClosed?: (over: T) => void): [over: T | null, open: (over: T) => void, close: () => void, isOpen: (over: T) => boolean, turn: (over: T) => void] {
  const [over, setOver] = useState<T | null>(null);
  /** What is open right now: nothing once it is being closed, or the page was left. */
  const now = useRef<T | null>(null);
  const shown = useRef<T | null>(null);
  shown.current = over;
  const told = useRef(onClosed);
  told.current = onClosed;
  useEffect(() => {
    now.current = over;
    return () => {
      now.current = null;
    };
  }, [over]);
  const isAny = over !== null;
  useEffect(() => {
    if (!isAny) return;
    const layer = {};
    layers.push(layer);
    const onBack = () => {
      const closed = shown.current;
      if (layers.at(-1) !== layer || closed === null) return;
      setOver(null);
      told.current?.(closed);
    };
    addEventListener('popstate', onBack);
    return () => {
      layers.splice(layers.indexOf(layer), 1);
      removeEventListener('popstate', onBack);
    };
  }, [isAny]);
  const open = useCallback((next: T) => {
    history.pushState({ ...history.state, isOver: true }, '');
    setOver(next);
  }, []);
  // closed already by Back while something was saved: another step back would leave the page
  const close = useCallback(() => {
    if (now.current === null) return;
    now.current = null;
    history.back();
  }, []);
  const isOpen = useCallback((one: T) => now.current === one, []);
  const turn = useCallback((next: T) => {
    if (now.current === null) return;
    told.current?.(now.current);
    setOver(next);
  }, []);
  return [over, open, close, isOpen, turn];
}

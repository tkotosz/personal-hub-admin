import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * What lies over the page (the photos, a form), null when nothing does. Opening it adds a step to the browser's history, so
 * the phone's Back closes it instead of leaving the page; the shell puts a page that is opened from it in the place of that step.
 * `isOpen` tells, once something was saved, whether its form is still the one that is open. `onClosed` is told what was closed,
 * by Back too: for what saves itself however it is closed.
 */
export function useOver<T>(onClosed?: (over: T) => void): [over: T | null, open: (over: T) => void, close: () => void, isOpen: (over: T) => boolean] {
  const [over, setOver] = useState<T | null>(null);
  /** What is open right now: nothing once it is being closed, or the page was left. */
  const now = useRef<T | null>(null);
  const told = useRef(onClosed);
  told.current = onClosed;
  useEffect(() => {
    if (over === null) return;
    now.current = over;
    const onBack = () => {
      setOver(null);
      told.current?.(over);
    };
    addEventListener('popstate', onBack);
    return () => {
      now.current = null;
      removeEventListener('popstate', onBack);
    };
  }, [over]);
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
  return [over, open, close, isOpen];
}

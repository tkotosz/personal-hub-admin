import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * What lies over the page (the photos, a form), null when nothing does. Opening it adds a step to the browser's history, so
 * the phone's Back closes it instead of leaving the page.
 */
export function useOver<T>(): [over: T | null, open: (over: T) => void, close: () => void] {
  const [over, setOver] = useState<T | null>(null);
  const isOver = useRef(false);
  isOver.current = over !== null;
  useEffect(() => {
    if (over === null) return;
    const onBack = () => setOver(null);
    addEventListener('popstate', onBack);
    return () => removeEventListener('popstate', onBack);
  }, [over]);
  const open = useCallback((next: T) => {
    history.pushState({ ...history.state, isOver: true }, '');
    setOver(next);
  }, []);
  // closed already by Back while something was saved: another step back would leave the page
  const close = useCallback(() => {
    if (isOver.current) history.back();
  }, []);
  return [over, open, close];
}

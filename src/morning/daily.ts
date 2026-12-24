import { useEffect, useState } from 'react';
import { cutoff, editionDay, shift } from './edition.ts';

/** The day of the edition due now; it changes at 08:00 in Budapest while the page is open. */
export function useLatest() {
  const [day, setDay] = useState(() => editionDay(new Date()));
  useEffect(() => {
    const update = () => setDay(editionDay(new Date()));
    const timer = setTimeout(update, Math.max(50, cutoff(shift(day, 1)) - Date.now() + 50));
    document.addEventListener('visibilitychange', update);
    window.addEventListener('pageshow', update);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', update);
      window.removeEventListener('pageshow', update);
    };
  }, [day]);
  return day;
}

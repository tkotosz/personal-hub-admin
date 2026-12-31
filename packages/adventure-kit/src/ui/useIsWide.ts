import { useSyncExternalStore } from 'react';

const WIDE = '(min-width: 900px)';
const onWidth = (changed: () => void) => {
  const wide = matchMedia(WIDE);
  wide.addEventListener('change', changed);
  return () => wide.removeEventListener('change', changed);
};

/** Whether there is room for the story and the map side by side; yes where there is no window. */
export const useIsWide = (): boolean => useSyncExternalStore(onWidth, () => matchMedia(WIDE).matches, () => true);

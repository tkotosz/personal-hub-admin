import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { ICONS } from './icons.tsx';
import { MapBox, type LoadMap } from './MapBox.tsx';
import { useIsWide } from './useIsWide.ts';
import { useOver } from './useOver.ts';

/** `open` again after another page took the place of its step in the history: the step is added once more. */
export type FullScreen = { isFull: boolean; open: () => void; close: () => void };

/** What keeps the routes clear of the buttons, wherever they are, while a map fills the window. */
export const FULL_PADDING = { top: 100, left: 34, right: 34, bottom: 64 };

/**
 * Whether the map of a page fills the window: kept by the page, as its map may be made again meanwhile. Back closes it (`useOver`).
 * `movesPage`: a tap on the map moves the page behind it, which then stays there; the browser would scroll back to where it was.
 * `isWide` is that of `useIsWide`, but a phone that is turned keeps its layout, and so its map, until the map is back in the page.
 */
export function useFullScreen(movesPage: boolean): FullScreen & { isWide: boolean } {
  const [full, show, close] = useOver<'full'>();
  const isFull = full !== null;
  const isWideNow = useIsWide();
  const isWide = useRef(isWideNow);
  if (!isFull) isWide.current = isWideNow;
  useEffect(() => {
    let timer = 0;
    // the browser keeps 'manual' with the page's step, also over a reload: it ends with each step back, and when the page starts
    const giveBack = () => {
      clearTimeout(timer);
      // Safari asks for it only after it told of the step back
      timer = window.setTimeout(() => {
        history.scrollRestoration = 'auto';
      }, 300);
    };
    giveBack();
    addEventListener('popstate', giveBack);
    return () => removeEventListener('popstate', giveBack);
  }, []);
  const open = () => {
    // a page that took the place of the step was not scrolled yet
    if (movesPage || isFull) history.scrollRestoration = 'manual';
    show('full');
    // only for the step back to the page, not for what is opened or loaded again from here
    history.scrollRestoration = 'auto';
  };
  return { isFull, open, close, isWide: isWide.current };
}

type Props = { full: FullScreen; load: LoadMap; label: string; fallback: ReactNode; /** The map's other buttons. */ children: ReactNode };

/**
 * A map with its buttons, as large as the element around it. The last button lets it fill the window, without the browser's own
 * full screen, which iPhones have for videos only. It is a dialog that is shown in its place in the page while it is not open: the
 * map stays the same one, lies over everything once it is open, and the browser keeps the focus in it.
 */
export function MapFrame({ full: { isFull, open, close }, load, label, fallback, children }: Props) {
  const frame = useRef<HTMLDialogElement>(null);
  const turn = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (!isFull) return;
    const [dialog, button] = [frame.current!, turn.current!];
    dialog.showModal();
    button.focus({ preventScroll: true });
    return () => dialog.close();
  }, [isFull]);
  useEffect(() => {
    if (!isFull) return;
    const [dialog, button] = [frame.current!, turn.current!];
    // Only now: while React changes the page it gives the focus back to what had it. Not when the page has moved it to what was
    // tapped on the map.
    return () => {
      const { activeElement } = document;
      if (activeElement === document.body || dialog.contains(activeElement)) button.focus({ preventScroll: true });
    };
  }, [isFull]);
  const says = isFull ? 'Leave full screen' : 'Full screen';
  return (
    <dialog
      ref={frame}
      className="map-frame"
      role={isFull ? undefined : 'group'}
      aria-label={isFull ? label : undefined}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      // a browser may close it without asking
      onClose={({ currentTarget }) => currentTarget.isConnected && !currentTarget.open && close()}
    >
      <MapBox load={load} height="100%" label={label} fallback={fallback} />
      <div className="trip-map-tools">
        {children}
        <button ref={turn} type="button" className="trip-chip icon" aria-label={says} title={says} onClick={isFull ? close : open}>
          {isFull ? ICONS.inPage : ICONS.full}
        </button>
      </div>
    </dialog>
  );
}

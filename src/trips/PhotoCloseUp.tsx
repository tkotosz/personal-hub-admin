import { X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { FITS, moved, zoomed, type Size, type Zoom } from '../ui/zoom.ts';

/** A tap moves no further than this, in pixels, and the second one comes within so many milliseconds. */
const TAP = 10;
const TWICE = 300;
const TWICE_AS = 3;
/** Pulled down so far, a photo that is not zoomed in is let go. */
const PULL = 90;

type Finger = { x: number; y: number };

/**
 * A photo over everything, to look at closely: two fingers or the wheel make it larger, one moves it, two taps go in and out again. Pulled
 * down it closes, as with Back and Escape.
 */
export function PhotoCloseUp({ src, name, about, onClose }: { src: string | undefined; name: string; about: string; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const [zoom, setZoom] = useState<Zoom>(FITS);
  /** How far it is pulled down. */
  const [pull, setPull] = useState(0);
  const fingers = useRef(new Map<number, Finger>());
  /** Since the first finger came down: how far it went, and whether there was a second. */
  const way = useRef({ x: 0, y: 0, isPinch: false });
  const lastTap = useRef(0);

  // closed while it is still there, so the browser puts the focus back where it was
  useLayoutEffect(() => {
    const dialog = box.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const size = (): [Size, Size] => {
    const { naturalWidth, naturalHeight } = image.current!;
    return [{ width: naturalWidth || 1, height: naturalHeight || 1 }, { width: box.current!.clientWidth, height: box.current!.clientHeight }];
  };
  /** From the middle of the box. */
  const fromMiddle = ({ x, y }: Finger): Finger => ({ x: x - box.current!.clientWidth / 2, y: y - box.current!.clientHeight / 2 });
  const grow = (by: number, at: Finger) => setZoom((now) => zoomed(now, by, fromMiddle(at), ...size()));

  useEffect(() => {
    const dialog = box.current!;
    const onWheel = (e: WheelEvent) => {
      // the browser would zoom the page on a trackpad; React's own onWheel can't keep it from that
      e.preventDefault();
      grow(Math.exp(-e.deltaY / (e.ctrlKey ? 100 : 400)), { x: e.clientX, y: e.clientY });
    };
    dialog.addEventListener('wheel', onWheel, { passive: false });
    return () => dialog.removeEventListener('wheel', onWheel);
  }, []);

  useEffect(() => {
    // the phone was turned
    const onResize = () => setZoom((now) => moved(now, { x: 0, y: 0 }, ...size()));
    addEventListener('resize', onResize);
    return () => removeEventListener('resize', onResize);
  }, []);

  const onMove = (id: number, to: Finger) => {
    const from = fingers.current.get(id);
    if (from === undefined) return;
    const other = [...fingers.current].find(([one]) => one !== id)?.[1];
    fingers.current.set(id, to);
    const by = { x: to.x - from.x, y: to.y - from.y };
    if (other !== undefined) {
      const apart = (finger: Finger) => Math.max(1, Math.hypot(finger.x - other.x, finger.y - other.y));
      const middle = { x: (to.x + other.x) / 2, y: (to.y + other.y) / 2 };
      setZoom((now) => moved(zoomed(now, apart(to) / apart(from), fromMiddle(middle), ...size()), { x: by.x / 2, y: by.y / 2 }, ...size()));
      return;
    }
    way.current.x += by.x;
    way.current.y += by.y;
    if (zoom.scale > 1) setZoom((now) => moved(now, by, ...size()));
    else if (!way.current.isPinch) setPull(Math.max(0, way.current.y));
  };
  const onLift = (id: number, at: Finger, isTap: boolean) => {
    if (!fingers.current.delete(id) || fingers.current.size > 0) return;
    const { x, y, isPinch } = way.current;
    setPull(0);
    if (isPinch || !isTap) return;
    if (zoom.scale === 1 && y > PULL && y > Math.abs(x)) return onClose();
    if (Math.hypot(x, y) > TAP) return;
    const now = performance.now();
    if (now - lastTap.current < TWICE) {
      if (zoom.scale > 1) setZoom(FITS);
      else grow(TWICE_AS, at);
      lastTap.current = 0;
    } else lastTap.current = now;
  };

  return (
    <dialog
      ref={box}
      className="photo-close-up"
      aria-label={name}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onPointerDown={(e) => {
        if (e.button !== 0 || (e.target as Element).closest('button') !== null) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        if (fingers.current.size === 0) way.current = { x: 0, y: 0, isPinch: false };
        else {
          way.current.isPinch = true;
          setPull(0);
        }
        fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }}
      onPointerMove={(e) => onMove(e.pointerId, { x: e.clientX, y: e.clientY })}
      onPointerUp={(e) => onLift(e.pointerId, { x: e.clientX, y: e.clientY }, true)}
      onPointerCancel={(e) => onLift(e.pointerId, { x: e.clientX, y: e.clientY }, false)}
    >
      <img ref={image} src={src} alt={name} draggable={false} style={{ transform: `translate(${zoom.x}px, ${zoom.y + pull}px) scale(${zoom.scale})` }} />
      <span className="photo-deck-about">{about}</span>
      <button type="button" aria-label="Close the photo" onClick={onClose}>
        <X size={22} aria-hidden="true" />
      </button>
    </dialog>
  );
}

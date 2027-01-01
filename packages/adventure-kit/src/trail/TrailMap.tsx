import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { ICONS } from '../ui/icons.tsx';
import type { LoadMap } from '../ui/MapBox.tsx';
import { FULL_PADDING, MapFrame, type FullScreen } from '../ui/MapFrame.tsx';
import type { Look, OnTrailMap, TrailOnMap } from './trailMap.ts';

/** What lies over the map: on the phone the page's bar and the buttons, on wide screens the buttons; and photos stand above their places. */
const PADDING = {
  phone: { top: 104, left: 32, right: 32, bottom: 54 },
  wide: { top: 100, left: 60, right: 60, bottom: 50 },
};

type Props = { content: OnTrailMap; look: Look; isWide: boolean; full: FullScreen; onMap: RefObject<TrailOnMap | null>; onStage: (number: number) => void; onWhole: () => void; onPhotos: (ids: string[]) => void };

/** The trail's map with its buttons. It is loaded once and moves to what is read. `onMap` is the map while it is there. */
export function TrailMap({ content, look, isWide, full, onMap, onStage, onWhole, onPhotos }: Props) {
  // so many lie over the way that it can't be seen: they come with their button
  const [withPhotos, setWithPhotos] = useState(false);
  /** Whether the map was moved by hand: then there is a way back to the whole, too. */
  const [isMoved, setIsMoved] = useState(false);
  // As they are when the map is there.
  const latest = useRef({ isFull: full.isFull, content, look, withPhotos, onStage, onWhole, onPhotos });
  latest.current = { isFull: full.isFull, content, look, withPhotos, onStage, onWhole, onPhotos };
  const drawn = useRef({ content, look, withPhotos });

  const load = useCallback<LoadMap>(async () => {
    const { showTrail } = await import('./trailMap.ts');
    return (container, onFailed) => {
      const now = latest.current;
      drawn.current = now;
      const shown = showTrail(
        container,
        { content: now.content, look: now.look, withPhotos: now.withPhotos, padding: () => (latest.current.isFull ? FULL_PADDING : isWide ? PADDING.wide : PADDING.phone) },
        { onStage: (n) => (n === null ? latest.current.onWhole() : latest.current.onStage(n)), onPhotos: (ids) => latest.current.onPhotos(ids), onMoved: setIsMoved },
        onFailed,
      );
      onMap.current = shown;
      return () => {
        onMap.current = null;
        setIsMoved(false);
        shown.remove();
      };
    };
  }, [isWide, onMap]);
  useEffect(() => {
    const shown = onMap.current;
    if (shown === null) return;
    const before = drawn.current;
    drawn.current = { content, look, withPhotos };
    if (before.content !== content) shown.draw(content);
    if (before.look !== look) shown.show(look);
    if (before.withPhotos !== withPhotos) shown.photosShown(withPhotos);
  }, [content, look, withPhotos, onMap]);

  return (
    <div className="trip-map">
      <MapFrame full={full} load={load} label="Map of the trail" fallback={<p className="muted trip-no-map">The map can't be shown now.</p>}>
        {(look !== null || isMoved) && (
          <button type="button" className="trip-chip" onClick={() => (look === null ? onMap.current?.show(null) : onWhole())}>
            Whole trail
          </button>
        )}
        {content.chapters.some((c) => c.photos.length > 0) && (
          <button type="button" className="trip-chip" aria-pressed={withPhotos} onClick={() => setWithPhotos(!withPhotos)}>
            {ICONS.photo} Photos
          </button>
        )}
      </MapFrame>
    </div>
  );
}

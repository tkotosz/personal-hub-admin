import type { Focus, OnMap, Tap } from '@tkotosz/adventure-kit/map';
import { createContext, useContext, useEffect, useRef } from 'react';
import type { LayerId } from './layers.ts';
import type { Around } from './useAround.ts';

/** What the page in the list has on the map: its own things, where the map goes for them, and what a tap on one of them does. */
export type Own = { content: OnMap; focus: Focus | null; onTap: (tap: Tap) => void };

export type MapContext = {
  put: (own: Own) => void;
  /** Whether a layer is on in the Layers menu. */
  isOn: (layer: LayerId) => boolean;
  /** What the layers have loaded; only while one is on, and all of it on Everything. */
  around: Around;
  /** Whether the map can't be shown: then nothing that is only on it needs a switch. */
  hasFailed: boolean;
};

export const MapContext = createContext<MapContext | null>(null);

export function useMapContext(): MapContext {
  const context = useContext(MapContext);
  if (context === null) throw new Error('Only for a page inside MapPage.');
  return context;
}

/**
 * Puts a page's things on the one map, which stays while the pages change. `content` and `focus` are kept with useMemo: another
 * object is drawn again. Null while they are not loaded: what was there before stays. The map moves when the `focus` has another
 * key; coming back in the browser it is as it was left.
 *
 * `onTap` gets the taps on what is in `content`, and on nothing. A tap on anything else opens it.
 */
export function useOnMap(content: OnMap | null, focus: Focus | null, onTap: (tap: Tap) => void = ignore): void {
  const { put } = useMapContext();
  const latest = useRef(onTap);
  latest.current = onTap;
  useEffect(() => {
    if (content !== null) put({ content, focus, onTap: (tap) => latest.current(tap) });
  }, [put, content, focus]);
}

const ignore = () => {};

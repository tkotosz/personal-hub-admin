import type { HubMap } from '@tkotosz/adventure-kit/engine';
import type { Focus, OnMap, Tap, View } from '@tkotosz/adventure-kit/map';
import { useCallback, useEffect, useRef, useState } from 'react';

type Props = {
  content: OnMap;
  focus: Focus | null;
  /** How much of its bottom the list lies over, in pixels. */
  covered: number;
  onTap: (tap: Tap) => void;
  /** Where the map was left for this focus; undefined to go to its points. */
  viewFor: (focus: Focus) => View | undefined;
};

/**
 * The one map in the box: loaded once, then only told what is new. MapLibre comes with it, so the rest of the app does not carry it.
 * The box is null while the page does not have it: the map is made when it comes.
 */
export function useLiveMap(box: HTMLElement | null, props: Props) {
  const map = useRef<HubMap | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  // As they are when the map is there.
  const latest = useRef(props);
  latest.current = props;
  /** The focus the map is at. */
  const at = useRef<string | null>(null);
  const { content, focus, covered } = props;

  useEffect(() => {
    if (hasFailed) return;
    let isGone = false;
    const fail = () => setHasFailed(true);
    import('@tkotosz/adventure-kit/engine')
      .then(({ showHubMap }) => {
        // Never a map only to remove it: removing it would take the box's styles from the next one.
        if (isGone || box === null) return;
        const now = latest.current;
        const view = now.focus === null ? undefined : now.viewFor(now.focus);
        map.current = showHubMap(box, { content: now.content, focus: now.focus, view: view ?? null, covered: now.covered }, (tap) => latest.current.onTap(tap), fail);
        at.current = now.focus?.key ?? null;
      })
      .catch(fail);
    return () => {
      isGone = true;
      map.current?.remove();
      map.current = null;
    };
  }, [box, hasFailed]);
  useEffect(() => {
    map.current?.cover(covered);
  }, [covered]);
  useEffect(() => {
    map.current?.draw(content);
  }, [content]);
  useEffect(() => {
    if (map.current === null || focus === null || at.current === focus.key) return;
    at.current = focus.key;
    map.current.go(focus, latest.current.viewFor(focus));
  }, [focus]);

  /** Where the map is, and for which focus; null while there is none. */
  const where = useCallback(() => (map.current === null || at.current === null ? null : { focus: at.current, view: map.current.view() }), []);
  const goToGlobe = useCallback(() => map.current?.goToGlobe(), []);
  return { hasFailed, where, goToGlobe };
}

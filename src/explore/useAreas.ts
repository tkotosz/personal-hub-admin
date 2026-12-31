import type { Area, AreaLevel, Focus, OnMap } from '@tkotosz/adventure-kit/map';
import { useMemo } from 'react';
import { useOnMap } from '../mapPage/onMap.ts';
import { cornersOf } from './places.ts';

type Props = {
  /** Kept with useMemo; undefined until they are loaded with their borders. */
  areas: OnMap['areas'];
  routes: OnMap['routes'];
  /** Another one for another place or other filters: then the map moves. Not for a mark, which only colors it again. */
  focusKey: string;
  /** What the map goes to; undefined while it is not there, or still that of the filters before. */
  goTo: Area[] | undefined;
  /** Not closer than this: a small country is shown with what is around it. */
  maxZoom: number;
  onOpen: (level: AreaLevel, id: string) => void;
};

/** Puts a page's areas on the one map, those the owner was in filled, with the routes of its filters; a tap on an area opens it. */
export function useAreas({ areas, routes, focusKey, goTo, maxZoom, onOpen }: Props): void {
  const content = useMemo<OnMap | null>(() => (areas === undefined ? null : { areas, ...(routes && { routes }) }), [areas, routes]);
  const focus = useMemo<Focus | null>(() => {
    const points = cornersOf(goTo ?? []);
    return points.length === 0 ? null : { key: focusKey, points, maxZoom };
  }, [focusKey, goTo, maxZoom]);
  useOnMap(content, focus, (tap) => {
    if (tap.on === 'countries' || tap.on === 'regions' || tap.on === 'towns') onOpen(tap.on, tap.ids[0]);
  });
}

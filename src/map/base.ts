import { LngLatBounds, Map as LiveMap, setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import type { Coordinate } from './types.ts';

/** OpenFreeMap's dark vector tiles (no key; MapLibre shows the attribution). */
export const STYLE = 'https://tiles.openfreemap.org/styles/dark';

// MapLibre finds its worker next to its own file, which the bundler moves: it is told where it is.
setWorkerUrl(workerUrl);

/** Europe, when there is nothing to go by. */
const ANYWHERE: Coordinate[] = [[-10, 36], [30, 60]];

export function boundsOf(coordinates: Coordinate[]): LngLatBounds {
  const [first, ...others] = coordinates.length === 0 ? ANYWHERE : coordinates;
  return others.reduce((b, c) => b.extend(c), new LngLatBounds(first, first));
}

/** The first of the names a map has on top of everything else, to draw under them; undefined when it has none. */
export function firstName(map: LiveMap): string | undefined {
  const { layers } = map.getStyle();
  return layers[layers.findLastIndex((l) => l.type !== 'symbol') + 1]?.id;
}

/** The globe with its sky, quiet colors, and names in Latin letters. */
export function dress(map: LiveMap): void {
  map.setProjection({ type: 'globe' });
  map.setSky({ 'sky-color': '#0b1524', 'horizon-color': '#1e3a5c', 'fog-color': '#0b1524', 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 0.9, 4, 0.7, 6, 0] });
  for (const { id, type } of map.getStyle().layers) {
    if (type === 'background') map.setPaintProperty(id, 'background-color', '#1b1e23');
    if (type === 'fill' && /water/.test(id)) map.setPaintProperty(id, 'fill-color', '#182c3b');
    // black in the style, a hole in the globe
    if (type === 'fill' && /ice|glacier/.test(id)) map.setPaintProperty(id, 'fill-color', '#2b333d');
    if (type === 'fill' && /wood|park|forest/.test(id)) {
      map.setPaintProperty(id, 'fill-color', '#1e2924');
      map.setPaintProperty(id, 'fill-opacity', 0.8);
    }
    if (type === 'line' && /highway|road/.test(id)) map.setPaintProperty(id, 'line-color', '#33373f');
    if (type !== 'symbol') continue;
    if (JSON.stringify(map.getLayoutProperty(id, 'text-field') ?? '').includes('nonlatin')) map.setLayoutProperty(id, 'text-field', ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']]);
    map.setPaintProperty(id, 'text-color', '#a4aab6');
    map.setPaintProperty(id, 'text-halo-color', '#14161a');
    // the far view stays free of them
    if (/state/.test(id)) map.setLayerZoomRange(id, 4.6, 24);
    if (/country/.test(id)) map.setLayerZoomRange(id, 2.9, 24);
  }
}

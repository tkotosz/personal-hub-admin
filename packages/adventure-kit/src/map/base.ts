import { LngLatBounds, Map as LiveMap, setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Coordinate } from './types.ts';
import { mapWorker } from './worker.ts';

/** What every map starts with: the tiles, MapLibre with its worker, and how the style is made to look. */

/** OpenFreeMap's dark vector tiles (no key; MapLibre shows the attribution). */
export const STYLE = 'https://tiles.openfreemap.org/styles/dark';

// MapLibre finds its worker next to its own file, which a bundler moves: the app says where it is.
const worker = mapWorker();
if (worker !== null) setWorkerUrl(worker);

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

/** Calls `onFailed` when the map can't be shown: a tile that did not come leaves a gap, not a page without a map. */
export function tellFailure(map: LiveMap, onFailed: () => void): void {
  let isLoaded = false;
  map.once('load', () => {
    isLoaded = true;
  });
  map.on('error', (e) => {
    if (!isLoaded && !('tile' in e)) onFailed();
  });
}

// a single summit is a point: not closer than its surroundings
export const FIT = { padding: { top: 28, left: 36, right: 36, bottom: 48 }, maxZoom: 14 };

/**
 * A map fitted to the coordinates; null (after calling `onFailed`) when it can't be shown: no WebGL, or the style not
 * loading. In a page that scrolls, one finger (or the mouse wheel) still scrolls it, and two fingers (or Ctrl) move the
 * map; one that `fillsPage` moves with one.
 */
export function mapOf(container: HTMLElement, coordinates: Coordinate[], onFailed: () => void, { fillsPage = false, fit = FIT }: { fillsPage?: boolean; fit?: typeof FIT } = {}): LiveMap | null {
  let map: LiveMap;
  try {
    map = new LiveMap({
      container,
      style: STYLE,
      bounds: boundsOf(coordinates),
      fitBoundsOptions: fit,
      cooperativeGestures: !fillsPage,
      attributionControl: { compact: true },
    });
  } catch {
    onFailed();
    return null;
  }
  tellFailure(map, onFailed);
  return map;
}

/**
 * Keeps a map fitted to what it shows: `fit` moves it there, and again when its box gets another size (the box gets its size
 * after the map was made, and a phone is turned). Once someone moved the map by hand it stays where they put it, until the
 * page moves it with `show`: photos over the page take its scrollbar away, which makes the map a little wider. `onMoved` tells
 * when it was moved by hand, and when it is fitted again.
 */
export function keptFitted(map: LiveMap, fit: (isAnimated: boolean) => void, onMoved: (isMoved: boolean) => void): { show: () => void; stop: () => void } {
  const container = map.getContainer();
  const isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sizeNow = () => `${container.clientWidth} ${container.clientHeight}`;
  let size = sizeNow();
  let isMovedByHand = false;
  let isFitting = false;
  const setMoved = (isMoved: boolean) => {
    if (isMoved === isMovedByHand) return;
    isMovedByHand = isMoved;
    onMoved(isMoved);
  };
  const move = (isAnimated: boolean) => {
    isFitting = true;
    fit(isAnimated);
    isFitting = false;
  };
  map.on('movestart', ({ originalEvent }) => {
    if (originalEvent !== undefined) setMoved(true);
  });
  // one turn of the wheel comes without its event; another size of the box is a move, too, but no zoom
  map.on('zoomstart', () => {
    if (!isFitting) setMoved(true);
  });
  const resized = new ResizeObserver(() => {
    if (sizeNow() === size) return;
    size = sizeNow();
    map.resize();
    if (!isMovedByHand) move(false);
  });
  resized.observe(container);
  return {
    show: () => {
      setMoved(false);
      move(!isStill);
    },
    stop: () => resized.disconnect(),
  };
}

/** The flat map's style a little lighter: in a small map, or behind photos, its roads and water can hardly be told apart. */
export function lighten(map: LiveMap): void {
  for (const { id, type } of map.getStyle().layers) {
    if (type === 'background') map.setPaintProperty(id, 'background-color', '#1b1e23');
    if (type === 'symbol') map.setPaintProperty(id, 'text-color', '#949aa6');
    if (type === 'line' && /highway|road/.test(id)) map.setPaintProperty(id, 'line-color', '#3a3f48');
    if (type === 'fill' && /water/.test(id)) map.setPaintProperty(id, 'fill-color', '#1d3547');
    if (type === 'fill' && /wood|park|forest/.test(id)) {
      map.setPaintProperty(id, 'fill-color', '#1f2b25');
      map.setPaintProperty(id, 'fill-opacity', 1);
    }
  }
}

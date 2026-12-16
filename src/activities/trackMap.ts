import { LngLatBounds, Map, Marker, setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

/**
 * The map under an opened activity: OpenFreeMap's dark vector tiles (no key; MapLibre shows the
 * attribution), fitted to the track. This module is loaded only when an activity opens, so the
 * rest of the app does not carry MapLibre.
 */
const STYLE = 'https://tiles.openfreemap.org/styles/dark';

// MapLibre finds its worker next to its own file, which the bundler moves: it is told where it is.
setWorkerUrl(workerUrl);

export type Coordinate = [longitude: number, latitude: number];

/**
 * Draws the track on a map in the container. `onFailed` is called when the map can't be shown
 * (no WebGL, the style not loading). Gives what removes the map.
 */
export function showTrack(container: HTMLElement, track: Coordinate[], onFailed: () => void): () => void {
  const bounds = track.reduce((b, c) => b.extend(c), new LngLatBounds(track[0], track[0]));
  const color = getComputedStyle(container).getPropertyValue('--activities').trim() || '#f97316';

  let map: Map;
  try {
    map = new Map({
      container,
      style: STYLE,
      bounds,
      fitBoundsOptions: { padding: 28 },
      // One finger (or the mouse wheel) still scrolls the page; two fingers (or Ctrl) move the map.
      cooperativeGestures: true,
      attributionControl: { compact: true },
    });
  } catch {
    onFailed();
    return () => {};
  }

  map.on('error', () => {
    if (!map.isStyleLoaded()) onFailed();
  });
  map.on('load', () => {
    map.addSource('track', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: track } } });
    map.addLayer({
      id: 'track',
      type: 'line',
      source: 'track',
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': color, 'line-width': 4 },
    });
  });
  new Marker({ element: marker('finish') }).setLngLat(track[track.length - 1]).addTo(map);
  new Marker({ element: marker('start') }).setLngLat(track[0]).addTo(map);

  return () => map.remove();
}

function marker(kind: 'start' | 'finish'): HTMLElement {
  const element = document.createElement('span');
  element.className = `track-marker ${kind}`;
  element.title = kind === 'start' ? 'Start' : 'Finish';
  return element;
}

import { LngLatBounds, Map, Marker, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

/**
 * The app's maps: OpenFreeMap's dark vector tiles (no key; MapLibre shows the attribution), fitted
 * to what is on them. This module is loaded only when a map is shown (ui/MapBox.tsx), so the rest of
 * the app does not carry MapLibre.
 */
export const STYLE = 'https://tiles.openfreemap.org/styles/dark';

// MapLibre finds its worker next to its own file, which the bundler moves: it is told where it is.
setWorkerUrl(workerUrl);

export type Coordinate = [longitude: number, latitude: number];
/** A summit on a map. */
export type Place = { id: string; name: string; latitude: number; longitude: number };

/** Europe, when there is nothing to go by. */
const ANYWHERE: Coordinate[] = [[-10, 36], [30, 60]];

export function boundsOf(coordinates: Coordinate[]): LngLatBounds {
  const [first, ...others] = coordinates.length === 0 ? ANYWHERE : coordinates;
  return others.reduce((b, c) => b.extend(c), new LngLatBounds(first, first));
}

// a single summit is a point: not closer than its surroundings
const FIT = { padding: { top: 28, left: 36, right: 36, bottom: 48 }, maxZoom: 14 };

/**
 * A map fitted to the coordinates; null (after calling `onFailed`) when it can't be shown: no WebGL, or the style not
 * loading. In a page that scrolls, one finger (or the mouse wheel) still scrolls it, and two fingers (or Ctrl) move the
 * map; one that `fillsPage` moves with one.
 */
export function mapOf(container: HTMLElement, coordinates: Coordinate[], onFailed: () => void, { fillsPage = false, fit = FIT }: { fillsPage?: boolean; fit?: typeof FIT } = {}): Map | null {
  let map: Map;
  try {
    map = new Map({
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
  let isLoaded = false;
  map.once('load', () => {
    isLoaded = true;
  });
  // a tile that did not come leaves a gap, not a page without a map
  map.on('error', (e) => {
    if (!isLoaded && !('tile' in e)) onFailed();
  });
  return map;
}

/** The style a little lighter: in a small map, or behind photos, its roads and water can hardly be told apart. */
export function lighten(map: Map): void {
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

export const colorOf = (container: HTMLElement, name = '--activities') => getComputedStyle(container).getPropertyValue(name).trim() || '#f97316';

/** Draws the track, and the summits it reached, on a map in the container. Gives what removes the map. */
export function showTrack(container: HTMLElement, track: Coordinate[], summits: Place[], onFailed: () => void): () => void {
  const color = colorOf(container);
  const map = mapOf(container, track, onFailed);
  if (map === null) return () => {};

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
  for (const s of summits) new Marker({ element: marker('summit', s.name), anchor: 'bottom' }).setLngLat([s.longitude, s.latitude]).addTo(map);
  new Marker({ element: marker('finish') }).setLngLat(track[track.length - 1]).addTo(map);
  new Marker({ element: marker('start') }).setLngLat(track[0]).addTo(map);

  return () => map.remove();
}

/** In a low map the credit takes two lines: the places stay above it. */
const LOW_FIT = { ...FIT, padding: { ...FIT.padding, bottom: 76 } };

/** A place to choose on a map, and how near counts. */
export type Circle = { latitude: number; longitude: number; meters: number };
/** A place to suggest: `label` says how many activities start there. */
export type Suggestion = { latitude: number; longitude: number; label: string };

/** A map to choose a place on, with the chosen one in its circle. */
export type PlaceMap = { show: (chosen: Circle | null) => void; remove: () => void };

/** Shows the suggested places, numbered. A tap on one of them, or anywhere on the map, chooses that place. */
export function showPlaces(container: HTMLElement, suggestions: Suggestion[], first: Circle | null, onPick: (latitude: number, longitude: number) => void, onFailed: () => void): PlaceMap {
  const color = colorOf(container);
  const suggested = suggestions.map((s): Coordinate => [s.longitude, s.latitude]);
  let chosen = first;
  const map = mapOf(container, chosen !== null ? circle(chosen) : suggested, onFailed, { fit: LOW_FIT });
  if (map === null) return { show: () => {}, remove: () => {} };

  const data = () => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'Polygon' as const, coordinates: chosen === null ? [] : [circle(chosen)] } });
  const pin = new Marker({ element: marker('start', 'The chosen place') });
  const pinned = () => {
    if (chosen === null) pin.remove();
    else pin.setLngLat([chosen.longitude, chosen.latitude]).addTo(map);
  };
  pinned();
  map.on('load', () => {
    map.addSource('near', { type: 'geojson', data: data() });
    map.addLayer({ id: 'near', type: 'fill', source: 'near', paint: { 'fill-color': color, 'fill-opacity': 0.2 } });
    map.addLayer({ id: 'near-edge', type: 'line', source: 'near', paint: { 'line-color': color, 'line-width': 1.5 } });
  });
  suggestions.forEach((s, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'place-marker';
    button.textContent = String(i + 1);
    button.title = s.label;
    // the busiest on top where they overlap
    button.style.zIndex = String(suggestions.length - i);
    button.setAttribute('aria-label', s.label);
    button.addEventListener('click', (e) => {
      // not a tap on the map below it, too
      e.stopPropagation();
      onPick(s.latitude, s.longitude);
    });
    new Marker({ element: button }).setLngLat([s.longitude, s.latitude]).addTo(map);
  });
  map.on('click', ({ lngLat }) => onPick(lngLat.lat, lngLat.lng));

  return {
    show: (next) => {
      const isElsewhere = next !== null && (chosen === null || next.latitude !== chosen.latitude || next.longitude !== chosen.longitude || next.meters !== chosen.meters);
      chosen = next;
      pinned();
      map.getSource<GeoJSONSource>('near')?.setData(data());
      if (isElsewhere) map.fitBounds(boundsOf(circle(next)), { ...LOW_FIT, duration: 400 });
    },
    remove: () => map.remove(),
  };
}

/** A closed ring around the place. */
function circle({ latitude, longitude, meters }: Circle): Coordinate[] {
  const up = meters / 111_195;
  const across = up / Math.cos((latitude * Math.PI) / 180);
  return Array.from({ length: 65 }, (_, i): Coordinate => {
    const angle = (i / 64) * 2 * Math.PI;
    return [longitude + across * Math.cos(angle), latitude + up * Math.sin(angle)];
  });
}

const TITLES = { start: 'Start', finish: 'Finish', summit: 'Summit' };

function marker(kind: keyof typeof TITLES, title: string = TITLES[kind]): HTMLElement {
  const element = document.createElement('span');
  element.className = `track-marker ${kind}`;
  element.title = title;
  return element;
}

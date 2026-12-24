import { LngLatBounds, Map, Marker, setWorkerUrl, type IControl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

/**
 * The app's maps: OpenFreeMap's dark vector tiles (no key; MapLibre shows the attribution), fitted
 * to what is on them. This module is loaded only when a map is shown (ui/MapBox.tsx), so the rest of
 * the app does not carry MapLibre.
 */
const STYLE = 'https://tiles.openfreemap.org/styles/dark';

// MapLibre finds its worker next to its own file, which the bundler moves: it is told where it is.
setWorkerUrl(workerUrl);

export type Coordinate = [longitude: number, latitude: number];
/** A town on a map: its border as closed rings, a ring inside another being a hole (`polygons`); a pale one is still to visit. */
export type Area = { id: string; name: string; polygons: Coordinate[][][]; isPale: boolean };
/** A summit on a map. */
export type Place = { id: string; name: string; latitude: number; longitude: number };

/** A map fitted to the coordinates; null (after calling `onFailed`) when it can't be shown: no WebGL, or the style not loading. */
function mapOf(container: HTMLElement, coordinates: Coordinate[], onFailed: () => void): Map | null {
  let map: Map;
  try {
    map = new Map({
      container,
      style: STYLE,
      bounds: coordinates.reduce((b, c) => b.extend(c), new LngLatBounds(coordinates[0], coordinates[0])),
      // a single summit is a point: not closer than its surroundings
      fitBoundsOptions: { padding: { top: 28, left: 36, right: 36, bottom: 48 }, maxZoom: 14 },
      // One finger (or the mouse wheel) still scrolls the page; two fingers (or Ctrl) move the map.
      cooperativeGestures: true,
      attributionControl: { compact: true },
    });
  } catch {
    onFailed();
    return null;
  }
  map.on('error', () => {
    if (!map.isStyleLoaded()) onFailed();
  });
  return map;
}

const colorOf = (container: HTMLElement) => getComputedStyle(container).getPropertyValue('--activities').trim() || '#f97316';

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

/** Draws the summits as dots with their names; a tap on one opens it. Gives what removes the map. */
export function showSummits(container: HTMLElement, summits: Place[], onOpen: (id: string) => void, onFailed: () => void): () => void {
  const color = colorOf(container);
  const map = mapOf(container, summits.map((s) => [s.longitude, s.latitude]), onFailed);
  if (map === null) return () => {};

  map.on('load', () => {
    map.addSource('summits', {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: summits.map((s) => ({ type: 'Feature', properties: { id: s.id, name: s.name }, geometry: { type: 'Point', coordinates: [s.longitude, s.latitude] } })),
      },
    });
    map.addLayer({ id: 'summits', type: 'circle', source: 'summits', paint: { 'circle-color': color, 'circle-radius': 6, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 } });
    // Names need the style's fonts; those that don't fit are left out until zoomed in.
    if (map.getGlyphs() !== null) {
      map.addLayer({
        id: 'summit-names',
        type: 'symbol',
        source: 'summits',
        layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-offset': [0, 0.8], 'text-anchor': 'top', 'text-optional': true },
        paint: { 'text-color': '#fff', 'text-halo-color': '#111', 'text-halo-width': 1.5 },
      });
    }
  });
  // A finger is wider than a dot: the nearest one around the tap.
  map.on('click', (e) => {
    if (map.getLayer('summits') === undefined) return;
    const { x, y } = e.point;
    const near = map.queryRenderedFeatures([[x - 14, y - 14], [x + 14, y + 14]], { layers: ['summits'] });
    const away = (s: Place) => {
      const at = map.project([s.longitude, s.latitude]);
      return Math.hypot(at.x - x, at.y - y);
    };
    const ids = new Set(near.map((f) => f.properties.id));
    const nearest = summits.filter((s) => ids.has(s.id)).sort((a, b) => away(a) - away(b))[0];
    if (nearest !== undefined) onOpen(nearest.id);
  });
  map.on('mouseenter', 'summits', () => void (map.getCanvas().style.cursor = 'pointer'));
  map.on('mouseleave', 'summits', () => void (map.getCanvas().style.cursor = ''));

  return () => map.remove();
}

/** Fills the towns with color (a pale one lightly), their names and the lines of the counties (which a button hides) on them; a tap on a town opens it. Gives what removes the map. */
export function showTowns(container: HTMLElement, towns: Area[], counties: Coordinate[][], onOpen: (id: string) => void, onFailed: () => void): () => void {
  const color = colorOf(container);
  const map = mapOf(container, towns.flatMap((t) => t.polygons.flatMap((p) => p[0])), onFailed);
  if (map === null) return () => {};

  map.on('load', () => {
    map.addSource('towns', {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: towns.map((t) => ({ type: 'Feature', properties: { id: t.id, name: t.name, isPale: t.isPale }, geometry: { type: 'MultiPolygon', coordinates: t.polygons } })),
      },
    });
    map.addLayer({ id: 'towns', type: 'fill', source: 'towns', paint: { 'fill-color': color, 'fill-opacity': ['case', ['get', 'isPale'], 0.1, 0.45] } });
    map.addLayer({ id: 'town-borders', type: 'line', source: 'towns', paint: { 'line-color': color, 'line-width': 1, 'line-opacity': ['case', ['get', 'isPale'], 0.35, 1] } });
    map.addSource('counties', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: counties } } });
    map.addLayer({
      id: 'counties',
      type: 'line',
      source: 'counties',
      layout: { 'line-join': 'round', visibility: countiesShown() ? 'visible' : 'none' },
      paint: { 'line-color': '#fff', 'line-opacity': 0.55, 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.7, 9, 1.6] },
    });
    if (map.getGlyphs() !== null) {
      map.addLayer({
        id: 'town-names',
        type: 'symbol',
        source: 'towns',
        minzoom: 8,
        layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 12 },
        paint: { 'text-color': '#fff', 'text-opacity': ['case', ['get', 'isPale'], 0.6, 1], 'text-halo-color': '#111', 'text-halo-width': 1.5 },
      });
    }
  });
  if (counties.length > 0) map.addControl(countiesButton(map), 'top-right');
  map.on('click', (e) => {
    if (map.getLayer('towns') === undefined) return;
    const id: unknown = map.queryRenderedFeatures(e.point, { layers: ['towns'] })[0]?.properties.id;
    if (typeof id === 'string') onOpen(id);
  });
  map.on('mouseenter', 'towns', () => void (map.getCanvas().style.cursor = 'pointer'));
  map.on('mouseleave', 'towns', () => void (map.getCanvas().style.cursor = ''));

  return () => map.remove();
}

/** Whether this device shows the lines of the counties: yes, until they are hidden. */
const COUNTIES_HIDDEN = 'personal-hub.towns.counties-hidden';
const countiesShown = () => localStorage.getItem(COUNTIES_HIDDEN) === null;

/** Shows and hides the lines of the counties on the map as it is, without drawing it again. */
function countiesButton(map: Map): IControl {
  const box = document.createElement('div');
  const button = document.createElement('button');
  box.className = 'maplibregl-ctrl map-switch';
  button.type = 'button';
  button.textContent = 'Counties';
  button.setAttribute('aria-pressed', String(countiesShown()));
  button.addEventListener('click', () => {
    if (countiesShown()) localStorage.setItem(COUNTIES_HIDDEN, '1');
    else localStorage.removeItem(COUNTIES_HIDDEN);
    button.setAttribute('aria-pressed', String(countiesShown()));
    // not there yet while the map loads: it is then added as it should be
    if (map.getLayer('counties') !== undefined) map.setLayoutProperty('counties', 'visibility', countiesShown() ? 'visible' : 'none');
  });
  box.append(button);
  return { onAdd: () => box, onRemove: () => box.remove() };
}

const TITLES = { start: 'Start', finish: 'Finish', summit: 'Summit' };

function marker(kind: keyof typeof TITLES, title: string = TITLES[kind]): HTMLElement {
  const element = document.createElement('span');
  element.className = `track-marker ${kind}`;
  element.title = title;
  return element;
}

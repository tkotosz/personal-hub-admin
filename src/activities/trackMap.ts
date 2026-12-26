import { LngLatBounds, Map, Marker, setWorkerUrl, type ExpressionSpecification, type FilterSpecification, type GeoJSONSource, type IControl } from 'maplibre-gl';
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

/** Europe, when there is nothing to go by. */
const ANYWHERE: Coordinate[] = [[-10, 36], [30, 60]];

function boundsOf(coordinates: Coordinate[]): LngLatBounds {
  const [first, ...others] = coordinates.length === 0 ? ANYWHERE : coordinates;
  return others.reduce((b, c) => b.extend(c), new LngLatBounds(first, first));
}

/** What part of the world a map shows. */
export type View = { center: Coordinate; zoom: number };

// a single summit is a point: not closer than its surroundings
const FIT = { padding: { top: 28, left: 36, right: 36, bottom: 48 }, maxZoom: 14 };

/**
 * A map fitted to the coordinates; null (after calling `onFailed`) when it can't be shown: no WebGL, or the style not
 * loading. In a page that scrolls, one finger (or the mouse wheel) still scrolls it, and two fingers (or Ctrl) move the
 * map; one that `fillsPage` moves with one. With a `view` it starts there instead.
 */
function mapOf(container: HTMLElement, coordinates: Coordinate[], onFailed: () => void, { fillsPage = false, view = null, fit = FIT }: { fillsPage?: boolean; view?: View | null; fit?: typeof FIT } = {}): Map | null {
  let map: Map;
  try {
    map = new Map({
      container,
      style: STYLE,
      ...(view ?? { bounds: boundsOf(coordinates), fitBoundsOptions: fit }),
      cooperativeGestures: !fillsPage,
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

const colorOf = (container: HTMLElement, name = '--activities') => getComputedStyle(container).getPropertyValue(name).trim() || '#f97316';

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
  opensOnTap(map, 'towns', onOpen);

  return () => map.remove();
}

/** A tap on an area of the layer opens it. */
function opensOnTap(map: Map, layer: string, onOpen: (id: string) => void): void {
  map.on('click', (e) => {
    if (map.getLayer(layer) === undefined) return;
    const id: unknown = map.queryRenderedFeatures(e.point, { layers: [layer] })[0]?.properties.id;
    if (typeof id === 'string') onOpen(id);
  });
  map.on('mouseenter', layer, () => void (map.getCanvas().style.cursor = 'pointer'));
  map.on('mouseleave', layer, () => void (map.getCanvas().style.cursor = ''));
}

/** A country or a region on a map: how strong its color is, from 0 (light) to 1; null: only its border. */
export type Shaded = { id: string; name: string; polygons: Coordinate[][][]; strength: number | null };

/** Areas and the corners of what the map shows of the world: far islands may be left out of view. */
export type ShadedView = { areas: Shaded[]; corners: Coordinate[] };

/** A map whose areas change color while it is shown. */
export type ShadedMap = {
  /** Draws these in place of the others; `isMoving`: and moves the view to them. */
  draw: (view: ShadedView, isMoving: boolean) => void;
  remove: () => void;
};

/**
 * Fills the areas with color, by their strength, under the names of the map; a tap on one opens it, also on one that has
 * only its border. Not closer than `maxZoom`.
 */
export function showShaded(container: HTMLElement, first: ShadedView, maxZoom: number, onOpen: (id: string) => void, onFailed: () => void): ShadedMap {
  const color = colorOf(container, '--explore');
  const fit = { ...LOW_FIT, maxZoom };
  let { areas } = first;
  const map = mapOf(container, first.corners, onFailed, { fit });
  if (map === null) return { draw: () => {}, remove: () => {} };

  const data = () => ({
    type: 'FeatureCollection' as const,
    // the ones without color first, so that a neighbor's border is drawn over theirs
    features: areas.toSorted((a, b) => (a.strength ?? -1) - (b.strength ?? -1)).map(({ id, name, polygons, strength }) => ({
      type: 'Feature' as const,
      properties: { id, name, strength: strength ?? -1 },
      geometry: { type: 'MultiPolygon' as const, coordinates: polygons },
    })),
  });
  map.on('load', () => {
    // the first of the names on top of everything else
    const { layers } = map.getStyle();
    const names = layers[layers.findLastIndex((l) => l.type !== 'symbol') + 1]?.id;
    const isColored: ExpressionSpecification = ['>=', ['get', 'strength'], 0];
    map.addSource('areas', { type: 'geojson', data: data() });
    // one without color is there all the same, to be tapped
    map.addLayer({ id: 'areas', type: 'fill', source: 'areas', paint: { 'fill-color': color, 'fill-opacity': ['case', isColored, ['+', 0.15, ['*', 0.45, ['get', 'strength']]], 0] } }, names);
    map.addLayer({ id: 'area-borders', type: 'line', source: 'areas', layout: { 'line-join': 'round' }, paint: { 'line-color': ['case', isColored, color, '#fff'], 'line-opacity': ['case', isColored, 0.9, 0.45], 'line-width': 1 } }, names);
  });
  opensOnTap(map, 'areas', onOpen);

  return {
    draw: (next, isMoving) => {
      areas = next.areas;
      map.getSource<GeoJSONSource>('areas')?.setData(data());
      if (isMoving && next.corners.length > 0) map.fitBounds(boundsOf(next.corners), { ...fit, duration: 600 });
    },
    remove: () => map.remove(),
  };
}

/** Where an activity went: a line for each part without a pause in the recording. */
export type Route = { id: string; lines: Coordinate[][] };

/** A map whose routes change while it is shown. */
export type RoutesMap = {
  /** Draws these routes in place of the others; `isMoving`: and moves the view to them. */
  draw: (routes: Route[], isMoving: boolean) => void;
  /** Brings these out, and the others back; none: all are alike again. */
  mark: (ids: string[]) => void;
  /** Where it is now, to start there the next time; null when there is no map. */
  view: () => View | null;
  remove: () => void;
};

const ROUTE_OPACITY = 0.5;

/**
 * Draws the routes see-through, so a road gone often is brighter. A tap gives the ids of every route under the finger, or
 * none. Fills the page, so one finger moves it. Starts at `view`, or fitted to the routes.
 */
export function showRoutes(container: HTMLElement, first: Route[], view: View | null, onPick: (ids: string[]) => void, onFailed: () => void): RoutesMap {
  const color = colorOf(container);
  const placesOf = (routes: Route[]) => routes.flatMap((r) => r.lines.flat());
  let routes = first;
  let marked: string[] = [];
  const map = mapOf(container, placesOf(first), onFailed, { fillsPage: true, view });
  if (map === null) return { draw: () => {}, mark: () => {}, view: () => null, remove: () => {} };

  const data = () => ({
    type: 'FeatureCollection' as const,
    features: routes.map(({ id, lines }) => ({ type: 'Feature' as const, properties: { id }, geometry: { type: 'MultiLineString' as const, coordinates: lines } })),
  });
  const onlyMarked = (): FilterSpecification => ['in', ['get', 'id'], ['literal', marked]];
  const opacity = () => (marked.length === 0 ? ROUTE_OPACITY : ROUTE_OPACITY / 2);

  map.on('load', () => {
    map.addSource('routes', { type: 'geojson', data: data() });
    const layout = { 'line-join': 'round', 'line-cap': 'round' } as const;
    map.addLayer({ id: 'routes', type: 'line', source: 'routes', layout, paint: { 'line-color': color, 'line-opacity': opacity(), 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 1.2, 13, 3.5] } });
    map.addLayer({ id: 'marked', type: 'line', source: 'routes', layout, filter: onlyMarked(), paint: { 'line-color': '#fff', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 2, 13, 4] } });
  });
  map.on('click', ({ point: { x, y } }) => {
    if (map.getLayer('routes') === undefined) return;
    // a finger is wider than a line
    const near = map.queryRenderedFeatures([[x - 8, y - 8], [x + 8, y + 8]], { layers: ['routes'] });
    onPick([...new Set(near.map((f) => String(f.properties.id)))]);
  });
  map.on('mouseenter', 'routes', () => void (map.getCanvas().style.cursor = 'pointer'));
  map.on('mouseleave', 'routes', () => void (map.getCanvas().style.cursor = ''));

  return {
    draw: (next, isMoving) => {
      routes = next;
      map.getSource<GeoJSONSource>('routes')?.setData(data());
      const places = placesOf(routes);
      if (isMoving && places.length > 0) map.fitBounds(boundsOf(places), { ...FIT, duration: 600 });
    },
    mark: (ids) => {
      marked = ids;
      if (map.getLayer('marked') === undefined) return;
      map.setFilter('marked', onlyMarked());
      map.setPaintProperty('routes', 'line-opacity', opacity());
    },
    view: () => ({ center: map.getCenter().toArray(), zoom: map.getZoom() }),
    remove: () => map.remove(),
  };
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

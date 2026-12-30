import { LngLatBounds, Map, Marker, setWorkerUrl, type ExpressionSpecification, type FilterSpecification, type GeoJSONSource } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { KINDS, type SpotKind } from '../spots/kinds.ts';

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

/** What part of the world a map shows. */
export type View = { center: Coordinate; zoom: number };

// a single summit is a point: not closer than its surroundings
const FIT = { padding: { top: 28, left: 36, right: 36, bottom: 48 }, maxZoom: 14 };

/**
 * A map fitted to the coordinates; null (after calling `onFailed`) when it can't be shown: no WebGL, or the style not
 * loading. In a page that scrolls, one finger (or the mouse wheel) still scrolls it, and two fingers (or Ctrl) move the
 * map; one that `fillsPage` moves with one. With a `view` it starts there instead.
 */
export function mapOf(container: HTMLElement, coordinates: Coordinate[], onFailed: () => void, { fillsPage = false, view = null, fit = FIT }: { fillsPage?: boolean; view?: View | null; fit?: typeof FIT } = {}): Map | null {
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

/** A summit on the map of all of them. */
export type PeakPlace = Place & { elevationMeters: number | null; isReached: boolean };

/** A triangle for the map, as many pixels wide and high as `size`, drawn twice as large for sharp screens. */
function triangle(size: number, fill: string, edge: string): ImageData {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size * 2;
  const c = canvas.getContext('2d')!;
  c.scale(2, 2);
  c.beginPath();
  c.moveTo(size / 2, 2);
  c.lineTo(size - 1.5, size - 2);
  c.lineTo(1.5, size - 2);
  c.closePath();
  c.lineJoin = 'round';
  c.lineWidth = 2.5;
  c.strokeStyle = edge;
  c.stroke();
  c.fillStyle = fill;
  c.fill();
  return c.getImageData(0, 0, canvas.width, canvas.height);
}

/**
 * Draws the summits as triangles with their names, green when reached and gray when not; a tap on one opens it. Every
 * reached one is drawn. Of the others those that fit, the highest first: the rest, and more names, come when zooming in.
 * With a `view` the map starts there; `onLeave` is given what it showed when it is removed. Gives what removes the map.
 */
export function showSummits(container: HTMLElement, summits: PeakPlace[], { view, onOpen, onLeave }: { view: View | null; onOpen: (id: string) => void; onLeave: (view: View) => void }, onFailed: () => void): () => void {
  const map = mapOf(container, summits.map((s) => [s.longitude, s.latitude]), onFailed, { view });
  if (map === null) return () => {};
  const LAYERS = ['summits-left', 'summits-reached'];

  map.on('load', () => {
    map.addImage('reached', triangle(20, colorOf(container, '--ok'), '#fff'), { pixelRatio: 2 });
    map.addImage('left', triangle(15, colorOf(container, '--muted'), '#111'), { pixelRatio: 2 });
    map.addSource('summits', {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: summits.map((s) => ({
          type: 'Feature',
          properties: { id: s.id, name: s.name, isReached: s.isReached, height: s.elevationMeters ?? 0 },
          geometry: { type: 'Point', coordinates: [s.longitude, s.latitude] },
        })),
      },
    });
    const highestFirst: ExpressionSpecification = ['-', 0, ['get', 'height']];
    const reached: FilterSpecification = ['==', ['get', 'isReached'], true];
    const left: FilterSpecification = ['==', ['get', 'isReached'], false];
    // What is on top finds its place first: the reached ones, then the others, then the names. Names need the style's fonts.
    if (map.getGlyphs() !== null) {
      for (const [id, filter, color] of [['left', left, '#b6bac4'], ['reached', reached, '#fff']] as const) {
        map.addLayer({
          id: `summit-names-${id}`,
          type: 'symbol',
          source: 'summits',
          filter,
          layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-offset': [0, 0.8], 'text-anchor': 'top', 'symbol-sort-key': highestFirst },
          paint: { 'text-color': color, 'text-halo-color': '#111', 'text-halo-width': 1.5 },
        });
      }
    }
    map.addLayer({ id: 'summits-left', type: 'symbol', source: 'summits', filter: left, layout: { 'icon-image': 'left', 'icon-padding': 0, 'symbol-sort-key': highestFirst } });
    map.addLayer({ id: 'summits-reached', type: 'symbol', source: 'summits', filter: reached, layout: { 'icon-image': 'reached', 'icon-allow-overlap': true, 'icon-padding': 0 } });
  });
  // A finger is wider than a triangle: the nearest one around the tap.
  map.on('click', (e) => {
    if (map.getLayer(LAYERS[1]) === undefined) return;
    const { x, y } = e.point;
    const near = map.queryRenderedFeatures([[x - 14, y - 14], [x + 14, y + 14]], { layers: LAYERS });
    const away = (s: Place) => {
      const at = map.project([s.longitude, s.latitude]);
      return Math.hypot(at.x - x, at.y - y);
    };
    const ids = new Set(near.map((f) => f.properties.id));
    const nearest = summits.filter((s) => ids.has(s.id)).sort((a, b) => away(a) - away(b))[0];
    if (nearest !== undefined) onOpen(nearest.id);
  });
  for (const layer of LAYERS) {
    map.on('mouseenter', layer, () => void (map.getCanvas().style.cursor = 'pointer'));
    map.on('mouseleave', layer, () => void (map.getCanvas().style.cursor = ''));
  }

  return () => {
    onLeave({ center: map.getCenter().toArray(), zoom: map.getZoom() });
    map.remove();
  };
}

/** The first of the names a map has on top of everything else, to draw under them; undefined when it has none. */
function firstName(map: Map): string | undefined {
  const { layers } = map.getStyle();
  return layers[layers.findLastIndex((l) => l.type !== 'symbol') + 1]?.id;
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

/**
 * A country, a region or a town on a map, its border as closed rings, each polygon's holes after its outer one. How strong its
 * color is, from 0 (light) to 1; `pale`: lighter than any of them; null: only its border.
 */
export type Shaded = { id: string; name: string; polygons: Coordinate[][][]; strength: number | 'pale' | null };

export type ShadedView = {
  areas: Shaded[];
  /** Of what the map shows of the world: far islands may be left out of view. */
  corners: Coordinate[];
  /** Stronger lines over the areas: the borders of the regions their towns are in. */
  outline: Coordinate[][];
  /** Where activities went, over the areas. */
  routes: Route[];
};

/** A map whose areas change color while it is shown. */
export type ShadedMap = {
  /** Draws these in place of the others; `isMoving`: and moves the view to them. */
  draw: (view: ShadedView, isMoving: boolean) => void;
  remove: () => void;
};

/**
 * Fills the areas with color, by their strength, under the names of the map; a tap on one opens it, also on one that has
 * only its border. Not closer than `maxZoom`. `areTowns`: there can be
 * hundreds, so the lines are finer, and they get their names, as the map itself does not name every village.
 */
export function showShaded(container: HTMLElement, first: ShadedView, { maxZoom, areTowns }: { maxZoom: number; areTowns: boolean }, onOpen: (id: string) => void, onFailed: () => void): ShadedMap {
  const color = colorOf(container, '--explore');
  const fit = { ...LOW_FIT, maxZoom };
  let view = first;
  const map = mapOf(container, first.corners, onFailed, { fit });
  if (map === null) return { draw: () => {}, remove: () => {} };

  // As numbers, for the style.
  const [BORDER_ONLY, PALE] = [-2, -1];
  const strengthOf = ({ strength }: Shaded) => (strength === null ? BORDER_ONLY : strength === 'pale' ? PALE : strength);
  const areaData = () => ({
    type: 'FeatureCollection' as const,
    // the ones without color first, so that a neighbor's border is drawn over theirs
    features: view.areas.toSorted((a, b) => strengthOf(a) - strengthOf(b)).map((area) => ({
      type: 'Feature' as const,
      properties: { id: area.id, name: area.name, strength: strengthOf(area) },
      geometry: { type: 'MultiPolygon' as const, coordinates: area.polygons },
    })),
  });
  const outlineData = () => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'MultiLineString' as const, coordinates: view.outline } });
  map.on('load', () => {
    const names = firstName(map);
    const byKind = <T extends string | number | ExpressionSpecification>(borderOnly: T, pale: T, colored: T): ExpressionSpecification => ['match', ['get', 'strength'], BORDER_ONLY, borderOnly, PALE, pale, colored];
    map.addSource('areas', { type: 'geojson', data: areaData() });
    map.addSource('outline', { type: 'geojson', data: outlineData() });
    map.addSource('routes', { type: 'geojson', data: routeData(view.routes) });
    // one without color is there all the same, to be tapped
    map.addLayer({ id: 'areas', type: 'fill', source: 'areas', paint: { 'fill-color': color, 'fill-opacity': byKind<number | ExpressionSpecification>(0, 0.1, ['+', 0.15, ['*', 0.45, ['get', 'strength']]]) } }, names);
    map.addLayer({ id: 'area-borders', type: 'line', source: 'areas', layout: { 'line-join': 'round' }, paint: { 'line-color': byKind('#fff', color, color), 'line-opacity': byKind(areTowns ? 0.28 : 0.45, 0.45, 0.9), 'line-width': areTowns ? ['interpolate', ['linear'], ['zoom'], 7, 0.5, 11, 1.2] : 1 } }, names);
    map.addLayer({ id: 'outline', type: 'line', source: 'outline', layout: { 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-opacity': 0.7, 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.7, 9, 2] } }, names);
    map.addLayer({ id: 'routes', type: 'line', source: 'routes', layout: ROUTE_LAYOUT, paint: { 'line-color': colorOf(container), 'line-opacity': ROUTE_OPACITY, 'line-width': ROUTE_WIDTH } }, names);
    // Names need the style's fonts; those that don't fit are left out until zoomed in.
    if (areTowns && map.getGlyphs() !== null) {
      map.addLayer({
        id: 'area-names',
        type: 'symbol',
        source: 'areas',
        minzoom: 9,
        // where there is no room for all, the ones the owner was in
        layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'symbol-sort-key': ['-', 0, ['get', 'strength']] },
        paint: { 'text-color': '#fff', 'text-opacity': byKind(0.55, 0.7, 1), 'text-halo-color': '#111', 'text-halo-width': 1.5 },
      });
    }
  });
  opensOnTap(map, 'areas', onOpen);

  return {
    draw: (next, isMoving) => {
      const before = view;
      view = next;
      // Each only when it is another one: a region has hundreds of towns, and the owner thousands of routes.
      if (next.areas !== before.areas) map.getSource<GeoJSONSource>('areas')?.setData(areaData());
      if (next.outline !== before.outline) map.getSource<GeoJSONSource>('outline')?.setData(outlineData());
      if (next.routes !== before.routes) map.getSource<GeoJSONSource>('routes')?.setData(routeData(next.routes));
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

/** See-through, so a road gone often is brighter. */
const ROUTE_OPACITY = 0.5;
const ROUTE_LAYOUT = { 'line-join': 'round', 'line-cap': 'round' } as const;
const ROUTE_WIDTH: ExpressionSpecification = ['interpolate', ['linear'], ['zoom'], 5, 1.2, 13, 3.5];

const routeData = (routes: Route[]) => ({
  type: 'FeatureCollection' as const,
  features: routes.map(({ id, lines }) => ({ type: 'Feature' as const, properties: { id }, geometry: { type: 'MultiLineString' as const, coordinates: lines } })),
});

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

  const onlyMarked = (): FilterSpecification => ['in', ['get', 'id'], ['literal', marked]];
  const opacity = () => (marked.length === 0 ? ROUTE_OPACITY : ROUTE_OPACITY / 2);

  map.on('load', () => {
    map.addSource('routes', { type: 'geojson', data: routeData(routes) });
    map.addLayer({ id: 'routes', type: 'line', source: 'routes', layout: ROUTE_LAYOUT, paint: { 'line-color': color, 'line-opacity': opacity(), 'line-width': ROUTE_WIDTH } });
    map.addLayer({ id: 'marked', type: 'line', source: 'routes', layout: ROUTE_LAYOUT, filter: onlyMarked(), paint: { 'line-color': '#fff', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 2, 13, 4] } });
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
      map.getSource<GeoJSONSource>('routes')?.setData(routeData(routes));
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

/** A place to visit on the map of all of them, a way to go with its lines. */
export type SpotPlace = Place & { kind: SpotKind; been: boolean; route: { isExact: boolean; lines: Coordinate[][] } | null };

/** A map whose spots change while it is shown. */
export type SpotsOnMap = {
  /** Draws these in place of the others, the route of the `marked` one brought out; `isMoving`: and moves the view to them. */
  draw: (spots: SpotPlace[], marked: string | null, isMoving: boolean) => void;
  remove: () => void;
};

const PIN = 34;
/** A pin with the sign of its kind, drawn twice as large for sharp screens: filled, or only a ring once the owner was there. */
function pin(kind: SpotKind, been: boolean): ImageData {
  const { color, sign } = KINDS[kind];
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PIN * 2;
  const c = canvas.getContext('2d')!;
  c.scale(2, 2);
  c.beginPath();
  c.arc(PIN / 2, PIN / 2, PIN / 2 - 2, 0, 2 * Math.PI);
  c.fillStyle = been ? '#17181c' : color;
  c.fill();
  c.lineWidth = 2;
  c.strokeStyle = been ? color : '#0e0f11';
  c.stroke();
  // the sign's box of 24, made smaller, in the middle
  const scale = 0.75;
  c.translate((PIN - 24 * scale) / 2, (PIN - 24 * scale) / 2);
  c.scale(scale, scale);
  c.lineWidth = 2.4;
  c.lineCap = c.lineJoin = 'round';
  c.strokeStyle = been ? color : '#0e0f11';
  c.stroke(new Path2D(sign));
  return c.getImageData(0, 0, canvas.width, canvas.height);
}

/**
 * Draws the spots as pins with the sign of their kind, those close together as one circle with their number, and their
 * routes under the pins, dashed when they are not exact. A tap on a pin or a route opens it, one on a circle moves to what is
 * in it.
 */
export function showSpots(container: HTMLElement, first: SpotPlace[], firstMarked: string | null, onOpen: (id: string) => void, onFailed: () => void): SpotsOnMap {
  // the names under the pins stay above the credit, too
  const fit = { padding: { ...LOW_FIT.padding, bottom: 104 }, maxZoom: 10 };
  const LAYERS = ['spot-groups', 'spots'];
  const LINES = ['spot-routes', 'spot-routes-rough'];
  let spots = first;
  let marked = firstMarked;
  const placesOf = () => spots.flatMap((s): Coordinate[] => [[s.longitude, s.latitude], ...(s.route?.lines.flat() ?? [])]);
  const map = mapOf(container, placesOf(), onFailed, { fit });
  if (map === null) return { draw: () => {}, remove: () => {} };

  const image = ({ kind, been }: SpotPlace) => (been ? `${kind} been` : kind);
  const data = () => ({
    type: 'FeatureCollection' as const,
    features: spots.map((s) => ({ type: 'Feature' as const, properties: { id: s.id, name: s.name, image: image(s) }, geometry: { type: 'Point' as const, coordinates: [s.longitude, s.latitude] } })),
  });
  const lineData = () => ({
    type: 'FeatureCollection' as const,
    features: spots.flatMap(({ id, been, route }) =>
      route === null ? [] : [{ type: 'Feature' as const, properties: { id, been, isExact: route.isExact, isMarked: id === marked }, geometry: { type: 'MultiLineString' as const, coordinates: route.lines } }],
    ),
  });
  map.on('load', () => {
    map.addSource('spot-routes', { type: 'geojson', data: lineData() });
    const names = firstName(map);
    const ifMarked = <T extends string | number>(yes: T, no: T | ExpressionSpecification): ExpressionSpecification => ['case', ['get', 'isMarked'], yes, no];
    for (const [i, layer] of LINES.entries()) {
      const isRough = i === 1;
      map.addLayer(
        {
          id: layer,
          type: 'line',
          source: 'spot-routes',
          filter: ['==', ['get', 'isExact'], !isRough],
          // round ends would fill the gaps between the dashes
          layout: { 'line-join': 'round', 'line-cap': isRough ? 'butt' : 'round', 'line-sort-key': ifMarked(1, 0) },
          paint: {
            'line-color': ifMarked('#fff', KINDS.ROUTE.color),
            'line-opacity': ifMarked(1, ['case', ['get', 'been'], 0.4, 0.9]),
            'line-width': ['interpolate', ['linear'], ['zoom'], 5, ifMarked(3, 2), 13, ifMarked(6, 4)],
            ...(isRough && { 'line-dasharray': [2.5, 1.5] }),
          },
        },
        names,
      );
    }
    for (const kind of Object.keys(KINDS) as SpotKind[]) {
      for (const been of [false, true]) map.addImage(been ? `${kind} been` : kind, pin(kind, been), { pixelRatio: 2 });
    }
    map.addSource('spots', { type: 'geojson', data: data(), cluster: true, clusterRadius: 44, clusterMaxZoom: 11 });
    const isGroup: FilterSpecification = ['has', 'point_count'];
    // Numbers and names need the style's fonts.
    const hasFonts = map.getGlyphs() !== null;
    map.addLayer({
      id: 'spots',
      type: 'symbol',
      source: 'spots',
      filter: ['!', isGroup],
      layout: {
        'icon-image': ['get', 'image'],
        'icon-allow-overlap': true,
        ...(hasFonts && { 'text-field': ['step', ['zoom'], '', 5, ['get', 'name']], 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-offset': [0, 1.5], 'text-anchor': 'top', 'text-max-width': 9, 'text-optional': true }),
      },
      paint: { 'text-color': '#fff', 'text-halo-color': '#111', 'text-halo-width': 1.5 },
    });
    map.addLayer({
      id: 'spot-groups',
      type: 'circle',
      source: 'spots',
      filter: isGroup,
      paint: { 'circle-color': '#eceef2', 'circle-radius': ['step', ['get', 'point_count'], 15, 10, 17, 50, 20], 'circle-stroke-color': '#0e0f11', 'circle-stroke-width': 2 },
    });
    if (hasFonts) {
      map.addLayer({
        id: 'spot-counts',
        type: 'symbol',
        source: 'spots',
        filter: isGroup,
        layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-allow-overlap': true },
        paint: { 'text-color': '#111' },
      });
    }
  });
  // A finger is wider than a pin: the nearest one around the tap.
  map.on('click', ({ point: { x, y } }) => {
    if (map.getLayer(LAYERS[0]) === undefined) return;
    const [nearest] = map
      .queryRenderedFeatures([[x - 10, y - 10], [x + 10, y + 10]], { layers: LAYERS })
      .flatMap(({ geometry, properties }) => {
        if (geometry.type !== 'Point') return [];
        const center = geometry.coordinates as Coordinate;
        const at = map.project(center);
        return [{ center, properties, away: Math.hypot(at.x - x, at.y - y) }];
      })
      .sort((a, b) => a.away - b.away);
    if (nearest === undefined) {
      // a finger is wider than a line, too: the one nearest to its middle
      for (const reach of [1, 4, 9]) {
        const [line] = map.queryRenderedFeatures([[x - reach, y - reach], [x + reach, y + reach]], { layers: LINES });
        if (line !== undefined) return onOpen(String(line.properties.id));
      }
      return;
    }
    const { center, properties } = nearest;
    if (properties.cluster_id === undefined) return onOpen(String(properties.id));
    // it fails when the spots changed meanwhile: then there is nothing to move to
    void map.getSource<GeoJSONSource>('spots')?.getClusterExpansionZoom(properties.cluster_id).then((zoom) => map.easeTo({ center, zoom }), () => undefined);
  });
  for (const layer of [...LAYERS, ...LINES]) {
    map.on('mouseenter', layer, () => void (map.getCanvas().style.cursor = 'pointer'));
    map.on('mouseleave', layer, () => void (map.getCanvas().style.cursor = ''));
  }

  return {
    draw: (next, nextMarked, isMoving) => {
      spots = next;
      marked = nextMarked;
      map.getSource<GeoJSONSource>('spot-routes')?.setData(lineData());
      map.getSource<GeoJSONSource>('spots')?.setData(data());
      if (isMoving && spots.length > 0) map.fitBounds(boundsOf(placesOf()), { ...fit, duration: 600 });
    },
    remove: () => map.remove(),
  };
}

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

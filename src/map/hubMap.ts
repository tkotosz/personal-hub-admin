import { AttributionControl, Map as LiveMap, Popup, type GeoJSONSource, type MapGeoJSONFeature } from 'maplibre-gl';
import { areasLayer } from './areas.ts';
import { boundsOf, dress, firstName, STYLE } from './base.ts';
import { sideOf } from './globe.ts';
import { PIN_LAYERS, PIN_LINES, pinsLayer } from './pins.ts';
import { routesLayer } from './routes.ts';
import { SUMMIT_LAYERS, summitsLayer } from './summits.ts';
import type { AreaLevel, Coordinate, Focus, OnMap, Tap, View } from './types.ts';

/** The one map while it is shown. */
export type HubMap = {
  /** What is on it from now on. */
  draw: (content: OnMap) => void;
  /** Moves there: to the `view`, or so that the points are in sight. */
  go: (focus: Focus, view?: View) => void;
  /** Out to the whole globe. */
  goToGlobe: () => void;
  /** What lies over its bottom, in pixels: everything it goes to stays clear of it. */
  cover: (bottom: number) => void;
  view: () => View;
  remove: () => void;
};

type Start = { content: OnMap; focus: Focus | null; view: View | null; covered: number };

const LEVELS: AreaLevel[] = ['countries', 'regions', 'towns'];
const EDGE = 40;
/** A single summit is a point: not closer than its surroundings. */
const CLOSEST = 14;
/** The world, from which it comes in to the first focus. */
const WORLD: View = { center: [14, 42], zoom: 1.4 };

type Hit = { tap: Tap; name: string | undefined } | { group: { id: number; center: Coordinate }; name: undefined };

/**
 * Makes the map in the container: MapLibre once, with a layer for each kind of thing. Null (after calling `onFailed`) when it
 * can't be shown: no WebGL, or the style not loading. One finger moves it. A tap tells the smallest thing under the finger;
 * one on a group of pins moves to what is in it.
 */
export function showHubMap(container: HTMLElement, start: Start, onTap: (tap: Tap) => void, onFailed: () => void): HubMap | null {
  let map: LiveMap;
  try {
    map = new LiveMap({ container, style: STYLE, ...(start.view ?? WORLD), attributionControl: false, maxPitch: 0, dragRotate: false, pitchWithRotate: false });
  } catch {
    onFailed();
    return null;
  }
  map.on('error', () => {
    if (!map.isStyleLoaded()) onFailed();
  });
  map.touchZoomRotate.disableRotation();
  map.addControl(new AttributionControl({ compact: true }));

  const levels = LEVELS.map((level) => ({ level, layer: areasLayer(map, level) }));
  const [routes, pins, summits] = [routesLayer(map), pinsLayer(map), summitsLayer(map)];
  let content: OnMap = {};
  const draw = (next: OnMap) => {
    for (const { level, layer } of levels) {
      const [now, before] = [next.areas?.[level], content.areas?.[level]];
      if (now === before && next.areas?.isQuiet === content.areas?.isQuiet) continue;
      layer.draw(now && { ...now, isQuiet: next.areas?.isQuiet });
    }
    routes.draw(next.routes);
    pins.draw(next.pins);
    summits.draw(next.summits);
    content = next;
  };
  draw(start.content);

  const isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let covered: number | null = null;
  const cover = (bottom: number) => {
    // it would stop the map on its way
    if (bottom === covered) return;
    covered = bottom;
    map.setPadding({ top: EDGE + 16, left: EDGE, right: EDGE, bottom: bottom + EDGE });
  };
  const globeZoom = () => (container.clientWidth > 700 ? 2.3 : 1.35);
  const go = ({ points, maxZoom = CLOSEST }: Focus, view: View | undefined, wanted: number) => {
    if (view !== undefined) return void map.jumpTo(view);
    if (points.length === 0) return;
    const duration = isStill ? 0 : wanted;
    const side = sideOf(points);
    if (side === null) map.fitBounds(boundsOf(points), { maxZoom, duration });
    else map.easeTo({ center: side, zoom: globeZoom(), duration });
  };
  cover(start.covered);
  if (start.focus !== null && start.view === null) go(start.focus, undefined, 0);

  map.on('load', () => {
    // the credit starts folded: it would lie over the list
    container.querySelector('.maplibregl-compact-show')?.classList.remove('maplibregl-compact-show');
    dress(map);
    const names = firstName(map);
    for (const { layer } of levels) layer.add(names);
    for (const layer of [routes, pins, summits]) layer.add(names);
  });

  const isThere = (layer: string) => map.getLayer(layer) !== undefined && map.getLayoutProperty(layer, 'visibility') !== 'none';
  const near = ({ x, y }: { x: number; y: number }, reach: number, layers: string[]) => {
    const there = layers.filter(isThere);
    return there.length === 0 ? [] : map.queryRenderedFeatures([[x - reach, y - reach], [x + reach, y + reach]], { layers: there });
  };
  /** The point nearest to the finger, which is wider than a triangle or a pin. */
  const nearest = (point: { x: number; y: number }, reach: number, layers: string[]): { feature: MapGeoJSONFeature; center: Coordinate } | undefined =>
    near(point, reach, layers)
      .flatMap((feature) => {
        if (feature.geometry.type !== 'Point') return [];
        const center = feature.geometry.coordinates as Coordinate;
        const at = map.project(center);
        return [{ feature, center, away: Math.hypot(at.x - point.x, at.y - point.y) }];
      })
      .sort((a, b) => a.away - b.away)[0];

  /** What is there, the smallest thing first: a pin, a summit, a line, an area. */
  function under(point: { x: number; y: number }): Hit | null {
    const pin = nearest(point, 10, PIN_LAYERS);
    if (pin !== undefined) {
      const { id, name, cluster_id: group } = pin.feature.properties;
      return group === undefined ? { tap: { on: 'pins', ids: [String(id)] }, name } : { group: { id: group, center: pin.center }, name: undefined };
    }
    const summit = nearest(point, 14, SUMMIT_LAYERS);
    if (summit !== undefined) return { tap: { on: 'summits', ids: [String(summit.feature.properties.id)] }, name: summit.feature.properties.name };
    // of lines that cross, the one nearest to the finger's middle
    for (const reach of [1, 4, 9]) {
      const [line] = near(point, reach, PIN_LINES);
      if (line !== undefined) return { tap: { on: 'pins', ids: [String(line.properties.id)] }, name: line.properties.name };
    }
    if (content.routes?.isBackground !== true) {
      const found = near(point, 8, ['routes']);
      const ids = [...new Set(found.map((f) => String(f.properties.id)))];
      if (ids.length > 0) return { tap: { on: 'routes', ids }, name: ids.length === 1 ? found[0].properties.name : `${ids.length} activities` };
    }
    const [area] = near(point, 0, LEVELS);
    return area === undefined ? null : { tap: { on: area.layer.id as AreaLevel, ids: [String(area.properties.id)] }, name: area.properties.name };
  }
  map.on('click', ({ point }) => {
    const hit = under(point);
    if (hit === null) return onTap({ on: 'nothing' });
    if ('tap' in hit) return onTap(hit.tap);
    const { id, center } = hit.group;
    // it fails when the pins changed meanwhile: then there is nothing to move to
    void map.getSource<GeoJSONSource>('pins')?.getClusterExpansionZoom(id).then((zoom) => map.easeTo({ center, zoom }), () => undefined);
  });
  if (matchMedia('(hover: hover)').matches) {
    const popup = new Popup({ closeButton: false, closeOnClick: false, offset: 12, maxWidth: '260px', className: 'hub-map-name' });
    map.on('mousemove', ({ point, lngLat }) => {
      if (map.isMoving()) return;
      const hit = under(point);
      map.getCanvas().style.cursor = hit === null ? '' : 'pointer';
      if (hit?.name === undefined) popup.remove();
      else popup.setLngLat(lngLat).setText(hit.name).addTo(map);
    });
    map.on('mouseout', () => popup.remove());
    map.on('movestart', () => popup.remove());
  }

  return {
    draw,
    go: (focus, view) => go(focus, view, 900),
    goToGlobe: () => map.flyTo({ ...WORLD, zoom: globeZoom(), duration: isStill ? 0 : 1800 }),
    cover,
    view: () => ({ center: map.getCenter().toArray(), zoom: map.getZoom() }),
    remove: () => map.remove(),
  };
}

import type { ExpressionSpecification, GeoJSONSource, Map as LiveMap } from 'maplibre-gl';
import { byZoom, collection, FONT, hasFonts, setShown, type Layer } from './layer.ts';
import type { Area, AreaLevel, Areas } from './types.ts';

const COLOR = '#56d364';
const CLOSEST = 24;

// As numbers, for the style.
const [BORDER_ONLY, PALE] = [-2, -1];
const strengthOf = ({ strength }: Area): number => (strength === null ? BORDER_ONLY : strength === 'pale' ? PALE : strength);
type Held = { isQuiet?: boolean; isBackground?: boolean };
type Value = string | number | ExpressionSpecification;
const byKind = (borderOnly: Value, pale: Value, colored: Value): ExpressionSpecification => ['match', ['get', 'strength'], BORDER_ONLY, borderOnly, PALE, pale, colored] as ExpressionSpecification;

/** A level of areas filled with color, by their strength; one without color is there all the same, to be tapped. */
export function areasLayer(map: LiveMap, level: AreaLevel): Layer<Areas & Held> {
  const areTowns = level === 'towns';
  const [fill, borders, outline, names] = [level, `${level}-borders`, `${level}-outline`, `${level}-names`];
  let shown: (Areas & Held) | undefined;
  let drawn: Areas = { areas: [] };

  const areaData = (areas: Area[]) =>
    collection(
      // the ones without color first, so that a neighbor's border is drawn over theirs
      areas.toSorted((a, b) => strengthOf(a) - strengthOf(b)).map((area) => ({
        type: 'Feature' as const,
        properties: { id: area.id, name: area.name, strength: strengthOf(area) },
        geometry: { type: 'MultiPolygon' as const, coordinates: area.polygons },
      })),
    );
  function paint() {
    if (map.getLayer(fill) === undefined) return;
    setShown(map, [fill, borders, outline, names], shown !== undefined);
    if (shown === undefined) return;
    if (shown.areas !== drawn.areas) map.getSource<GeoJSONSource>(fill)?.setData(areaData(shown.areas));
    if (shown.outline !== drawn.outline) map.getSource<GeoJSONSource>(outline)?.setData({ type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: shown.outline ?? [] } });
    drawn = shown;
    for (const id of [fill, borders, outline]) map.setLayerZoomRange(id, shown.minZoom ?? 0, shown.maxZoom ?? CLOSEST);
    const isBackground = shown.isBackground === true;
    const held = isBackground ? 0.4 : shown.isQuiet === true ? 0.5 : 1;
    map.setPaintProperty(fill, 'fill-opacity', byKind(0, 0.1 * held, ['+', 0.15 * held, ['*', 0.45 * held, ['get', 'strength']]]));
    // a border is for what can be tapped
    map.setPaintProperty(borders, 'line-opacity', isBackground ? 0 : byKind((areTowns ? 0.28 : 0.45) * held, 0.45 * held, 0.8 * held));
    map.setPaintProperty(outline, 'line-opacity', 0.7 * held);
  }

  return {
    add: (under) => {
      map.addSource(fill, { type: 'geojson', data: collection([]) });
      map.addSource(outline, { type: 'geojson', data: collection([]) });
      map.addLayer({ id: fill, type: 'fill', source: fill, paint: { 'fill-color': COLOR } }, under);
      map.addLayer({ id: borders, type: 'line', source: fill, layout: { 'line-join': 'round' }, paint: { 'line-color': byKind('#fff', COLOR, COLOR), 'line-width': areTowns ? byZoom(7, 0.5, 11, 1.2) : 1 } }, under);
      map.addLayer({ id: outline, type: 'line', source: outline, layout: { 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': byZoom(5, 0.7, 9, 2) } }, under);
      if (areTowns && hasFonts(map)) {
        map.addLayer({
          id: names,
          type: 'symbol',
          source: fill,
          minzoom: 9,
          // where there is no room for all, the ones the owner was in
          layout: { 'text-field': ['get', 'name'], 'text-font': FONT, 'text-size': 12, 'symbol-sort-key': ['-', 0, ['get', 'strength']] },
          paint: { 'text-color': '#fff', 'text-opacity': byKind(0.55, 0.7, 1), 'text-halo-color': '#111', 'text-halo-width': 1.5 },
        });
      }
      paint();
    },
    draw: (content) => {
      if (content === shown) return;
      shown = content;
      paint();
    },
  };
}

import type { FilterSpecification, GeoJSONSource, Map as LiveMap } from 'maplibre-gl';
import { byZoom, collection, LINE, setShown, type Layer } from './layer.ts';
import type { OnMap, Route } from './types.ts';

type Routes = NonNullable<OnMap['routes']>;

/** The routes see-through, so a road gone often is brighter; the marked ones white on top. */
export function routesLayer(map: LiveMap): Layer<Routes> {
  let shown: Routes | undefined;
  let drawn: Route[] = [];
  const data = (routes: Route[]) =>
    collection(routes.map(({ id, name, lines }) => ({ type: 'Feature' as const, properties: { id, name }, geometry: { type: 'MultiLineString' as const, coordinates: lines } })));
  const onlyMarked = (): FilterSpecification => ['in', ['get', 'id'], ['literal', shown?.marked ?? []]];
  function paint() {
    if (map.getLayer('routes') === undefined) return;
    setShown(map, ['routes', 'routes-marked'], shown !== undefined);
    if (shown === undefined) return;
    if (shown.routes !== drawn) map.getSource<GeoJSONSource>('routes')?.setData(data(shown.routes));
    drawn = shown.routes;
    const isMarked = (shown.marked ?? []).length > 0;
    map.setFilter('routes-marked', onlyMarked());
    map.setPaintProperty('routes', 'line-opacity', (shown.isQuiet === true ? 0.3 : 0.5) * (isMarked ? 0.5 : 1));
    map.setPaintProperty('routes', 'line-color', shown.isQuiet === true ? '#d9b08c' : '#fb923c');
  }
  return {
    add: (under) => {
      map.addSource('routes', { type: 'geojson', data: collection([]) });
      map.addLayer({ id: 'routes', type: 'line', source: 'routes', layout: LINE, paint: { 'line-width': byZoom(5, 1.2, 13, 3.5) } }, under);
      map.addLayer({ id: 'routes-marked', type: 'line', source: 'routes', layout: LINE, filter: onlyMarked(), paint: { 'line-color': '#fff', 'line-width': byZoom(5, 2, 13, 4) } }, under);
      paint();
    },
    draw: (content) => {
      if (content === shown) return;
      shown = content;
      paint();
    },
  };
}

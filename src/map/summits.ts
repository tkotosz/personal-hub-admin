import type { ExpressionSpecification, FilterSpecification, GeoJSONSource, Map as LiveMap } from 'maplibre-gl';
import { collection, FONT, hasFonts, setShown, type Layer } from './layer.ts';
import type { OnMap, Peak } from './types.ts';

type Summits = NonNullable<OnMap['summits']>;

/** The layers a tap looks in. */
export const SUMMIT_LAYERS = ['summits-left', 'summits-reached'];
/** The light under the marked one. */
const MARK = 'summit-marked';
const NAMES = ['summit-names-left', 'summit-names-reached'];
/** Beside something else they come only from here on, or they would cover it. */
const QUIET_FROM = 7.4;

/** Peaks a square of half a degree shows from far; the lower ones there come from `CLOSE` on. */
const PER_SQUARE = 100;
const CLOSE = 8;

/**
 * The ids of the peaks that only come when close: of those not reached, all but the highest ones of each square. They would not
 * fit from far anyway, and MapLibre fails with more than 32,767 of them in a tile: Italy alone has more.
 */
export function lowerOnes(peaks: Peak[]): Set<string> {
  const squares = new Map<string, Peak[]>();
  for (const p of peaks) {
    if (p.isReached) continue;
    const square = `${Math.floor(p.longitude * 2)} ${Math.floor(p.latitude * 2)}`;
    const inSquare = squares.get(square);
    if (inSquare === undefined) squares.set(square, [p]);
    else inSquare.push(p);
  }
  const lower = new Set<string>();
  for (const inSquare of squares.values()) {
    if (inSquare.length <= PER_SQUARE) continue;
    inSquare.sort((a, b) => (b.elevationMeters ?? 0) - (a.elevationMeters ?? 0));
    for (const p of inSquare.slice(PER_SQUARE)) lower.add(p.id);
  }
  return lower;
}

/** A triangle as many pixels wide and high as `size`, drawn twice as large for sharp screens. */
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
 * The summits as triangles with their names, green when reached and gray when not. Every reached one is drawn. Of the others
 * those that fit, the highest first: the rest, and more names, come when zooming in.
 */
export function summitsLayer(map: LiveMap): Layer<Summits> {
  let shown: Summits | undefined;
  let drawn: Peak[] = [];
  const data = (peaks: Peak[]) => {
    const lower = lowerOnes(peaks);
    return collection(
      peaks.map((p) => ({
        type: 'Feature' as const,
        properties: { id: p.id, name: p.name, isReached: p.isReached, height: p.elevationMeters ?? 0, isLower: lower.has(p.id) },
        geometry: { type: 'Point' as const, coordinates: [p.longitude, p.latitude] },
      })),
    );
  };
  function paint() {
    if (map.getLayer(SUMMIT_LAYERS[0]) === undefined) return;
    setShown(map, [MARK, ...SUMMIT_LAYERS, ...NAMES], shown !== undefined);
    if (shown === undefined) return;
    if (shown.peaks !== drawn) map.getSource<GeoJSONSource>('summits')?.setData(data(shown.peaks));
    drawn = shown.peaks;
    map.setFilter(MARK, ['==', ['get', 'id'], shown.marked ?? '']);
    for (const id of [...SUMMIT_LAYERS, ...NAMES]) if (map.getLayer(id) !== undefined) map.setLayerZoomRange(id, shown.isQuiet === true ? QUIET_FROM : 0, 24);
  }
  return {
    add: () => {
      map.addImage('summit-reached', triangle(20, '#4ade80', '#fff'), { pixelRatio: 2 });
      map.addImage('summit-left', triangle(15, '#8b8f99', '#111'), { pixelRatio: 2 });
      map.addSource('summits', { type: 'geojson', data: collection([]) });
      const highestFirst: ExpressionSpecification = ['-', 0, ['get', 'height']];
      const reached: FilterSpecification = ['==', ['get', 'isReached'], true];
      const left: FilterSpecification = ['all', ['==', ['get', 'isReached'], false], ['any', ['>=', ['zoom'], CLOSE], ['==', ['get', 'isLower'], false]]];
      map.addLayer({
        id: MARK,
        type: 'circle',
        source: 'summits',
        filter: ['==', ['get', 'id'], ''],
        paint: { 'circle-radius': 17, 'circle-color': '#fff', 'circle-opacity': 0.22, 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 },
      });
      // What is on top finds its place first: the reached ones, then the others, then the names.
      if (hasFonts(map)) {
        for (const [id, filter, color] of [['summit-names-left', left, '#b6bac4'], ['summit-names-reached', reached, '#fff']] as const) {
          map.addLayer({
            id,
            type: 'symbol',
            source: 'summits',
            filter,
            layout: { 'text-field': ['get', 'name'], 'text-font': FONT, 'text-size': 12, 'text-offset': [0, 0.8], 'text-anchor': 'top', 'symbol-sort-key': highestFirst },
            paint: { 'text-color': color, 'text-halo-color': '#111', 'text-halo-width': 1.5 },
          });
        }
      }
      map.addLayer({ id: 'summits-left', type: 'symbol', source: 'summits', filter: left, layout: { 'icon-image': 'summit-left', 'icon-padding': 0, 'symbol-sort-key': highestFirst } });
      map.addLayer({ id: 'summits-reached', type: 'symbol', source: 'summits', filter: reached, layout: { 'icon-image': 'summit-reached', 'icon-allow-overlap': true, 'icon-padding': 0 } });
      paint();
    },
    draw: (content) => {
      if (content === shown) return;
      shown = content;
      paint();
    },
  };
}

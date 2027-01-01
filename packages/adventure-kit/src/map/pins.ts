import type { ExpressionSpecification, FilterSpecification, GeoJSONSource, Map as LiveMap } from 'maplibre-gl';
import { byZoom, collection, FONT, hasFonts, setShown, type Layer } from './layer.ts';
import type { OnMap, Pin } from './types.ts';

type Pins = NonNullable<OnMap['pins']>;

/** The layers a tap looks in: the points, then the lines. */
export const PIN_LAYERS = ['pin-groups', 'pins'];
export const PIN_LINES = ['pin-routes', 'pin-routes-rough'];
const COUNTS = 'pin-counts';
const SIZE = 34;

/** A pin with its sign, drawn twice as large for sharp screens: filled, or only a ring once it is done. */
function picture({ color, sign, isDone }: Pin): ImageData {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE * 2;
  const c = canvas.getContext('2d')!;
  c.scale(2, 2);
  c.beginPath();
  c.arc(SIZE / 2, SIZE / 2, SIZE / 2 - 2, 0, 2 * Math.PI);
  c.fillStyle = isDone ? '#17181c' : color;
  c.fill();
  c.lineWidth = 2;
  c.strokeStyle = isDone ? color : '#0e0f11';
  c.stroke();
  // the sign's box of 24, made smaller, in the middle
  const scale = 0.75;
  c.translate((SIZE - 24 * scale) / 2, (SIZE - 24 * scale) / 2);
  c.scale(scale, scale);
  c.lineWidth = 2.4;
  c.lineCap = c.lineJoin = 'round';
  c.strokeStyle = isDone ? color : '#0e0f11';
  c.stroke(new Path2D(sign));
  return c.getImageData(0, 0, canvas.width, canvas.height);
}

const imageOf = ({ color, sign, isDone }: Pin) => `pin ${color} ${sign}${isDone ? ' done' : ''}`;

/**
 * Pins with their sign, those close together as one circle with their number, and their routes under them, dashed when they are
 * not exact.
 */
export function pinsLayer(map: LiveMap): Layer<Pins> {
  let shown: Pins | undefined;
  let drawn: Pin[] = [];
  const points = (pins: Pin[]) =>
    collection(pins.map((p) => ({ type: 'Feature' as const, properties: { id: p.id, name: p.name, image: imageOf(p) }, geometry: { type: 'Point' as const, coordinates: [p.longitude, p.latitude] } })));
  const lines = ({ pins, marked = null }: Pins) =>
    collection(
      pins.flatMap(({ id, name, color, isDone, route }) =>
        route === null ? [] : [{ type: 'Feature' as const, properties: { id, name, color, isDone, isExact: route.isExact, isMarked: id === marked }, geometry: { type: 'MultiLineString' as const, coordinates: route.lines } }],
      ),
    );
  function paint() {
    if (map.getLayer('pins') === undefined) return;
    setShown(map, [...PIN_LINES, ...PIN_LAYERS, COUNTS], shown !== undefined);
    if (shown === undefined) return;
    for (const pin of shown.pins) if (!map.hasImage(imageOf(pin))) map.addImage(imageOf(pin), picture(pin), { pixelRatio: 2 });
    if (shown.pins !== drawn) map.getSource<GeoJSONSource>('pins')?.setData(points(shown.pins));
    map.getSource<GeoJSONSource>('pin-routes')?.setData(lines(shown));
    drawn = shown.pins;
  }
  return {
    add: (under) => {
      map.addSource('pin-routes', { type: 'geojson', data: collection([]) });
      const ifMarked = (yes: string | number, no: string | number | ExpressionSpecification): ExpressionSpecification => ['case', ['get', 'isMarked'], yes, no] as ExpressionSpecification;
      for (const [i, layer] of PIN_LINES.entries()) {
        const isRough = i === 1;
        map.addLayer(
          {
            id: layer,
            type: 'line',
            source: 'pin-routes',
            filter: ['==', ['get', 'isExact'], !isRough],
            // round ends would fill the gaps between the dashes
            layout: { 'line-join': 'round', 'line-cap': isRough ? 'butt' : 'round', 'line-sort-key': ifMarked(1, 0) },
            paint: {
              'line-color': ifMarked('#fff', ['get', 'color']),
              'line-opacity': ifMarked(1, ['case', ['get', 'isDone'], 0.4, 0.9]),
              'line-width': byZoom(5, ifMarked(3, 2), 13, ifMarked(6, 4)),
              ...(isRough && { 'line-dasharray': [2.5, 1.5] }),
            },
          },
          under,
        );
      }
      map.addSource('pins', { type: 'geojson', data: collection([]), cluster: true, clusterRadius: 44, clusterMaxZoom: 11 });
      const isGroup: FilterSpecification = ['has', 'point_count'];
      map.addLayer({
        id: 'pins',
        type: 'symbol',
        source: 'pins',
        filter: ['!', isGroup],
        layout: {
          'icon-image': ['get', 'image'],
          'icon-allow-overlap': true,
          ...(hasFonts(map) && { 'text-field': ['step', ['zoom'], '', 5, ['get', 'name']], 'text-font': FONT, 'text-size': 12, 'text-offset': [0, 1.5], 'text-anchor': 'top', 'text-max-width': 9, 'text-optional': true }),
        },
        paint: { 'text-color': '#fff', 'text-halo-color': '#111', 'text-halo-width': 1.5 },
      });
      map.addLayer({
        id: 'pin-groups',
        type: 'circle',
        source: 'pins',
        filter: isGroup,
        paint: { 'circle-color': '#eceef2', 'circle-radius': ['step', ['get', 'point_count'], 15, 10, 17, 50, 20], 'circle-stroke-color': '#0e0f11', 'circle-stroke-width': 2 },
      });
      if (hasFonts(map)) {
        map.addLayer({
          id: COUNTS,
          type: 'symbol',
          source: 'pins',
          filter: isGroup,
          layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-allow-overlap': true },
          paint: { 'text-color': '#111' },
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

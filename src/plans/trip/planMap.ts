import { boundsOf, firstName, keptFitted, lighten, mapOf } from '@tkotosz/adventure-kit/engine';
import type { Coordinate } from '@tkotosz/adventure-kit/map';
import { Marker, type ExpressionSpecification, type GeoJSONSource, type LngLatBounds } from 'maplibre-gl';
import type { PlanPointKind } from '../api.ts';
import { setApart } from './apart.ts';
import type { Leg } from './drives.ts';
import { POINT_KINDS, signElement } from './signs.tsx';

/** A day with a line. What was ridden is the line of the day; then the planned one lies under it, pale and dashed. */
export type DayLine = { number: number; /** On the map, such as its date. */ label: string; title: string; planned: Coordinate[]; ridden: Coordinate[][] };
/** What has a sign of its own. `id`: its item on the page. `isPin`: a sight, with its picture where there is one (an address). */
export type PlaceOnMap = { id: string; name: string; kind: PlanPointKind; /** Null: not on the way. */ alongMeters: number | null; at: Coordinate; isPin: boolean; picture: string | null };
export type PlanOnMap = {
  /** The map fills the window: one finger moves it, as nothing scrolls there. */
  isFull: boolean;
  color: string;
  lighter: string;
  days: DayLine[];
  /** The day that is open; null: the whole trip. */
  day: number | null;
  /** The day the mouse is on in the list. */
  pointed: number | null;
  /** Another way the day can go, while it is shown. */
  other: Coordinate[];
  places: PlaceOnMap[];
  withDrives: boolean;
  /** The travel around the day, and where it stops. The view goes there by itself only when the trip has no other line. */
  legs: Leg[];
  stops: { name: string; at: Coordinate }[];
  night: { name: string; at: Coordinate } | null;
  withPlanned: boolean;
};
export type PlanMap = {
  draw: (content: PlanOnMap) => void;
  /** The place under the mouse on the heights. */
  dot: (at: Coordinate | null) => void;
  /** Shows all that is open again. */
  fit: () => void;
  remove: () => void;
};
type Taps = {
  onDay: (number: number) => void;
  /** A tap on the sign of a place. */
  onPlace: (id: string) => void;
  /** Whether it was moved by hand since it was fitted. */
  onMoved: (isMoved: boolean) => void;
};

const NOT_OPEN = '#8b909b';
/** No trip and no kind of point has them; the page has the same as --there and --back. */
const THERE = '#c8f25a';
const BACK = '#b79bff';
const DIMMED: ExpressionSpecification = ['literal', [1.2, 1.8]];

const lineOf = (coordinates: Coordinate[], properties: Record<string, unknown>) => ({ type: 'Feature' as const, properties, geometry: { type: 'LineString' as const, coordinates } });
const collection = (features: ReturnType<typeof lineOf>[]) => ({ type: 'FeatureCollection' as const, features });
const ways = ({ days }: PlanOnMap) =>
  collection(days.flatMap(({ number, planned, ridden }, i) => (ridden.length > 0 ? ridden : [planned]).filter((line) => line.length > 1).map((line) => lineOf(line, { number, isOdd: i % 2 === 1 }))));
/** What was planned for the days that were ridden. */
const plans = ({ days, withPlanned }: PlanOnMap) => collection(withPlanned ? days.filter(({ planned, ridden }) => ridden.length > 0 && planned.length > 1).map(({ number, planned }) => lineOf(planned, { number })) : []);
const others = ({ other }: PlanOnMap) => collection(other.length > 1 ? [lineOf(other, {})] : []);

const shownLegs = ({ legs, withDrives }: PlanOnMap): Leg[] => (withDrives ? legs : []);
const travel = (content: PlanOnMap) => collection(shownLegs(content).map(({ line, isBack }) => lineOf(line, { isBack })));
const arrows = (content: PlanOnMap) => ({
  type: 'FeatureCollection' as const,
  features: shownLegs(content).map(({ middle, turn, isBack }) => ({ type: 'Feature' as const, properties: { turn, isBack }, geometry: { type: 'Point' as const, coordinates: middle } })),
});
/** An arrow to the east, with a dark edge. */
function arrow(color: string): ImageData {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 36;
  const pen = canvas.getContext('2d')!;
  pen.lineJoin = 'round';
  pen.lineWidth = 5;
  pen.strokeStyle = '#0c0d10';
  pen.fillStyle = color;
  const shape = new Path2D('M6 5 31 18 6 31 12 18z');
  pen.stroke(shape);
  pen.fill(shape);
  return pen.getImageData(0, 0, canvas.width, canvas.height);
}

const linesOf = ({ planned, ridden }: DayLine): Coordinate[] => (ridden.length > 0 ? [...ridden.flat(), ...planned] : planned);
function around({ days, day, other, legs }: PlanOnMap): Coordinate[] {
  if (days.length === 0) return legs.flatMap(({ line }) => line);
  const open = days.find(({ number }) => number === day);
  return open === undefined ? days.flatMap(linesOf) : [...linesOf(open), ...other];
}

/** As many signs have room beside each other on a phone, too. */
const ALL_FIT = 30;
/**
 * On a day with more places than that, of the same kind and near to each other on the way only the first is drawn; a ferry, a warning
 * and a sight with its own text are never left out.
 */
function nearSame(places: PlaceOnMap[]): PlaceOnMap[] {
  if (places.length <= ALL_FIT) return places;
  const shown: PlaceOnMap[] = [];
  const near = Math.max(0, ...places.map(({ alongMeters }) => alongMeters ?? 0)) / 45;
  for (const place of places) {
    if (place.isPin || place.kind === 'FERRY' || place.kind === 'WARNING' || !shown.some((other) => !other.isPin && other.kind === place.kind && Math.abs(other.alongMeters! - place.alongMeters!) < near)) shown.push(place);
  }
  return shown;
}

/** Where the middle of a name is: above its place, and near a side of what the map shows inward, else the edge would cut it. */
function nameBeside([longitude]: Coordinate, shown: LngLatBounds, { offsetWidth, offsetHeight }: HTMLElement): [x: number, y: number] {
  const share = (longitude - shown.getWest()) / (shown.getEast() - shown.getWest());
  const aside = offsetWidth / 2 - 13;
  return [share < 0.25 ? aside : share > 0.75 ? -aside : 0, -17 - offsetHeight / 2];
}

/**
 * Draws a plan: the ways of the days with their dates, or one day with what is along it, its travel and its night. A tap on a way or
 * its date opens that day.
 */
export function showPlan(container: HTMLElement, start: PlanOnMap, isWide: boolean, { onDay, onPlace, onMoved }: Taps, onFailed: () => void): PlanMap {
  let content = start;
  let marks: Marker[] = [];
  /** The signs of the open day, each with where its middle is from its place, in pixels. */
  let signs: { mark: Marker; at: Coordinate; middle: [x: number, y: number] }[] = [];
  let dot: Marker | null = null;
  const isRoomy = () => isWide || content.isFull;
  // above are the buttons, and a sight stands above its place
  const fit = () => ({ padding: isRoomy() ? { top: 94, right: 70, bottom: 70, left: 70 } : { top: 94, right: 36, bottom: 40, left: 36 }, maxZoom: 13 });
  const map = mapOf(container, around(content), onFailed, { fillsPage: isRoomy(), fit: fit() });
  if (map === null) return { draw: () => {}, dot: () => {}, fit: () => {}, remove: () => {} };
  map.touchZoomRotate.disableRotation();
  map.dragRotate.disable();

  const move = (isAnimated: boolean) => map.fitBounds(boundsOf(around(content)), { ...fit(), duration: isAnimated ? 900 : 0 });

  function put(at: Coordinate, className: string, label: string, inside: (Node | string)[], onTap?: () => void): Marker {
    const made = document.createElement(onTap === undefined ? 'span' : 'button');
    made.className = className;
    made.title = label;
    made.append(...inside);
    if (onTap !== undefined) {
      made.setAttribute('aria-label', label);
      made.addEventListener('click', (e) => {
        // not a tap on the way under it, too
        e.stopPropagation();
        onTap();
      });
    }
    const mark = new Marker({ element: made }).setLngLat(at).addTo(map!);
    marks.push(mark);
    return mark;
  }
  /** Every sign can be seen and tapped, at every zoom. */
  function keepApart() {
    const boxes = signs.map(({ mark, at, middle }) => {
      const { x, y } = map!.project(at);
      const { offsetWidth, offsetHeight } = mark.getElement();
      return { x: x + middle[0], y: y + middle[1], width: offsetWidth, height: offsetHeight };
    });
    setApart(boxes).forEach(([x, y], i) => signs[i].mark.setOffset([x + signs[i].middle[0], y + signs[i].middle[1]]));
  }
  function placeMarks() {
    for (const mark of marks) mark.remove();
    marks = [];
    signs = [];
    if (content.day === null) {
      for (const one of content.days) {
        const line = one.ridden[0] ?? one.planned;
        put(line[line.length >> 1], 'plan-date-pin', one.title, [one.label], () => onDay(one.number));
      }
      return;
    }
    // the names first: they stay where they are, and the signs go beside them
    if (content.withDrives) {
      const shown = boundsOf(around(content));
      for (const { name, at } of content.stops) {
        const mark = put(at, 'plan-stop', name, [signElement('car'), name]);
        signs.push({ mark, at, middle: nameBeside(at, shown, mark.getElement()) });
      }
    }
    for (const { id, name, kind, alongMeters, at, isPin, picture } of nearSame(content.places)) {
      const mark = put(at, isPin ? 'plan-sight-pin' : 'plan-point', alongMeters === null ? name : `${name}, km ${Math.round(alongMeters / 1000)}`, picture === null ? [signElement(kind)] : [], () => onPlace(id));
      const sign = mark.getElement();
      sign.style.setProperty('--kind', POINT_KINDS[kind].color);
      if (picture !== null) sign.style.backgroundImage = `url(${picture})`;
      signs.push({ mark, at, middle: [0, isPin ? -24 : 0] });
    }
    if (content.night !== null) signs.push({ mark: put(content.night.at, 'plan-night-pin', content.night.name, [signElement('bed')]), at: content.night.at, middle: [0, 0] });
    keepApart();
  }
  function paint() {
    if (map!.getLayer('ways') === undefined) return;
    const { day, pointed, color, lighter } = content;
    const isOpen: ExpressionSpecification = ['==', ['get', 'number'], day ?? -1];
    const byDay = (open: number | string, other: number | string): ExpressionSpecification => ['case', isOpen, open, other];
    map!.setPaintProperty('ways', 'line-color', day === null ? ['case', ['get', 'isOdd'], lighter, color] : byDay(color, NOT_OPEN));
    map!.setPaintProperty('ways', 'line-opacity', day !== null ? byDay(1, 0.45) : pointed !== null ? ['case', ['==', ['get', 'number'], pointed], 1, 0.35] : 1);
    map!.setPaintProperty('ways', 'line-width', day === null ? 4 : byDay(4.5, 2.5));
    map!.setPaintProperty('ways-edge', 'line-opacity', day === null ? 0.7 : byDay(0.7, 0));
    map!.setPaintProperty('plans', 'line-opacity', day === null ? 0.75 : byDay(0.9, 0));
    for (const [id, data] of [['ways', ways(content)], ['plans', plans(content)], ['other', others(content)], ['travel', travel(content)], ['arrows', arrows(content)]] as const) map!.getSource<GeoJSONSource>(id)?.setData(data);
  }

  placeMarks();
  map.on('load', () => {
    container.querySelector('.maplibregl-compact-show')?.classList.remove('maplibregl-compact-show');
    lighten(map);
    const names = firstName(map);
    const layout = { 'line-join': 'round' as const, 'line-cap': 'round' as const };
    for (const id of ['ways', 'plans', 'other', 'travel', 'arrows']) map.addSource(id, { type: 'geojson', data: collection([]) });
    map.addLayer({ id: 'travel-edge', type: 'line', source: 'travel', layout, paint: { 'line-color': '#0c0d10', 'line-width': 5.5, 'line-opacity': 0.6 } }, names);
    map.addLayer({ id: 'travel', type: 'line', source: 'travel', paint: { 'line-color': ['case', ['get', 'isBack'], BACK, THERE], 'line-width': 2.5, 'line-dasharray': [3, 2] } }, names);
    map.addLayer({ id: 'plans', type: 'line', source: 'plans', paint: { 'line-color': '#dfe3ea', 'line-width': 2.5, 'line-dasharray': DIMMED } }, names);
    map.addLayer({ id: 'ways-edge', type: 'line', source: 'ways', layout, paint: { 'line-color': '#0c0d10', 'line-width': 8 } }, names);
    map.addLayer({ id: 'ways', type: 'line', source: 'ways', layout }, names);
    map.addLayer({ id: 'other', type: 'line', source: 'other', layout, paint: { 'line-color': '#fff', 'line-width': 3, 'line-dasharray': [0.2, 2] } }, names);
    map.addImage('there', arrow(THERE), { pixelRatio: 2 });
    map.addImage('back', arrow(BACK), { pixelRatio: 2 });
    map.addLayer({
      id: 'arrows', type: 'symbol', source: 'arrows',
      layout: { 'icon-image': ['case', ['get', 'isBack'], 'back', 'there'], 'icon-rotate': ['get', 'turn'], 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true },
    });
    paint();
  });
  /** A finger is wider than a line. */
  const dayNear = ({ x, y }: { x: number; y: number }, reach: number): number | null => {
    if (map.getLayer('ways') === undefined) return null;
    const near = map.queryRenderedFeatures([[x - reach, y - reach], [x + reach, y + reach]], { layers: ['ways'] }).map((way) => Number(way.properties.number));
    return near.includes(content.day ?? -1) ? null : (near[0] ?? null);
  };
  map.on('click', ({ point }) => {
    const number = dayNear(point, 10);
    if (number !== null) onDay(number);
  });
  map.on('mousemove', ({ point }) => {
    map.getCanvas().style.cursor = dayNear(point, 6) === null ? '' : 'pointer';
  });
  map.on('zoom', keepApart);
  const view = keptFitted(map, move, onMoved);

  return {
    draw: (next) => {
      const before = content;
      content = next;
      if (before.isFull !== next.isFull) map.cooperativeGestures[isRoomy() ? 'disable' : 'enable']();
      paint();
      placeMarks();
      if (before.day !== next.day || before.other !== next.other) view.show();
    },
    dot: (at) => {
      if (at === null) {
        dot?.remove();
        dot = null;
        return;
      }
      if (dot === null) {
        const element = document.createElement('span');
        element.className = 'plan-here';
        dot = new Marker({ element }).setLngLat(at).addTo(map);
      } else dot.setLngLat(at);
    },
    fit: view.show,
    remove: () => {
      view.stop();
      map.remove();
    },
  };
}

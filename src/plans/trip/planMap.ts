import { boundsOf, firstName, keptFitted, lighten, mapOf } from '@tkotosz/adventure-kit/engine';
import type { Coordinate } from '@tkotosz/adventure-kit/map';
import { Marker, type ExpressionSpecification, type GeoJSONSource } from 'maplibre-gl';
import type { PlanPoint } from '../api.ts';
import { POINT_KINDS, signElement } from './signs.tsx';

/** A day with a line. What was ridden is the line of the day; then the planned one lies under it, pale and dashed. */
export type DayLine = { number: number; /** On the map, such as its date. */ label: string; title: string; planned: Coordinate[]; ridden: Coordinate[][] };
export type SightOnMap = { name: string; at: Coordinate; /** An address of a picture. */ picture: string | null; place: number };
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
  points: PlanPoint[];
  sights: SightOnMap[];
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
type Taps = { onDay: (number: number) => void; onSight: (place: number) => void; /** Whether it was moved by hand since it was fitted. */ onMoved: (isMoved: boolean) => void };

const NOT_OPEN = '#8b909b';
const DIMMED: ExpressionSpecification = ['literal', [1.2, 1.8]];

const lineOf = (coordinates: Coordinate[], properties: Record<string, unknown>) => ({ type: 'Feature' as const, properties, geometry: { type: 'LineString' as const, coordinates } });
const collection = (features: ReturnType<typeof lineOf>[]) => ({ type: 'FeatureCollection' as const, features });
const ways = ({ days }: PlanOnMap) =>
  collection(days.flatMap(({ number, planned, ridden }, i) => (ridden.length > 0 ? ridden : [planned]).filter((line) => line.length > 1).map((line) => lineOf(line, { number, isOdd: i % 2 === 1 }))));
/** What was planned for the days that were ridden. */
const plans = ({ days, withPlanned }: PlanOnMap) => collection(withPlanned ? days.filter(({ planned, ridden }) => ridden.length > 0 && planned.length > 1).map(({ number, planned }) => lineOf(planned, { number })) : []);
const others = ({ other }: PlanOnMap) => collection(other.length > 1 ? [lineOf(other, {})] : []);

const linesOf = ({ planned, ridden }: DayLine): Coordinate[] => (ridden.length > 0 ? [...ridden.flat(), ...planned] : planned);
function around({ days, day, other }: PlanOnMap): Coordinate[] {
  const open = days.find(({ number }) => number === day);
  return open === undefined ? days.flatMap(linesOf) : [...linesOf(open), ...other];
}

/** Of the same kind and this near to each other on a day's way only the first is drawn; a ferry is never left out. */
const nearSame = (points: PlanPoint[], way: number): PlanPoint[] => {
  const shown: PlanPoint[] = [];
  for (const point of points) {
    if (point.kind === 'FERRY' || point.kind === 'WARNING' || !shown.some((other) => other.kind === point.kind && Math.abs(other.alongMeters - point.alongMeters) < way / 45)) shown.push(point);
  }
  return shown;
};

/**
 * Draws a plan: the ways of the days with their dates, or one day with what is along it, its sights and its night. A tap on a way or
 * its date opens that day.
 */
export function showPlan(container: HTMLElement, start: PlanOnMap, isWide: boolean, { onDay, onSight, onMoved }: Taps, onFailed: () => void): PlanMap {
  let content = start;
  let marks: Marker[] = [];
  let dot: Marker | null = null;
  const isRoomy = () => isWide || content.isFull;
  // above are the buttons, and a sight stands above its place
  const fit = () => ({ padding: isRoomy() ? { top: 94, right: 70, bottom: 70, left: 70 } : { top: 94, right: 36, bottom: 40, left: 36 }, maxZoom: 13 });
  const map = mapOf(container, around(content), onFailed, { fillsPage: isRoomy(), fit: fit() });
  if (map === null) return { draw: () => {}, dot: () => {}, fit: () => {}, remove: () => {} };
  map.touchZoomRotate.disableRotation();
  map.dragRotate.disable();

  const move = (isAnimated: boolean) => map.fitBounds(boundsOf(around(content)), { ...fit(), duration: isAnimated ? 900 : 0 });

  function put(at: Coordinate, className: string, label: string, inside: (Node | string)[], onTap?: () => void): HTMLElement {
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
    marks.push(new Marker({ element: made, ...(className === 'plan-sight-pin' && { offset: [0, -24] as [number, number] }) }).setLngLat(at).addTo(map!));
    return made;
  }
  function placeMarks() {
    for (const mark of marks) mark.remove();
    marks = [];
    if (content.day === null) {
      for (const one of content.days) {
        const line = one.ridden[0] ?? one.planned;
        put(line[line.length >> 1], 'plan-date-pin', one.title, [one.label], () => onDay(one.number));
      }
      return;
    }
    const way = content.points.at(-1)?.alongMeters ?? 0;
    for (const { kind, name, alongMeters, latitude, longitude } of nearSame(content.points, way)) {
      put([longitude, latitude], 'plan-point', `${name}, km ${Math.round(alongMeters / 1000)}`, [signElement(kind)]).style.setProperty('--kind', POINT_KINDS[kind].color);
    }
    for (const { name, at, picture, place } of content.sights) {
      const pin = put(at, 'plan-sight-pin', name, picture === null ? [signElement('SIGHT')] : [], () => onSight(place));
      if (picture !== null) pin.style.backgroundImage = `url(${picture})`;
    }
    if (content.night !== null) put(content.night.at, 'plan-night-pin', content.night.name, [signElement('bed')]);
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
    for (const [id, data] of [['ways', ways(content)], ['plans', plans(content)], ['other', others(content)]] as const) map!.getSource<GeoJSONSource>(id)?.setData(data);
  }

  placeMarks();
  map.on('load', () => {
    container.querySelector('.maplibregl-compact-show')?.classList.remove('maplibregl-compact-show');
    lighten(map);
    const names = firstName(map);
    const layout = { 'line-join': 'round' as const, 'line-cap': 'round' as const };
    for (const id of ['ways', 'plans', 'other']) map.addSource(id, { type: 'geojson', data: collection([]) });
    map.addLayer({ id: 'plans', type: 'line', source: 'plans', paint: { 'line-color': '#dfe3ea', 'line-width': 2.5, 'line-dasharray': DIMMED } }, names);
    map.addLayer({ id: 'ways-edge', type: 'line', source: 'ways', layout, paint: { 'line-color': '#0c0d10', 'line-width': 8 } }, names);
    map.addLayer({ id: 'ways', type: 'line', source: 'ways', layout }, names);
    map.addLayer({ id: 'other', type: 'line', source: 'other', layout, paint: { 'line-color': '#fff', 'line-width': 3, 'line-dasharray': [0.2, 2] } }, names);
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

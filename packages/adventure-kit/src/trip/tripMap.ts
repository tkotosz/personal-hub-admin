import { Marker, type ExpressionSpecification, type GeoJSONSource, type PaddingOptions } from 'maplibre-gl';
import { boundsOf, keptFitted, lighten, mapOf } from '../map/base.ts';
import { button, element, movingDot, photoPins } from '../map/elements.ts';
import type { Coordinate } from '../map/types.ts';
import { dayColor } from './dayColors.ts';
import { placesOf, type DayOnMap } from './onMap.ts';

/** A trip's map while it is shown. */
export type TripOnMap = {
  /** Other photos, or another day: the view stays. */
  draw: (days: DayOnMap[]) => void;
  /** Moves to a day and dims the others; null: the whole trip. */
  show: (day: number | null) => void;
  /** The day the mouse is on, here or elsewhere on the page: its route stands out. */
  point: (day: number | null) => void;
  /** Other lines that were planned. */
  planned: (lines: Coordinate[][]) => void;
  photosShown: (shown: boolean) => void;
  /** The place under the mouse or the finger on the heights. */
  dot: (at: Coordinate | null) => void;
  /** Whether it fills the window: then one finger moves the map of a trip of one day, too. */
  fills: (isFull: boolean) => void;
  remove: () => void;
};

type TripTaps = { onDay: (day: number | null) => void; onPoint: (day: number | null) => void; onPhotos: (ids: string[]) => void; /** Whether it was moved by hand since it was fitted. */ onMoved: (isMoved: boolean) => void };

type Start = {
  days: DayOnMap[];
  day: number | null;
  /** What was planned: to be seen under the routes, and nothing to tap. */
  planned: Coordinate[][];
  withPhotos: boolean;
  /** A white dot where it starts in place of a number, nothing to tap on the way, and one finger scrolls the page it is in. */
  isOneDay: boolean;
  /** What lies over the map right now, so the routes stay clear of it. */
  padding: () => Required<PaddingOptions>;
};

/** Numbers closer than this move apart. */
const APART = 25;
const ASIDE: [number, number][] = [[0, 0], [APART, 0], [-APART, 0], [0, APART], [0, -APART], [APART, APART], [-APART, APART], [2 * APART, 0], [-2 * APART, 0]];

const routeData = (days: DayOnMap[]) => ({
  type: 'FeatureCollection' as const,
  features: days.filter((d) => d.lines.length > 0).map((d) => ({ type: 'Feature' as const, properties: { day: d.number, color: dayColor(d.number) }, geometry: { type: 'MultiLineString' as const, coordinates: d.lines } })),
});

const plannedData = (lines: Coordinate[][]) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'MultiLineString' as const, coordinates: lines.filter((line) => line.length > 1) } });

/**
 * Draws a trip: every day's route, the days' numbers where they start, the summits reached for the first time, and the photos
 * where they were taken. `onDay`: a tap on a route or a number, null on none of them; `onPoint`: the same for the mouse on its
 * way; `onPhotos`: a tap on a photo or a group of them, with their ids.
 */
export function showTrip(container: HTMLElement, start: Start, { onDay, onPoint, onPhotos, onMoved }: TripTaps, onFailed: () => void): TripOnMap {
  const { isOneDay } = start;
  let { days, day, planned, withPhotos } = start;
  let pointed: number | null = null;
  let pins: Marker[] = [];
  let fixed: Marker[] = [];
  let peaks: { of: DayOnMap['summits'][number]; element: HTMLElement }[] = [];
  let numbers: { of: DayOnMap; marker: Marker; element: HTMLElement }[] = [];
  const fit = () => ({ padding: start.padding(), maxZoom: 14.5 });
  const shown = () => days.find((d) => d.number === day);
  const around = (): Coordinate[] => {
    const one = shown();
    const own = one === undefined ? [] : placesOf(one);
    return own.length > 0 ? own : days.flatMap(placesOf);
  };
  const map = mapOf(container, around(), onFailed, { fillsPage: !isOneDay, fit: fit() });
  if (map === null) return { draw: () => {}, show: () => {}, point: () => {}, planned: () => {}, photosShown: () => {}, dot: () => {}, fills: () => {}, remove: () => {} };
  map.touchZoomRotate.disableRotation();
  map.dragRotate.disable();

  const move = (isAnimated: boolean) => {
    const { padding, maxZoom } = fit();
    // the name of a summit is to the right of it
    const right = padding.right + (!isOneDay && (shown()?.summits.length ?? 0) > 0 ? 56 : 0);
    map.fitBounds(boundsOf(around()), { padding: { ...padding, right }, maxZoom, duration: isAnimated ? 900 : 0 });
  };

  function placeFixed() {
    for (const m of fixed) m.remove();
    fixed = [];
    numbers = (isOneDay ? [] : days).flatMap((d) => {
      if (d.at === null) return [];
      const number = button(`trip-number${d.isRest ? ' rest' : ''}`, `Day ${d.number}`, [String(d.number)], () => onDay(d.number));
      number.style.setProperty('--day', dayColor(d.number));
      number.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && onPoint(d.number));
      number.addEventListener('pointerleave', () => onPoint(null));
      return [{ of: d, element: number, marker: new Marker({ element: number }).setLngLat(d.at).addTo(map!) }];
    });
    if (isOneDay && days[0].at !== null) fixed.push(new Marker({ element: element('span', 'trip-start') }).setLngLat(days[0].at).addTo(map!));
    const end = days.findLast((d) => d.lines.length > 0)?.lines.at(-1)?.at(-1);
    if (end !== undefined) fixed.push(new Marker({ element: element('span', 'trip-finish') }).setLngLat(end).addTo(map!));
    peaks = days.flatMap((d) => d.summits).map((of) => ({ of, element: element('span', 'trip-peak', [element('i', ''), of.name]) }));
    for (const { of, element: peak } of peaks) fixed.push(new Marker({ element: peak, anchor: 'left', offset: [-7, 0] }).setLngLat(of.at).addTo(map!));
    fixed.push(...numbers.map((n) => n.marker));
  }
  /** Days that start where another one does (a rest day, the ride after it) stand beside it. */
  function placeNumbers() {
    const taken: { x: number; y: number }[] = [];
    for (const { of, marker } of numbers) {
      const at = map!.project(of.at!);
      const isFree = ([x, y]: [number, number]) => taken.every((t) => Math.hypot(t.x - at.x - x, t.y - at.y - y) >= APART - 1);
      const aside = ASIDE.find(isFree) ?? ASIDE[0];
      taken.push({ x: at.x + aside[0], y: at.y + aside[1] });
      marker.setOffset(aside);
    }
  }
  /** The way of one day is always seen as a whole, so the names of summits near each other would lie over each other: a lower one has its name where there is room. */
  function placeNames() {
    const taken: { x: number; y: number; width: number }[] = [];
    for (const { of, element: peak } of peaks.toSorted((a, b) => (b.of.height ?? 0) - (a.of.height ?? 0))) {
      peak.classList.remove('is-nameless');
      const { x, y } = map!.project(of.at);
      const { offsetWidth: width, offsetHeight: height } = peak;
      const hasRoom = taken.every((t) => x + width < t.x || t.x + t.width < x || Math.abs(t.y - y) >= height);
      peak.classList.toggle('is-nameless', !hasRoom);
      if (hasRoom) taken.push({ x, y, width });
    }
  }
  function placePhotos() {
    for (const m of pins) m.remove();
    pins = [];
    if (withPhotos) pins = photoPins(map!, days.filter((d) => day === null || d.number === day).flatMap((d) => d.photos), onPhotos);
  }
  function paint() {
    for (const { of, element: number } of numbers) {
      number.classList.toggle('on', of.number === day);
      number.classList.toggle('pointed', of.number === pointed);
      number.classList.toggle('dim', day !== null && of.number !== day && of.number !== pointed);
    }
    if (map!.getLayer('trip') === undefined) return;
    const byDay = (isPointed: number, isShown: number, isOther: number): ExpressionSpecification => ['match', ['get', 'day'], pointed ?? -1, isPointed, ...(day === pointed ? [] : [day ?? -2, isShown]), isOther];
    map!.setPaintProperty('trip', 'line-opacity', byDay(1, 1, day !== null ? 0.32 : pointed !== null ? 0.5 : 1));
    map!.setPaintProperty('trip', 'line-width', byDay(6.5, 5, day === null ? 3.5 : 3));
    // where days took the same road, the one that is read lies on top
    map!.setLayoutProperty('trip', 'line-sort-key', ['match', ['get', 'day'], day ?? -1, 1, 0]);
  }

  placeFixed();
  map.on('load', () => {
    // the page's end names the map's makers, so their line starts folded
    container.querySelector('.maplibregl-compact-show')?.classList.remove('maplibregl-compact-show');
    lighten(map);
    map.addSource('trip', { type: 'geojson', data: routeData(days) });
    map.addSource('planned', { type: 'geojson', data: plannedData(planned) });
    map.addLayer({ id: 'planned', type: 'line', source: 'planned', paint: { 'line-color': '#dfe3ea', 'line-width': 2.5, 'line-opacity': 0.75, 'line-dasharray': [1.2, 1.8] } });
    const line = { type: 'line' as const, source: 'trip', layout: { 'line-join': 'round' as const, 'line-cap': 'round' as const } };
    map.addLayer({ ...line, id: 'trip-edge', paint: { 'line-color': '#0b0c0e', 'line-width': 7, 'line-opacity': 0.7 } });
    map.addLayer({ ...line, id: 'trip', paint: { 'line-color': ['get', 'color'], 'line-width': 3.5 } });
    paint();
  });
  const arrange = () => {
    placeNumbers();
    if (isOneDay) placeNames();
    placePhotos();
  };
  arrange();
  paint();
  map.on('zoomend', arrange);
  const dayNear = ({ x, y }: { x: number; y: number }, reach: number): number | null => {
    if (map.getLayer('trip') === undefined) return null;
    const [near] = map.queryRenderedFeatures([[x - reach, y - reach], [x + reach, y + reach]], { layers: ['trip'] });
    return near === undefined ? null : Number(near.properties.day);
  };
  // a finger is wider than a line
  if (!isOneDay) map.on('click', ({ point }) => onDay(dayNear(point, 10)));
  // a touch counts as a mouse too, and would leave its route standing out
  if (!isOneDay && matchMedia('(hover: hover)').matches) {
    map.on('mousemove', ({ point, originalEvent }) => {
      // over a number or a photo it is on that, not on what lies under it; a number tells by itself
      const isOnMap = originalEvent.target === map.getCanvas();
      if (!isOnMap && (originalEvent.target as Element).closest('.trip-number') !== null) return;
      const near = isOnMap ? dayNear(point, 6) : null;
      map.getCanvas().style.cursor = near === null ? '' : 'pointer';
      onPoint(near);
    });
    map.on('mouseout', () => onPoint(null));
  }
  const view = keptFitted(map, move, onMoved);

  return {
    draw: (next) => {
      days = next;
      placeFixed();
      map.getSource<GeoJSONSource>('trip')?.setData(routeData(days));
      arrange();
      paint();
    },
    show: (next) => {
      day = next;
      paint();
      placePhotos();
      view.show();
    },
    point: (next) => {
      pointed = next;
      paint();
    },
    planned: (next) => {
      planned = next;
      map.getSource<GeoJSONSource>('planned')?.setData(plannedData(planned));
    },
    photosShown: (next) => {
      withPhotos = next;
      placePhotos();
    },
    dot: movingDot(map),
    fills: (isFull) => {
      if (!isOneDay) return;
      if (isFull) map.cooperativeGestures.disable();
      else map.cooperativeGestures.enable();
    },
    remove: () => {
      view.stop();
      map.remove();
    },
  };
}

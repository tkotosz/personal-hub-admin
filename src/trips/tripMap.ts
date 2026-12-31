import { boundsOf, lighten, mapOf } from '@tkotosz/adventure-kit/engine';
import type { Coordinate } from '@tkotosz/adventure-kit/map';
import { Marker, type Map as LiveMap, type ExpressionSpecification, type GeoJSONSource, type PaddingOptions } from 'maplibre-gl';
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
  photosShown: (shown: boolean) => void;
  remove: () => void;
};

type TripTaps = { onDay: (day: number | null) => void; onPoint: (day: number | null) => void; onPhotos: (ids: string[]) => void };

type Start = {
  days: DayOnMap[];
  day: number | null;
  withPhotos: boolean;
  /** What lies over the map, so the routes stay clear of it. */
  padding: PaddingOptions;
};

/** Photos closer to each other than this many pixels are one, with their number. */
const GROUPED = 46;
/** Numbers closer than this move apart. */
const APART = 25;
const ASIDE: [number, number][] = [[0, 0], [APART, 0], [-APART, 0], [0, APART], [0, -APART], [APART, APART], [-APART, APART], [2 * APART, 0], [-2 * APART, 0]];

export function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, children: (Node | string)[] = []): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag);
  made.className = className;
  made.append(...children);
  return made;
}

export function button(className: string, label: string, children: (Node | string)[], onTap: () => void): HTMLButtonElement {
  const made = element('button', className, children);
  made.type = 'button';
  made.setAttribute('aria-label', label);
  made.addEventListener('click', (e) => {
    // not a tap on the route under it, too
    e.stopPropagation();
    onTap();
  });
  return made;
}

export type PhotoOnMap = { id: string; thumbnail: string | null; at: Coordinate };

/** The photos where they were taken, those close together as one with their number; again after each change of the view. */
export function photoPins(map: LiveMap, photos: PhotoOnMap[], onPhotos: (ids: string[]) => void): Marker[] {
  const groups: { x: number; y: number; photos: PhotoOnMap[] }[] = [];
  for (const photo of photos) {
    const { x, y } = map.project(photo.at);
    const near = groups.find((g) => Math.hypot(g.x - x, g.y - y) < GROUPED);
    if (near === undefined) groups.push({ x, y, photos: [photo] });
    else near.photos.push(photo);
  }
  return groups.map((group) => {
    const picture = group.photos.find((p) => p.thumbnail !== null)?.thumbnail ?? null;
    const image = element('img', '');
    image.alt = '';
    if (picture !== null) image.src = `data:image/webp;base64,${picture}`;
    const { length } = group.photos;
    const pin = button('trip-pin', length === 1 ? 'Photo' : `${length} photos`, [...(picture === null ? [] : [image]), ...(length === 1 ? [] : [element('em', '', [String(length)])])], () => onPhotos(group.photos.map((p) => p.id)));
    return new Marker({ element: pin, anchor: 'bottom', offset: [0, -7] }).setLngLat(group.photos[0].at).addTo(map);
  });
}

const routeData = (days: DayOnMap[]) => ({
  type: 'FeatureCollection' as const,
  features: days.filter((d) => d.lines.length > 0).map((d) => ({ type: 'Feature' as const, properties: { day: d.number, color: dayColor(d.number) }, geometry: { type: 'MultiLineString' as const, coordinates: d.lines } })),
});

/**
 * Draws a trip: every day's route, the days' numbers where they start, the summits reached for the first time, and the photos
 * where they were taken. `onDay`: a tap on a route or a number, null on none of them; `onPoint`: the same for the mouse on its
 * way; `onPhotos`: a tap on a photo or a group of them, with their ids.
 */
export function showTrip(container: HTMLElement, start: Start, { onDay, onPoint, onPhotos }: TripTaps, onFailed: () => void): TripOnMap {
  let { days, day, withPhotos } = start;
  let pointed: number | null = null;
  let pins: Marker[] = [];
  let fixed: Marker[] = [];
  let numbers: { of: DayOnMap; marker: Marker; element: HTMLElement }[] = [];
  const isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fit = { padding: start.padding as Required<PaddingOptions>, maxZoom: 14.5 };
  const shown = () => days.find((d) => d.number === day);
  const around = (): Coordinate[] => {
    const one = shown();
    const own = one === undefined ? [] : placesOf(one);
    return own.length > 0 ? own : days.flatMap(placesOf);
  };
  const map = mapOf(container, around(), onFailed, { fillsPage: true, fit });
  if (map === null) return { draw: () => {}, show: () => {}, point: () => {}, photosShown: () => {}, remove: () => {} };
  map.touchZoomRotate.disableRotation();
  map.dragRotate.disable();

  const move = (isAnimated: boolean) => {
    // the name of a summit is to the right of it
    const padding = { ...fit.padding, right: fit.padding.right + ((shown()?.summits.length ?? 0) > 0 ? 56 : 0) };
    map.fitBounds(boundsOf(around()), { padding, maxZoom: fit.maxZoom, duration: isAnimated && !isStill ? 900 : 0 });
  };

  function placeFixed() {
    for (const m of fixed) m.remove();
    fixed = [];
    numbers = days.flatMap((d) => {
      if (d.at === null) return [];
      const number = button(`trip-number${d.isRest ? ' rest' : ''}`, `Day ${d.number}`, [String(d.number)], () => onDay(d.number));
      number.style.setProperty('--day', dayColor(d.number));
      number.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && onPoint(d.number));
      number.addEventListener('pointerleave', () => onPoint(null));
      return [{ of: d, element: number, marker: new Marker({ element: number }).setLngLat(d.at).addTo(map!) }];
    });
    const end = days.findLast((d) => d.lines.length > 0)?.lines.at(-1)?.at(-1);
    if (end !== undefined) fixed.push(new Marker({ element: element('span', 'trip-finish') }).setLngLat(end).addTo(map!));
    for (const s of days.flatMap((d) => d.summits)) {
      fixed.push(new Marker({ element: element('span', 'trip-peak', [element('i', ''), s.name]), anchor: 'left', offset: [-7, 0] }).setLngLat(s.at).addTo(map!));
    }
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
    const line = { type: 'line' as const, source: 'trip', layout: { 'line-join': 'round' as const, 'line-cap': 'round' as const } };
    map.addLayer({ ...line, id: 'trip-edge', paint: { 'line-color': '#0b0c0e', 'line-width': 7, 'line-opacity': 0.7 } });
    map.addLayer({ ...line, id: 'trip', paint: { 'line-color': ['get', 'color'], 'line-width': 3.5 } });
    paint();
  });
  const arrange = () => {
    placeNumbers();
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
  map.on('click', ({ point }) => onDay(dayNear(point, 10)));
  // a touch counts as a mouse too, and would leave its route standing out
  if (matchMedia('(hover: hover)').matches) {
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
  // The box gets its size, or another one, after the map was made.
  let size = `${container.clientWidth} ${container.clientHeight}`;
  const resized = new ResizeObserver(() => {
    const now = `${container.clientWidth} ${container.clientHeight}`;
    if (now === size) return;
    size = now;
    map.resize();
    move(false);
  });
  resized.observe(container);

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
      move(true);
    },
    point: (next) => {
      pointed = next;
      paint();
    },
    photosShown: (next) => {
      withPhotos = next;
      placePhotos();
    },
    remove: () => {
      resized.disconnect();
      map.remove();
    },
  };
}

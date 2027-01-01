import { Marker, type ExpressionSpecification, type GeoJSONSource, type PaddingOptions } from 'maplibre-gl';
import { boundsOf, lighten, mapOf } from '../map/base.ts';
import { button, element, photoPins } from '../map/elements.ts';
import { FONT, hasFonts } from '../map/layer.ts';
import type { Coordinate, PhotoOnMap } from '../map/types.ts';
import type { StampShown } from './types.ts';
import { aheadParts, type StageOnWay } from './way.ts';

/** What the page is about right now: a chapter (by one of its outings), a stage that has none, an activity the owner is asked about, or the whole trail. */
export type Look = { what: 'chapter'; outing: string } | { what: 'stage'; number: number } | { what: 'asked'; id: string } | null;

export type OnTrailMap = {
  color: string;
  stages: StageOnWay[];
  stamps: StampShown[];
  chapters: { outings: string[]; numbers: number[]; photos: PhotoOnMap[] }[];
  /** Where it goes on; null on a finished trail and on one that was not begun. */
  here: Coordinate | null;
  asked: Map<string, Coordinate[][]>;
};

/** A trail's map while it is shown. */
export type TrailOnMap = {
  /** Another state of the trail: the view stays. */
  draw: (content: OnTrailMap) => void;
  show: (look: Look) => void;
  /** The place under the mouse on the strip of heights. */
  dot: (at: Coordinate | null) => void;
  photosShown: (shown: boolean) => void;
  remove: () => void;
};

type Taps = { onStage: (number: number | null) => void; onPhotos: (ids: string[]) => void };
type Start = { content: OnTrailMap; look: Look; withPhotos: boolean; padding: PaddingOptions };

/** Numbers closer to each other than this many pixels: only the first is shown. */
const APART = 30;

type Line = { type: 'Feature'; properties: { stage: number; isDone: boolean }; geometry: { type: 'LineString'; coordinates: Coordinate[] } };
function trailData({ stages }: OnTrailMap) {
  const features = stages.flatMap((s): Line[] => {
    const part = (isDone: boolean) => ({ from, to }: { from: number; to: number }): Line => ({ type: 'Feature', properties: { stage: s.number, isDone }, geometry: { type: 'LineString', coordinates: s.line.slice(from, to + 1) } });
    const done = s.isDone ? [{ from: 0, to: s.line.length - 1 }] : s.doneParts.filter((p) => p.to > p.from);
    return [...aheadParts(s).map(part(false)), ...done.map(part(true))];
  });
  return { type: 'FeatureCollection' as const, features };
}
const stampData = ({ stamps }: OnTrailMap) => ({
  type: 'FeatureCollection' as const,
  features: stamps.map((s) => ({ type: 'Feature' as const, properties: { name: s.name, isGot: s.stampedOn !== null }, geometry: { type: 'Point' as const, coordinates: [s.longitude, s.latitude] } })),
});
const askedData = ({ asked }: OnTrailMap, look: Look) => ({
  type: 'Feature' as const,
  properties: {},
  geometry: { type: 'MultiLineString' as const, coordinates: look?.what === 'asked' ? (asked.get(look.id) ?? []) : [] },
});

/**
 * Draws a trail: what was done as a line, what is ahead dashed, the numbers of the stages, the stamping points from close by,
 * and the photos of the stage that is read. `onStage`: a tap on the trail or a number, null beside them.
 */
export function showTrail(container: HTMLElement, start: Start, { onStage, onPhotos }: Taps, onFailed: () => void): TrailOnMap {
  let { content, look, withPhotos } = start;
  let markers: Marker[] = [];
  const isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fit = { padding: start.padding as Required<PaddingOptions>, maxZoom: 13 };
  const chapter = (now: Look) => (now?.what === 'chapter' ? content.chapters.find((c) => c.outings.includes(now.outing)) : undefined);
  const litNumbers = (): number[] => (look?.what === 'stage' ? [look.number] : (chapter(look)?.numbers ?? []));
  const around = (): Coordinate[] => {
    const lit = litNumbers();
    const own = look?.what === 'asked' ? (content.asked.get(look.id) ?? []).flat() : content.stages.filter((s) => lit.includes(s.number)).flatMap((s) => s.line);
    return own.length > 0 ? own : content.stages.flatMap((s) => s.line);
  };
  const map = mapOf(container, around(), onFailed, { fillsPage: true, fit });
  if (map === null) return { draw: () => {}, show: () => {}, dot: () => {}, photosShown: () => {}, remove: () => {} };
  map.touchZoomRotate.disableRotation();
  map.dragRotate.disable();

  function placeMarkers() {
    for (const m of markers) m.remove();
    markers = [];
    const read = chapter(look);
    // the place where it goes on is not covered by a number
    const taken: { x: number; y: number }[] = content.here === null ? [] : [map!.project(content.here)];
    // the photos have the room of the numbers while a chapter is read
    for (const s of read === undefined ? content.stages : []) {
      const middle = s.line[s.line.length >> 1];
      const at = map!.project(middle);
      const isRead = look?.what === 'stage' && s.number === look.number;
      if (!isRead && taken.some((t) => Math.hypot(t.x - at.x, t.y - at.y) < APART)) continue;
      taken.push(at);
      const number = button(`trail-number${s.isDone ? '' : ' ahead'}${isRead ? ' on' : ''}`, `Stage ${s.number}`, [String(s.number)], () => onStage(s.number));
      markers.push(new Marker({ element: number }).setLngLat(middle).addTo(map!));
    }
    if (content.here !== null) markers.push(new Marker({ element: element('span', 'trail-here') }).setLngLat(content.here).addTo(map!));
    if (withPhotos && read !== undefined) markers.push(...photoPins(map!, read.photos, onPhotos));
  }
  function paint() {
    if (map!.getLayer('trail-done') === undefined) return;
    const lit = litNumbers();
    const opacity = (whole: number): number | ExpressionSpecification => (look === null ? whole : look.what === 'asked' ? 0.55 : ['case', ['in', ['get', 'stage'], ['literal', lit]], 1, 0.4]);
    map!.setPaintProperty('trail-done', 'line-opacity', opacity(1));
    map!.setPaintProperty('trail-ahead', 'line-opacity', opacity(0.75));
    map!.getSource<GeoJSONSource>('asked')?.setData(askedData(content, look));
  }

  placeMarkers();
  map.on('load', () => {
    // the page's end names the map's makers, so their line starts folded
    container.querySelector('.maplibregl-compact-show')?.classList.remove('maplibregl-compact-show');
    lighten(map);
    const byZoom = (far: number, near: number): ExpressionSpecification => ['interpolate', ['linear'], ['zoom'], 6, far, 12, near];
    const round = { 'line-join': 'round' as const, 'line-cap': 'round' as const };
    map.addSource('trail', { type: 'geojson', data: trailData(content) });
    map.addSource('asked', { type: 'geojson', data: askedData(content, look) });
    map.addSource('stamps', { type: 'geojson', data: stampData(content) });
    map.addLayer({ id: 'trail-edge', type: 'line', source: 'trail', layout: round, paint: { 'line-color': '#0c0d10', 'line-width': byZoom(6, 10), 'line-opacity': 0.7 } });
    map.addLayer({ id: 'trail-ahead', type: 'line', source: 'trail', filter: ['!', ['get', 'isDone']], paint: { 'line-color': content.color, 'line-width': byZoom(2, 4), 'line-dasharray': [2, 1.6] } });
    map.addLayer({ id: 'trail-done', type: 'line', source: 'trail', filter: ['get', 'isDone'], layout: round, paint: { 'line-color': content.color, 'line-width': byZoom(3, 6) } });
    map.addLayer({ id: 'asked-edge', type: 'line', source: 'asked', layout: round, paint: { 'line-color': '#0c0d10', 'line-width': 6 } });
    map.addLayer({ id: 'asked', type: 'line', source: 'asked', layout: round, paint: { 'line-color': '#fff', 'line-width': 3 } });
    const got = (yes: string, no: string): ExpressionSpecification => ['case', ['get', 'isGot'], yes, no];
    map.addLayer({ id: 'stamps', type: 'circle', source: 'stamps', minzoom: 8.6, paint: { 'circle-radius': 4.5, 'circle-color': got('#fff', '#1b1e23'), 'circle-stroke-color': got(content.color, '#8a8f9b'), 'circle-stroke-width': 2 } });
    if (hasFonts(map)) {
      map.addLayer({
        id: 'stamp-names',
        type: 'symbol',
        source: 'stamps',
        minzoom: 9.6,
        layout: { 'text-field': ['get', 'name'], 'text-font': FONT, 'text-size': 12, 'text-offset': [0.8, 0], 'text-anchor': 'left', 'text-optional': true },
        paint: { 'text-color': '#eceef2', 'text-halo-color': '#111', 'text-halo-width': 1.4 },
      });
    }
    paint();
  });
  map.on('moveend', placeMarkers);
  const stageNear = ({ x, y }: { x: number; y: number }, reach: number): number | null => {
    if (map.getLayer('trail-done') === undefined) return null;
    const [near] = map.queryRenderedFeatures([[x - reach, y - reach], [x + reach, y + reach]], { layers: ['trail-done', 'trail-ahead'] });
    return near === undefined ? null : Number(near.properties.stage);
  };
  map.on('click', ({ point }) => onStage(stageNear(point, 10)));
  map.on('mousemove', ({ point }) => {
    map.getCanvas().style.cursor = stageNear(point, 6) === null ? '' : 'pointer';
  });
  const move = (isAnimated: boolean) => map.fitBounds(boundsOf(around()), { ...fit, duration: isAnimated && !isStill ? 1000 : 0 });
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
  let dot: Marker | null = null;

  return {
    draw: (next) => {
      content = next;
      map.getSource<GeoJSONSource>('trail')?.setData(trailData(content));
      map.getSource<GeoJSONSource>('stamps')?.setData(stampData(content));
      paint();
      placeMarkers();
    },
    show: (next) => {
      look = next;
      paint();
      placeMarkers();
      move(true);
    },
    dot: (at) => {
      if (at === null) {
        dot?.remove();
        dot = null;
        return;
      }
      dot ??= new Marker({ element: element('span', 'trail-dot') }).setLngLat(at).addTo(map);
      dot.setLngLat(at);
    },
    photosShown: (next) => {
      withPhotos = next;
      placeMarkers();
    },
    remove: () => {
      resized.disconnect();
      map.remove();
    },
  };
}

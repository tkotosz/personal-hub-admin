import { boundsOf, FIT, mapOf } from '@tkotosz/adventure-kit/engine';
import type { Coordinate } from '@tkotosz/adventure-kit/map';
import { Marker, type GeoJSONSource } from 'maplibre-gl';

/**
 * The maps of an activity and of a place to choose, fitted to what is on them. This module is loaded only when a map is shown
 * (MapBox), so the rest of the app does not carry MapLibre.
 */

/** A summit on a map. */
export type Place = { id: string; name: string; latitude: number; longitude: number };

export const colorOf = (container: HTMLElement, name = '--activities') => getComputedStyle(container).getPropertyValue(name).trim() || '#f97316';

/** Draws the track, and the summits it reached, on a map in the container. Gives what removes the map. */
export function showTrack(container: HTMLElement, track: Coordinate[], summits: Place[], onFailed: () => void): () => void {
  const color = colorOf(container);
  const map = mapOf(container, track, onFailed);
  if (map === null) return () => {};

  map.on('load', () => {
    map.addSource('track', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: track } } });
    map.addLayer({
      id: 'track',
      type: 'line',
      source: 'track',
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': color, 'line-width': 4 },
    });
  });
  for (const s of summits) new Marker({ element: marker('summit', s.name), anchor: 'bottom' }).setLngLat([s.longitude, s.latitude]).addTo(map);
  new Marker({ element: marker('finish') }).setLngLat(track[track.length - 1]).addTo(map);
  new Marker({ element: marker('start') }).setLngLat(track[0]).addTo(map);

  return () => map.remove();
}

/** In a low map the credit takes two lines: the places stay above it. */
const LOW_FIT = { ...FIT, padding: { ...FIT.padding, bottom: 76 } };

/** A place to choose on a map, and how near counts. */
export type Circle = { latitude: number; longitude: number; meters: number };
/** A place to suggest: `label` says how many activities start there. */
export type Suggestion = { latitude: number; longitude: number; label: string };

/** A map to choose a place on, with the chosen one in its circle. */
export type PlaceMap = { show: (chosen: Circle | null) => void; remove: () => void };

/** Shows the suggested places, numbered. A tap on one of them, or anywhere on the map, chooses that place. */
export function showPlaces(container: HTMLElement, suggestions: Suggestion[], first: Circle | null, onPick: (latitude: number, longitude: number) => void, onFailed: () => void): PlaceMap {
  const color = colorOf(container);
  const suggested = suggestions.map((s): Coordinate => [s.longitude, s.latitude]);
  let chosen = first;
  const map = mapOf(container, chosen !== null ? circle(chosen) : suggested, onFailed, { fit: LOW_FIT });
  if (map === null) return { show: () => {}, remove: () => {} };

  const data = () => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'Polygon' as const, coordinates: chosen === null ? [] : [circle(chosen)] } });
  const pin = new Marker({ element: marker('start', 'The chosen place') });
  const pinned = () => {
    if (chosen === null) pin.remove();
    else pin.setLngLat([chosen.longitude, chosen.latitude]).addTo(map);
  };
  pinned();
  map.on('load', () => {
    map.addSource('near', { type: 'geojson', data: data() });
    map.addLayer({ id: 'near', type: 'fill', source: 'near', paint: { 'fill-color': color, 'fill-opacity': 0.2 } });
    map.addLayer({ id: 'near-edge', type: 'line', source: 'near', paint: { 'line-color': color, 'line-width': 1.5 } });
  });
  suggestions.forEach((s, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'place-marker';
    button.textContent = String(i + 1);
    button.title = s.label;
    // the busiest on top where they overlap
    button.style.zIndex = String(suggestions.length - i);
    button.setAttribute('aria-label', s.label);
    button.addEventListener('click', (e) => {
      // not a tap on the map below it, too
      e.stopPropagation();
      onPick(s.latitude, s.longitude);
    });
    new Marker({ element: button }).setLngLat([s.longitude, s.latitude]).addTo(map);
  });
  map.on('click', ({ lngLat }) => onPick(lngLat.lat, lngLat.lng));

  return {
    show: (next) => {
      const isElsewhere = next !== null && (chosen === null || next.latitude !== chosen.latitude || next.longitude !== chosen.longitude || next.meters !== chosen.meters);
      chosen = next;
      pinned();
      map.getSource<GeoJSONSource>('near')?.setData(data());
      if (isElsewhere) map.fitBounds(boundsOf(circle(next)), { ...LOW_FIT, duration: 400 });
    },
    remove: () => map.remove(),
  };
}

/** A closed ring around the place. */
function circle({ latitude, longitude, meters }: Circle): Coordinate[] {
  const up = meters / 111_195;
  const across = up / Math.cos((latitude * Math.PI) / 180);
  return Array.from({ length: 65 }, (_, i): Coordinate => {
    const angle = (i / 64) * 2 * Math.PI;
    return [longitude + across * Math.cos(angle), latitude + up * Math.sin(angle)];
  });
}

const TITLES = { start: 'Start', finish: 'Finish', summit: 'Summit' };

function marker(kind: keyof typeof TITLES, title: string = TITLES[kind]): HTMLElement {
  const element = document.createElement('span');
  element.className = `track-marker ${kind}`;
  element.title = title;
  return element;
}

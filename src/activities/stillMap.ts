import { LngLatBounds, Map as LiveMap, type FilterSpecification, type GeoJSONSource } from 'maplibre-gl';
import { decoded } from './polyline.ts';
import { STYLE, type Coordinate } from './trackMap.ts';

/**
 * Still pictures of routes on a map, for the cards: a page can only have a few live maps, so one that nobody sees draws
 * them, one after the other. Loaded only when there is a card to draw.
 */
export type Wanted = { id: string; route: string[]; color: string; width: number; height: number; padding: { top: number; left: number; right: number; bottom: number } };

/** How many pictures are kept while the app is open: each is at most some 50 KB. */
const KEPT = 100;
const pictures = new Map<string, string>();
const keyOf = ({ id, width, height, padding }: Wanted) => [id, width, height, padding.bottom, devicePixelRatio].join();

export class StillMap {
  #live: Promise<{ map: LiveMap; box: HTMLElement }> | null = null;
  #last: Promise<unknown> = Promise.resolve();
  #closed = false;

  /** The picture's address, or null when it can't be drawn (no WebGL, the map's server not answering) or is not needed any more. */
  picture(wanted: Wanted, isNeeded: () => boolean): Promise<string | null> {
    const mine = this.#last.then(async () => {
      const key = keyOf(wanted);
      const kept = pictures.get(key);
      if (kept !== undefined) return kept;
      if (this.#closed || !isNeeded()) return null;
      const address = await this.#draw(wanted);
      pictures.set(key, address);
      for (const [oldest, old] of pictures) {
        if (pictures.size <= KEPT) break;
        pictures.delete(oldest);
        URL.revokeObjectURL(old);
      }
      return address;
    });
    const settled = mine.catch(() => null);
    this.#last = settled;
    return settled;
  }

  close(): void {
    this.#closed = true;
    void this.#live?.then(({ map, box }) => {
      map.remove();
      box.remove();
    }).catch(() => undefined);
  }

  async #draw({ route, color, width, height, padding }: Wanted): Promise<string> {
    this.#live ??= start(color);
    const { map, box } = await this.#live;
    Object.assign(box.style, { width: `${width}px`, height: `${height}px` });
    map.resize();
    const lines = route.map(decoded).filter((line) => line.length > 0);
    const places = lines.flat();
    const point = (coordinates: Coordinate, of: string) => ({ type: 'Feature' as const, properties: { of }, geometry: { type: 'Point' as const, coordinates } });
    map.getSource<GeoJSONSource>('route')!.setData({
      type: 'FeatureCollection',
      features: [
        ...lines.map((coordinates) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates } })),
        point(places[places.length - 1], 'finish'),
        point(places[0], 'start'),
      ],
    });
    map.fitBounds(places.reduce((b, place) => b.extend(place), new LngLatBounds(places[0], places[0])), { padding, maxZoom: 15, animate: false });
    await new Promise((resolve) => map.once('idle', resolve));
    if (this.#closed) throw new Error('The page is gone.');
    const picture = await new Promise<Blob | null>((resolve) => map.getCanvas().toBlob(resolve, 'image/webp', 0.9));
    if (picture === null) throw new Error('The map gave no picture.');
    return URL.createObjectURL(picture);
  }
}

async function start(color: string): Promise<{ map: LiveMap; box: HTMLElement }> {
  const box = document.createElement('div');
  box.className = 'still-map';
  box.setAttribute('aria-hidden', 'true');
  document.body.append(box);
  try {
    const map = new LiveMap({
      container: box,
      style: STYLE,
      interactive: false,
      attributionControl: false, // the page names them under the cards
      fadeDuration: 0,
      canvasContextAttributes: { preserveDrawingBuffer: true },
    });
    await new Promise<void>((resolve, reject) => {
      map.once('load', () => resolve());
      map.on('error', (e) => {
        if (map.isStyleLoaded()) return; // a tile: the picture lacks it
        map.remove();
        reject(e.error);
      });
    });
    lighten(map);
    map.addSource('route', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    const line = { type: 'line' as const, source: 'route', filter: ['==', ['geometry-type'], 'LineString'] as FilterSpecification, layout: { 'line-join': 'round' as const, 'line-cap': 'round' as const } };
    map.addLayer({ ...line, id: 'route-edge', paint: { 'line-color': '#0b0c0e', 'line-width': 7 } });
    map.addLayer({ ...line, id: 'route', paint: { 'line-color': color, 'line-width': 4 } });
    map.addLayer({
      id: 'route-ends',
      type: 'circle',
      source: 'route',
      filter: ['==', ['geometry-type'], 'Point'],
      paint: { 'circle-radius': 5, 'circle-color': ['match', ['get', 'of'], 'start', '#fff', color], 'circle-stroke-color': '#0b0c0e', 'circle-stroke-width': 2 },
    });
    return { map, box };
  } catch (e) {
    box.remove();
    throw e;
  }
}

/** The app's dark map, a little lighter: at a card's size its roads and water can hardly be told apart. */
function lighten(map: LiveMap): void {
  for (const { id, type } of map.getStyle().layers) {
    if (type === 'background') map.setPaintProperty(id, 'background-color', '#1b1e23');
    if (type === 'symbol') map.setPaintProperty(id, 'text-color', '#949aa6');
    if (type === 'line' && /highway|road/.test(id)) map.setPaintProperty(id, 'line-color', '#3a3f48');
    if (type === 'fill' && /water/.test(id)) map.setPaintProperty(id, 'fill-color', '#1d3547');
    if (type === 'fill' && /wood|park|forest/.test(id)) {
      map.setPaintProperty(id, 'fill-color', '#1f2b25');
      map.setPaintProperty(id, 'fill-opacity', 1);
    }
  }
}

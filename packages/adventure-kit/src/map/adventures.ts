import { Marker, type ExpressionSpecification, type GeoJSONSource, type Map as LiveMap } from 'maplibre-gl';
import { element } from './elements.ts';
import { isInSight } from './globe.ts';
import { closePoints, placesFor, type Rect } from './labels.ts';
import { byZoom, collection, LINE, setShown, type Layer } from './layer.ts';
import type { AdventureOnMap, OnMap } from './types.ts';

type Adventures = NonNullable<OnMap['adventures']>;

/** The layers a tap looks in. */
export const ADVENTURE_LINES = ['adventures-done', 'adventures-ahead'];
const GLOW = 'adventures-glow';
/** Points of the lines names are kept clear of: more would only take longer. */
const MOST = 400;

export type AdventuresLayer = Layer<Adventures> & {
  /** The one under the mouse, or null: it is lit as long as it is there. */
  point: (id: string | null) => void;
  open: (id: string) => void;
  /** Finds a place for the names again: after each change of the view. */
  place: () => void;
};

/**
 * The adventures as bright lines with a glow, what is ahead of them dashed, each with its name beside it: a link where it has an
 * address, else a button. One can be lit, and the others step back: the one that is asked for, or the one under the mouse or with
 * the focus. `roomOf`: what of the map is free for the names.
 */
export function adventuresLayer(map: LiveMap, roomOf: () => Rect): AdventuresLayer {
  let shown: Adventures | undefined;
  let drawn: AdventureOnMap[] = [];
  let pointed: string | null = null;
  let labels: { of: AdventureOnMap; marker: Marker; at: HTMLElement }[] = [];
  const isAdded = () => map.getLayer(GLOW) !== undefined;

  const data = (adventures: AdventureOnMap[]) =>
    collection(
      adventures.flatMap(({ id, color, done, ahead }) =>
        [{ lines: done, isDone: true }, { lines: ahead, isDone: false }].flatMap(({ lines, isDone }) =>
          lines.length === 0 ? [] : [{ type: 'Feature' as const, properties: { id, color, isDone }, geometry: { type: 'MultiLineString' as const, coordinates: lines } }],
        ),
      ),
    );
  function light() {
    if (!isAdded()) return;
    const lit = pointed ?? shown?.lit ?? null;
    const opacity = (whole: number, on: number, off: number): number | ExpressionSpecification => (lit === null ? whole : ['case', ['==', ['get', 'id'], lit], on, off]);
    map.setPaintProperty(GLOW, 'line-opacity', opacity(0.32, 0.55, 0.05));
    map.setPaintProperty('adventures-ahead', 'line-opacity', opacity(0.75, 1, 0.2));
    map.setPaintProperty('adventures-done', 'line-opacity', opacity(1, 1, 0.25));
    for (const { of, at } of labels) at.classList.toggle('on', of.id === lit);
  }
  const point = (id: string | null) => {
    if (id === pointed) return;
    pointed = id;
    light();
    shown?.onPoint?.(id);
  };
  const open = (id: string) => shown?.onOpen(id);

  function labelOf({ id, name, note, color, href }: AdventureOnMap): HTMLElement {
    const words = [element('span', '', [name]), ...(note === null ? [] : [element('small', '', [note])])];
    const made: HTMLElement = element(href === undefined ? 'button' : 'a', 'adventure-label', words);
    if (href === undefined) made.setAttribute('type', 'button');
    else made.setAttribute('href', href);
    made.style.setProperty('--adventure', color);
    made.addEventListener('click', (e) => {
      // not a tap on the map under it, too
      e.stopPropagation();
      // to another tab, as with every link
      if (href !== undefined && (e.metaKey || e.ctrlKey || e.shiftKey)) return;
      e.preventDefault();
      open(id);
    });
    for (const event of ['mouseenter', 'focus']) made.addEventListener(event, () => point(id));
    for (const event of ['mouseleave', 'blur']) made.addEventListener(event, () => point(null));
    return made;
  }
  function label() {
    const wanted = shown?.hasLabels === false ? [] : (shown?.adventures ?? []);
    // those that stay keep their element, and with it the focus
    const kept = labels.filter((l) => wanted.includes(l.of));
    for (const l of labels) if (!kept.includes(l)) l.marker.remove();
    labels = wanted.map((of) => {
      const known = kept.find((l) => l.of === of);
      if (known !== undefined) return known;
      const at = labelOf(of);
      at.hidden = true;
      return { of, at, marker: new Marker({ element: at, anchor: 'center' }).setLngLat((of.done[0] ?? of.ahead[0])?.[0] ?? [0, 0]).addTo(map) };
    });
    place();
  }
  function place() {
    if (!isAdded() || labels.length === 0) return;
    const center = map.getCenter().toArray();
    // its size is only known while it is there
    for (const { at } of labels) at.hidden = false;
    const room = roomOf();
    const places = placesFor(
      labels.map(({ of, at }) => {
        const lines = [...of.done, ...of.ahead];
        const every = Math.max(1, Math.ceil(lines.reduce((sum, l) => sum + l.length, 0) / MOST));
        const points = lines.flatMap((line) => {
          const seen = line.filter((c, i) => (i % every === 0 || i === line.length - 1) && isInSight(center, c));
          return closePoints(seen.map((c) => map.project(c)), room);
        });
        return { points, width: at.offsetWidth, height: at.offsetHeight };
      }),
      room,
    );
    for (const [i, { at, marker }] of labels.entries()) {
      const spot = places[i];
      at.hidden = spot === null;
      if (spot === null) continue;
      marker.setLngLat(map.unproject([spot.at.x, spot.at.y])).setOffset([spot.middle.x - spot.at.x, spot.middle.y - spot.at.y]);
    }
  }
  function paint() {
    if (!isAdded()) return;
    setShown(map, [GLOW, ...ADVENTURE_LINES], shown !== undefined);
    const now = shown?.adventures ?? [];
    if (now !== drawn) map.getSource<GeoJSONSource>('adventures')?.setData(data(now));
    drawn = now;
    label();
    light();
    if (pointed !== null && !now.some((a) => a.id === pointed)) point(null);
  }
  return {
    add: (under) => {
      map.addSource('adventures', { type: 'geojson', data: collection([]) });
      const width = (k: number) => byZoom(2, 1.2 * k, 6, 3 * k, 9, 5 * k);
      const color: ExpressionSpecification = ['get', 'color'];
      map.addLayer({ id: GLOW, type: 'line', source: 'adventures', filter: ['get', 'isDone'], layout: LINE, paint: { 'line-color': color, 'line-width': width(4), 'line-blur': width(4) } }, under);
      // round ends would fill the gaps between the dashes
      map.addLayer({ id: 'adventures-ahead', type: 'line', source: 'adventures', filter: ['!', ['get', 'isDone']], paint: { 'line-color': color, 'line-width': width(0.62), 'line-dasharray': [2.2, 1.7] } }, under);
      map.addLayer({ id: 'adventures-done', type: 'line', source: 'adventures', filter: ['get', 'isDone'], layout: LINE, paint: { 'line-color': color, 'line-width': width(1) } }, under);
      paint();
    },
    draw: (content) => {
      if (content === shown) return;
      shown = content;
      paint();
    },
    point,
    open,
    place,
  };
}

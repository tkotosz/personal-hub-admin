import { setMapWorker, type AdventureOnMap, type Coordinate, type OnMap } from '@tkotosz/adventure-kit/map';
import '@tkotosz/adventure-kit/styles.css';
import '@tkotosz/adventure-kit/tokens.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

/** The package's map with adventures and photos on it, as part of a page to scroll past: for kit.test.mjs. What was opened is in `window.opened`, what the mouse was on in `window.pointed`, how often the lines were said to be there in `window.drawn`. */
const arc = (west: number, east: number, north: number, high: number): Coordinate[] =>
  Array.from({ length: 40 }, (_, i) => [west + ((east - west) * i) / 39, north + high * Math.sin((i / 39) * Math.PI)]);
const lantern: AdventureOnMap = { id: 'lantern', name: 'The Lantern Way', note: '26%', color: '#4aa8ff', done: [arc(10, 14, 48, 1)], ahead: [arc(14, 20, 48, -1)], href: '/adventures/lantern-way' };
const kettle: AdventureOnMap = { id: 'kettle', name: 'Around Kettle Lake', note: null, color: '#fb923c', done: [arc(12, 18, 43, 1.4)], ahead: [] };
const photo = { id: 'owl', picture: undefined, at: [15, 45.5] as Coordinate };

const opened: string[] = [];
const pointed: (string | null)[] = [];
const zooms: number[] = [];
const drawn: number[] = [];
const adventures = { adventures: [lantern, kettle], onDrawn: () => void drawn.push(performance.now()), onOpen: (id: string) => void opened.push(id), onPoint: (id: string | null) => void pointed.push(id) };
const square: Coordinate[] = [[-5, 35], [35, 35], [35, 58], [-5, 58], [-5, 35]];
const areas = { countries: { areas: [{ id: 'lanternland', name: 'Lanternland', polygons: [[square]], strength: 0.4 }] } };
const content: OnMap = { adventures, photos: { photos: [photo, { ...photo, id: 'mill' }], onOpen: (ids) => void opened.push(ids.join()) } };
const focus = { key: 'all', points: [lantern, kettle].flatMap((a) => [...a.done, ...a.ahead].flat()) };

setMapWorker(workerUrl);
const { showHubMap } = await import('@tkotosz/adventure-kit/engine');
const isFlight = location.search === '?flight';
const isDim = location.search === '?dim';
const unlit = (ids: string[]): OnMap => ({ adventures: { ...adventures, unlit: ids } });
const map = showHubMap(
  document.querySelector<HTMLElement>('#map')!,
  {
    content: isFlight ? { adventures: { ...adventures, hasLabels: false } } : isDim ? unlit(['lantern', 'kettle']) : content,
    focus: isFlight ? null : focus,
    view: null,
    covered: innerWidth > 700 ? { top: 60, right: 40, bottom: 40, left: 260 } : 60,
    isFixed: true,
    onMoved: ({ zoom }) => void zooms.push(zoom),
    onReady: () => {
      if (isFlight) void map?.fly(focus).then(() => map.draw(content));
      document.body.dataset.ready = 'yes';
    },
  },
  (tap) => void opened.push(tap.on),
  () => void opened.push('failed'),
);
Object.assign(window, { opened, pointed, zooms, drawn, unlit: (ids: string[]) => map?.draw(unlit(ids)), map, focus, drawAreas: (isBackground: boolean) => map?.draw({ ...content, areas: { ...areas, isBackground } }), light: (id: string | null) => map?.draw({ ...content, adventures: { ...adventures, lit: id } }) });

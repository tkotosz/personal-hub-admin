import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { RoutesPage } from '../activities/RoutesPage.tsx';
import { useAvailable } from '../available.ts';
import { ExplorePages } from '../explore/ExplorePages.tsx';
import { countryPath, regionPath, townPath } from '../explore/places.ts';
import type { Focus, OnMap, Tap } from '../map/types.ts';
import { NotFound } from '../shell/NotFound.tsx';
import type { PageProps } from '../shell/Shell.tsx';
import { spotPath } from '../spots/spots.ts';
import { SpotsPage } from '../spots/SpotsPage.tsx';
import { summitPath } from '../summits/api.ts';
import { SummitsPage } from '../summits/SummitsPage.tsx';
import { MAP_PATHS, pickedPath, viewOf, type ViewId } from './addresses.ts';
import { arrive, leave, type Left } from './entries.ts';
import { Everything } from './Everything.tsx';
import { keepChoices, keptChoices, LAYERS, layersOf, switched, type LayerId } from './layers.ts';
import { LayersMenu } from './LayersMenu.tsx';
import './map.css';
import { MapContext, type Own } from './onMap.ts';
import { useAround } from './useAround.ts';
import { useLiveMap } from './useLiveMap.ts';
import { useSheet } from './useSheet.ts';

const VIEWS: { id: ViewId; label: string; field: string | null }[] = [
  { id: 'all', label: 'Everything', field: null },
  { id: 'places', label: 'Places', field: 'exploreCountries' },
  { id: 'routes', label: 'Routes', field: 'activityOverview' },
  { id: 'summits', label: 'Summits', field: 'summits' },
  { id: 'visit', label: 'To visit', field: 'spots' },
];

const NOTHING: OnMap = {};

/**
 * The one map (`/map`) with its views as tabs and the page of the address in a list: beside the map on a wide screen, over its
 * lower part on a phone. The map stays while the pages change; each puts its things on it (`useOnMap`), and the Layers menu adds
 * what else the hub knows.
 */
export function MapPage(props: PageProps) {
  const { token, path, search, navigate, onSessionExpired } = props;
  const { queries } = useAvailable();
  const view = viewOf(path);
  const page = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const sheet = useSheet(page, panel);

  // ---- the layers beside the view's own things
  const [choices, setChoices] = useState(() => keptChoices(localStorage));
  const offered = useMemo(() => {
    const runs = new Set(LAYERS.filter((l) => queries.has(l.field)).map((l) => l.id));
    return layersOf(view ?? 'all', choices).filter((l) => runs.has(l.id));
  }, [view, choices, queries]);
  const isOn = useCallback((layer: LayerId) => offered.some((l) => l.id === layer && l.isOn), [offered]);
  const wanted = (layer: LayerId) => (view === 'all' ? offered.some((l) => l.id === layer) : isOn(layer));
  const around = useAround(token, { places: wanted('places'), routes: wanted('routes'), summits: wanted('summits'), visit: wanted('visit') }, onSessionExpired);

  // ---- what is on the map
  const [placed, setPlaced] = useState<{ view: ViewId | null; own: Own } | null>(null);
  const put = useCallback((own: Own) => setPlaced({ view, own }), [view]);
  // another view starts empty: what the one before had is not its own
  const own = placed !== null && placed.view === view ? placed.own : null;
  const { places, routes, summits, visit } = around.layers;
  const content = useMemo<OnMap>(
    () => ({
      ...(isOn('places') && places && { areas: places }),
      ...(isOn('routes') && routes && { routes: { ...routes, isBackground: view !== 'all' } }),
      ...(isOn('summits') && summits && { summits }),
      ...(isOn('visit') && visit && { pins: visit }),
      ...(own?.content ?? NOTHING),
    }),
    [isOn, places, routes, summits, visit, view, own?.content],
  );

  const open = (tap: Tap): void => {
    if (tap.on === 'nothing') return;
    const [id] = tap.ids;
    if (tap.on === 'routes') navigate(pickedPath(tap.ids));
    else if (tap.on === 'summits') navigate(summitPath(id));
    else if (tap.on === 'pins') navigate(spotPath(id));
    else if (tap.on === 'towns') navigate(townPath(id));
    else {
      // a country is among the regions too when none of its own are known
      const country = around.towns?.find((t) => t.regionId === id)?.countryCode;
      navigate(tap.on === 'countries' || country === undefined ? countryPath(id) : regionPath(country, id));
    }
  };
  const onTap = (tap: Tap) => {
    const isOwn = tap.on === 'nothing' || own?.content[tap.on === 'routes' || tap.on === 'summits' || tap.on === 'pins' ? tap.on : 'areas'] !== undefined;
    if (isOwn) own?.onTap(tap);
    else open(tap);
    // what it opened is in the list
    if (tap.on !== 'nothing' && sheet.size === 'peek') sheet.setSize('half');
  };

  // ---- coming back to a page as it was left
  const address = `${path}?${search}`;
  const entry = useRef<{ id: string; left: Left | undefined } | null>(null);
  const viewFor = useCallback((focus: Focus) => {
    const at = entry.current?.left?.at;
    return at?.focus === focus.key ? at.view : undefined;
  }, []);
  const live = useLiveMap(box, { content, focus: own?.focus ?? null, covered: sheet.covered, onTap, viewFor });
  const scroll = useRef(0);
  const size = useRef(sheet.size);
  size.current = sheet.size;
  const { where } = live;
  const { setSize } = sheet;
  useLayoutEffect(() => {
    const now = arrive();
    entry.current = now;
    // left again before any of it is drawn, it stays as it was: StrictMode does that each time
    scroll.current = now.left?.scroll ?? 0;
    size.current = now.left?.size ?? size.current;
    if (now.left !== undefined) setSize(now.left.size);
    const stop = scrollTo(list.current, now.left?.scroll ?? 0);
    return () => {
      stop();
      leave(now.id, { scroll: scroll.current, size: size.current, at: where() ?? now.left?.at ?? null });
      scroll.current = 0;
    };
  }, [address, where, setSize]);
  // From a list that fills the screen to something else: the map is what shows where that is.
  const focusKey = own?.focus?.key;
  useEffect(() => {
    if (focusKey !== undefined && entry.current?.left === undefined) setSize((now) => (now === 'full' ? 'half' : now));
  }, [focusKey, setSize]);

  // The page of the address is drawn again when the address changes, not with every change of the map or the sheet.
  const inList = useMemo(() => pageOf(view, props), [view, token, path, search, navigate, onSessionExpired]);
  const context = useMemo(() => ({ put, isOn, around }), [put, isOn, around]);

  return (
    <div ref={page} className="map-page">
      <div className="map-side" style={{ '--map-covered': `${sheet.covered}px` } as CSSProperties}>
        {live.hasFailed ? <p className="map-failed muted">The map can't be shown now.</p> : <div ref={box} className="map-live" role="region" aria-label="Map" />}
        <div className="map-tools">
          <LayersMenu layers={offered} problems={around.problems} onSwitch={(layer, isOnNow) => {
            const changed = switched(choices, view ?? 'all', layer, isOnNow);
            keepChoices(localStorage, changed);
            setChoices(changed);
          }} />
          {!live.hasFailed && (
            <button className="map-tool" onClick={live.goToGlobe} aria-label="Whole globe">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c5 5.5 5 12.5 0 18M12 3c-5 5.5-5 12.5 0 18" /></svg>
              <span>Globe</span>
            </button>
          )}
        </div>
      </div>
      <div ref={panel} className="map-panel" style={{ height: sheet.height }}>
        {!sheet.isWide && <button className="map-grip" aria-label="How high the list is" {...sheet.grip} />}
        <nav className="map-views" aria-label="Views of the map">
          {VIEWS.filter((v) => v.field === null || queries.has(v.field)).map((v) => (
            <a
              key={v.id}
              href={MAP_PATHS[v.id]}
              aria-current={v.id === view ? 'page' : undefined}
              onClick={(e) => {
                e.preventDefault();
                navigate(MAP_PATHS[v.id]);
              }}
            >
              {v.label}
            </a>
          ))}
        </nav>
        <div ref={list} className="map-list" onScroll={(e) => (scroll.current = e.currentTarget.scrollTop)}>
          <div>
            <MapContext value={context}>{inList}</MapContext>
          </div>
        </div>
      </div>
    </div>
  );
}

function pageOf(view: ViewId | null, props: PageProps) {
  if (view === 'all') return <Everything navigate={props.navigate} />;
  if (view === 'places') return <ExplorePages {...props} />;
  if (view === 'routes') return <RoutesPage {...props} />;
  if (view === 'summits') return <SummitsPage {...props} />;
  if (view === 'visit') return <SpotsPage {...props} />;
  return <NotFound navigate={props.navigate} />;
}

/** Scrolls the list there, and again as more of it arrives, until it is there or the owner moves it. */
function scrollTo(list: HTMLElement | null, top: number): () => void {
  if (list === null) return () => undefined;
  list.scrollTop = top;
  const content = list.firstElementChild;
  if (content === null || list.scrollTop >= top - 1) return () => undefined;
  const observer = new ResizeObserver(() => {
    list.scrollTop = top;
    if (list.scrollTop >= top - 1) stop();
  });
  const stop = () => {
    observer.disconnect();
    for (const moved of ['wheel', 'pointerdown', 'keydown']) list.removeEventListener(moved, stop);
  };
  observer.observe(content);
  for (const moved of ['wheel', 'pointerdown', 'keydown']) list.addEventListener(moved, stop, { passive: true });
  return stop;
}

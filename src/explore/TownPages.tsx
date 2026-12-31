import { useCallback, useMemo, useState } from 'react';
import { isFiltered } from '../activities/filters.ts';
import { count } from '../ui/format.ts';
import { Chips } from '../ui/parts.tsx';
import { loadTown, loadTowns, loadTownShape, loadTownsShapes, type PlacedTown } from './api.ts';
import { ExploreMap, MapSwitch, TownsLegend } from './ExploreMap.tsx';
import { amount, Head, LevelPage, MarkButton, PlaceRow, StillReading, type LevelProps } from './LevelPage.tsx';
import { PlaceDays } from './PlaceDays.tsx';
import { inOrder, newPerYear, perCountry, regionPath, townAreas, townChoiceOf, townPath, townsAddress, whereText, WORLD_PATH, yearOf, type TownChoice, type TownOrder } from './places.ts';
import { linesOnce } from './shapes.ts';
import { PassedTowns } from './TownLists.tsx';
import { useBorders, useKept } from './useKept.ts';

const ORDERS: { value: TownOrder; label: string }[] = [
  { value: 'newest', label: 'Newest' },
  { value: 'days', label: 'Most days' },
  { value: 'name', label: 'By name' },
];

const NO_TOWNS: PlacedTown[] = [];

/**
 * All towns (`/map/places/towns`): every town the owner was in, on a map and as a list (`?order=`, `?year=`: the ones new in it).
 * Those whose border was only crossed are pale: still to visit.
 */
export function AllTowns(props: LevelProps & { search: URLSearchParams }) {
  const { search, token, onSessionExpired, navigate, filters, filter, filterKey, to, status } = props;
  const { value: towns, isOld, error, reload } = useKept(`towns ${filterKey}`, () => loadTowns(token, filter), onSessionExpired);
  const { order, year } = townChoiceOf(search, filters);
  const all = useMemo(() => (towns ?? NO_TOWNS).filter((t) => t.visited), [towns]);
  // Apart from the order: a new order would color the map again.
  const visited = useMemo(() => (year === null ? all : all.filter((t) => yearOf(t) === year)), [all, year]);
  const listed = useMemo(() => inOrder(visited, order), [visited, order]);
  // what is new in a year is what was visited
  const passed = useMemo(() => (year === null ? (towns ?? NO_TOWNS).filter((t) => t.passed) : NO_TOWNS), [towns, year]);
  const onMap = useMemo(() => [...visited, ...passed], [visited, passed]);
  const needed = useMemo(() => towns?.flatMap((t) => [t.id, t.regionId]), [towns]);
  const { borders, error: mapError, reload: reloadMap } = useBorders('towns', () => loadTownsShapes(token), needed, onSessionExpired);
  const areas = useMemo(() => borders && townAreas(onMap, borders), [onMap, borders]);
  const [withRegions, setWithRegions] = useRegionsShown();
  const outline = useMemo(() => (!withRegions || borders === undefined ? [] : linesOnce([...new Set(onMap.map((t) => t.regionId))].flatMap((id) => (borders.get(id) ?? []).flat()))), [withRegions, onMap, borders]);

  const show = (next: Partial<TownChoice>) => navigate(townsAddress(filters, { order, year, ...next }));
  // with a period on, a town's first day is the first in it
  const years = filter.from === undefined && filter.to === undefined ? newPerYear(all) : [];
  const countries = perCountry(visited);
  return (
    <LevelPage
      {...props}
      up={{ to: to(WORLD_PATH), label: 'Explore' }}
      title="Towns"
      onFilter={(next) => navigate(townsAddress(next, { order, year }))}
      error={error}
      onRetry={() => void reload()}
      isOld={isOld}
      head={towns && <Head numbers={[amount(visited.length, 'town or village', 'towns and villages')]}>{countries !== null && <p className="muted">{countries}</p>}</Head>}
      map={
        towns && (
          <>
            {years.length > 1 && (
              <Chips
                label="New in"
                value={year}
                choices={[{ value: null, label: 'All' }, ...years.map((y) => ({ value: y.year, label: `${y.year} · ${count(y.count)} new` }))]}
                onChange={(value) => show({ year: value })}
              />
            )}
            <ExploreMap
              label="Map of the towns"
              areas={areas}
              outline={outline}
              maxZoom={12}
              areTowns
              onOpen={(id) => navigate(to(townPath(id)))}
              legend={<TownsLegend withOthers={false} />}
              over={
                <MapSwitch isOn={withRegions} onChange={setWithRegions}>
                  Regions
                </MapSwitch>
              }
              error={mapError}
              onRetry={() => void reloadMap()}
            />
          </>
        )
      }
    >
      {towns && (
        <>
          <StillReading countries={status?.waitingForTowns ?? []} />
          <PassedTowns towns={passed} {...props} />
          {visited.length > 0 && <Chips label="Order" value={order} choices={ORDERS} onChange={(value) => show({ order: value })} />}
          <div className="card list" role="region" aria-label="Every town">
            {visited.length === 0 && <p className="muted empty">{isFiltered(filters) || year !== null ? 'No towns with these filters.' : 'No towns yet.'}</p>}
            {listed.map((t) => (
              <PlaceRow key={t.id} place={t} where={whereText(t)} to={to(townPath(t.id))} navigate={navigate} />
            ))}
          </div>
        </>
      )}
    </LevelPage>
  );
}

/** Whether this device shows the regions on the map of all towns: yes, until they are hidden. They were the counties once. */
const REGIONS_HIDDEN = 'personal-hub.towns.counties-hidden';

function useRegionsShown(): [boolean, (isShown: boolean) => void] {
  const [isShown, setIsShown] = useState(() => localStorage.getItem(REGIONS_HIDDEN) === null);
  const change = useCallback((next: boolean) => {
    if (next) localStorage.removeItem(REGIONS_HIDDEN);
    else localStorage.setItem(REGIONS_HIDDEN, '1');
    setIsShown(next);
  }, []);
  return [isShown, change];
}

const stay = () => {};

/** A town with its days (`/map/places/towns/123`), visited or not. */
export function OneTown(props: LevelProps & { id: string }) {
  const { id, token, onSessionExpired, navigate, filters, filter, filterKey, to } = props;
  const { value: town, isOld, error, reload } = useKept(`town ${id} ${filterKey}`, () => loadTown(token, id, filter), onSessionExpired);
  const { borders, error: mapError, reload: reloadMap } = useBorders(`town ${id}`, () => loadTownShape(token, id), undefined, onSessionExpired);
  const areas = useMemo(() => (town && borders ? townAreas([town], borders) : undefined), [town, borders]);
  // one without color is alone here: its fine border would be missed
  const outline = useMemo(() => (town && !town.visited && !town.passed ? (borders?.get(id) ?? []).flat() : undefined), [town, borders, id]);
  const up = town ? { to: to(regionPath(town.countryCode, town.regionId)), label: town.regionName } : { to: townsAddress(filters), label: 'Towns' };
  if (town === null) return <LevelPage {...props} up={up} title="Explore" error="There is no town with this number." />;

  return (
    <LevelPage
      {...props}
      up={up}
      title={town?.name ?? 'Explore'}
      sub={town && whereText(town)}
      actions={town && <MarkButton place={id} explored={town} token={token} onSessionExpired={onSessionExpired} onDone={() => void reload()} />}
      error={error}
      onRetry={() => void reload()}
      isOld={isOld}
      head={town && <Head numbers={[amount(town.dayCount, 'day', 'days')]} explored={town} />}
      map={town && <ExploreMap label={`Map of ${town.name}`} areas={areas} outline={outline} maxZoom={12} areTowns onOpen={stay} error={mapError} onRetry={() => void reloadMap()} />}
    >
      {town && (
        <>
          {town.passed && (
            <p className="page-note">{isFiltered(filters) ? 'With these filters you only crossed its border.' : 'You crossed its border, but never came within a kilometer of its center, and there are fewer than 20 photos.'}</p>
          )}
          <PlaceDays key={filterKey} place={{ at: 'town', id }} filter={filter} token={token} navigate={navigate} onSessionExpired={onSessionExpired} />
          <p>
            <a href={`https://www.openstreetmap.org/${id}`} target="_blank" rel="noreferrer">
              On OpenStreetMap ↗
            </a>
          </p>
        </>
      )}
    </LevelPage>
  );
}

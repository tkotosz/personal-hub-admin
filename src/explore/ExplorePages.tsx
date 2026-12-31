import { useCallback, useMemo, useState } from 'react';
import { addressWith, isFiltered } from '../activities/filters.ts';
import { useFilters } from '../activities/useFilters.ts';
import { beenAreas } from '../mapPage/been.ts';
import { NotFound } from '../shell/NotFound.tsx';
import type { PageProps } from '../shell/Shell.tsx';
import { count } from '../ui/format.ts';
import { Link } from '../ui/Link.tsx';
import {
  EXPLORE_FILTERS,
  filterInput,
  loadCountry,
  loadCountryShapes,
  loadRegion,
  loadRegionShapes,
  loadStatus,
  loadTowns,
  loadTownsShapes,
  loadWorld,
  loadWorldShapes,
  type Country,
  type OpenedCountry,
  type PlacedTown,
  type Region,
  type Town,
} from './api.ts';
import { amount, Head, LevelPage, MarkButton, partOf, PlaceRow, StillReading, type LevelProps } from './LevelPage.tsx';
import { MapFoot, ShadesLegend, TownsLegend } from './MapFoot.tsx';
import { AddCountrySheet } from './MarkSheet.tsx';
import { PlaceDays } from './PlaceDays.tsx';
import { areaPath, countryPath, inOrder, levelOf, regionPath, regionsText, shaded, townAreas, townPath, townsAddress, townsText, WORLD_PATH } from './places.ts';
import { OtherTowns, PassedTowns } from './TownLists.tsx';
import { AllTowns, OneTown } from './TownPages.tsx';
import { useAreas } from './useAreas.ts';
import { useBorders, useKept } from './useKept.ts';
import { useRoutes } from './useRoutes.ts';

/**
 * Places: the countries the owner was in (`/map/places`), one with its regions (`/map/places/FR`), a region with its towns and days
 * (`/map/places/FR/123`), a town (`/map/places/towns/123`), and every town at once (`/map/places/towns`).
 */
export function ExplorePages({ token, path, search, navigate, onSessionExpired }: PageProps) {
  const [filters, onFilter] = useFilters(path, search, navigate, EXPLORE_FILTERS);
  const filter = useMemo(() => filterInput(filters, new Date()), [filters]);
  const to = useCallback((path: string) => addressWith(path, filters), [filters]);
  const { value: status } = useKept('status', () => loadStatus(token), onSessionExpired);
  const routes = useRoutes(filters, token, onSessionExpired);
  const level = levelOf(path);
  if (level === null) return <NotFound navigate={navigate} />;
  const shared: LevelProps = { token, onSessionExpired, navigate, filters, filter, filterKey: JSON.stringify(filter), onFilter, to, status, routes };
  if (level.at === 'world') return <World {...shared} />;
  if (level.at === 'country') return <OneCountry key={level.code} code={level.code} {...shared} />;
  if (level.at === 'region') return <OneRegion key={level.id} id={level.id} {...shared} />;
  if (level.at === 'town') return <OneTown key={level.id} id={level.id} {...shared} />;
  return <AllTowns search={search} {...shared} />;
}

const NO_TOWNS: PlacedTown[] = [];

function World(props: LevelProps) {
  const { token, onSessionExpired, navigate, filters, filter, filterKey, to, status, routes } = props;
  const { value: countries, isOld, error, reload } = useKept(`world ${filterKey}`, () => loadWorld(token, filter), onSessionExpired);
  const codes = useMemo(() => countries?.map((c) => c.code), [countries]);
  const borders = useBorders('world', () => loadWorldShapes(token), codes, onSessionExpired);
  // For the map closer up, where countries turn into regions and those into towns: only countries until they are there.
  const loadedTowns = useKept(`towns ${filterKey}`, () => loadTowns(token, filter), onSessionExpired);
  const towns = (loadedTowns.isOld ? undefined : loadedTowns.value) ?? NO_TOWNS;
  const townIds = useMemo(() => towns.map((t) => t.id), [towns]);
  const townBorders = useBorders('towns', () => loadTownsShapes(token), townIds, onSessionExpired, towns.length > 0);
  const areas = useMemo(() => countries && borders.borders && beenAreas(countries, borders.borders, towns, townBorders.borders), [countries, borders.borders, towns, townBorders.borders]);
  useAreas({
    areas,
    routes: routes.layer,
    focusKey: `world ${filterKey}`,
    goTo: isOld ? undefined : areas?.countries?.areas,
    maxZoom: 4,
    onOpen: (level, id) => navigate(to(areaPath(level, id, towns))),
  });
  const failed = [borders, loadedTowns, townBorders].find((asked) => asked.error !== null);
  const [isAdding, setIsAdding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <LevelPage
      {...props}
      title="Places"
      actions={
        <button className="btn" onClick={() => setIsAdding(true)}>
          Add a country
        </button>
      }
      error={error}
      onRetry={() => void reload()}
      isOld={isOld}
      head={
        countries && (
          <Head numbers={[amount(countries.length, 'country', 'countries')]}>
            {countries.some((c) => c.townCount !== null) && (
              <Link className="btn small" to={townsAddress(filters)} navigate={navigate}>
                All towns · {count(countries.reduce((sum, c) => sum + c.visitedTownCount, 0))} visited
              </Link>
            )}
          </Head>
        )
      }
      foot={countries && <MapFoot isWorld legend={countries.length > 1 && <ShadesLegend of="days" />} error={failed?.error ?? null} onRetry={() => void failed?.reload()} />}
    >
      {notice !== null && <p className="ok" role="status">{notice}</p>}
      <StillReading what="regions" countries={status?.waitingFor ?? []} />
      <StillReading countries={status?.waitingForTowns ?? []} />
      {countries && (
        <div className="card list" role="region" aria-label="Countries">
          {countries.length === 0 && <p className="muted empty">{isFiltered(filters) ? 'No countries with these filters.' : 'No countries yet. They come from your activities and photos, or you add them.'}</p>}
          {countries.map((c) => (
            <PlaceRow key={c.code} place={c} parts={[c.regionCount === null ? null : regionsText(c.visitedRegionCount, c.regionCount), townsText(c)]} to={to(countryPath(c.code))} navigate={navigate} />
          ))}
        </div>
      )}
      {isAdding && (
        <AddCountrySheet
          token={token}
          onSessionExpired={onSessionExpired}
          onClose={() => setIsAdding(false)}
          onAdded={(name) => {
            setIsAdding(false);
            setNotice(`${name} is added.${isFiltered(filters) ? ' With these filters it may not show.' : ''}`);
            void reload();
          }}
        />
      )}
    </LevelPage>
  );
}

function OneCountry(props: LevelProps & { code: string }) {
  const { code, token, onSessionExpired, navigate, filter, filterKey, to, status, routes } = props;
  const { value: country, isOld, error, reload } = useKept(`${code} ${filterKey}`, () => loadCountry(token, code, filter), onSessionExpired);
  const places = useMemo(() => (country ? drawnOf(country) : []), [country]);
  const ids = useMemo(() => (country ? places.map((p) => p.id) : undefined), [country, places]);
  const { borders, error: mapError, reload: reloadMap } = useBorders(code, () => loadCountryShapes(token, code), ids, onSessionExpired);
  const measure = country && country.townCount !== null ? 'towns' : 'days';
  const isRead = country !== undefined && country !== null && country.regionCount !== null;
  const drawn = useMemo(() => (country && borders ? shaded(places, borders, measure) : undefined), [country, places, borders, measure]);
  const areas = useMemo(() => drawn && (isRead ? { regions: { areas: drawn } } : { countries: { areas: drawn } }), [drawn, isRead]);
  useAreas({ areas, routes: routes.layer, focusKey: `${code} ${filterKey}`, goTo: isOld ? undefined : drawn, maxZoom: 8, onOpen: (level, id) => level === 'regions' && navigate(to(regionPath(code, id))) });
  const up = { to: to(WORLD_PATH), label: 'Places' };
  if (country === null) return <LevelPage {...props} up={up} title="Places" error="There is no country with this code." />;
  const visited = country?.regions.filter((r) => r.visited).sort((a, b) => b.dayCount - a.dayCount) ?? [];
  const others = country?.regions.filter((r) => !r.visited) ?? [];

  return (
    <LevelPage
      {...props}
      up={up}
      title={country?.name ?? code}
      actions={country && <MarkButton place={code} explored={country} token={token} onSessionExpired={onSessionExpired} onDone={() => void reload()} />}
      error={error}
      onRetry={() => void reload()}
      isOld={isOld}
      head={
        country && (
          <Head
            numbers={[
              country.regionCount === null ? amount(country.dayCount, 'day', 'days') : partOf(country.visitedRegionCount, country.regionCount, 'region', 'regions'),
              ...(country.townCount ? [partOf(country.visitedTownCount, country.townCount, 'town', 'towns')] : []),
            ]}
            explored={country}
            withDays={isRead}
          />
        )
      }
      foot={country && <MapFoot legend={places.length > 1 && <ShadesLegend of={measure} />} error={mapError} onRetry={() => void reloadMap()} />}
    >
      {country && !isRead && <p className="page-note">{country.visited ? 'Its regions are being read. Until then the country is drawn as a whole.' : 'Its regions are read once you were here.'}</p>}
      {isRead && status?.waitingForTowns.includes(country.name) && <p className="page-note">Its towns are still being read. Until then the colors go by the days.</p>}
      {visited.length > 0 && <RegionList label="Regions you were in" regions={visited} code={code} to={to} navigate={navigate} />}
      {others.length > 0 && (
        <>
          <h3>{visited.length === 0 ? 'Its regions' : 'The others'}</h3>
          <RegionList label="Other regions" regions={others} code={code} to={to} navigate={navigate} />
        </>
      )}
    </LevelPage>
  );
}

/** What the map of a country shows: its regions, or the country as a whole while they are not read. */
const drawnOf = (country: OpenedCountry): (Region | (Country & { id: string }))[] => (country.regions.length === 0 ? [{ ...country, id: country.code }] : country.regions);

function RegionList({ label, regions, code, to, navigate }: { label: string; regions: Region[]; code: string } & Pick<LevelProps, 'to' | 'navigate'>) {
  return (
    <div className="card list" role="region" aria-label={label}>
      {regions.map((r) => (
        <PlaceRow key={r.id} place={r} parts={[townsText(r)]} to={to(regionPath(code, r.id))} navigate={navigate} />
      ))}
    </div>
  );
}

/** A region with every town of it, where they are read, and the days the owner was there. */
function OneRegion(props: LevelProps & { id: string }) {
  const { id, token, onSessionExpired, navigate, filter, filterKey, to, routes } = props;
  const { value: region, isOld, error, reload } = useKept(`region ${id} ${filterKey}`, () => loadRegion(token, id, filter), onSessionExpired);
  const needed = useMemo(() => region?.towns.map((t) => t.id), [region]);
  const { borders, error: mapError, reload: reloadMap } = useBorders(`region ${id}`, () => loadRegionShapes(token, id), needed, onSessionExpired);
  const hasTowns = region !== undefined && region !== null && region.townCount !== null && region.townCount > 0;
  const drawn = useMemo(() => (region && borders ? (hasTowns ? townAreas(region.towns, borders) : shaded([region], borders)) : undefined), [region, hasTowns, borders]);
  const outline = useMemo(() => (borders?.get(id) ?? []).flat(), [borders, id]);
  const areas = useMemo(() => drawn && (hasTowns ? { towns: { areas: drawn, outline } } : { regions: { areas: drawn } }), [drawn, hasTowns, outline]);
  useAreas({ areas, routes: routes.layer, focusKey: `region ${id} ${filterKey}`, goTo: isOld ? undefined : drawn, maxZoom: 10, onOpen: (level, town) => level === 'towns' && navigate(to(townPath(town))) });
  const up = region ? { to: to(countryPath(region.countryCode)), label: region.countryName } : { to: to(WORLD_PATH), label: 'Places' };
  if (region === null) return <LevelPage {...props} up={up} title="Places" error="There is no region with this number." />;

  return (
    <LevelPage
      {...props}
      up={up}
      title={region?.name ?? 'Places'}
      actions={region && <MarkButton place={id} explored={region} token={token} onSessionExpired={onSessionExpired} onDone={() => void reload()} />}
      error={error}
      onRetry={() => void reload()}
      isOld={isOld}
      head={
        region && (
          <Head
            numbers={[region.townCount ? partOf(region.visitedTownCount, region.townCount, 'town', 'towns') : amount(region.dayCount, 'day', 'days')]}
            explored={region}
            withDays={hasTowns}
          />
        )
      }
      foot={region && <MapFoot legend={hasTowns && <TownsLegend withOthers />} error={mapError} onRetry={() => void reloadMap()} />}
    >
      {region && (
        <>
          {hasTowns && <TownsOfRegion towns={region.towns} {...props} />}
          <PlaceDays key={filterKey} place={{ at: 'region', id }} filter={filter} token={token} navigate={navigate} onSessionExpired={onSessionExpired} />
        </>
      )}
    </LevelPage>
  );
}

/** The towns the owner was in, the one with the most days first, those only passed, and the others. */
function TownsOfRegion({ towns, ...rest }: { towns: Town[] } & LevelProps) {
  const { to, navigate } = rest;
  const visited = useMemo(() => inOrder(towns.filter((t) => t.visited), 'days'), [towns]);
  return (
    <>
      {visited.length > 0 && (
        <div className="card list" role="region" aria-label="Towns you were in">
          {visited.map((t) => (
            <PlaceRow key={t.id} place={t} to={to(townPath(t.id))} navigate={navigate} />
          ))}
        </div>
      )}
      <PassedTowns towns={towns.filter((t) => t.passed)} {...rest} />
      <OtherTowns towns={towns.filter((t) => !t.visited && !t.passed)} {...rest} />
      <h3>Days here</h3>
    </>
  );
}

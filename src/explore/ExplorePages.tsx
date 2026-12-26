import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { FilterBar } from '../activities/FilterBar.tsx';
import { addressWith, isFiltered, type Filters } from '../activities/filters.ts';
import { useFilters } from '../activities/useFilters.ts';
import { NotFound } from '../shell/NotFound.tsx';
import type { PageProps } from '../shell/Shell.tsx';
import { count } from '../ui/format.ts';
import { ErrorNote, PageHead } from '../ui/parts.tsx';
import {
  EXPLORE_FILTERS,
  filterInput,
  loadCountry,
  loadCountryShapes,
  loadRegion,
  loadRegionShape,
  loadStatus,
  loadWorld,
  loadWorldShapes,
  type Country,
  type Explored,
  type FilterInput,
  type OpenedCountry,
  type OpenedRegion,
  type Region,
  type Status,
} from './api.ts';
import { ExploreMap } from './ExploreMap.tsx';
import { AddCountrySheet, markSentence, MarkSheet } from './MarkSheet.tsx';
import { countryPath, daysText, dayText, levelOf, markText, regionPath, regionsText } from './places.ts';
import { RegionDays } from './RegionDays.tsx';
import { useBorders, useKept } from './useKept.ts';

/** What the pages of the three levels share: the filters stay on from one to the other. */
type LevelProps = {
  token: string;
  onSessionExpired: () => void;
  navigate: (to: string) => void;
  filters: Filters;
  /** The filters as the service takes them, and as a text to tell them apart. */
  filter: FilterInput;
  filterKey: string;
  onFilter: (filters: Filters) => void;
  /** The address of another level with these filters. */
  to: (path: string) => string;
  status: Status | undefined;
};

/** Explore: the countries the owner was in (`/explore`), one with its regions (`/explore/FR`), and a region with its days (`/explore/FR/123`). */
export function ExplorePages({ token, path, search, navigate, onSessionExpired }: PageProps) {
  const [filters, onFilter] = useFilters(path, search, navigate, EXPLORE_FILTERS);
  const filter = useMemo(() => filterInput(filters, new Date()), [filters]);
  const to = useCallback((path: string) => addressWith(path, filters), [filters]);
  const { value: status } = useKept('status', () => loadStatus(token), onSessionExpired);
  const level = levelOf(path);
  if (level === null) return <NotFound navigate={navigate} />;
  const shared: LevelProps = { token, onSessionExpired, navigate, filters, filter, filterKey: JSON.stringify(filter), onFilter, to, status };
  if (level.at === 'world') return <World {...shared} />;
  if (level.at === 'country') return <OneCountry key={level.code} code={level.code} {...shared} />;
  return <OneRegion key={level.id} id={level.id} {...shared} />;
}

/** The parts of every level, in their order: the way up, the name, the filters, the numbers, the map, and what is listed. */
function LevelPage({ up, title, actions, head, map, isOld = false, error, onRetry, children, filters, onFilter, status, navigate }: LevelProps & {
  up?: { to: string; label: string };
  title: string;
  actions?: ReactNode;
  head?: ReactNode;
  map?: ReactNode;
  /** The numbers are those of the filters before, for a moment. */
  isOld?: boolean;
  error: string | null;
  onRetry?: () => void;
  children?: ReactNode;
}) {
  const sports = useMemo(() => status?.sports.map((s) => s.sport) ?? [], [status]);
  return (
    <>
      {up !== undefined && <Link className="back" to={up.to} navigate={navigate}>‹ {up.label}</Link>}
      <PageHead title={title}>{actions}</PageHead>
      <FilterBar has={EXPLORE_FILTERS} sports={sports} filters={filters} onChange={onFilter} />
      <ErrorNote message={error} onRetry={onRetry} />
      {error === null && head === undefined && children === undefined && <p className="muted">Loading…</p>}
      <div className={isOld ? 'explore old' : 'explore'} aria-busy={isOld}>
        {head}
        {map}
        {children}
      </div>
      {status !== undefined && status.problem !== null && <p className="muted explore-problem">Not everything could be read the last time: {status.problem}</p>}
    </>
  );
}

function Link({ to, navigate, className, children }: { to: string; navigate: (to: string) => void; className: string; children: ReactNode }) {
  return (
    <a
      className={className}
      href={to}
      onClick={(e) => {
        e.preventDefault();
        navigate(to);
      }}
    >
      {children}
    </a>
  );
}

const nameList = new Intl.ListFormat('en', { type: 'conjunction' });

function World(props: LevelProps) {
  const { token, onSessionExpired, navigate, filters, filter, filterKey, to, status } = props;
  const { value: countries, isOld, error, reload } = useKept(`world ${filterKey}`, () => loadWorld(token, filter), onSessionExpired);
  const codes = useMemo(() => countries?.map((c) => c.code), [countries]);
  const { borders, error: mapError, reload: reloadMap } = useBorders('world', () => loadWorldShapes(token), codes, onSessionExpired);
  const places = useMemo(() => (countries ?? []).map((c) => ({ ...c, id: c.code })), [countries]);
  const [isAdding, setIsAdding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <LevelPage
      {...props}
      title="Explore"
      actions={
        <button className="btn" onClick={() => setIsAdding(true)}>
          Add a country
        </button>
      }
      error={error}
      onRetry={() => void reload()}
      isOld={isOld}
      head={countries && <Head number={count(countries.length)} text={countries.length === 1 ? 'country' : 'countries'} />}
      map={
        countries && (
          <>
            <ExploreMap isWorld label="Map of the countries" places={places} borders={borders} maxZoom={4} onOpen={(code) => navigate(to(countryPath(code)))} />
            <ErrorNote message={mapError && `The map: ${mapError}`} onRetry={() => void reloadMap()} />
          </>
        )
      }
    >
      {notice !== null && <p className="ok" role="status">{notice}</p>}
      {status !== undefined && status.waitingFor.length > 0 && <p className="page-note">Still reading the regions of {nameList.format(status.waitingFor)}.</p>}
      {countries && (
        <div className="card list" role="region" aria-label="Countries">
          {countries.length === 0 && <p className="muted empty">{isFiltered(filters) ? 'No countries with these filters.' : 'No countries yet. They come from your activities and photos, or you add them.'}</p>}
          {countries.map((c) => (
            <PlaceRow key={c.code} place={c} regions={c.regionCount === null ? null : regionsText(c.visitedRegionCount, c.regionCount)} to={to(countryPath(c.code))} navigate={navigate} />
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
  const { code, token, onSessionExpired, navigate, filter, filterKey, to } = props;
  const { value: country, isOld, error, reload } = useKept(`${code} ${filterKey}`, () => loadCountry(token, code, filter), onSessionExpired);
  const places = useMemo(() => (country ? drawnOf(country) : []), [country]);
  const ids = useMemo(() => (country ? places.map((p) => p.id) : undefined), [country, places]);
  const { borders, error: mapError, reload: reloadMap } = useBorders(code, () => loadCountryShapes(token, code), ids, onSessionExpired);
  const up = { to: to('/explore'), label: 'Explore' };
  if (country === null) return <LevelPage {...props} up={up} title="Explore" error="There is no country with this code." />;
  const visited = country?.regions.filter((r) => r.visited).sort((a, b) => b.dayCount - a.dayCount) ?? [];
  const others = country?.regions.filter((r) => !r.visited) ?? [];
  const isRead = country !== undefined && country.regionCount !== null;

  return (
    <LevelPage
      {...props}
      up={up}
      title={country?.name ?? code}
      actions={country && <MarkButton place={code} explored={country} token={token} onSessionExpired={onSessionExpired} onDone={() => void reload()} />}
      error={error}
      onRetry={() => void reload()}
      isOld={isOld}
      head={country && <Head {...(country.regionCount === null ? { number: count(country.dayCount), text: country.dayCount === 1 ? 'day' : 'days' } : { number: count(country.visitedRegionCount), text: `of ${regionsWord(country.regionCount)}` })} explored={country} withDays={isRead} />}
      map={
        country && (
          <>
            <ExploreMap label={`Map of ${country.name}`} places={places} borders={borders} maxZoom={8} onOpen={(id) => isRead && navigate(to(regionPath(code, id)))} />
            <ErrorNote message={mapError && `The map: ${mapError}`} onRetry={() => void reloadMap()} />
          </>
        )
      }
    >
      {country && !isRead && <p className="page-note">{country.visited ? 'Its regions are being read. Until then the country is drawn as a whole.' : 'Its regions are read once you were here.'}</p>}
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

const regionsWord = (n: number) => `${count(n)} ${n === 1 ? 'region' : 'regions'}`;

/** What the map of a country shows: its regions, or the country as a whole while they are not read. */
const drawnOf = (country: OpenedCountry): (Region | (Country & { id: string }))[] => (country.regions.length === 0 ? [{ ...country, id: country.code }] : country.regions);

function RegionList({ label, regions, code, to, navigate }: { label: string; regions: Region[]; code: string } & Pick<LevelProps, 'to' | 'navigate'>) {
  return (
    <div className="card list" role="region" aria-label={label}>
      {regions.map((r) => (
        <PlaceRow key={r.id} place={r} to={to(regionPath(code, r.id))} navigate={navigate} />
      ))}
    </div>
  );
}

function OneRegion(props: LevelProps & { id: string }) {
  const { id, token, onSessionExpired, navigate, filter, filterKey, to } = props;
  const { value: region, isOld, error, reload } = useKept(`${id} ${filterKey}`, () => loadRegion(token, id, filter), onSessionExpired);
  const { borders, error: mapError, reload: reloadMap } = useBorders(`region ${id}`, () => loadRegionShape(token, id), undefined, onSessionExpired);
  const places = useMemo((): OpenedRegion[] => (region ? [region] : []), [region]);
  const up = region ? { to: to(countryPath(region.countryCode)), label: region.countryName } : { to: to('/explore'), label: 'Explore' };
  if (region === null) return <LevelPage {...props} up={up} title="Explore" error="There is no region with this number." />;

  return (
    <LevelPage
      {...props}
      up={up}
      title={region?.name ?? 'Explore'}
      actions={region && <MarkButton place={id} explored={region} token={token} onSessionExpired={onSessionExpired} onDone={() => void reload()} />}
      error={error}
      onRetry={() => void reload()}
      isOld={isOld}
      head={region && <Head number={count(region.dayCount)} text={region.dayCount === 1 ? 'day' : 'days'} explored={region} />}
      map={
        region && (
          <>
            <ExploreMap label={`Map of ${region.name}`} places={places} borders={borders} maxZoom={10} onOpen={stay} />
            <ErrorNote message={mapError && `The map: ${mapError}`} onRetry={() => void reloadMap()} />
          </>
        )
      }
    >
      {region && <RegionDays key={filterKey} region={id} filter={filter} token={token} navigate={navigate} onSessionExpired={onSessionExpired} />}
    </LevelPage>
  );
}

const stay = () => {};

/** The numbers: one large, and what else there is to say of the place. */
function Head({ number, text, explored, withDays = false }: { number: string; text: string; explored?: Explored; withDays?: boolean }) {
  const facts: [string | null, string][] = explored === undefined ? [] : [
    [withDays && explored.dayCount > 0 ? count(explored.dayCount) : null, explored.dayCount === 1 ? 'day' : 'days'],
    [explored.activityCount > 0 ? count(explored.activityCount) : null, explored.activityCount === 1 ? 'activity' : 'activities'],
    [explored.photoCount > 0 ? count(explored.photoCount) : null, explored.photoCount === 1 ? 'photo' : 'photos'],
    [explored.firstDay && dayText(explored.firstDay), 'first'],
    [explored.lastDay && explored.lastDay !== explored.firstDay ? dayText(explored.lastDay) : null, 'last'],
  ];
  const known = facts.filter(([value]) => value !== null);
  const said = explored === undefined ? null : explored.mark !== null ? markSentence(explored.mark) : markText(explored) === null ? null : 'Only marked by you.';
  return (
    <div className="explore-head">
      <p className="explore-number">
        <b>{number}</b> {text}
      </p>
      {known.length > 0 && (
        <div className="stats">
          {known.map(([value, label]) => (
            <div key={label}>
              <b>{value}</b>
              <span>{label}</span>
            </div>
          ))}
        </div>
      )}
      {said !== null && <p className="muted">{said}</p>}
    </div>
  );
}

/** A country or a region in a list: its days, how much of it was explored, and the first visit. */
function PlaceRow({ place, regions = null, to, navigate }: { place: Explored; regions?: string | null; to: string; navigate: (to: string) => void }) {
  const told = [place.dayCount > 0 ? daysText(place.dayCount) : null, regions, markText(place)].filter((part) => part !== null);
  return (
    <Link className="r link" to={to} navigate={navigate}>
      <div className="t">
        <b>{place.name}</b>
        {told.length > 0 && <span>{told.join(' · ')}</span>}
      </div>
      {place.firstDay !== null && <div className="end">first {dayText(place.firstDay)}</div>}
    </Link>
  );
}

/** What the owner says of the place by hand, in a sheet. */
function MarkButton({ place, explored, token, onSessionExpired, onDone }: { place: string; explored: Explored; token: string; onSessionExpired: () => void; onDone: () => void }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <button className="btn" onClick={() => setIsOpen(true)}>
        {explored.mark === null ? 'Mark by hand' : 'Change my mark'}
      </button>
      {isOpen && (
        <MarkSheet
          place={place}
          name={explored.name}
          mark={explored.mark}
          token={token}
          onSessionExpired={onSessionExpired}
          onClose={() => setIsOpen(false)}
          onDone={() => {
            setIsOpen(false);
            onDone();
          }}
        />
      )}
    </>
  );
}

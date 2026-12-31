import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { View } from '../activities/trackMap.ts';
import { MAP_PATHS } from '../mapPage/addresses.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { count, sportName } from '../ui/format.ts';
import { MapBox, type LoadMap } from '../ui/MapBox.tsx';
import { Back, Chips, ErrorNote, PageHead, Pill } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import {
  countryName, countryPath, heightSteps, inOrder, loadPeaks, loadSummits, newPerYear, ofHeight, stillToReach, summitPath, yearOf,
  type Order, type Peak, type SummitsStatus, type VisitedSummit,
} from './api.ts';
import { about } from './SummitsReached.tsx';

const ORDERS: { value: Order; label: string }[] = [
  { value: 'newest', label: 'Newest' },
  { value: 'highest', label: 'Highest' },
  { value: 'visits', label: 'Most visited' },
];

/** How many peaks still to reach are listed at once. */
const AT_ONCE = 50;

const date = (moment: string) => new Date(moment).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const times = (n: number) => (n === 1 ? '1 visit' : `${count(n)} visits`);

/**
 * Summits: the peaks and passes the activities reached, on a map and as a list (`?order=`, `?year=`:
 * the ones new in it); every peak of a country with those still to reach (`?country=HU`, `&height=500`: of
 * at least that many meters); and an opened one (`?summit=<id>`) with its visits.
 */
export function SummitsPage({ token, search, navigate, onSessionExpired }: PageProps) {
  /** What each map showed when it was left, so that coming back from a summit does not lose the place. */
  const views = useRef(new Map<string, View>());
  const { error, run } = useApi(onSessionExpired);
  const [loaded, setLoaded] = useState<{ summits: VisitedSummit[]; summitsStatus: SummitsStatus } | null>(null);
  const load = useCallback(() => run(async () => setLoaded(await loadSummits(token))), [run, token]);
  useEffect(() => void load(), [load]);

  const order = ORDERS.find((o) => o.value === search.get('order'))?.value ?? 'newest';
  const year = /^\d{4}$/.test(search.get('year') ?? '') ? Number(search.get('year')) : null;
  const all = loaded?.summits;
  const shown = useMemo(() => (all === undefined ? [] : inOrder(year === null ? all : all.filter((s) => yearOf(s) === year), order)), [all, order, year]);
  const open = useCallback((id: string) => navigate(summitPath(id)), [navigate]);

  const code = search.get('country') ?? '';
  const country = /^[A-Z]{2}$/.test(code) ? code : null;
  const ofCountry = usePeaks(token, country, onSessionExpired);
  const openedId = search.get('summit');
  if (openedId !== null) {
    const summit = all?.find((s) => s.id === openedId);
    const left = ofCountry.peaks?.find((p) => p.id === openedId);
    const isLooking = all === undefined || (country !== null && ofCountry.peaks === undefined);
    return (
      <>
        <Back to={country === null ? MAP_PATHS.summits : countryPath(country, heightIn(search))} label={country === null ? 'Summits' : countryName(country)} navigate={navigate} />
        <ErrorNote message={error} onRetry={() => void load()} />
        <ErrorNote message={ofCountry.error} onRetry={ofCountry.reload} />
        {summit !== undefined && <OpenedSummit summit={summit} navigate={navigate} />}
        {all !== undefined && summit === undefined && left !== undefined && <OpenedPeak peak={left} />}
        {!isLooking && summit === undefined && left === undefined && <p className="error" role="alert">{country === null ? 'Not a summit you reached.' : 'Not a peak the hub knows here.'}</p>}
      </>
    );
  }

  const countries = (loaded?.summitsStatus.countries ?? []).map((c) => ({ value: c.country, label: countryName(c.country) })).sort((a, b) => a.label.localeCompare(b.label));
  const places = countries.length > 0 && (
    <Chips<string | null> label="Show" value={country} choices={[{ value: null, label: 'Reached' }, ...countries]} onChange={(value) => navigate(value === null ? MAP_PATHS.summits : countryPath(value))} />
  );
  if (country !== null) {
    return (
      <>
        <CountryPeaks key={country} country={country} height={heightIn(search)} peaks={ofCountry.peaks} views={views.current} navigate={navigate}>
          <ErrorNote message={error} onRetry={() => void load()} />
          <ErrorNote message={ofCountry.error} onRetry={ofCountry.reload} />
          {places}
        </CountryPeaks>
        <Credit />
      </>
    );
  }

  const show = (next: { order?: Order; year?: number | null }) => {
    const wanted = { order, year, ...next };
    const query = new URLSearchParams();
    if (wanted.order !== 'newest') query.set('order', wanted.order);
    if (wanted.year !== null) query.set('year', String(wanted.year));
    navigate(query.size === 0 ? MAP_PATHS.summits : `${MAP_PATHS.summits}?${query}`);
  };
  const years = newPerYear(all ?? []);

  return (
    <>
      <PageHead title="Summits" sub={all === undefined ? undefined : `${count(all.length)} reached, ${times(all.reduce((sum, s) => sum + s.visitCount, 0))}`} />
      <ErrorNote message={error} onRetry={() => void load()} />
      {loaded !== null && all !== undefined && (
        <>
          {loaded.summitsStatus.countries.length === 0 && (
            <p className="page-note">No peaks are known yet: they come from OpenStreetMap for the countries in the server's settings, within an hour or two.</p>
          )}
          {places}
          {years.length > 1 && (
            <Chips
              label="New in"
              value={year}
              choices={[{ value: null, label: 'All' }, ...years.map((y) => ({ value: y.year, label: `${y.year} · ${y.count} new` }))]}
              onChange={(value) => show({ year: value })}
            />
          )}
          {shown.length > 0 && <SummitsMap summits={shown} views={views.current} viewKey={`reached ${year ?? ''}`} onOpen={open} height={320} />}
          {all.length > 0 && <Chips label="Order" value={order} choices={ORDERS} onChange={(value) => show({ order: value })} />}
          <div className="card list" role="region" aria-label="Every summit">
            {shown.length === 0 && <p className="muted empty">No summits{year === null ? ' yet' : ` new in ${year}`}.</p>}
            {shown.map((s) => (
              <a
                key={s.id}
                className="r link"
                href={summitPath(s.id)}
                onClick={(e) => {
                  e.preventDefault();
                  open(s.id);
                }}
              >
                <div className="t">
                  <b>{s.name}</b>
                  <span>{[about(s), times(s.visitCount)].filter((part) => part !== '').join(' · ')}</span>
                </div>
                <div className="end">{date(s.firstVisitAt)}</div>
              </a>
            ))}
          </div>
          <WithoutPeaks status={loaded.summitsStatus} navigate={navigate} />
          <Credit />
        </>
      )}
    </>
  );
}

/** The least height asked for in the address; null: any. */
const heightIn = (search: URLSearchParams): number | null => (/^\d{1,4}$/.test(search.get('height') ?? '') ? Number(search.get('height')) : null);

/** The peaks of a country, asked for once while the page is open; undefined until they are there. */
function usePeaks(token: string, country: string | null, onSessionExpired: () => void) {
  const { error, run } = useApi(onSessionExpired);
  const [peaks, setPeaks] = useState<Record<string, Peak[]>>({});
  const known = country === null ? undefined : peaks[country];
  const load = useCallback(() => {
    if (country !== null) void run(async () => {
      const loaded = await loadPeaks(token, country);
      setPeaks((all) => ({ ...all, [country]: loaded }));
    });
  }, [run, token, country]);
  const isMissing = country !== null && known === undefined;
  useEffect(() => {
    if (isMissing) load();
  }, [isMissing, load]);
  return { peaks: known, error: isMissing ? error : null, reload: load };
}

/** Every peak of a country on the map, the reached ones green, and a list of those still to reach. */
function CountryPeaks({ country, height, peaks, views, navigate, children }: {
  country: string; height: number | null; peaks: Peak[] | undefined; views: Map<string, View>; navigate: (to: string) => void; children: ReactNode;
}) {
  const [listed, setListed] = useState(AT_ONCE);
  const shown = useMemo(() => ofHeight(peaks ?? [], height), [peaks, height]);
  const left = useMemo(() => stillToReach(shown), [shown]);
  const steps = useMemo(() => heightSteps(peaks ?? []), [peaks]);
  const open = useCallback((id: string) => navigate(countryPath(country, height, id)), [navigate, country, height]);
  return (
    <>
      <PageHead title="Summits" sub={peaks === undefined ? undefined : `${count(shown.length - left.length)} of ${count(shown.length)} reached in ${countryName(country)}`} />
      {children}
      {peaks !== undefined && (
        <>
          {steps.length > 0 && (
            <Chips<number | null>
              label="Height"
              value={height}
              choices={[{ value: null, label: 'Any height' }, ...steps.map((m) => ({ value: m, label: `${count(m)} m+` }))]}
              onChange={(value) => {
                setListed(AT_ONCE);
                navigate(countryPath(country, value));
              }}
            />
          )}
          {shown.length > 0 && <SummitsMap summits={shown} views={views} viewKey={country} onOpen={open} height={420} />}
          <h3>Still to reach</h3>
          <div className="card list" role="region" aria-label="Still to reach">
            {left.length === 0 && <p className="muted empty">{shown.length === 0 ? 'No peaks are known here.' : 'None: you reached them all.'}</p>}
            {left.slice(0, listed).map((p) => (
              <a
                key={p.id}
                className="r link"
                href={countryPath(country, height, p.id)}
                onClick={(e) => {
                  e.preventDefault();
                  open(p.id);
                }}
              >
                <div className="t">
                  <b>{p.name}</b>
                </div>
                <div className="end">{about(p)}</div>
              </a>
            ))}
          </div>
          {left.length > listed && (
            <button className="btn more" onClick={() => setListed(listed + AT_ONCE)}>
              Show more
            </button>
          )}
        </>
      )}
    </>
  );
}

function OpenedPeak({ peak }: { peak: Peak }) {
  const alone = useMemo(() => [peak], [peak]);
  return (
    <>
      <PageHead title={peak.name} sub={[about(peak), 'not reached yet'].filter((part) => part !== '').join(' · ')} />
      <SummitsMap summits={alone} onOpen={stay} height={320} />
      <OnOpenStreetMap id={peak.id} />
      <Credit />
    </>
  );
}

const stay = () => {};

function OnOpenStreetMap({ id }: { id: string }) {
  return (
    <p>
      <a href={`https://www.openstreetmap.org/${id}`} target="_blank" rel="noreferrer">
        On OpenStreetMap ↗
      </a>
    </p>
  );
}

function OpenedSummit({ summit, navigate }: { summit: VisitedSummit; navigate: (to: string) => void }) {
  const alone = useMemo(() => [summit], [summit]);
  return (
    <>
      <PageHead title={summit.name} sub={[about(summit), times(summit.visitCount)].filter((part) => part !== '').join(' · ')} />
      <SummitsMap summits={alone} onOpen={stay} height={260} />
      <div className="card list" role="region" aria-label="Visits">
        {summit.visits.map((v) => {
          const to = `/activities?activity=${encodeURIComponent(v.activity.id)}`;
          return (
            <a
              key={v.activity.id}
              className="r link"
              href={to}
              onClick={(e) => {
                e.preventDefault();
                navigate(to);
              }}
            >
              <div className="t">
                <b>{v.activity.name}</b>
                <span>
                  {sportName(v.activity.sport)} {v.isFirst && <Pill tone="ok">first time</Pill>}
                </span>
              </div>
              <div className="end">{date(v.reachedAt)}</div>
            </a>
          );
        })}
      </div>
      <OnOpenStreetMap id={summit.id} />
      <Credit />
    </>
  );
}

/** The map; with `views` it starts where it was left under that key. */
function SummitsMap({ summits, onOpen, height, views, viewKey = '' }: { summits: (VisitedSummit | Peak)[]; onOpen: (id: string) => void; height: number; views?: Map<string, View>; viewKey?: string }) {
  const load = useCallback<LoadMap>(
    async () => {
      const { showSummits } = await import('../activities/trackMap.ts');
      const places = summits.map((s) => ({ ...s, isReached: 'isReached' in s ? s.isReached : true }));
      return (container, onFailed) =>
        showSummits(container, places, { view: views?.get(viewKey) ?? null, onOpen, onLeave: (view) => void views?.set(viewKey, view) }, onFailed);
    },
    [summits, onOpen, views, viewKey],
  );
  return <MapBox load={load} height={height} label="Map of the summits" fallback={<p className="muted">The map can't be shown now.</p>} />;
}

/** Activities where the hub knows no peak around: a country is probably missing from the setting. */
function WithoutPeaks({ status, navigate }: { status: SummitsStatus; navigate: (to: string) => void }) {
  const activities = status.activitiesWithoutPeaksAround;
  if (status.countries.length === 0 || activities.length === 0) return null;
  return (
    <details className="card">
      <summary>{activities.length === 1 ? '1 activity was' : `${count(activities.length)} activities were`} where the hub knows no peaks</summary>
      <p className="muted">Their country is probably not among those whose peaks are read ({status.countries.map((c) => c.country).join(', ')}).</p>
      <div className="rows">
        {activities.map((a) => {
          const to = `/activities?activity=${encodeURIComponent(a.id)}`;
          return (
            <a
              key={a.id}
              className="r link"
              href={to}
              onClick={(e) => {
                e.preventDefault();
                navigate(to);
              }}
            >
              <div className="t">
                <b>{a.name}</b>
              </div>
              <div className="end">{date(a.startedAt)}</div>
            </a>
          );
        })}
      </div>
    </details>
  );
}

function Credit() {
  return (
    <p className="muted credit">
      Peaks: ©{' '}
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
        OpenStreetMap contributors
      </a>
    </p>
  );
}

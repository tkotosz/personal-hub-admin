import type { Coordinate, Focus, OnMap, Tap } from '@tkotosz/adventure-kit/map';
import { count } from '@tkotosz/adventure-kit/words';
import { useMemo, useState, type ReactNode } from 'react';
import { PlaceDays } from '../explore/PlaceDays.tsx';
import { dayText } from '../explore/places.ts';
import { useKept } from '../explore/useKept.ts';
import { MAP_PATHS } from '../mapPage/addresses.ts';
import { useOnMap } from '../mapPage/onMap.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { Back, Chips, ErrorNote, PageHead } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import {
  asPeak, countryName, countryPath, heightSteps, ignorePhotos, inOrder, isByPhoto, loadPeaks, loadSummits, newPerYear, ofHeight, stillToReach, summitPath, withPeak, withSummit, yearOf,
  type DeniedSummit, type Order, type Peak, type SummitsStatus, type VisitedSummit,
} from './api.ts';
import { about } from './SummitsReached.tsx';

const ORDERS: { value: Order; label: string }[] = [
  { value: 'newest', label: 'Newest' },
  { value: 'highest', label: 'Highest' },
  { value: 'visits', label: 'Most visited' },
];

/** How many peaks still to reach are listed at once. */
const AT_ONCE = 50;

/** How close the map comes to an opened one: its neighbors stay in sight. */
const OPENED_ZOOM = 12.5;

const date = (moment: string) => new Date(moment).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const times = (n: number) => (n === 1 ? '1 visit' : `${count(n)} visits`);

/** `437 m · 3 visits`, `612 m · pass · 1 visit, by photo`. */
const visitsText = (summit: VisitedSummit) => [about(summit), `${times(summit.dayCount)}${isByPhoto(summit) ? ', by photo' : ''}`].filter((part) => part !== '').join(' · ');

const placeOf = (peak: Peak): Coordinate => [peak.longitude, peak.latitude];

/**
 * Summits: the peaks and passes the activities and the photos reached, on the map and as a list (`?order=`, `?year=`: the ones new in it);
 * every peak of a country with those still to reach (`?country=HU`, `&height=500`: of at least that many meters); and an
 * opened one (`&summit=<id>`) with the days there, the others of its list still on the map.
 */
export function SummitsPage({ token, search, navigate, onSessionExpired }: PageProps) {
  const { value: loaded, error, reload, keep } = useKept('summits', () => loadSummits(token), onSessionExpired);
  const code = search.get('country') ?? '';
  const country = /^[A-Z]{2}$/.test(code) ? code : null;
  const ofCountry = usePeaks(token, country, onSessionExpired);

  // ---- what is listed
  const order = ORDERS.find((o) => o.value === search.get('order'))?.value ?? 'newest';
  const year = /^\d{4}$/.test(search.get('year') ?? '') ? Number(search.get('year')) : null;
  const height = heightIn(search);
  const all = loaded?.summits;
  const reached = useMemo(() => (year === null ? all : all?.filter((s) => yearOf(s) === year)), [all, year]);
  const shown = useMemo(() => inOrder(reached ?? [], order), [reached, order]);
  // Kept here and not with the list: coming back from a peak neither sorts tens of thousands again nor shortens the list.
  const highEnough = useMemo(() => ofCountry.peaks && ofHeight(ofCountry.peaks, height), [ofCountry.peaks, height]);
  const left = useMemo(() => stillToReach(highEnough ?? []), [highEnough]);
  const [longer, setLonger] = useState({ list: '', count: AT_ONCE });
  const list = countryPath(country ?? '', height);

  // ---- the opened one
  const openedId = search.get('summit');
  const summit = useMemo(() => all?.find((s) => s.id === openedId), [all, openedId]);
  const denied = useMemo(() => loaded?.denied.find((s) => s.id === openedId), [loaded, openedId]);
  const peak = useMemo(
    () => (summit !== undefined ? asPeak(summit) : denied !== undefined ? { ...asPeak(denied), isReached: false } : ofCountry.peaks?.find((p) => p.id === openedId)),
    [summit, denied, ofCountry.peaks, openedId],
  );
  const isLooking = openedId !== null && peak === undefined && (all === undefined || (country !== null && ofCountry.peaks === undefined));

  // ---- the map
  const listed = useMemo(() => (country === null ? reached?.map(asPeak) : highEnough), [country, reached, highEnough]);
  const hasFailed = (country === null ? error : ofCountry.error) !== null;
  const content = useMemo<OnMap | null>(() => {
    // after a failure what was there before would pass for what was asked for
    if (listed === undefined && peak === undefined && !hasFailed) return null;
    return { summits: { peaks: withPeak(listed ?? [], peak), marked: peak?.id ?? null } };
  }, [listed, peak, hasFailed]);
  const focus = useMemo<Focus | null>(() => {
    if (peak !== undefined) return { key: `summit ${peak.id}`, points: [placeOf(peak)], maxZoom: OPENED_ZOOM };
    if (isLooking || listed === undefined || listed.length === 0) return null;
    return { key: country === null ? `reached ${year ?? ''}` : `peaks ${country}`, points: listed.map(placeOf) };
  }, [peak, isLooking, listed, country, year]);
  const pathTo = (id: string) => (country === null ? summitPath(id, year) : countryPath(country, height, id));
  const onTap = (tap: Tap) => {
    // while another country loads, the peaks of the one before are still there
    if (tap.on === 'summits' && content !== null && tap.ids[0] !== openedId) navigate(pathTo(tap.ids[0]));
  };
  useOnMap(content, focus, onTap);

  /** A country's peaks say of each whether it is reached, so they are asked for again too. */
  const saidOtherwise = (now: VisitedSummit | DeniedSummit) => {
    keep((before) => withSummit(before, now));
    if (country !== null) void ofCountry.reload();
  };

  if (openedId !== null) {
    return (
      <>
        <Back to={country === null ? reachedPath('newest', year) : list} label={country === null ? 'Summits' : countryName(country)} navigate={navigate} />
        <ErrorNote message={error} onRetry={() => void reload()} />
        <ErrorNote message={ofCountry.error} onRetry={() => void ofCountry.reload()} />
        {all !== undefined && peak !== undefined && (
          <Opened key={peak.id} peak={peak} explored={summit ?? denied} token={token} navigate={navigate} onSessionExpired={onSessionExpired} onSaid={saidOtherwise} />
        )}
        {!isLooking && peak === undefined && <p className="error" role="alert">{country === null ? 'Not a summit you reached.' : 'Not a peak the hub knows here.'}</p>}
      </>
    );
  }

  const countries = (loaded?.summitsStatus.countries ?? []).map((c) => ({ value: c.country, label: countryName(c.country) })).sort((a, b) => a.label.localeCompare(b.label));
  const places = countries.length > 0 && (
    <Chips<string | null> label="Show" value={country} choices={[{ value: null, label: 'Reached' }, ...countries]} onChange={(value) => navigate(value === null ? MAP_PATHS.summits : countryPath(value))} />
  );
  if (country !== null) {
    return (
      <div className="summits">
        <CountryPeaks
          country={country}
          height={height}
          peaks={ofCountry.peaks}
          shownCount={highEnough?.length ?? 0}
          left={left}
          atOnce={longer.list === list ? longer.count : AT_ONCE}
          onMore={(count) => setLonger({ list, count })}
          navigate={navigate}
        >
          <ErrorNote message={error} onRetry={() => void reload()} />
          <ErrorNote message={ofCountry.error} onRetry={() => void ofCountry.reload()} />
          {places}
        </CountryPeaks>
        <Credit />
      </div>
    );
  }

  const show = (next: { order?: Order; year?: number | null }) => {
    const wanted = { order, year, ...next };
    navigate(reachedPath(wanted.order, wanted.year));
  };
  const years = newPerYear(all ?? []);

  return (
    <div className="summits">
      <PageHead title="Summits" sub={all === undefined ? undefined : `${count(all.length)} reached, ${times(all.reduce((sum, s) => sum + s.dayCount, 0))}`} />
      <ErrorNote message={error} onRetry={() => void reload()} />
      {loaded !== undefined && all !== undefined && (
        <>
          {loaded.summitsStatus.countries.length === 0 && (
            <p className="page-note">No peaks are known yet: they come from OpenStreetMap for the countries in the server's settings, within an hour or two.</p>
          )}
          {places}
          {(years.length > 1 || year !== null) && (
            <Chips
              label="New in"
              value={year}
              choices={[{ value: null, label: 'All' }, ...years.map((y) => ({ value: y.year, label: `${y.year} · ${y.count} new` }))]}
              onChange={(value) => show({ year: value })}
            />
          )}
          {all.length > 0 && <Chips label="Order" value={order} choices={ORDERS} onChange={(value) => show({ order: value })} />}
          <div className="card list" role="region" aria-label="Every summit">
            {shown.length === 0 && <p className="muted empty">No summits{year === null ? ' yet' : ` new in ${year}`}.</p>}
            {shown.map((s) => (
              <a
                key={s.id}
                className="r link"
                href={pathTo(s.id)}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(pathTo(s.id));
                }}
              >
                <div className="t">
                  <b>{s.name}</b>
                  <span>{visitsText(s)}</span>
                </div>
                <div className="end">{dayText(s.firstDay)}</div>
              </a>
            ))}
          </div>
          <Denied summits={loaded.denied} navigate={navigate} />
          <WithoutPeaks status={loaded.summitsStatus} navigate={navigate} />
          <Credit />
        </>
      )}
    </div>
  );
}

/** The least height asked for in the address; null: any. */
const heightIn = (search: URLSearchParams): number | null => (/^\d{1,4}$/.test(search.get('height') ?? '') ? Number(search.get('height')) : null);

/** The reached ones in an order, and only those new in a year. */
function reachedPath(order: Order, year: number | null): string {
  const query = new URLSearchParams();
  if (order !== 'newest') query.set('order', order);
  if (year !== null) query.set('year', String(year));
  return query.size === 0 ? MAP_PATHS.summits : `${MAP_PATHS.summits}?${query}`;
}

/** The peaks of a country; undefined until they are there, and not those of the country before. */
function usePeaks(token: string, country: string | null, onSessionExpired: () => void) {
  const { value, isOld, error, reload } = useKept(`peaks ${country}`, () => loadPeaks(token, country ?? ''), onSessionExpired, country !== null);
  return { peaks: isOld ? undefined : value, error: country === null ? null : error, reload };
}

/** A country's peaks: how many are reached, the choice of the height, and a list of those still to reach. */
function CountryPeaks({ country, height, peaks, shownCount, left, atOnce, onMore, navigate, children }: {
  country: string; height: number | null; peaks: Peak[] | undefined; shownCount: number; left: Peak[]; atOnce: number; onMore: (count: number) => void; navigate: (to: string) => void; children: ReactNode;
}) {
  const steps = useMemo(() => heightSteps(peaks ?? []), [peaks]);
  return (
    <>
      <PageHead title="Summits" sub={peaks === undefined ? undefined : `${count(shownCount - left.length)} of ${count(shownCount)} reached in ${countryName(country)}`} />
      {children}
      {peaks !== undefined && (
        <>
          {steps.length > 0 && (
            <Chips<number | null>
              label="Height"
              value={height}
              choices={[{ value: null, label: 'Any height' }, ...steps.map((m) => ({ value: m, label: `${count(m)} m+` }))]}
              onChange={(value) => navigate(countryPath(country, value))}
            />
          )}
          <h3>Still to reach</h3>
          <div className="card list" role="region" aria-label="Still to reach">
            {left.length === 0 && <p className="muted empty">{shownCount === 0 ? 'No peaks are known here.' : 'None: you reached them all.'}</p>}
            {left.slice(0, atOnce).map((p) => (
              <a
                key={p.id}
                className="r link"
                href={countryPath(country, height, p.id)}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(countryPath(country, height, p.id));
                }}
              >
                <div className="t">
                  <b>{p.name}</b>
                </div>
                <div className="end">{about(p)}</div>
              </a>
            ))}
          </div>
          {left.length > atOnce && (
            <button className="btn more" onClick={() => onMore(atOnce + AT_ONCE)}>
              Show more
            </button>
          )}
        </>
      )}
    </>
  );
}

/** A peak or pass opened, reached or not. */
function Opened({ peak, explored, token, navigate, onSessionExpired, onSaid }: {
  peak: Peak; explored: VisitedSummit | DeniedSummit | undefined; token: string; navigate: (to: string) => void; onSessionExpired: () => void; onSaid: (now: VisitedSummit | DeniedSummit) => void;
}) {
  const isReached = explored !== undefined && explored.firstDay !== null;
  return (
    <>
      <PageHead title={peak.name} sub={isReached ? visitsText(explored) : [about(explored ?? peak), 'not reached yet'].filter((part) => part !== '').join(' · ')} />
      {explored !== undefined && <WasNotThere summit={explored} token={token} onSessionExpired={onSessionExpired} onSaid={onSaid} />}
      {isReached && <PlaceDays key={`${explored.ignoresPhotos}`} place={{ at: 'summit', id: peak.id }} filter={{}} token={token} navigate={navigate} onSessionExpired={onSessionExpired} />}
      <OnOpenStreetMap id={peak.id} />
      <Credit />
    </>
  );
}

function OnOpenStreetMap({ id }: { id: string }) {
  return (
    <p>
      <a href={`https://www.openstreetmap.org/${id}`} target="_blank" rel="noreferrer">
        On OpenStreetMap ↗
      </a>
    </p>
  );
}

/** A photo can have a wrong position: of a summit only photos reached the owner can say that they were not there, and take it back. */
function WasNotThere({ summit, token, onSessionExpired, onSaid }: { summit: VisitedSummit | DeniedSummit; token: string; onSessionExpired: () => void; onSaid: (now: VisitedSummit | DeniedSummit) => void }) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  if (!summit.ignoresPhotos && !isByPhoto(summit)) return null;
  const say = async (ignore: boolean) => {
    if (busy) return;
    const said = await run(() => ignorePhotos(token, summit.id, ignore));
    if (succeeded(said) && said?.summit) onSaid(said.summit);
  };
  return (
    <div className="page-note was-not-there">
      <span role="status">{summit.ignoresPhotos ? 'You said you were not there, so its photos do not count.' : 'Only the position of a photo says you were here.'}</span>
      {/* never disabled: it would lose the focus */}
      <button className="btn small" aria-disabled={busy} onClick={() => void say(!summit.ignoresPhotos)}>
        {summit.ignoresPhotos ? 'Take it back' : 'I was not there'}
      </button>
      <ErrorNote message={error} />
    </div>
  );
}

/** The summits only photos put the owner on, and they said otherwise. */
function Denied({ summits, navigate }: { summits: DeniedSummit[]; navigate: (to: string) => void }) {
  if (summits.length === 0) return null;
  return (
    <details className="card">
      <summary>{summits.length === 1 ? '1 summit' : `${count(summits.length)} summits`} you said you were not on</summary>
      <div className="rows">
        {summits.map((s) => (
          <a
            key={s.id}
            className="r link"
            href={summitPath(s.id)}
            onClick={(e) => {
              e.preventDefault();
              navigate(summitPath(s.id));
            }}
          >
            <div className="t">
              <b>{s.name}</b>
            </div>
            <div className="end">{about(s)}</div>
          </a>
        ))}
      </div>
    </details>
  );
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

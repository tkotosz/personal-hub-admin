import { useCallback, useEffect, useMemo, useState } from 'react';
import type { PageProps } from '../shell/Shell.tsx';
import { count, sportName } from '../ui/format.ts';
import { MapBox, type LoadMap } from '../ui/MapBox.tsx';
import { Back, Chips, ErrorNote, PageHead, Pill } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { inOrder, loadSummits, newPerYear, summitPath, yearOf, type Order, type Summit, type SummitsStatus, type VisitedSummit } from './api.ts';
import { about } from './SummitsReached.tsx';

const ORDERS: { value: Order; label: string }[] = [
  { value: 'newest', label: 'Newest' },
  { value: 'highest', label: 'Highest' },
  { value: 'visits', label: 'Most visited' },
];

const date = (moment: string) => new Date(moment).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const times = (n: number) => (n === 1 ? '1 visit' : `${count(n)} visits`);

/**
 * Summits: the peaks and passes the activities reached, on a map and as a list (`?order=`, `?year=`:
 * the ones new in it), and an opened one (`?summit=<id>`) with its visits.
 */
export function SummitsPage({ token, search, navigate, onSessionExpired }: PageProps) {
  const { error, run } = useApi(onSessionExpired);
  const [loaded, setLoaded] = useState<{ summits: VisitedSummit[]; summitsStatus: SummitsStatus } | null>(null);
  const load = useCallback(() => run(async () => setLoaded(await loadSummits(token))), [run, token]);
  useEffect(() => void load(), [load]);

  const order = ORDERS.find((o) => o.value === search.get('order'))?.value ?? 'newest';
  const year = /^\d{4}$/.test(search.get('year') ?? '') ? Number(search.get('year')) : null;
  const all = loaded?.summits;
  const shown = useMemo(() => (all === undefined ? [] : inOrder(year === null ? all : all.filter((s) => yearOf(s) === year), order)), [all, order, year]);
  const open = useCallback((id: string) => navigate(summitPath(id)), [navigate]);

  const openedId = search.get('summit');
  if (openedId !== null) {
    const summit = all?.find((s) => s.id === openedId);
    return (
      <>
        <Back to="/summits" label="Summits" navigate={navigate} />
        <ErrorNote message={error} onRetry={() => void load()} />
        {all !== undefined && (summit === undefined ? <p className="error" role="alert">Not a summit you reached.</p> : <OpenedSummit summit={summit} navigate={navigate} />)}
      </>
    );
  }

  const show = (next: { order?: Order; year?: number | null }) => {
    const wanted = { order, year, ...next };
    const query = new URLSearchParams();
    if (wanted.order !== 'newest') query.set('order', wanted.order);
    if (wanted.year !== null) query.set('year', String(wanted.year));
    navigate(query.size === 0 ? '/summits' : `/summits?${query}`);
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
          {years.length > 1 && (
            <Chips
              label="New in"
              value={year}
              choices={[{ value: null, label: 'All' }, ...years.map((y) => ({ value: y.year, label: `${y.year} · ${y.count} new` }))]}
              onChange={(value) => show({ year: value })}
            />
          )}
          {shown.length > 0 && <SummitsMap summits={shown} onOpen={open} height={320} />}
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

function OpenedSummit({ summit, navigate }: { summit: VisitedSummit; navigate: (to: string) => void }) {
  const alone = useMemo(() => [summit], [summit]);
  const stay = useCallback(() => {}, []);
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
      <p>
        <a href={`https://www.openstreetmap.org/${summit.id}`} target="_blank" rel="noreferrer">
          On OpenStreetMap ↗
        </a>
      </p>
      <Credit />
    </>
  );
}

function SummitsMap({ summits, onOpen, height }: { summits: Summit[]; onOpen: (id: string) => void; height: number }) {
  const load = useCallback<LoadMap>(
    async () => {
      const { showSummits } = await import('../activities/trackMap.ts');
      return (container, onFailed) => showSummits(container, summits, onOpen, onFailed);
    },
    [summits, onOpen],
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

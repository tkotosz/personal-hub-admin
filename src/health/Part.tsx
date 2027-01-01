import { count } from '@tkotosz/adventure-kit/words';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { PageProps } from '../shell/Shell.tsx';
import { Chips, ErrorNote, Rows } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import type { HealthStatus, Page, Period } from './api.ts';
import { isRange, RANGES, rangeDay, type MeasureOf, type Range } from './chart.ts';
import { LineChart } from './LineChart.tsx';

export type PartProps = PageProps & {
  status: HealthStatus | null;
  /** Counts up with every sync that ended: what is shown is read again. */
  reads: number;
};

type Row = { key: string; title: string; sub: string; end: string };

/** What a part of the page is about: where it is read, and how its records are shown. */
export type Part<N, P> = {
  path: string;
  /** One of its records and several: `night`, `nights`. */
  words: [one: string, many: string];
  read: (token: string, after: string | null) => Promise<Page<N>>;
  trend: (token: string, by: Period, from: string | null) => Promise<P[]>;
  measures: Record<string, MeasureOf<P>>;
  /** The newest record in large, `recent` being the last three months by day. */
  latest: (record: N, recent: P[]) => ReactNode;
  row: (record: N) => Row;
};

/**
 * One part of Health, alike for each: the newest record, the course over time (`?range=3m|1y|all`),
 * and every record.
 */
export function PartView<N, P extends { startsOn: string }>({ part, token, search, navigate, onSessionExpired, status, reads }: PartProps & { part: Part<N, P> }) {
  const { busy, error, run } = useApi(onSessionExpired);
  const [page, setPage] = useState<Page<N> | null>(null);
  const [recent, setRecent] = useState<P[]>([]);
  // with the period it was read by: the last line stays until the next one is here, and its heading with it
  const [trend, setTrend] = useState<{ by: Period; points: P[] } | null>(null);
  const [measure, setMeasure] = useState(Object.keys(part.measures)[0]);
  const asked = search.get('range');
  const range: Range = isRange(asked) ? asked : '3m';
  const wanted = useRef(range);
  wanted.current = range;

  const reload = useCallback(
    () =>
      run(async () => {
        const [newest, days] = await Promise.all([part.read(token, null), part.trend(token, 'DAY', rangeDay('3m', new Date()))]);
        setPage(newest);
        setRecent(days);
      }),
    [run, token, part],
  );
  const reloadTrend = useCallback(
    () =>
      run(async () => {
        const { by } = RANGES[range];
        const points = await part.trend(token, by, rangeDay(range, new Date()));
        // another time may have been chosen while this one was read
        if (wanted.current === range) setTrend({ by, points });
      }),
    [run, token, part, range],
  );
  useEffect(() => void reload(), [reload, reads]);
  useEffect(() => void reloadTrend(), [reloadTrend, reads]);

  const loadMore = () =>
    run(async () => {
      if (page === null) return;
      const next = await part.read(token, page.pageInfo.endCursor);
      setPage({ ...next, nodes: [...page.nodes, ...next.nodes] });
    });

  const latest = page?.nodes[0];
  const drawn = part.measures[measure];
  return (
    <>
      <ErrorNote message={error} onRetry={() => void reload().then(() => reloadTrend())} />
      {page === null && error === null && <p className="muted">Loading…</p>}
      {page !== null && latest === undefined && status?.problem === null && (
        <p className="page-note">{status.historyRead ? `Garmin has no ${part.words[1]}.` : 'Nothing read from Garmin yet. The first sync brings the whole history.'}</p>
      )}
      {page !== null && latest !== undefined && (
        <>
          {part.latest(latest, recent)}
          <div className="chart-choices">
            <Chips label="Time" value={range} choices={(Object.keys(RANGES) as Range[]).map((value) => ({ value, label: RANGES[value].label }))} onChange={(value) => navigate(`${part.path}?range=${value}`)} />
            <Chips label="Measure" value={measure} choices={Object.entries(part.measures).map(([value, { label }]) => ({ value, label }))} onChange={setMeasure} />
          </div>
          <section className="card" aria-label="Over time">
            <h3 style={{ marginTop: 0 }}>
              {drawn.label}, {drawn.unit}, {{ DAY: 'by day', WEEK: 'average of each week', MONTH: 'average of each month' }[trend?.by ?? RANGES[range].by]}
            </h3>
            {trend === null ? <p className="muted empty">Loading…</p> : <LineChart points={trend.points} by={trend.by} measure={drawn} />}
          </section>

          <h3>
            Every {part.words[0]} ({count(page.totalCount)})
          </h3>
          <section className="card list" aria-label={`Every ${part.words[0]}`}>
            <Rows empty="None" rows={page.nodes.map(part.row)} />
            {page.pageInfo.hasNextPage && (
              <button className="btn more" disabled={busy} onClick={() => void loadMore()}>
                Load more
              </button>
            )}
          </section>
        </>
      )}
    </>
  );
}

/** The newest record: its main number, when it was, and what else belongs to it. */
export function Latest({ number, sub, stats }: { number: string; sub: string; stats: { value: string | null; label: string }[] }) {
  return (
    <section className="card latest-health" aria-label="Latest">
      <div>
        <div className="number">{number}</div>
        <div className="muted">{sub}</div>
      </div>
      <div className="stats">
        {stats.map(
          ({ value, label }) =>
            value !== null && (
              <div key={label}>
                <b>{value}</b>
                <span>{label}</span>
              </div>
            ),
        )}
      </div>
    </section>
  );
}

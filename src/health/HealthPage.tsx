import { useCallback, useEffect, useState } from 'react';
import type { PageProps } from '../shell/Shell.tsx';
import { count, when } from '../ui/format.ts';
import { shortDay } from '../ui/days.ts';
import { Chips, ErrorNote, PageHead, Rows } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { getHealth, getTrend, moreWeighIns, syncHealth, type HealthStatus, type TrendPoint, type WeighIn, type WeighInPage } from './api.ts';
import { isRange, kilograms, MEASURES, monthChange, RANGES, rangeStart, signed, type Measure, type Range } from './chart.ts';
import { WeightChart } from './WeightChart.tsx';

/** What a weigh-in has besides the weight, in one line. */
const details = (w: WeighIn): string =>
  [
    w.bodyFatPercent === null ? '' : `fat ${w.bodyFatPercent.toFixed(1)}%`,
    w.muscleMassKilograms === null ? '' : `muscle ${kilograms(w.muscleMassKilograms)}`,
    w.bodyWaterPercent === null ? '' : `water ${w.bodyWaterPercent.toFixed(1)}%`,
    w.boneMassKilograms === null ? '' : `bone ${kilograms(w.boneMassKilograms)}`,
  ]
    .filter((part) => part !== '')
    .join(' · ');

/**
 * Weight: the latest weigh-in, the course over time (`?range=3m|1y|all`), and every weigh-in. They
 * come from Garmin by themselves; "Sync now" asks for them at once.
 */
export function HealthPage({ token, search, navigate, onSessionExpired }: PageProps) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [status, setStatus] = useState<HealthStatus | null>(null);
  const [page, setPage] = useState<WeighInPage | null>(null);
  const [recent, setRecent] = useState<TrendPoint[]>([]);
  const [trend, setTrend] = useState<TrendPoint[] | null>(null);
  const [measure, setMeasure] = useState<Measure>('weight');
  const asked = search.get('range');
  const range: Range = isRange(asked) ? asked : '3m';

  const reload = useCallback(
    () =>
      run(async () => {
        const [health, days] = await Promise.all([getHealth(token), getTrend(token, 'DAY', rangeStart('3m', new Date()))]);
        setStatus(health.healthStatus);
        setPage(health.weighIns);
        setRecent(days);
      }),
    [run, token],
  );
  const reloadTrend = useCallback(() => run(async () => setTrend(await getTrend(token, RANGES[range].by, rangeStart(range, new Date())))), [run, token, range]);
  useEffect(() => void reload(), [reload]);
  useEffect(() => void reloadTrend(), [reloadTrend]);

  // The worker takes a sync asked for within seconds: look until it is done, then draw what came.
  const waiting = status?.syncAsked ?? false;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => void reload().then(() => reloadTrend()), 5000);
    return () => clearInterval(timer);
  }, [waiting, reload, reloadTrend]);

  const sync = async () => {
    const answer = await run(() => syncHealth(token, false));
    if (succeeded(answer) && answer?.status) setStatus(answer.status);
  };
  const loadMore = () =>
    run(async () => {
      if (page === null) return;
      const next = await moreWeighIns(token, page.pageInfo.endCursor);
      setPage({ ...next, nodes: [...page.nodes, ...next.nodes] });
    });

  const latest = page?.nodes[0];
  const change = monthChange(recent);
  return (
    <>
      <PageHead title="Weight" sub={page === null ? 'Loading…' : `${count(page.totalCount)} weigh-ins from Garmin`}>
        <button className="btn" disabled={busy || waiting || status === null} onClick={() => void sync()}>
          {waiting ? 'Syncing…' : 'Sync now'}
        </button>
      </PageHead>
      <ErrorNote message={error} onRetry={() => void reload().then(() => reloadTrend())} />
      {status?.problem && (
        <p className="card status-line" role="status">
          <span>
            <b className="bad">{status.problem.message}.</b> {status.problem.whatToDo}
          </span>
        </p>
      )}
      {page?.nodes.length === 0 && status?.problem === null && (
        <p className="page-note">{status.historyRead ? 'Garmin has no weigh-ins.' : 'Nothing read from Garmin yet. The first sync brings the whole history.'}</p>
      )}

      {latest !== undefined && (
        <>
          <section className="card latest-weight" aria-label="Latest">
            <div>
              <div className="number">{kilograms(latest.weightKilograms)}</div>
              <div className="muted">
                {shortDay(latest.day)}
                {change !== null && ` · ${signed(change)} kg in 4 weeks`}
              </div>
            </div>
            <div className="stats">
              {latest.bodyFatPercent !== null && <Stat value={`${latest.bodyFatPercent.toFixed(1)}%`} label="body fat" />}
              {latest.muscleMassKilograms !== null && <Stat value={kilograms(latest.muscleMassKilograms)} label="muscle" />}
              {latest.bodyWaterPercent !== null && <Stat value={`${latest.bodyWaterPercent.toFixed(1)}%`} label="water" />}
              {latest.boneMassKilograms !== null && <Stat value={kilograms(latest.boneMassKilograms)} label="bone" />}
              {latest.bmi !== null && <Stat value={latest.bmi.toFixed(1)} label="BMI" />}
            </div>
          </section>

          <div className="chart-choices">
            <Chips label="Time" value={range} choices={(Object.keys(RANGES) as Range[]).map((value) => ({ value, label: RANGES[value].label }))} onChange={(value) => navigate(`/weight?range=${value}`)} />
            <Chips label="Measure" value={measure} choices={(Object.keys(MEASURES) as Measure[]).map((value) => ({ value, label: MEASURES[value].label }))} onChange={setMeasure} />
          </div>
          <section className="card" aria-label="Over time">
            <h3 style={{ marginTop: 0 }}>
              {MEASURES[measure].label}, {MEASURES[measure].unit}, {{ DAY: 'by day', WEEK: 'average of each week', MONTH: 'average of each month' }[RANGES[range].by]}
            </h3>
            {trend === null ? <p className="muted empty">Loading…</p> : <WeightChart points={trend} by={RANGES[range].by} measure={measure} />}
          </section>

          <h3>Every weigh-in</h3>
          <section className="card list" aria-label="Weigh-ins">
            <Rows empty="None" rows={page!.nodes.map((w) => ({ key: w.id, title: kilograms(w.weightKilograms), sub: details(w) || 'weight only', end: `${shortDay(w.day)} ${w.day.slice(0, 4)}` }))} />
            {page!.pageInfo.hasNextPage && (
              <button className="btn more" disabled={busy} onClick={() => void loadMore()}>
                Load more
              </button>
            )}
          </section>
        </>
      )}
      {status?.lastSuccessAt && <p className="muted">Last read from Garmin: {when(status.lastSuccessAt)}</p>}
    </>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}

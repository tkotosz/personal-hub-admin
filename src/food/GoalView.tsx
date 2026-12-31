import { today } from '@tkotosz/adventure-kit/words';
import { useCallback, useEffect, useState } from 'react';
import { useAvailable } from '../available.ts';
import { getTrend, type TrendPoint } from '../health/api.ts';
import { monthChange, rangeDay, signed } from '../health/chart.ts';
import { WeightLine } from '../health/WeightLine.tsx';
import type { PageProps } from '../shell/Shell.tsx';
import { ErrorNote } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { getBurned, getDay, saveGoal, type Burned } from './api.ts';
import { goalText, targetOf } from './balance.ts';
import { kcalText } from './words.ts';

/** How much to eat a day: what the owner usually burns and their goal, beside the weight, which tells whether it holds. */
export function GoalView({ token, navigate, onSessionExpired }: PageProps) {
  const { queries } = useAvailable();
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [goal, setGoal] = useState<number | null>(null);
  const [wanted, setWanted] = useState(0);
  const [burned, setBurned] = useState<Burned | undefined>(undefined);
  const [weight, setWeight] = useState<TrendPoint[] | null>(null);
  const [hasBurned, hasWeight] = [queries.has('burnedDays'), queries.has('weightTrend')];

  const reload = useCallback(
    () =>
      run(async () => {
        const now = today();
        const [day, burnedDays] = await Promise.all([getDay(token, now), hasBurned ? getBurned(token, now, now) : []]);
        setBurned(burnedDays[0]);
        setGoal(day.eaten.goal);
        setWanted(day.eaten.goal);
        if (hasWeight) setWeight(await getTrend(token, 'DAY', rangeDay('3m', new Date())));
      }),
    [run, token, hasBurned, hasWeight],
  );
  useEffect(() => void reload(), [reload]);

  const save = async () => {
    if (succeeded(await run(() => saveGoal(token, wanted)))) setGoal(wanted);
  };
  const usual = burned?.usual ?? null;
  const target = targetOf(wanted, burned);
  const change = weight === null ? null : monthChange(weight);
  return (
    <>
      <ErrorNote message={error} onRetry={() => void reload()} />
      {goal === null && error === null && <p className="muted">Loading…</p>}
      {goal !== null && (
        <section className="card goal" aria-label="Target">
          <h2>To eat in a day</h2>
          <div className="number">{target === null ? 'Not known yet' : kcalText(target)}</div>
          <p className="muted">
            {usual === null
              ? 'It needs the calories burned on seven days of the last four weeks, from Garmin.'
              : `You burned ${kcalText(usual)} a day on average in the last four full weeks. It is worked out again every Monday.`}
          </p>
          <label>
            Goal: {goalText(wanted)}
            <input type="range" min={-500} max={500} step={50} value={wanted} onChange={(e) => setWanted(Number(e.target.value))} />
          </label>
          <button className="btn primary" disabled={busy || wanted === goal} onClick={() => void save()}>
            Save the goal
          </button>
        </section>
      )}
      {goal !== null && weight !== null && (
        <section className="card" aria-label="Weight">
          <div className="meal-head">
            <h2>Weight, 3 months</h2>
            {change !== null && <span className="muted">{signed(change)} kg in 4 weeks</span>}
            <button className="btn small" onClick={() => navigate('/weight')}>
              More
            </button>
          </div>
          <WeightLine points={weight} />
          <p className="muted empty">The scale has the last word: when it does not go as expected for a few weeks, change the goal, not what you enter.</p>
        </section>
      )}
    </>
  );
}

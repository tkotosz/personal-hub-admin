import { shortDay, today } from '@tkotosz/adventure-kit/words';
import { getHeartDays, getHeartTrend, getNights, getSleepTrend, getTrend, getWeighIns, type HeartDay, type HeartPoint, type Night, type SleepPoint, type TrendPoint, type WeighIn } from './api.ts';
import { HEART_MEASURES, kilograms, minutes, monthChange, signed, SLEEP_MEASURES, usual, WEIGHT_MEASURES } from './chart.ts';
import { Latest, type Part } from './Part.tsx';

const dated = (day: string): string => `${shortDay(day)} ${day.slice(0, 4)}`;
const joined = (parts: (string | null)[]): string => parts.filter((part) => part !== null).join(' · ');
/** A value written, or null when there is none. */
const written = (value: number | null, text: (value: number) => string): string | null => (value === null ? null : text(value));
const percent = (value: number): string => `${value.toFixed(1)}%`;

const weight: Part<WeighIn, TrendPoint> = {
  path: '/weight',
  words: ['weigh-in', 'weigh-ins'],
  read: getWeighIns,
  trend: getTrend,
  measures: WEIGHT_MEASURES,
  latest: (w, recent) => {
    const change = monthChange(recent);
    return (
      <Latest
        number={kilograms(w.weightKilograms)}
        sub={joined([shortDay(w.day), written(change, (c) => `${signed(c)} kg in 4 weeks`)])}
        stats={[
          { value: written(w.bodyFatPercent, percent), label: 'body fat' },
          { value: written(w.muscleMassKilograms, kilograms), label: 'muscle' },
          { value: written(w.bodyWaterPercent, percent), label: 'water' },
          { value: written(w.boneMassKilograms, kilograms), label: 'bone' },
          { value: written(w.bmi, (v) => v.toFixed(1)), label: 'BMI' },
        ]}
      />
    );
  },
  row: (w) => ({
    key: w.id,
    title: kilograms(w.weightKilograms),
    sub:
      joined([
        written(w.bodyFatPercent, (v) => `fat ${percent(v)}`),
        written(w.muscleMassKilograms, (v) => `muscle ${kilograms(v)}`),
        written(w.bodyWaterPercent, (v) => `water ${percent(v)}`),
        written(w.boneMassKilograms, (v) => `bone ${kilograms(v)}`),
      ]) || 'weight only',
    end: dated(w.day),
  }),
};

const sleep: Part<Night, SleepPoint> = {
  path: '/sleep',
  words: ['night', 'nights'],
  read: getNights,
  trend: getSleepTrend,
  measures: SLEEP_MEASURES,
  latest: (n, recent) => (
    <Latest
      number={minutes(n.asleepMinutes)}
      sub={joined([`${shortDay(n.day)}, ${n.bedtime} to ${n.wakeTime}`, written(usual(recent, SLEEP_MEASURES.asleep), (v) => `${SLEEP_MEASURES.asleep.text(v)} on average in 4 weeks`)])}
      stats={[
        { value: written(n.score, String), label: 'score' },
        { value: written(n.deepMinutes, minutes), label: 'deep' },
        { value: written(n.lightMinutes, minutes), label: 'light' },
        { value: written(n.remMinutes, minutes), label: 'REM' },
        { value: written(n.awakeMinutes, minutes), label: 'awake' },
        { value: n.napMinutes === 0 ? null : minutes(n.napMinutes), label: 'naps' },
      ]}
    />
  ),
  row: (n) => ({
    key: n.id,
    title: minutes(n.asleepMinutes),
    sub: joined([`${n.bedtime} to ${n.wakeTime}`, written(n.score, (v) => `score ${v}`), written(n.deepMinutes, (v) => `deep ${minutes(v)}`), written(n.remMinutes, (v) => `REM ${minutes(v)}`)]),
    end: dated(n.day),
  }),
};

const HRV_STATUS = { BALANCED: 'balanced', UNBALANCED: 'unbalanced', LOW: 'low', POOR: 'poor' };

const heart: Part<HeartDay, HeartPoint> = {
  path: '/heart',
  words: ['day', 'heart rates'],
  read: getHeartDays,
  trend: getHeartTrend,
  measures: HEART_MEASURES,
  latest: (d, recent) => (
    <Latest
      number={written(d.resting, HEART_MEASURES.resting.text) ?? '–'}
      sub={joined([`resting, ${d.day === today() ? 'today so far' : shortDay(d.day)}`, written(usual(recent, HEART_MEASURES.resting), (v) => `${Math.round(v)} on average in 4 weeks`)])}
      stats={[
        { value: String(d.lowest), label: 'lowest' },
        { value: String(d.highest), label: 'highest' },
        { value: written(d.hrv?.lastNight ?? null, HEART_MEASURES.hrv.text), label: 'variability last night' },
        { value: written(d.hrv?.weekly ?? null, HEART_MEASURES.hrv.text), label: d.hrv?.status ? `over the week, ${HRV_STATUS[d.hrv.status]}` : 'over the week' },
        { value: d.hrv === null || d.hrv.usualFrom === null || d.hrv.usualTo === null ? null : `${d.hrv.usualFrom} to ${d.hrv.usualTo} ms`, label: 'usual for you' },
      ]}
    />
  ),
  row: (d) => ({
    key: d.id,
    title: d.resting === null ? 'no resting heart rate' : `${d.resting} bpm resting`,
    sub: joined([`${d.lowest} to ${d.highest}`, written(d.hrv?.lastNight ?? null, (v) => `variability ${v} ms`)]),
    end: dated(d.day),
  }),
};

export const PARTS = { weight, sleep, heart };

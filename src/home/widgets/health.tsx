import { shortDay, today } from '@tkotosz/adventure-kit/words';
import { HEART_DAY, TREND_POINT, type HeartDay, type TrendPoint } from '../../health/api.ts';
import { isRange, kilograms, minutes, monthChange, RANGES, rangeStart, signed, type Range } from '../../health/chart.ts';
import { WeightLine } from '../../health/WeightLine.tsx';
import { Tile } from '../../ui/parts.tsx';
import { defineWidget } from '../widget.ts';

const rangeOf = (option: string | null): Range => (isRange(option) ? option : '3m');

export const healthWidgets = [
  defineWidget<{ weighIns: { nodes: { day: string; weightKilograms: number }[] }; weightTrend: TrendPoint[] }>({
    id: 'health.weight',
    service: 'health',
    title: 'Weight',
    description: 'The latest weigh-in and the change in 4 weeks',
    shape: 'tile',
    query: `query LatestWeight($from: DateTime) { weighIns(first: 1) { nodes { day weightKilograms } } weightTrend(by: DAY, from: $from) { ${TREND_POINT} } }`,
    variables: (_option, now) => ({ from: rangeStart('3m', now) }),
    draw: ({ weighIns, weightTrend }) => {
      const latest = weighIns.nodes[0];
      if (latest === undefined) return <Tile big="–" sub="no weigh-ins yet" />;
      const change = monthChange(weightTrend);
      return <Tile big={kilograms(latest.weightKilograms)} sub={change === null ? shortDay(latest.day) : `${signed(change)} kg in 4 weeks`} />;
    },
    link: () => '/weight',
  }),
  defineWidget<{ nights: { nodes: { day: string; asleepMinutes: number; score: number | null }[] }; heartDays: { nodes: HeartDay[] } }>({
    id: 'health.rest',
    service: 'health',
    title: 'Sleep and heart',
    description: 'How long you slept last night, and the resting heart rate',
    shape: 'tile',
    query: `query Rest { nights(first: 1) { nodes { day asleepMinutes score } } heartDays(first: 1) { nodes { ${HEART_DAY} } } }`,
    draw: ({ nights, heartDays }) => {
      const [night, day] = [nights.nodes[0], heartDays.nodes[0]];
      if (night === undefined) return <Tile big="–" sub="no nights yet" />;
      const resting = day === undefined || day.resting === null ? null : `${day.resting} bpm resting`;
      // the watch may not have sent last night's yet
      const when = night.day === today() ? null : shortDay(night.day);
      return <Tile big={minutes(night.asleepMinutes)} sub={[when, resting].filter((part) => part !== null).join(' · ') || 'last night'} />;
    },
    link: () => '/sleep',
  }),
  defineWidget<{ weightTrend: TrendPoint[] }>({
    id: 'health.trend',
    service: 'health',
    title: 'Weight over time',
    description: 'The weight as a line',
    shape: 'visual',
    options: (['3m', '1y', 'all'] as const).map((key) => ({ key, label: RANGES[key].label })),
    query: `query WeightOverTime($by: WeightTrendPeriod!, $from: DateTime) { weightTrend(by: $by, from: $from) { ${TREND_POINT} } }`,
    variables: (option, now) => ({ by: RANGES[rangeOf(option)].by, from: rangeStart(rangeOf(option), now) }),
    draw: ({ weightTrend }) => <WeightLine points={weightTrend} />,
    link: (option) => `/weight?range=${rangeOf(option)}`,
  }),
];

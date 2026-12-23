import { TREND_POINT, type TrendPoint } from '../../health/api.ts';
import { isRange, kilograms, monthChange, RANGES, rangeStart, signed, type Range } from '../../health/chart.ts';
import { WeightLine } from '../../health/WeightLine.tsx';
import { shortDay } from '../../ui/days.ts';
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

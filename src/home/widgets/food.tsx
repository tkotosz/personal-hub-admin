import { LunchRows } from '../../food/LunchRows.tsx';
import { orderedDaysQuery, orderedWindow, type OrderedDays } from '../../food/ordered.ts';
import { countPlanned, LunchTile, weeksQuery, type LunchAnswer } from '../../lunch/LunchTile.tsx';
import { defineWidget } from '../widget.ts';

export const foodWidgets = [
  defineWidget<OrderedDays>({
    id: 'food.lunch',
    service: 'food',
    title: 'Lunch',
    description: 'The dishes ordered for today, from 14:00 the next lunch',
    shape: 'list',
    query: orderedDaysQuery,
    variables: (_option, now) => orderedWindow(now),
    draw: (data, _option, now) => <LunchRows data={data} now={now} />,
    link: () => '/lunch',
  }),
  defineWidget<LunchAnswer>({
    // From when sync had the menus: saved layouts keep it by this id.
    id: 'sync.lunch',
    service: 'food',
    title: 'Tálválogató',
    description: 'Days planned from the next weekly lunch menu',
    shape: 'tile',
    query: weeksQuery,
    more: (data, ask) => countPlanned(data, ask),
    draw: (answer) => <LunchTile {...answer} />,
    link: () => '/lunch',
  }),
];

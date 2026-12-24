import { SessionExpired } from '../../api.ts';
import { BURNED, type Burned } from '../../food/api.ts';
import { CaloriesCard, type Calories } from '../../food/CaloriesCard.tsx';
import { LunchRows } from '../../food/LunchRows.tsx';
import { orderedDaysQuery, orderedWindow, type OrderedDays } from '../../food/ordered.ts';
import { countPlanned, LunchTile, weeksQuery, type LunchAnswer } from '../../lunch/LunchTile.tsx';
import { today } from '../../ui/days.ts';
import { defineWidget } from '../widget.ts';

export const foodWidgets = [
  defineWidget<Calories>({
    id: 'food.calories',
    service: 'food',
    title: 'Calories',
    description: 'What is left to eat today, what was eaten and burned so far',
    shape: 'visual',
    query: 'query CaloriesToday($day: String!) { foodDays(from: $day, through: $day) { day missing complete goal values { kcal protein carbohydrate fat } } foodOrderedDays(from: $day, through: $day) { kcal } }',
    variables: (_option, now) => ({ day: today(now) }),
    // what is burned is health's: without it the card says what was eaten
    more: async (data, ask, _option, queries) => {
      const day = data.foodDays[0]?.day;
      if (day === undefined || !queries.has('burnedDays')) return data;
      try {
        const answer = (await ask(`query BurnedToday($day: String!) { burnedDays(from: $day, through: $day) { ${BURNED} } }`, { day })) as { burnedDays: Burned[] };
        return { ...data, burned: answer.burnedDays[0] };
      } catch (error) {
        if (error instanceof SessionExpired) throw error;
        return data;
      }
    },
    draw: (data, _option, now) => <CaloriesCard data={data} now={now} />,
    link: () => '/food',
  }),
  defineWidget<OrderedDays>({
    id: 'food.lunch',
    service: 'food',
    title: 'Lunch',
    description: 'The dishes ordered for today, from 14:00 the next lunch',
    shape: 'list',
    query: orderedDaysQuery,
    variables: (_option, now) => orderedWindow(now),
    draw: (data, _option, now) => <LunchRows data={data} now={now} />,
    link: () => '/food/lunches',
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

import type { PageProps } from '../shell/Shell.tsx';
import { Chips, PageHead } from '../ui/parts.tsx';
import { DayView } from './DayView.tsx';
import { FoodsView } from './FoodsView.tsx';
import { GoalView } from './GoalView.tsx';
import { LunchesView } from './LunchesView.tsx';
import { WeeksView } from './WeeksView.tsx';

const CHOICES = [
  { value: '/food', label: 'Day' },
  { value: '/food/weeks', label: 'Weeks' },
  { value: '/food/lunches', label: 'Lunches' },
  { value: '/food/table', label: 'Foods' },
  { value: '/food/goal', label: 'Goal' },
];

export const isFoodPath = (path: string): boolean => CHOICES.some(({ value }) => value === path);

/** Food: what was eaten on a day (`?day=`) and in a week (`?week=`), every lunch ordered (`?lunch=` opens one), the owner's own table of foods, and how much they want to eat, each at an address of its own. */
export function FoodPage(props: PageProps) {
  const { path, navigate } = props;
  return (
    <>
      <PageHead title="Food" sub="Calories are estimates: compare weeks, not days">
        <a
          className="btn"
          href="/lunch"
          onClick={(e) => {
            e.preventDefault();
            navigate('/lunch');
          }}
        >
          Tálválogató
        </a>
      </PageHead>
      <Chips label="Part" value={path} choices={CHOICES} onChange={navigate} />
      {path === '/food' && <DayView {...props} />}
      {path === '/food/weeks' && <WeeksView {...props} />}
      {path === '/food/lunches' && <LunchesView {...props} />}
      {path === '/food/table' && <FoodsView {...props} />}
      {path === '/food/goal' && <GoalView {...props} />}
    </>
  );
}

import type { PageProps } from '../shell/Shell.tsx';
import { Chips, PageHead } from '../ui/parts.tsx';
import { DayView } from './DayView.tsx';
import { FoodsView } from './FoodsView.tsx';

const CHOICES = [
  { value: '/food', label: 'Day' },
  { value: '/food/table', label: 'Foods' },
];

export const isFoodPath = (path: string): boolean => CHOICES.some(({ value }) => value === path);

/** Food: what was eaten on a day (`?day=`), and the owner's own table of foods, each at an address of its own. */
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
      {path === '/food' ? <DayView {...props} /> : <FoodsView {...props} />}
    </>
  );
}

import { addDays, mondayOf, shortDay, today } from '@tkotosz/adventure-kit/words';
import { useCallback, useEffect, useState } from 'react';
import { useAvailable } from '../available.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { Bars, Chips, ErrorNote } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { getBurned, getDays } from './api.ts';
import { isDay } from './DayView.tsx';
import { forintsText, kcalText } from './words.ts';
import { weeksOf, windowOf, type FoodWeek, type WeekDay } from './weeks.ts';

type Measure = 'spent' | 'eaten';
const MEASURES: { value: Measure; label: string }[] = [
  { value: 'spent', label: 'Spent on lunch' },
  { value: 'eaten', label: 'Calories a day' },
];

/** One week (`?week=2027-01-04`, its Monday; this one without it), and the weeks before it as bars. */
export function WeeksView({ token, search, navigate, onSessionExpired }: PageProps) {
  const now = today();
  const thisWeek = mondayOf(now);
  const asked = search.get('week');
  const monday = isDay(asked) ? mondayOf(asked) : thisWeek;
  const hasBurned = useAvailable().queries.has('burnedDays');
  const { error, run } = useApi(onSessionExpired);
  const [weeks, setWeeks] = useState<FoodWeek[] | null>(null);
  const [measure, setMeasure] = useState<Measure>('spent');

  const reload = useCallback(
    () =>
      run(async () => {
        const { from, through } = windowOf(monday);
        const [days, burned] = await Promise.all([getDays(token, from, through), hasBurned ? getBurned(token, from, through) : []]);
        setWeeks(weeksOf(days.eaten, burned, days.ordered, now));
      }),
    [run, token, monday, hasBurned, now],
  );
  useEffect(() => void reload(), [reload]);

  const go = (to: string) => navigate(to === thisWeek ? '/food/weeks' : `/food/weeks?week=${to}`);
  // the last weeks stay until the next ones are here, so a week's numbers are never under another one's name
  const shown = weeks?.at(-1)?.monday === monday ? weeks : null;
  const week = shown?.at(-1);
  return (
    <>
      <div className="day-nav">
        <button className="btn" aria-label="The week before" onClick={() => go(addDays(monday, -7))}>
          ‹
        </button>
        <label>
          <b>{monday === thisWeek ? 'This week' : `${shortDay(monday)} to ${shortDay(addDays(monday, 6))}${monday.slice(0, 4) === now.slice(0, 4) ? '' : ` ${monday.slice(0, 4)}`}`}</b>
          <input type="date" aria-label="Week" value={monday} onChange={(e) => isDay(e.target.value) && go(mondayOf(e.target.value))} />
        </label>
        <button className="btn" aria-label="The week after" onClick={() => go(addDays(monday, 7))}>
          ›
        </button>
      </div>
      <ErrorNote message={error} onRetry={() => void reload()} />
      {shown === null && error === null && <p className="muted">Loading…</p>}
      {week !== undefined && (
        <>
          <WeekSum week={week} />
          <section className="card" aria-label="Days">
            {week.days.map((day) => (
              <button className="cat" key={day.day} onClick={() => navigate(day.day === now ? '/food' : `/food?day=${day.day}`)}>
                <span className="t">
                  <b>{day.day === now ? 'Today' : shortDay(day.day)}</b>
                  <span>{besideText(day)}</span>
                </span>
                <span className="go">{day.state === 'nothing' || day.state === 'to come' ? '' : kcalText(day.kcal)}</span>
              </button>
            ))}
          </section>
        </>
      )}
      {shown !== null && (
        <section className="card" aria-label="Weeks before">
          <h2>{shown.length} weeks</h2>
          <Chips label="What" value={measure} choices={MEASURES} onChange={setMeasure} />
          <Bars
            service="food"
            unit={measure === 'spent' ? 'Ft' : 'kcal'}
            values={shown.map((one) => one[measure] ?? 0)}
            labels={shown.map((one, i) => (i % 2 === shown.length % 2 ? '' : `${Number(one.monday.slice(8))}/${Number(one.monday.slice(5, 7))}`))}
          />
          <p className="muted empty">{measure === 'spent' ? `${forintsText(shown.reduce((all, one) => all + one.spent, 0))} in all` : 'Of the days with every meal entered'}</p>
        </section>
      )}
    </>
  );
}

/** What the week comes to. */
function WeekSum({ week }: { week: FoodWeek }) {
  const stats: [number | null, string][] = [
    [week.target, 'to eat'],
    [week.burned, 'burned'],
  ];
  return (
    <section className="card latest-health" aria-label="Week">
      <div>
        <div className="number">{week.eaten === null ? '–' : kcalText(week.eaten)}</div>
        <div className="muted">{week.eaten === null ? 'No day with every meal entered yet' : `eaten a day, on ${week.wholeDays} ${week.wholeDays === 1 ? 'day' : 'days'} with every meal entered`}</div>
      </div>
      <div className="stats">
        {stats.map(
          ([kcal, name]) =>
            kcal !== null && (
              <div key={name}>
                <b>{kcalText(kcal)}</b>
                <span>{name}</span>
              </div>
            ),
        )}
        {week.lunches > 0 && (
          <div>
            <b>{forintsText(week.spent)}</b>
            <span>{`${week.lunches} ${week.lunches === 1 ? 'lunch' : 'lunches'} ordered`}</span>
          </div>
        )}
      </div>
    </section>
  );
}

/** What is beside a day's calories: how much of the day they are, and what was burned. */
function besideText(day: WeekDay): string {
  if (day.state === 'to come') return 'to come';
  const known = { whole: day.target === null ? null : `${kcalText(day.target)} to eat`, partly: day.lunchOnly ? 'only the lunch is known' : 'not all entered', nothing: 'nothing entered' }[day.state];
  return [known, day.burned === null ? null : `${kcalText(day.burned)} burned`].filter((part) => part !== null).join(' · ');
}

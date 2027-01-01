import { count, day, hoursMinutes, isoWeek, km, monthName, sportName, startOf, when } from '@tkotosz/adventure-kit/words';
import { NO_FILTERS } from '../../activities/filters.ts';
import { townsAddress } from '../../explore/places.ts';
import { MAP_PATHS } from '../../mapPage/addresses.ts';
import { Bars, Pill, Rows, Tile, TrackLine } from '../../ui/parts.tsx';
import { defineWidget } from '../widget.ts';

type Latest = {
  id: string;
  name: string;
  sport: string;
  startedAt: string;
  durationSeconds: number;
  distanceMeters: number;
  elevationGainMeters: number | null;
  track: { points: { latitude: number | null; longitude: number | null }[] } | null;
};

/** Days in a row with an activity, up to today (or up to yesterday, when there is none today yet). */
export function streak(days: Set<string>, now: Date): number {
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!days.has(day(cursor))) cursor.setDate(cursor.getDate() - 1);
  let length = 0;
  while (days.has(day(cursor))) {
    length++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return length;
}

/** The Mondays of the last `weeks` weeks, the oldest first (this week's last). */
export function lastMondays(weeks: number, now: Date): Date[] {
  const monday = startOf('week', now);
  return Array.from({ length: weeks }, (_, i) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() - 7 * (weeks - 1 - i)));
}

export const activitiesWidgets = [
  defineWidget<{ activities: { nodes: Latest[] } }>({
    id: 'activities.latest',
    service: 'activities',
    title: 'Latest activity',
    description: 'The last activity with its track and numbers',
    shape: 'visual',
    query:
      'query LatestActivity { activities(first: 1) { nodes { id name sport startedAt durationSeconds distanceMeters elevationGainMeters track(maxPoints: 300) { points { latitude longitude } } } } }',
    draw: ({ activities }, _option, now) => {
      const a = activities.nodes[0];
      if (a === undefined) return <p className="muted empty">No activities yet</p>;
      return (
        <>
          <div className="line">
            <b>{a.name}</b> <span className="muted">· {when(a.startedAt, now)} · {sportName(a.sport)}</span>
          </div>
          <TrackLine points={a.track?.points ?? []} />
          <div className="stats">
            <div>
              <b>{km(a.distanceMeters)}</b>
              <span>distance</span>
            </div>
            <div>
              <b>{hoursMinutes(a.durationSeconds)}</b>
              <span>time</span>
            </div>
            {a.elevationGainMeters !== null && (
              <div>
                <b>{count(a.elevationGainMeters)} m</b>
                <span>climb</span>
              </div>
            )}
          </div>
        </>
      );
    },
    link: (_option, data) => (data?.activities.nodes[0] === undefined ? '/activities' : `/activities?activity=${data.activities.nodes[0].id}`),
  }),
  defineWidget<{ activityTotals: { count: number; distanceMeters: number }[] }>({
    id: 'activities.totals',
    service: 'activities',
    title: 'Totals',
    description: 'Distance this week or this month',
    shape: 'tile',
    options: [
      { key: 'week', label: 'This week' },
      { key: 'month', label: 'This month' },
    ],
    query: 'query ActivityTotals($from: DateTime!) { activityTotals(groupBy: ALL, from: $from) { count distanceMeters } }',
    variables: (option, now) => ({ from: startOf(option === 'month' ? 'month' : 'week', now).toISOString() }),
    draw: ({ activityTotals }, option, now) => {
      const total = activityTotals[0] ?? { count: 0, distanceMeters: 0 };
      const span = option === 'month' ? `in ${now.toLocaleDateString('en-GB', { month: 'long' })}` : 'this week';
      return <Tile big={km(total.distanceMeters)} sub={`${total.count} ${total.count === 1 ? 'activity' : 'activities'} ${span}`} />;
    },
    link: (option) => `/activities?from=${day(startOf(option === 'month' ? 'month' : 'week', new Date()))}`,
  }),
  // Its id is from before Explore had the summits, as the one below.
  defineWidget<{ exploreSummits: { name: string; firstDay: string | null }[] }>({
    id: 'activities.summits',
    service: 'activities',
    title: 'Summits',
    description: 'How many summits you reached, and the latest new one',
    shape: 'tile',
    query: 'query SummitCount { exploreSummits { name firstDay } }',
    draw: ({ exploreSummits }, _option, now) => {
      // the others are those the owner said they were not on
      const summits = exploreSummits.filter((s) => s.firstDay !== null);
      const fresh = summits.filter((s) => s.firstDay?.startsWith(`${now.getFullYear()}-`)).length;
      // The one reached first most recently is at the top.
      return <Tile big={count(summits.length)} sub={summits.length === 0 ? 'none reached yet' : `${fresh} new in ${now.getFullYear()} · latest ${summits[0].name}`} />;
    },
    link: () => MAP_PATHS.summits,
  }),
  // Its id is from before Explore had the towns; saved layouts name it so.
  defineWidget<{ exploreTowns: { name: string; visited: boolean; firstDay: string | null }[] }>({
    id: 'activities.towns',
    service: 'activities',
    title: 'Towns',
    description: 'How many towns and villages you were in, and the latest new one',
    shape: 'tile',
    query: 'query TownCount { exploreTowns { name visited firstDay } }',
    draw: ({ exploreTowns }, _option, now) => {
      // the others were only passed through
      const towns = exploreTowns.filter((t) => t.visited);
      const fresh = towns.filter((t) => t.firstDay?.startsWith(`${now.getFullYear()}-`)).length;
      // The one entered first most recently is at the top.
      return <Tile big={count(towns.length)} sub={towns.length === 0 ? 'none yet' : `${count(fresh)} new in ${now.getFullYear()} · latest ${towns[0].name}`} />;
    },
    link: () => townsAddress(NO_FILTERS),
  }),
  defineWidget<{ activityTotals: { key: string; distanceMeters: number }[] }>({
    id: 'activities.weeks',
    service: 'activities',
    title: 'Distance per week',
    description: 'The last 8 weeks as bars',
    shape: 'visual',
    query: 'query DistancePerWeek($from: DateTime!) { activityTotals(groupBy: WEEK, from: $from) { key distanceMeters } }',
    variables: (_option, now) => ({ from: lastMondays(8, now)[0].toISOString() }),
    draw: ({ activityTotals }, _option, now) => {
      const mondays = lastMondays(8, now);
      const byWeek = new Map(activityTotals.map((t) => [t.key, t.distanceMeters]));
      const labels = mondays.map((m, i) => (i === mondays.length - 1 ? 'now' : i === 0 || m.getDate() <= 7 ? monthName(m.getMonth() + 1) : ''));
      return <Bars service="activities" unit="km" values={mondays.map((m) => (byWeek.get(isoWeek(m)) ?? 0) / 1000)} labels={labels} />;
    },
    link: () => '/activities',
  }),
  defineWidget<{ activities: { nodes: { startedAt: string }[] } }>({
    id: 'activities.streak',
    service: 'activities',
    title: 'Streak',
    description: 'Days in a row with an activity',
    shape: 'tile',
    // From the last 60 days' activities (at most 100): the activities service sums by week at the finest.
    query: 'query ActivityStreak($from: DateTime!) { activities(first: 100, from: $from) { nodes { startedAt } } }',
    variables: (_option, now) => ({ from: new Date(now.getFullYear(), now.getMonth(), now.getDate() - 60).toISOString() }),
    draw: ({ activities }, _option, now) => {
      const days = new Set(activities.nodes.map((a) => day(new Date(a.startedAt))));
      const length = streak(days, now);
      const lastMonth = [...days].filter((d) => d > day(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30))).length;
      return <Tile big={`${length} ${length === 1 ? 'day' : 'days'}`} sub={`${lastMonth} active days in 30`} />;
    },
    link: () => '/activities',
  }),
  defineWidget<{ garminStatus: { keySet: boolean; keyExpiresAt: string | null; lastSyncAt: string | null; lastSyncError: string | null } }>({
    id: 'activities.sync',
    service: 'activities',
    title: 'Sync',
    description: 'Whether Garmin sync runs',
    shape: 'tile',
    query: 'query ActivitySync { garminStatus { keySet keyExpiresAt lastSyncAt lastSyncError } }',
    draw: ({ garminStatus: g }, _option, now) => {
      if (!g.keySet) return <Tile small big={<Pill tone="bad">No key</Pill>} sub="enter the Garmin key" />;
      if (g.lastSyncError !== null) return <Tile small big={<Pill tone="bad">Failing</Pill>} sub={g.lastSyncError} />;
      const key = g.keyExpiresAt === null ? '' : ` · key until ${new Date(g.keyExpiresAt).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}`;
      return <Tile small big="Synced" sub={`${g.lastSyncAt === null ? 'not yet' : when(g.lastSyncAt, now)}${key}`} />;
    },
    link: () => '/activities',
  }),
  defineWidget<{ activities: { nodes: { id: string; name: string; sport: string; startedAt: string; distanceMeters: number }[] } }>({
    id: 'activities.recent',
    service: 'activities',
    title: 'Recent activities',
    description: 'The last few activities',
    shape: 'list',
    query: 'query RecentActivities { activities(first: 4) { nodes { id name sport startedAt distanceMeters } } }',
    draw: ({ activities }, _option, now) => (
      <Rows
        empty="No activities yet"
        rows={activities.nodes.map((a) => ({ key: a.id, to: `/activities?activity=${a.id}`, title: a.name, sub: `${sportName(a.sport)} · ${km(a.distanceMeters)}`, end: when(a.startedAt, now) }))}
      />
    ),
    link: () => '/activities',
  }),
];

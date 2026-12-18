import { matterTags, type MatterStatus } from '../../matters/api.ts';
import { addDays, countdown, shortDay, today } from '../../matters/format.ts';
import { Pill, Rows, Tile } from '../../ui/parts.tsx';
import { when } from '../../ui/format.ts';
import { defineWidget } from '../widget.ts';

type Time = { kind: 'AT' | 'DEADLINE' | 'NONE'; date: string | null; time: string | null };
const HEAT = { hot: 'bad', warm: 'warn', calm: 'ok' } as const;
const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const weekday = (day: string) => WEEKDAY[new Date(`${day}T12:00:00`).getDay()];

type Tagged = { id: string; title: string; status: MatterStatus; time: Time; nextOccurrence: string | null };
type Matches = { findMatters: { nodes: Tagged[]; pageInfo: { hasNextPage: boolean; endCursor: string | null } } };
const taggedQuery = `query MattersByTag($tag: String!, $after: String) {
  findMatters(tag: $tag, first: 100, after: $after) {
    nodes { id title status time { kind date time } nextOccurrence }
    pageInfo { hasNextPage endCursor }
  }
}`;
const day = (m: Tagged) => m.nextOccurrence ?? m.time.date;
const order = (m: Tagged) => [m.time.kind === 'DEADLINE' ? 0 : 1, day(m) ?? '9999', m.time.time ?? ''].join('/');

export const mattersWidgets = [
  defineWidget<Matches>({
    id: 'matters.tag',
    service: 'matters',
    title: 'Matters by tag',
    description: 'Choose a tag to see open matters, nearest deadlines first',
    shape: 'list',
    loadOptions: async token => (await matterTags(token)).map(tag => tag.name),
    query: taggedQuery,
    variables: option => ({ tag: option }),
    persist: false,
    // Search includes closed matters and orders by last edit. Read every page before ranking.
    more: async (data, ask, tag) => {
      const nodes = [...data.findMatters.nodes];
      let { pageInfo } = data.findMatters;
      const seen = new Set<string>();
      while (pageInfo.hasNextPage) {
        const after = pageInfo.endCursor;
        if (!after || seen.has(after)) throw new Error('Invalid matter cursor');
        seen.add(after);
        const page = await ask(taggedQuery, { tag, after }) as Matches;
        nodes.push(...page.findMatters.nodes);
        pageInfo = page.findMatters.pageInfo;
      }
      return { findMatters: { nodes, pageInfo } };
    },
    draw: ({ findMatters }) => (
      <Rows empty="No open matters with this tag" rows={findMatters.nodes
        .filter(m => m.status === 'OPEN')
        .sort((a, b) => order(a).localeCompare(order(b)))
        .slice(0, 5)
        .map(m => {
          const date = day(m);
          return {
            key: m.id,
            to: `/matters/${m.id}`,
            title: m.title,
            sub: date ? [m.time.kind === 'DEADLINE' ? 'Due' : '', shortDay(date), m.time.time].filter(Boolean).join(' ') : 'No date',
          };
        })} />
    ),
    link: option => `/matters/search?tag=${encodeURIComponent(option ?? '')}`,
  }),
  defineWidget<{ agenda: { date: string; matter: { id: string; title: string; time: Time } }[] }>({
    id: 'matters.due',
    service: 'matters',
    title: 'Due',
    description: 'Matters due today or in the next 7 days',
    shape: 'list',
    options: [
      { key: 'today', label: 'Today' },
      { key: 'week', label: 'Next 7 days' },
    ],
    query: 'query MattersDue($from: String!, $to: String!) { agenda(from: $from, to: $to) { date matter { id title time { kind date time } } } }',
    variables: (option, now) => ({ from: today(now), to: option === 'week' ? addDays(today(now), 6) : today(now) }),
    draw: ({ agenda }, option) => (
      <Rows
        empty={option === 'week' ? 'Nothing in the next 7 days' : 'Nothing due today'}
        rows={agenda.slice(0, 5).map((e) => ({
          key: `${e.matter.id}-${e.date}`,
          to: `/matters/${e.matter.id}`,
          title: e.matter.title,
          sub: e.matter.time.kind === 'DEADLINE' ? 'Deadline' : e.matter.time.time === null ? 'All day' : 'At a time',
          end: option === 'week' ? `${weekday(e.date)}${e.matter.time.time === null ? '' : ` ${e.matter.time.time}`}` : (e.matter.time.time ?? 'today'),
        }))}
      />
    ),
    link: () => '/matters',
  }),
  defineWidget<{ radar: { id: string; title: string; time: Time }[] }>({
    id: 'matters.radar',
    service: 'matters',
    title: 'Radar',
    description: 'Deadlines by urgency',
    shape: 'list',
    query: 'query MattersRadar { radar { id title time { kind date time } } }',
    draw: ({ radar }, _option, now) => (
      <Rows
        empty="No deadlines"
        rows={radar.slice(0, 4).map((m) => {
          const c = m.time.date === null ? null : countdown(m.time.date, today(now));
          return { key: m.id, to: `/matters/${m.id}`, title: m.title, sub: c?.text ?? 'No day', end: c === null ? undefined : <Pill tone={HEAT[c.heat]}>{c.heat === 'hot' ? 'soon' : c.heat === 'warm' ? 'this week' : 'later'}</Pill> };
        })}
      />
    ),
    link: () => '/matters',
  }),
  defineWidget<{ recentMatters: { id: string; time: Time }[] }>({
    id: 'matters.open',
    service: 'matters',
    title: 'Open matters',
    description: 'How many matters are open',
    shape: 'tile',
    // The open matters themselves (at most 100): the matters service has no count of its own.
    query: 'query MattersOpen { recentMatters(first: 100) { id time { kind date time } } }',
    draw: ({ recentMatters }) => {
      const deadlines = recentMatters.filter((m) => m.time.kind === 'DEADLINE').length;
      const collecting = recentMatters.filter((m) => m.time.kind === 'NONE').length;
      return <Tile big={recentMatters.length >= 100 ? '100+' : recentMatters.length} sub={`${deadlines} with a deadline · ${collecting} without a time`} />;
    },
    link: () => '/matters',
  }),
  defineWidget<{ closedMatters: { nodes: { id: string; title: string; outcome: string | null; closedAt: string | null; touchedAt: string }[] } }>({
    id: 'matters.closed',
    service: 'matters',
    title: 'Recently closed',
    description: 'Matters closed lately, with their outcome',
    shape: 'list',
    query: 'query MattersClosed { closedMatters(first: 4) { nodes { id title outcome closedAt touchedAt } } }',
    draw: ({ closedMatters }, _option, now) => (
      <Rows
        empty="Nothing closed yet"
        rows={closedMatters.nodes.map((m) => ({ key: m.id, to: `/matters/${m.id}`, title: m.title, sub: m.outcome ?? 'Over', end: when(m.closedAt ?? m.touchedAt, now) }))}
      />
    ),
    link: () => '/matters/closed',
  }),
  defineWidget<{ shelf: { nodes: { id: string; title: string; itemCount: number }[]; totalCount: number } }>({
    id: 'matters.shelf',
    service: 'matters',
    title: 'Shelf',
    description: 'Matters without a time, collecting things',
    shape: 'list',
    query: 'query MattersShelf { shelf(first: 4) { nodes { id title itemCount } totalCount } }',
    draw: ({ shelf }) => (
      <Rows
        empty="The shelf is empty"
        rows={shelf.nodes.map((m) => ({ key: m.id, to: `/matters/${m.id}`, title: m.title, sub: `${m.itemCount} ${m.itemCount === 1 ? 'thing' : 'things'}` }))}
      />
    ),
    link: () => '/matters',
  }),
];

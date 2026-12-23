import { STATUS_TEXT, type RunStatus } from '../../automations/api.ts';
import { AGENDA, distance, nextOpen, timeOf, whenText, type AgendaEntry } from '../../automations/agenda.ts';
import { reminderLink } from '../../automations/reminders.ts';
import { addDays, today } from '../../ui/days.ts';
import { Pill, Rows, Tile } from '../../ui/parts.tsx';
import { when } from '../../ui/format.ts';
import { failedText, gather, waitingRows, type Waiting } from '../../decisions/waiting.ts';
import { defineWidget } from '../widget.ts';

const WEEK_MS = 7 * 86_400_000;
const TONE: Record<RunStatus, 'ok' | 'warn' | 'bad' | 'plain'> = {
  UNCERTAIN: 'warn',
  RUNNING: 'plain',
  WAITING: 'plain',
  SUCCEEDED: 'ok',
  STOPPED: 'plain',
  FAILED: 'bad',
  CANCELLED: 'plain',
  TIMED_OUT: 'bad',
};

type Runs = { nodes: { startedAt: string }[] };
type Agenda = { automationAgenda: { nodes: AgendaEntry[] } };

export const automationsWidgets = [
  defineWidget<Waiting>({
    id: 'automations.decisions',
    service: 'automations',
    title: 'To decide',
    description: 'How many things wait for your decision, and the first of them',
    shape: 'list',
    // Every service that has something to decide is asked in the second step, each on its own.
    query: 'query DecisionsWaiting { automationDecisions(status: OPEN, first: 1) { totalCount } }',
    more: (_data, ask, _option, queries) => gather(ask, queries),
    draw: (waiting) => {
      const rows = waitingRows(waiting);
      return (
        <>
          {waiting.total > 0 && <Tile big={waiting.total} sub={waiting.total === 1 ? 'waits for you' : 'wait for you'} />}
          {(rows.length > 0 || waiting.failed.length === 0) && <Rows empty="Nothing waits for you" rows={rows.slice(0, 3)} />}
          {waiting.failed.length > 0 && <p className="muted empty">{failedText(waiting.failed)}</p>}
        </>
      );
    },
    link: () => '/decisions',
  }),
  defineWidget<Agenda>({
    id: 'automations.due',
    service: 'automations',
    title: 'Due',
    description: 'Reminders for today or the next 7 days, and overdue ones',
    shape: 'list',
    options: [
      { key: 'today', label: 'Today' },
      { key: 'week', label: 'Next 7 days' },
    ],
    query: AGENDA,
    variables: (option, now) => ({ from: today(now), to: option === 'week' ? addDays(today(now), 7) : today(now) }),
    draw: ({ automationAgenda }, option, now) => (
      <Rows
        empty={option === 'week' ? 'Nothing in the next 7 days' : 'Nothing due today'}
        rows={nextOpen(automationAgenda.nodes)
          .slice(0, 5)
          .map((r) => {
            const { text, tone } = distance(r.date, today(now));
            return {
              key: r.id,
              to: reminderLink(r.id),
              title: r.title,
              sub: whenText(r),
              end: tone === 'bad' ? <Pill tone="bad">{text}</Pill> : tone === 'warn' ? (timeOf(r.definition) ?? text) : text,
            };
          })}
      />
    ),
    link: () => '/reminders',
  }),
  defineWidget<Agenda>({
    id: 'automations.upcoming',
    service: 'automations',
    title: 'Coming up',
    description: 'The next five reminders after today',
    shape: 'list',
    // The first 100 days of reminders within a year hold the next five, unless some repeat daily.
    query: AGENDA,
    variables: (_option, now) => ({ from: today(now), to: addDays(today(now), 364) }),
    draw: ({ automationAgenda }, _option, now) => (
      <Rows
        empty="Nothing in the next 12 months"
        rows={nextOpen(automationAgenda.nodes)
          .filter((r) => r.date > today(now))
          .slice(0, 5)
          .map((r) => ({ key: r.id, to: reminderLink(r.id), title: r.title, sub: whenText(r), end: distance(r.date, today(now)).text }))}
      />
    ),
    link: () => '/reminders',
  }),
  defineWidget<{ automationRuns: { nodes: { id: string; ruleName: string; status: RunStatus; startedAt: string; error: string | null }[] } }>({
    id: 'automations.runs',
    service: 'automations',
    title: 'Recent runs',
    description: 'What your rules did lately',
    shape: 'list',
    query: 'query RecentRuns { automationRuns(first: 4) { nodes { id ruleName status startedAt error } } }',
    draw: ({ automationRuns }, _option, now) => (
      <Rows
        empty="No runs yet"
        rows={automationRuns.nodes.map((r) => ({
          key: r.id,
          to: `/automations?run=${r.id}`,
          title: r.ruleName,
          sub: <Pill tone={TONE[r.status]}>{STATUS_TEXT[r.status]}</Pill>,
          end: when(r.startedAt, now),
        }))}
      />
    ),
    link: () => '/automations?tab=runs',
  }),
  defineWidget<{ failed: Runs; timedOut: Runs; automationRules: { nodes: { enabled: boolean }[] } }>({
    id: 'automations.failed',
    service: 'automations',
    title: 'Failed runs',
    description: 'Runs that failed this week',
    shape: 'tile',
    query:
      'query FailedRuns { failed: automationRuns(status: FAILED, first: 50) { nodes { startedAt } } timedOut: automationRuns(status: TIMED_OUT, first: 50) { nodes { startedAt } } automationRules(first: 100) { nodes { enabled } } }',
    draw: ({ failed, timedOut, automationRules }, _option, now) => {
      const recent = [...failed.nodes, ...timedOut.nodes].filter((r) => now.getTime() - new Date(r.startedAt).getTime() < WEEK_MS).length;
      const on = automationRules.nodes.filter((r) => r.enabled).length;
      return <Tile big={recent === 0 ? recent : <span className="bad">{recent}</span>} sub={`this week · ${on} ${on === 1 ? 'rule' : 'rules'} on`} />;
    },
    link: () => '/automations?tab=runs&status=FAILED',
  }),
];

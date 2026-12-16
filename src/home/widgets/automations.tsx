import { STATUS_TEXT, type RunStatus } from '../../automations/api.ts';
import { Pill, Rows, Tile } from '../../ui/parts.tsx';
import { when } from '../../ui/format.ts';
import { defineWidget } from '../widget.ts';

const WEEK_MS = 7 * 86_400_000;
const TONE: Record<RunStatus, 'ok' | 'warn' | 'bad' | 'plain'> = {
  RUNNING: 'plain',
  WAITING: 'plain',
  SUCCEEDED: 'ok',
  STOPPED: 'plain',
  FAILED: 'bad',
  CANCELLED: 'plain',
  TIMED_OUT: 'bad',
};

type Runs = { nodes: { startedAt: string }[] };

export const automationsWidgets = [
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

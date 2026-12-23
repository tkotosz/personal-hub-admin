import type { RoomKey } from './data.ts';
import { roomOf } from './places.ts';

/** The run of a rule, as far as the workshop acts it out. Its texts are plain texts. */
export type Run = {
  id: string;
  rule: string;
  /** What started it: an event, the clock, or a button. */
  by: 'event' | 'clock' | 'manual';
  /** The room that event came from. */
  from: RoomKey | null;
  /** Whether it waited or paused on its way. */
  waited: boolean;
  /** What it did: notified over the broker, or told a service directly (`to`, when that has a place in the tower). */
  actions: Action[];
  result: 'done' | 'nothing' | 'failed' | 'running';
  why: string | null;
  startedAt: string;
};
export type Action = { kind: 'notify' } | { kind: 'direct'; tool: string; to: RoomKey | null };

export type RunAnswer = {
  id: string;
  ruleName: string;
  status: string;
  error: string | null;
  trigger: unknown;
  snapshot: unknown;
  startedAt: string;
  steps: { stepId: string; kind: string; status: string }[];
};
export const RUN = 'id ruleName status error trigger snapshot startedAt steps { stepId kind status }';

/** Tools that only look something up change nothing: the workshop does not show them. */
const LOOKS_UP = /(^|_)(get|list|find|search|read|show|browse|check|load)(_|$)/;
/** The room of the service a tool belongs to, by the words in its name. */
const TOOL_ROOMS: [RegExp, RoomKey][] = [
  [/mail/, 'mail'],
  [/bill|statement/, 'bills'],
  [/item|purchase|inventory/, 'inventory'],
  [/memor|brain|coupon/, 'brain'],
  [/activit/, 'activities'],
  [/share/, 'shares'],
  [/file/, 'files'],
];
export const roomOfTool = (tool: string): RoomKey | null => TOOL_ROOMS.find(([words]) => words.test(tool))?.[1] ?? null;

const field = (value: unknown, name: string): unknown => (typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[name] : undefined);

export function runOf({ id, ruleName, status, error, trigger, snapshot, startedAt, steps }: RunAnswer): Run {
  const kind = field(trigger, 'kind');
  const type = field(trigger, 'type');
  const written = field(snapshot, 'steps');
  const toolOf = (stepId: string) => {
    const step = (Array.isArray(written) ? written : []).find((one) => field(one, 'id') === stepId);
    const tool = field(step, 'call');
    return typeof tool === 'string' ? tool : null;
  };
  const actions = steps
    .filter((step) => step.status === 'DONE')
    .flatMap((step): Action[] => {
      if (['notify', 'reminder', 'ask'].includes(step.kind)) return [{ kind: 'notify' }];
      const tool = step.kind === 'call' ? toolOf(step.stepId) : null;
      return tool === null || LOOKS_UP.test(tool) ? [] : [{ kind: 'direct', tool, to: roomOfTool(tool) }];
    });
  const failed = ['FAILED', 'TIMED_OUT', 'UNCERTAIN'].includes(status);
  const running = ['RUNNING', 'WAITING'].includes(status);
  return {
    id,
    rule: ruleName,
    by: kind === 'schedule' ? 'clock' : kind === 'manual' ? 'manual' : 'event',
    from: typeof type === 'string' ? roomOf(type.split('.')[0]) : null,
    waited: steps.some((step) => step.kind === 'delay' || step.kind === 'wait'),
    actions,
    result: failed ? 'failed' : running ? 'running' : actions.length > 0 ? 'done' : 'nothing',
    why: failed ? (error ?? (status === 'TIMED_OUT' ? 'It took too long.' : 'It did not end well.')) : null,
    startedAt,
  };
}

import { graphql, type UserError } from '../api.ts';

/**
 * Decisions (the automations service): a question from a rule or an agent, with choices that carry
 * what they do. Only the owner answers, here; the answer runs the choice's actions at once. When
 * they fail, the question is open again and says why.
 */
export type DecisionStatus = 'OPEN' | 'ANSWERED' | 'EXPIRED' | 'WITHDRAWN';

/** One step of a choice, as it will run. */
export type Action = { kind: string; tool: string | null; destructive: boolean; details: unknown; conditions: unknown };
export type Choice = { index: number; label: string; actions: Action[] };

export type Decision = {
  id: string;
  question: string;
  text: string | null;
  link: string | null;
  /** The rule's name, or the agent's. */
  askedBy: string;
  ruleId: string | null;
  status: DecisionStatus;
  choices: Choice[];
  choice: number | null;
  comment: string | null;
  runId: string | null;
  /** Why it is open again. */
  error: string | null;
  askedAt: string;
  expiresAt: string | null;
  endedAt: string | null;
};

export type DecisionPayload = { decision: Decision | null; userErrors: UserError[] };

export const DECISION =
  'id question text link askedBy ruleId status choices { index label actions { kind tool destructive details conditions } } choice comment runId error askedAt expiresAt endedAt';

export async function getDecision(token: string, id: string): Promise<Decision | null> {
  return (await graphql<{ automationDecision: Decision | null }>(token, `query AutomationDecision($id: ID!) { automationDecision(id: $id) { ${DECISION} } }`, { id })).automationDecision;
}

/** The latest decisions that wait for nothing any more, the last asked first. */
export async function listDecided(token: string): Promise<Decision[]> {
  const data = await graphql<{ automationDecisions: { nodes: Decision[] } }>(token, `query DecidedDecisions { automationDecisions(first: 50) { nodes { ${DECISION} } } }`);
  return data.automationDecisions.nodes.filter((d) => d.status !== 'OPEN');
}

/** `buttonKey`: from a button of the notification, the key its link carries. */
export type Answer = { id: string; choice: number; comment?: string; buttonKey?: string };

export async function answerDecision(token: string, input: Answer): Promise<DecisionPayload> {
  return (
    await graphql<{ answerAutomationDecision: DecisionPayload }>(
      token,
      `mutation AnswerAutomationDecision($input: AnswerAutomationDecisionInput!) { answerAutomationDecision(input: $input) { decision { ${DECISION} } userErrors { path code message } } }`,
      { input },
    )
  ).answerAutomationDecision;
}

/** The brain's answer to a proposal it held: `choice` is one of the proposal's. */
export async function answerProposal(token: string, proposalId: string, choice: number): Promise<{ userErrors: UserError[] }> {
  return (
    await graphql<{ answerBrainProposal: { userErrors: UserError[] } }>(
      token,
      'mutation AnswerBrainProposal($input: AnswerBrainProposalInput!) { answerBrainProposal(input: $input) { userErrors { path code message } } }',
      { input: { proposalId, choice } },
    )
  ).answerBrainProposal;
}

export const decisionLink = (id: string) => `/decisions/${encodeURIComponent(id)}`;

export type DecisionRoute = { id: string; action: 'show' | 'answer' };

/** `/decisions/<id>[/answer]`, or null for any other path. */
export function decisionRoute(path: string): DecisionRoute | null {
  const match = /^\/decisions\/([^/]+)(\/answer)?\/?$/.exec(path);
  if (match === null) return null;
  try {
    return { id: decodeURIComponent(match[1]!), action: match[2] === undefined ? 'show' : 'answer' };
  } catch {
    return null;
  }
}

/** What an action does, in words; the tool or what it is given says the rest. */
const DOES: Record<string, string> = {
  call: 'Runs',
  notify: 'Sends you a notification',
  reminder: 'Sets a reminder',
  delay: 'Waits a while',
  wait: 'Waits for something to happen',
  check: 'Goes on only if',
  stop: 'Stops here',
};
export const actionText = (action: Pick<Action, 'kind' | 'tool'>): string => `${DOES[action.kind] ?? action.kind}${action.tool === null ? '' : ` ${action.tool}`}`;

/** Everything an action is given, a line for each value, nothing left out or cut: the owner approves exactly this. */
export function actionDetails(details: unknown): [string, string][] {
  if (details === null || details === undefined) return [];
  if (typeof details !== 'object') return [['', String(details)]];
  const entries = Object.entries(details);
  return entries.map(([name, value]) => [Array.isArray(details) ? '' : name, typeof value === 'string' ? value : JSON.stringify(value, null, 2)]);
}

export const isDestructive = (choice: Choice): boolean => choice.actions.some((a) => a.destructive);

/** What an answer led to, for a decision that no longer waits. */
export function outcome({ status, choice, choices }: Pick<Decision, 'status' | 'choice' | 'choices'>): string {
  if (status === 'ANSWERED') return choices.find((c) => c.index === choice)?.label ?? 'Answered';
  return { OPEN: 'Waits for you', EXPIRED: 'Not answered in time', WITHDRAWN: 'Taken back' }[status];
}

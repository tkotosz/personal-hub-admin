import { parseDocument, stringify } from 'yaml';
import { graphql, type UserError } from '../api.ts';

/**
 * The automations service: the owner's rules ("when this happens, do that") and their runs. A
 * rule's document is JSON ({ trigger, steps }); this app shows and edits it as YAML.
 */
export type TriggerKind = 'EVENT' | 'SCHEDULE' | 'MANUAL';
export type RunStatus = 'UNCERTAIN' | 'RUNNING' | 'WAITING' | 'SUCCEEDED' | 'STOPPED' | 'FAILED' | 'CANCELLED' | 'TIMED_OUT';
export type StepStatus = 'DONE' | 'SKIPPED' | 'WAITING' | 'STOPPED' | 'FAILED';

export type RuleSummary = {
  id: string;
  name: string;
  document: unknown;
  triggerKind: TriggerKind;
  triggerEvent: string | null;
  enabled: boolean;
  pausedReason: string | null;
  notifyOnFailure: boolean;
  updatedAt: string;
};

export type RunSummary = {
  id: string;
  ruleId: string;
  ruleName: string;
  status: RunStatus;
  startedAt: string;
  finishedAt: string | null;
  resumeAt: string | null;
  error: string | null;
};

export type Page<T> = { nodes: T[]; pageInfo: { hasNextPage: boolean; endCursor: string | null }; totalCount: number };

export type Rule = RuleSummary & { createdAt: string; runs: Page<RunSummary> };

export type RunStep = {
  /** The step's id in the rule. */
  stepId: string;
  kind: string;
  status: StepStatus;
  inputs: unknown;
  result: unknown;
  error: string | null;
  attempts: number;
  startedAt: string;
  finishedAt: string | null;
};

export type Run = RunSummary & {
  rule: { id: string; name: string } | null;
  trigger: unknown;
  waitingFor: unknown;
  steps: RunStep[];
};

export type Catalog = {
  tools: { name: string; service: string; description: string; writes: boolean; destructive: boolean; inputs: { name: string; type: string; required: boolean }[] }[];
  events: string[];
};

const RULE = 'id name document triggerKind triggerEvent enabled pausedReason notifyOnFailure updatedAt';
const RUN = 'id ruleId ruleName status startedAt finishedAt resumeAt error';
const PAGE = 'pageInfo { hasNextPage endCursor } totalCount';
const ERRORS = 'userErrors { path code message }';

export async function listRules(token: string, after: string | null = null): Promise<Page<RuleSummary>> {
  const data = await graphql<{ automationRules: Page<RuleSummary> }>(
    token,
    `query AutomationRules($after: String) { automationRules(first: 100, after: $after) { nodes { ${RULE} } ${PAGE} } }`,
    { after },
  );
  return data.automationRules;
}

export async function getRule(token: string, id: string): Promise<Rule | null> {
  const data = await graphql<{ automationRule: Rule | null }>(
    token,
    `query AutomationRule($id: ID!) { automationRule(id: $id) { ${RULE} createdAt runs(first: 20) { nodes { ${RUN} } ${PAGE} } } }`,
    { id },
  );
  return data.automationRule;
}

/** The runs, newest first: every rule's, or one rule's; all of them, or those with one status. */
export async function listRuns(token: string, ruleId: string | null, after: string | null, status: RunStatus | null = null): Promise<Page<RunSummary>> {
  const data = await graphql<{ automationRuns: Page<RunSummary> }>(
    token,
    `query AutomationRuns($ruleId: ID, $status: AutomationRunStatus, $after: String) { automationRuns(ruleId: $ruleId, status: $status, first: 20, after: $after) { nodes { ${RUN} } ${PAGE} } }`,
    { ruleId, status, after },
  );
  return data.automationRuns;
}

export async function getRun(token: string, id: string): Promise<Run | null> {
  const data = await graphql<{ automationRun: Run | null }>(
    token,
    `query AutomationRun($id: ID!) { automationRun(id: $id) { ${RUN} rule { id name } trigger waitingFor
      steps { stepId kind status inputs result error attempts startedAt finishedAt } } }`,
    { id },
  );
  return data.automationRun;
}

export async function getCatalog(token: string): Promise<Catalog> {
  const data = await graphql<{ automationCatalog: Catalog }>(
    token,
    'query AutomationCatalog { automationCatalog { tools { name service description writes destructive inputs { name type required } } events } }',
  );
  return data.automationCatalog;
}

export type RulePayload = { rule: RuleSummary | null; userErrors: UserError[] };
export type RunPayload = { run: RunSummary | null; userErrors: UserError[] };

/**
 * For a run whose last step may or may not have been done: the owner looked, and says it was
 * (ACCEPT: the run goes on after it) or was not (RETRY: the step runs again).
 */
export async function resolveRun(token: string, id: string, decision: 'ACCEPT' | 'RETRY'): Promise<RunPayload> {
  return (
    await graphql<{ resolveAutomationRun: RunPayload }>(
      token,
      `mutation ResolveAutomationRun($id: ID!, $decision: AutomationResolution!) { resolveAutomationRun(id: $id, decision: $decision) { run { ${RUN} } userErrors { path code message } } }`,
      { id, decision },
    )
  ).resolveAutomationRun;
}

/** The question whose answer a run carries out; null for a run of a rule. */
export function decisionOf(trigger: unknown): string | null {
  const { kind, decisionId } = (trigger ?? {}) as { kind?: unknown; decisionId?: unknown };
  return kind === 'decision' && typeof decisionId === 'string' ? decisionId : null;
}

export type RuleInput = { name: string; document: Record<string, unknown>; notifyOnFailure: boolean };

export async function createRule(token: string, input: RuleInput): Promise<RulePayload> {
  const data = await graphql<{ createAutomationRule: RulePayload }>(
    token,
    `mutation CreateAutomationRule($input: CreateAutomationRuleInput!) { createAutomationRule(input: $input) { rule { ${RULE} } ${ERRORS} } }`,
    { input },
  );
  return data.createAutomationRule;
}

export async function updateRule(token: string, id: string, input: RuleInput): Promise<RulePayload> {
  const data = await graphql<{ updateAutomationRule: RulePayload }>(
    token,
    `mutation UpdateAutomationRule($input: UpdateAutomationRuleInput!) { updateAutomationRule(input: $input) { rule { ${RULE} } ${ERRORS} } }`,
    { input: { id, ...input } },
  );
  return data.updateAutomationRule;
}

type RuleMutation = 'enableAutomationRule' | 'disableAutomationRule' | 'deleteAutomationRule';

async function ruleMutation(token: string, name: RuleMutation, id: string): Promise<RulePayload> {
  const operation = name[0]!.toUpperCase() + name.slice(1);
  const data = await graphql<Record<string, RulePayload>>(
    token,
    `mutation ${operation}($id: ID!) { ${name}(id: $id) { rule { ${RULE} } ${ERRORS} } }`,
    { id },
  );
  return data[name]!;
}

export const enableRule = (token: string, id: string) => ruleMutation(token, 'enableAutomationRule', id);
export const disableRule = (token: string, id: string) => ruleMutation(token, 'disableAutomationRule', id);
export const deleteRule = (token: string, id: string) => ruleMutation(token, 'deleteAutomationRule', id);

export async function runRule(token: string, id: string, inputs: Record<string, unknown> | null): Promise<RunPayload> {
  const data = await graphql<{ runAutomationRule: RunPayload }>(
    token,
    `mutation RunAutomationRule($input: RunAutomationRuleInput!) { runAutomationRule(input: $input) { run { ${RUN} } ${ERRORS} } }`,
    { input: { id, inputs } },
  );
  return data.runAutomationRule;
}

/** What a new rule starts from: a rule run by hand that sends one notification. */
export const NEW_RULE_YAML = `trigger:
  manual: {}
steps:
  - id: hello
    notify:
      title: Hello
      text: A rule run by hand
`;

/** A stored document as YAML for the editor, keys in the order they were written, long texts not folded. */
export function documentToYaml(document: unknown): string {
  return stringify(document, { lineWidth: 0 });
}

export type ParsedMap = { ok: true; value: Record<string, unknown> } | { ok: false; message: string };

/**
 * YAML (or JSON, which is YAML too) from the editor as a map, keys in the order written. A syntax
 * error, or anything but a map, comes back as a message to show before anything is sent.
 */
export function parseYamlMap(text: string): ParsedMap {
  const document = parseDocument(text);
  const syntax = document.errors[0];
  if (syntax !== undefined) return { ok: false, message: syntax.message };
  const value: unknown = document.toJS();
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return { ok: false, message: 'It must be a map of names to values.' };
  return { ok: true, value: value as Record<string, unknown> };
}

/**
 * Where a user error points, readable: `["input","document","steps","2","inputs","id"]` becomes
 * `steps[2].inputs.id`. The mutation's `input` (and the `document` inside it) are left out; an
 * error about the whole input has no place ('').
 */
export function errorPlace(path: string[] | null): string {
  if (path === null) return '';
  let parts = path[0] === 'input' ? path.slice(1) : path;
  if (parts[0] === 'document' && parts.length > 1) parts = parts.slice(1);
  return parts.reduce(
    (place, part) =>
      /^\d+$/.test(part)
        ? `${place}[${part}]`
        : /^[A-Za-z_$][\w$]*$/.test(part)
          ? place === ''
            ? part
            : `${place}.${part}`
          : `${place}[${JSON.stringify(part)}]`,
    '',
  );
}

/** What starts a rule, in words: "on activities.activity.imported", "every day at 06:30", "by hand only". */
export function triggerText(rule: Pick<RuleSummary, 'triggerKind' | 'triggerEvent' | 'document'>): string {
  switch (rule.triggerKind) {
    case 'EVENT':
      return `on ${rule.triggerEvent ?? 'an event'}`;
    case 'MANUAL':
      return 'by hand only';
    case 'SCHEDULE': {
      const trigger = (rule.document as { trigger?: { schedule?: { every?: unknown; at?: unknown } } } | null)?.trigger;
      const every = trigger?.schedule?.every;
      const at = trigger?.schedule?.at;
      return typeof every === 'string' ? `every ${every}${typeof at === 'string' ? ` at ${at}` : ''}` : 'on a schedule';
    }
  }
}

/** A JSON value shown in the page: indented, or "—" when there is none. */
export function prettyJson(value: unknown): string {
  return value === null || value === undefined ? '—' : JSON.stringify(value, null, 2);
}

export const STATUS_TEXT: Record<RunStatus, string> = {
  UNCERTAIN: 'not known',
  RUNNING: 'running',
  WAITING: 'waiting',
  SUCCEEDED: 'succeeded',
  STOPPED: 'stopped',
  FAILED: 'failed',
  CANCELLED: 'canceled',
  TIMED_OUT: 'timed out',
};

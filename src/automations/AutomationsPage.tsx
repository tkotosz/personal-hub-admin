import { when } from '@tkotosz/adventure-kit/words';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { UserError } from '../api.ts';
import { decisionLink } from '../decisions/api.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { Back, Chips, ErrorNote, Facts, PageHead, Pill } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import {
  createRule,
  deleteRule,
  disableRule,
  documentToYaml,
  enableRule,
  errorPlace,
  getCatalog,
  getRule,
  getRun,
  listRules,
  listRuns,
  NEW_RULE_YAML,
  parseYamlMap,
  prettyJson,
  runRule,
  STATUS_TEXT,
  decisionOf,
  resolveRun,
  triggerText,
  updateRule,
  type Catalog,
  type Page,
  type Rule,
  type RuleSummary,
  type Run,
  type RunStatus,
  type RunSummary,
} from './api.ts';

const ruleLink = (id: string) => `/automations?rule=${encodeURIComponent(id)}`;
const runLink = (id: string) => `/automations?run=${encodeURIComponent(id)}`;
const at = (iso: string | null) => (iso === null ? null : new Date(iso).toLocaleString('en-GB'));

const TONE: Record<RunStatus, 'ok' | 'warn' | 'bad' | 'plain'> = {
  UNCERTAIN: 'warn',
  RUNNING: 'warn',
  WAITING: 'warn',
  SUCCEEDED: 'ok',
  STOPPED: 'plain',
  FAILED: 'bad',
  CANCELLED: 'plain',
  TIMED_OUT: 'bad',
};
const STATUS_CHOICES: { value: RunStatus | null; label: string }[] = [
  { value: null, label: 'All' },
  { value: 'FAILED', label: 'Failed' },
  { value: 'TIMED_OUT', label: 'Timed out' },
  { value: 'WAITING', label: 'Waiting' },
];

/**
 * Automations: the owner's rules ("when this happens, do that") and their runs. `?tab=runs` lists
 * the runs (`&status=` one status); `?rule=<id>` (or `?rule=new`) edits a rule, its document as
 * YAML; `?run=<id>` shows one run step by step (notifications link there).
 */
export function AutomationsPage(props: PageProps) {
  const { search, navigate } = props;
  const run = search.get('run');
  const rule = search.get('rule');
  if (run !== null) return <RunView key={run} {...props} id={run} />;
  if (rule !== null) return <RuleView key={rule} {...props} id={rule === 'new' ? null : rule} />;
  const tab = search.get('tab') === 'runs' ? 'runs' : 'rules';
  return (
    <>
      <PageHead title="Automations" sub="Rules: when this happens, do that. They run on the server, on an event, on a schedule or by hand.">
        <button className="btn primary" onClick={() => navigate('/automations?rule=new')}>
          New rule
        </button>
      </PageHead>
      <Chips
        label="Part"
        value={tab}
        choices={[
          { value: 'rules', label: 'Rules' },
          { value: 'runs', label: 'Runs' },
        ]}
        onChange={(next) => navigate(next === 'runs' ? '/automations?tab=runs' : '/automations')}
      />
      {tab === 'rules' ? <Rules {...props} /> : <Runs {...props} />}
    </>
  );
}

/** A link inside the app: opens with `navigate`, a plain link for a new tab. */
function Go({ to, navigate, className, children }: { to: string; navigate: (to: string) => void; className?: string; children: ReactNode }) {
  return (
    <a
      className={className}
      href={to}
      onClick={(e) => {
        e.preventDefault();
        navigate(to);
      }}
    >
      {children}
    </a>
  );
}

/** On or off: on starts it on its trigger, off only by hand. */
function OnOff({ rule, busy, onChange }: { rule: RuleSummary; busy: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="switch">
      <input type="checkbox" role="switch" checked={rule.enabled} disabled={busy} onChange={(e) => onChange(e.target.checked)} aria-label={`${rule.name} on`} /> On
    </label>
  );
}

/** Turns a rule on or off; the rule as it is now, or undefined when it did not go through. */
function useTurn(token: string, api: ReturnType<typeof useApi>) {
  const { run, succeeded } = api;
  return async (rule: RuleSummary, on: boolean): Promise<RuleSummary | undefined> => {
    const result = await run(() => (on ? enableRule(token, rule.id) : disableRule(token, rule.id)));
    return succeeded(result) && result?.rule ? result.rule : undefined;
  };
}

function Rules({ token, navigate, onSessionExpired }: PageProps) {
  const api = useApi(onSessionExpired);
  const { busy, error, run } = api;
  const [rules, setRules] = useState<RuleSummary[] | null>(null);
  const turn = useTurn(token, api);

  const reload = useCallback(() => run(async () => setRules((await listRules(token)).nodes)), [run, token]);
  useEffect(() => void reload(), [reload]);

  const onTurn = async (rule: RuleSummary, on: boolean) => {
    const changed = await turn(rule, on);
    if (changed !== undefined) setRules((all) => all?.map((r) => (r.id === changed.id ? changed : r)) ?? null);
  };

  return (
    <>
      <ErrorNote message={error} onRetry={rules === null ? () => void reload() : undefined} />
      {rules !== null && (
        <div className="card list" aria-label="Rules">
          {rules.length === 0 && <p className="muted empty">No rules yet.</p>}
          {rules.map((rule) => (
            <div key={rule.id} className="r">
              <Go to={ruleLink(rule.id)} navigate={navigate} className="t">
                <b>{rule.name}</b>
                <span>
                  {triggerText(rule)}
                  {rule.pausedReason !== null && ` · paused: ${rule.pausedReason}`}
                </span>
              </Go>
              <div className="end">
                <OnOff rule={rule} busy={busy} onChange={(on) => void onTurn(rule, on)} />
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function RunRows({ runs, navigate, showRule }: { runs: RunSummary[]; navigate: (to: string) => void; showRule: boolean }) {
  return (
    <>
      {runs.map((r) => (
        <Go key={r.id} to={runLink(r.id)} navigate={navigate} className="r link">
          <div className="t">
            <b>{showRule ? r.ruleName : `Run of ${at(r.startedAt)}`}</b>
            <span className={r.error === null ? undefined : 'bad'}>
              {r.error ?? (r.finishedAt !== null ? `finished ${when(r.finishedAt)}` : r.resumeAt !== null ? `goes on ${at(r.resumeAt)}` : 'not finished')}
            </span>
          </div>
          <div className="end">
            <Pill tone={TONE[r.status]}>{STATUS_TEXT[r.status]}</Pill> {showRule && when(r.startedAt)}
          </div>
        </Go>
      ))}
    </>
  );
}

function Runs({ token, search, navigate, onSessionExpired }: PageProps) {
  const { busy, error, run } = useApi(onSessionExpired);
  const status = (STATUS_CHOICES.find((c) => c.value !== null && c.value === search.get('status'))?.value ?? null) as RunStatus | null;
  const [page, setPage] = useState<Page<RunSummary> | null>(null);

  const reload = useCallback(() => run(async () => setPage(await listRuns(token, null, null, status))), [run, token, status]);
  useEffect(() => void reload(), [reload]);

  const loadMore = () =>
    run(async () => {
      if (page === null) return;
      const next = await listRuns(token, null, page.pageInfo.endCursor, status);
      setPage({ ...next, nodes: [...page.nodes, ...next.nodes] });
    });

  return (
    <>
      <Chips label="Status" value={status} choices={STATUS_CHOICES} onChange={(next) => navigate(next === null ? '/automations?tab=runs' : `/automations?tab=runs&status=${next}`)} />
      <ErrorNote message={error} onRetry={page === null ? () => void reload() : undefined} />
      {page !== null && (
        <div className="card list" aria-label="Runs">
          {page.nodes.length === 0 && <p className="muted empty">No runs like this in the last 30 days.</p>}
          <RunRows runs={page.nodes} navigate={navigate} showRule />
          {page.pageInfo.hasNextPage && (
            <button className="btn more" disabled={busy} onClick={() => void loadMore()}>
              Load more
            </button>
          )}
        </div>
      )}
    </>
  );
}

/** A rule to edit (id), or a new one (null): its name, whether a failure notifies, its YAML document. */
function RuleView({ token, id, navigate, onSessionExpired }: PageProps & { id: string | null }) {
  const api = useApi(onSessionExpired);
  const { busy, error, setError, run, succeeded } = api;
  const [rule, setRule] = useState<Rule | null>(null);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [name, setName] = useState('');
  const [notifyOnFailure, setNotifyOnFailure] = useState(true);
  const [yaml, setYaml] = useState(id === null ? NEW_RULE_YAML : '');
  const [inputs, setInputs] = useState('');
  const [problems, setProblems] = useState<UserError[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const turn = useTurn(token, api);

  // Loaded once per rule (the view is keyed by its id): loading again on a new token would
  // overwrite what is being typed.
  const loaded = useRef(false);
  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    void run(async () => {
      const [found, known] = await Promise.all([id === null ? null : getRule(token, id), getCatalog(token)]);
      setCatalog(known);
      if (id === null) return;
      if (found === null) {
        setError('No rule with this id.');
        return;
      }
      setRule(found);
      setName(found.name);
      setNotifyOnFailure(found.notifyOnFailure);
      setYaml(documentToYaml(found.document));
    });
  }, [id, run, setError, token]);

  // The YAML is checked as it is typed; nothing is sent while it does not parse.
  const parsed = useMemo(() => parseYamlMap(yaml), [yaml]);
  const parsedInputs = inputs.trim() === '' ? null : parseYamlMap(inputs);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (!parsed.ok) return;
    const input = { name: name.trim(), document: parsed.value, notifyOnFailure };
    const result = await run(() => (id === null ? createRule(token, input) : updateRule(token, id, input)));
    if (result === undefined) return;
    setProblems(result.userErrors);
    const saved = result.rule;
    if (result.userErrors.length > 0 || saved === null) return;
    if (id === null) {
      navigate(ruleLink(saved.id));
      return;
    }
    setRule((old) => (old === null ? old : { ...old, ...saved }));
    setYaml(documentToYaml(saved.document));
    setNotice('Saved.');
  };

  const runNow = async () => {
    if (id === null || (parsedInputs !== null && !parsedInputs.ok)) return;
    const result = await run(() => runRule(token, id, parsedInputs === null ? null : parsedInputs.value));
    if (succeeded(result) && result?.run) navigate(runLink(result.run.id));
  };

  const remove = async () => {
    if (id === null) return;
    setConfirmDelete(false);
    if (succeeded(await run(() => deleteRule(token, id)))) navigate('/automations');
  };

  const onTurn = async (on: boolean) => {
    if (rule === null) return;
    const changed = await turn(rule, on);
    if (changed !== undefined) setRule({ ...rule, ...changed });
  };

  return (
    <>
      <Back to="/automations" label="Automations" navigate={navigate} />
      <PageHead title={id === null ? 'New rule' : (rule?.name ?? 'Rule')} sub={rule === null ? undefined : `${triggerText(rule)} · changed ${when(rule.updatedAt)}`}>
        {rule !== null && <OnOff rule={rule} busy={busy} onChange={(on) => void onTurn(on)} />}
      </PageHead>
      {rule?.pausedReason != null && (
        <p>
          <Pill tone="warn">paused</Pill> {rule.pausedReason}
        </p>
      )}
      <ErrorNote message={error} />
      {notice !== null && (
        <p className="ok" role="status">
          {notice}
        </p>
      )}

      {(id === null || rule !== null) && (
        <form className="card form" aria-label="Rule" onSubmit={(e) => void save(e)}>
          <label>
            Name
            <input value={name} onChange={(e) => setName(e.target.value)} required />
          </label>
          <label className="check">
            <input type="checkbox" checked={notifyOnFailure} onChange={(e) => setNotifyOnFailure(e.target.checked)} /> Notify me when a run fails
          </label>
          <label>
            The rule (YAML: a trigger and steps)
            <textarea className="code" value={yaml} onChange={(e) => setYaml(e.target.value)} aria-label="Rule document" rows={Math.max(12, yaml.split('\n').length + 1)} spellCheck={false} />
          </label>
          {!parsed.ok && (
            <pre className="error code" role="alert" aria-label="YAML error">
              {parsed.message}
            </pre>
          )}
          {problems.length > 0 && (
            <ul className="error problems" aria-label="Problems">
              {problems.map((problem, index) => (
                <li key={index}>
                  {errorPlace(problem.path) !== '' && <code>{errorPlace(problem.path)}</code>} {problem.message}
                </li>
              ))}
            </ul>
          )}
          <div className="opts">
            <button className="btn primary" disabled={busy || !parsed.ok}>
              Save
            </button>
            {id !== null && (
              <button type="button" className="btn danger" onClick={() => setConfirmDelete(true)}>
                Delete
              </button>
            )}
          </div>
          {confirmDelete && (
            <div className="confirm" role="alert">
              Delete this rule for good? Its unfinished runs are canceled; its runs stay for their 30 days.
              <button type="button" className="btn danger" disabled={busy} onClick={() => void remove()}>
                Really delete
              </button>
              <button type="button" className="btn quiet" onClick={() => setConfirmDelete(false)}>
                Keep
              </button>
            </div>
          )}
        </form>
      )}

      {rule !== null && (
        <div className="card form" aria-label="Run now">
          <b>Run now</b>
          <span className="muted">On or off, with inputs if it takes any (for an event rule they are the event's data, to try it).</span>
          <textarea className="code" value={inputs} onChange={(e) => setInputs(e.target.value)} aria-label="Inputs" placeholder="Inputs, YAML or JSON (optional): id: 123" rows={3} spellCheck={false} />
          {parsedInputs !== null && !parsedInputs.ok && <pre className="error code">{parsedInputs.message}</pre>}
          <div className="opts">
            <button type="button" className="btn" disabled={busy || (parsedInputs !== null && !parsedInputs.ok)} onClick={() => void runNow()}>
              Run now
            </button>
          </div>
        </div>
      )}

      {catalog !== null && <Help catalog={catalog} />}

      {rule !== null && (
        <>
          <h2>Runs</h2>
          <div className="card list" aria-label="Runs of this rule">
            {rule.runs.nodes.length === 0 && <p className="muted empty">No runs in the last 30 days.</p>}
            <RunRows runs={rule.runs.nodes} navigate={navigate} showRule={false} />
            {rule.runs.totalCount > rule.runs.nodes.length && (
              <p className="muted">
                {rule.runs.nodes.length} of {rule.runs.totalCount}
              </p>
            )}
          </div>
        </>
      )}
    </>
  );
}

/** What a rule can use: the document's shape, the tools a call step runs, the event types. */
function Help({ catalog }: { catalog: Catalog }) {
  return (
    <details className="card help">
      <summary>What a rule can use</summary>
      <p className="muted">
        <code>trigger</code>: <code>event: &lt;type&gt;</code>, <code>schedule: {'{ every: day, at: "06:30" }'}</code> or <code>manual: {'{ inputs: [name] }'}</code>.{' '}
        <code>steps</code>: each with an optional <code>id</code> and <code>if</code>, and one of <code>call</code> (with <code>inputs</code>;{' '}
        <code>allowDestructive: true</code> for a destructive tool), <code>check</code>, <code>wait</code> (with <code>timeout</code>), <code>delay</code>,{' '}
        <code>notify</code>. Values refer to <code>{'{{ trigger.data.id }}'}</code>, <code>{'{{ trigger.inputs.<name> }}'}</code>, <code>{'{{ steps.<id>.<path> }}'}</code>.
      </p>
      <h3>Tools ({catalog.tools.length})</h3>
      <div className="list" aria-label="Tools">
        {catalog.tools.map((tool) => (
          <div key={tool.name} className="r">
            <div className="t wrap">
              <b>
                <code>{tool.name}</code> {tool.destructive ? <Pill tone="bad">destructive</Pill> : tool.writes ? <Pill tone="warn">writes</Pill> : null}
              </b>
              <span>{tool.description}</span>
              {tool.inputs.length > 0 && <span>inputs: {tool.inputs.map((input) => `${input.name} ${input.type}${input.required ? ' (required)' : ''}`).join(', ')}</span>}
            </div>
          </div>
        ))}
      </div>
      <h3>Event types ({catalog.events.length})</h3>
      <p className="events">
        {catalog.events.map((event) => (
          <code key={event}>{event}</code>
        ))}
      </p>
    </details>
  );
}

/** A JSON value, indented, folded away under its label. */
function Json({ label, value, open = false }: { label: string; value: unknown; open?: boolean }) {
  return (
    <details open={open}>
      <summary>{label}</summary>
      <pre className="code">{prettyJson(value)}</pre>
    </details>
  );
}

function RunView({ token, id, navigate, onSessionExpired }: PageProps & { id: string }) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [shown, setShown] = useState<Run | null | undefined>(undefined);

  const load = useCallback(() => run(async () => setShown(await getRun(token, id))), [id, run, token]);
  useEffect(() => void load(), [load]);

  // While it runs, follow it every three seconds (quietly); a wait can last days, so not then.
  const running = shown?.status === 'RUNNING';
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      void getRun(token, id)
        .then((found) => found !== null && setShown(found))
        .catch(() => undefined);
    }, 3000);
    return () => clearInterval(timer);
  }, [id, running, token]);

  const resolve = async (decision: 'ACCEPT' | 'RETRY') => {
    if (succeeded(await run(() => resolveRun(token, id, decision)))) await load();
  };

  const back = <Back to="/automations?tab=runs" label="Runs" navigate={navigate} />;
  if (shown === undefined) return <>{back}{error === null ? <p className="muted">Loading…</p> : <ErrorNote message={error} onRetry={() => void load()} />}</>;
  if (shown === null) return <>{back}<p className="muted">No run with this id: runs are kept 30 days after they end.</p></>;

  const decision = decisionOf(shown.trigger);
  return (
    <>
      {back}
      <PageHead title={`Run of ${shown.ruleName}`} sub={at(shown.startedAt) ?? undefined}>
        <button className="btn" disabled={busy} onClick={() => void load()}>
          Refresh
        </button>
      </PageHead>
      <ErrorNote message={error} />
      <div className="card">
        <Facts
          facts={[
            ['Status', <Pill tone={TONE[shown.status]}>{STATUS_TEXT[shown.status]}</Pill>],
            [
              decision === null ? 'Rule' : 'Question',
              decision !== null ? (
                <Go to={decisionLink(decision)} navigate={navigate}>
                  {shown.ruleName}
                </Go>
              ) : shown.rule !== null ? (
                <Go to={ruleLink(shown.rule.id)} navigate={navigate}>
                  {shown.rule.name}
                </Go>
              ) : (
                `${shown.ruleName} (deleted)`
              ),
            ],
            ['Started', at(shown.startedAt)],
            ['Finished', at(shown.finishedAt) ?? 'not yet'],
            ['Error', shown.error === null ? null : <span className="bad">{shown.error}</span>],
            ['Goes on', shown.status === 'WAITING' ? (at(shown.resumeAt) ?? 'when an event comes') : null],
          ]}
        />
        {shown.status === 'UNCERTAIN' && (
          <>
            <p>The last step was sent, but no clear answer came back. Look whether it was done, then say so:</p>
            <div className="opts">
              <button className="btn" disabled={busy} onClick={() => void resolve('ACCEPT')}>
                It was done: go on
              </button>
              <button className="btn" disabled={busy} onClick={() => void resolve('RETRY')}>
                It was not: do it again
              </button>
            </div>
          </>
        )}
        {shown.status === 'WAITING' && <Json label="Waiting for" value={shown.waitingFor} open />}
        <Json label="Trigger" value={shown.trigger} />
      </div>
      <h2>Steps</h2>
      <div className="card list" aria-label="Steps">
        {shown.steps.length === 0 && <p className="muted empty">No step started yet.</p>}
        {shown.steps.map((step, index) => (
          <div key={`${step.stepId}-${index}`} className="r step">
            <div className="t wrap">
              <b>
                {step.stepId} <span className="muted">{step.kind}</span>
              </b>
              <span>
                {step.attempts} {step.attempts === 1 ? 'try' : 'tries'} · {at(step.startedAt)}
                {step.finishedAt !== null && ` to ${at(step.finishedAt)}`}
              </span>
              {step.error !== null && <span className="bad">{step.error}</span>}
              <Json label="Inputs" value={step.inputs} />
              <Json label="Result" value={step.result} />
            </div>
            <div className="end">
              <Pill tone={step.status === 'FAILED' ? 'bad' : step.status === 'DONE' ? 'ok' : 'plain'}>{step.status.toLowerCase()}</Pill>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

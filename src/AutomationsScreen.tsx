import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { UserError } from './api.ts';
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
  triggerText,
  updateRule,
  type Catalog,
  type Page,
  type Rule,
  type RuleSummary,
  type Run,
  type RunSummary,
} from './automations.ts';
import { useApi } from './useApi.ts';

type Props = { token: string; search: string; onSessionExpired: () => void; navigate: (path: string) => void };
type ViewProps = { token: string; onSessionExpired: () => void; go: (path: string) => void };

const when = (iso: string | null, none = '—') => (iso === null ? none : new Date(iso).toLocaleString());
const ruleLink = (id: string) => `/automations?rule=${encodeURIComponent(id)}`;
const runLink = (id: string) => `/automations?run=${encodeURIComponent(id)}`;

/**
 * Automations (the automations service): the owner's rules and their runs. `/automations` lists
 * the rules and the latest runs, `/automations?rule=<id>` (or `?rule=new`) edits a rule, its
 * document as YAML, `/automations?run=<id>` shows one run step by step (the notifications link
 * here).
 */
export function AutomationsScreen({ token, search, onSessionExpired, navigate }: Props) {
  const parameters = new URLSearchParams(search);
  const run = parameters.get('run');
  const rule = parameters.get('rule');
  return run !== null ? (
    <RunPage key={run} id={run} token={token} onSessionExpired={onSessionExpired} go={navigate} />
  ) : rule !== null ? (
    <RulePage key={rule} id={rule === 'new' ? null : rule} token={token} onSessionExpired={onSessionExpired} go={navigate} />
  ) : (
    <Rules token={token} onSessionExpired={onSessionExpired} go={navigate} />
  );
}

/** A link inside the app: opens with `go`, a plain link for a new tab. */
function Go({ to, go, children }: { to: string; go: (path: string) => void; children: ReactNode }) {
  return (
    <a
      href={to}
      onClick={(event) => {
        event.preventDefault();
        go(to);
      }}
    >
      {children}
    </a>
  );
}

/** On or off: on starts it on its trigger, off only by hand. */
function OnOff({ rule, busy, onChange }: { rule: RuleSummary; busy: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="muted">
      <input type="checkbox" role="switch" checked={rule.enabled} disabled={busy} onChange={(e) => onChange(e.target.checked)} aria-label={`${rule.name} on`} /> On
    </label>
  );
}

function RunList({ runs, go, showRule }: { runs: RunSummary[]; go: (path: string) => void; showRule: boolean }) {
  return (
    <ul className="list">
      {runs.map((run) => (
        <li key={run.id}>
          <div className="message">
            <span className={`badge run-${run.status.toLowerCase()}`}>{STATUS_TEXT[run.status]}</span>
            <Go to={runLink(run.id)} go={go}>{showRule ? run.ruleName : `Run of ${when(run.startedAt)}`}</Go>
            <span className="muted">
              {showRule && <>started {when(run.startedAt)} · </>}
              {run.finishedAt !== null ? `finished ${when(run.finishedAt)}` : run.resumeAt !== null ? `goes on ${when(run.resumeAt)}` : 'not finished'}
            </span>
            {run.error !== null && <span className="error snippet">{run.error}</span>}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Turns a rule on or off; the rule as it is now, or undefined when it did not go through. */
function turner(token: string, { run, succeeded }: ReturnType<typeof useApi>) {
  return async (rule: RuleSummary, on: boolean): Promise<RuleSummary | undefined> => {
    const result = await run(() => (on ? enableRule(token, rule.id) : disableRule(token, rule.id)));
    return succeeded(result) && result?.rule ? result.rule : undefined;
  };
}

function Rules({ token, onSessionExpired, go }: ViewProps) {
  const api = useApi(onSessionExpired);
  const { busy, error, run } = api;
  const [rules, setRules] = useState<RuleSummary[] | null>(null);
  const [runs, setRuns] = useState<Page<RunSummary> | null>(null);
  const turn = turner(token, api);

  const reload = useCallback(
    () =>
      run(async () => {
        const [rulePage, runPage] = await Promise.all([listRules(token), listRuns(token, null, null)]);
        setRules(rulePage.nodes);
        setRuns(runPage);
      }),
    [run, token],
  );
  useEffect(() => void reload(), [reload]);

  const onTurn = async (rule: RuleSummary, on: boolean) => {
    const changed = await turn(rule, on);
    if (changed !== undefined) setRules((all) => all?.map((r) => (r.id === changed.id ? changed : r)) ?? null);
  };

  const moreRuns = () =>
    run(async () => {
      if (runs === null) return;
      const next = await listRuns(token, null, runs.pageInfo.endCursor);
      setRuns({ ...next, nodes: [...runs.nodes, ...next.nodes] });
    });

  return (
    <main className="content">
      <h1>Automations</h1>
      <p className="muted">Rules: when this happens, do that. They run on the server, on an event, on a schedule or by hand.</p>
      {error !== null && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button className="primary" onClick={() => go('/automations?rule=new')}>New rule</button>
      </div>

      <h2>Rules</h2>
      {rules === null ? (
        <p className="muted">Loading…</p>
      ) : rules.length === 0 ? (
        <p className="muted">No rules yet.</p>
      ) : (
        <ul className="list" aria-label="Rules">
          {rules.map((rule) => (
            <li key={rule.id}>
              <div className="message">
                <Go to={ruleLink(rule.id)} go={go}>{rule.name}</Go>
                <span className="muted">{triggerText(rule)}</span>
                {rule.pausedReason !== null && <span className="badge paused">paused: {rule.pausedReason}</span>}
              </div>
              <div className="actions">
                <OnOff rule={rule} busy={busy} onChange={(on) => void onTurn(rule, on)} />
              </div>
            </li>
          ))}
        </ul>
      )}

      <h2>Latest runs</h2>
      {runs === null ? (
        <p className="muted">Loading…</p>
      ) : runs.nodes.length === 0 ? (
        <p className="muted">No runs in the last 30 days.</p>
      ) : (
        <>
          <RunList runs={runs.nodes} go={go} showRule />
          <footer className="muted">
            {runs.nodes.length} of {runs.totalCount}
            {runs.pageInfo.hasNextPage && <button disabled={busy} onClick={() => void moreRuns()}>More</button>}
          </footer>
        </>
      )}
    </main>
  );
}

/** A rule to edit (id), or a new one (null). */
function RulePage({ id, token, onSessionExpired, go }: ViewProps & { id: string | null }) {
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
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const turn = turner(token, api);

  // Loaded once per page (it is keyed by the rule's id): `run` changes when the app renders
  // again (a token renewal), and loading again would overwrite what is being typed.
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

  const onSave = async (event: FormEvent) => {
    event.preventDefault();
    setNotice(null);
    if (!parsed.ok) return;
    const input = { name: name.trim(), document: parsed.value, notifyOnFailure };
    const result = await run(() => (id === null ? createRule(token, input) : updateRule(token, id, input)));
    if (result === undefined) return;
    setProblems(result.userErrors);
    const saved = result.rule;
    if (result.userErrors.length > 0 || saved === null) return;
    if (id === null) {
      go(ruleLink(saved.id));
      return;
    }
    setRule((old) => (old === null ? old : { ...old, ...saved }));
    setYaml(documentToYaml(saved.document));
    setNotice('Saved.');
  };

  const parsedInputs = inputs.trim() === '' ? null : parseYamlMap(inputs);
  const onRun = async () => {
    if (id === null || (parsedInputs !== null && !parsedInputs.ok)) return;
    const result = await run(() => runRule(token, id, parsedInputs === null ? null : parsedInputs.value));
    if (succeeded(result) && result?.run) go(runLink(result.run.id));
  };

  const onDelete = async () => {
    if (id === null) return;
    setConfirmingDelete(false);
    if (succeeded(await run(() => deleteRule(token, id)))) go('/automations');
  };

  const onTurn = async (on: boolean) => {
    if (rule === null) return;
    const changed = await turn(rule, on);
    if (changed !== undefined) setRule({ ...rule, ...changed });
  };

  return (
    <main className="content">
      <p className="breadcrumbs">
        <Go to="/automations" go={go}>Automations</Go>
      </p>
      <h1>{id === null ? 'New rule' : (rule?.name ?? 'Rule')}</h1>
      {notice !== null && <p className="ok" role="status">{notice}</p>}
      {error !== null && <p className="error" role="alert">{error}</p>}

      {rule !== null && (
        <section className="card" aria-label="State">
          <div className="message">
            <OnOff rule={rule} busy={busy} onChange={(on) => void onTurn(on)} />
            <span className="muted">{triggerText(rule)} · changed {when(rule.updatedAt)}</span>
            {rule.pausedReason !== null && <span className="badge paused">paused: {rule.pausedReason}</span>}
          </div>
        </section>
      )}

      {(id === null || rule !== null) && (
        <form className="card" aria-label="Rule" onSubmit={(e) => void onSave(e)}>
          <label className="field">
            <span className="muted">Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} aria-label="Name" required />
          </label>
          <label className="muted">
            <input type="checkbox" checked={notifyOnFailure} onChange={(e) => setNotifyOnFailure(e.target.checked)} /> Notify me when a run fails
          </label>
          <label className="field">
            <span className="muted">Rule (YAML: a trigger and steps)</span>
            <textarea className="code" value={yaml} onChange={(e) => setYaml(e.target.value)} aria-label="Rule document" rows={Math.max(12, yaml.split('\n').length + 1)} spellCheck={false} />
          </label>
          {!parsed.ok && (
            <pre className="error code-error" role="alert" aria-label="YAML error">{parsed.message}</pre>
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
          <div className="actions">
            <button className="primary" disabled={busy || !parsed.ok}>Save</button>
            {id !== null &&
              (confirmingDelete ? (
                <>
                  <button type="button" className="danger" disabled={busy} onClick={() => void onDelete()}>Really delete</button>
                  <button type="button" onClick={() => setConfirmingDelete(false)}>Keep</button>
                </>
              ) : (
                <button type="button" disabled={busy} onClick={() => setConfirmingDelete(true)}>Delete</button>
              ))}
          </div>
          {confirmingDelete && <p className="muted">Deleted for good: its unfinished runs are canceled; its runs stay for their 30 days.</p>}
        </form>
      )}

      {rule !== null && (
        <section className="card" aria-label="Run now">
          <strong>Run now</strong>
          <span className="muted small">On or off, with inputs if it takes any (for an event rule they are the event's data, to try it).</span>
          <textarea className="code" value={inputs} onChange={(e) => setInputs(e.target.value)} aria-label="Inputs" placeholder="Inputs, YAML or JSON (optional): id: 123" rows={3} spellCheck={false} />
          {parsedInputs !== null && !parsedInputs.ok && <pre className="error code-error">{parsedInputs.message}</pre>}
          <div className="actions">
            <button type="button" disabled={busy || (parsedInputs !== null && !parsedInputs.ok)} onClick={() => void onRun()}>Run now</button>
          </div>
        </section>
      )}

      {catalog !== null && <Help catalog={catalog} />}

      {rule !== null && (
        <section aria-label="Runs of this rule">
          <h2>Runs</h2>
          {rule.runs.nodes.length === 0 ? (
            <p className="muted">No runs in the last 30 days.</p>
          ) : (
            <>
              <RunList runs={rule.runs.nodes} go={go} showRule={false} />
              {rule.runs.totalCount > rule.runs.nodes.length && (
                <footer className="muted">
                  {rule.runs.nodes.length} of {rule.runs.totalCount}
                </footer>
              )}
            </>
          )}
        </section>
      )}
    </main>
  );
}

/** What a rule can use: the document's shape, the tools a call step runs, the event types. */
function Help({ catalog }: { catalog: Catalog }) {
  return (
    <details className="card help">
      <summary>What a rule can use</summary>
      <p className="small">
        <code>trigger</code>: <code>event: &lt;type&gt;</code>, <code>schedule: {'{ every: day, at: "06:30" }'}</code> or{' '}
        <code>manual: {'{ inputs: [name] }'}</code>. <code>steps</code>: each with an optional <code>id</code> and <code>if</code>,
        and one of <code>call</code> (with <code>inputs</code>; <code>allowDestructive: true</code> for a destructive tool),{' '}
        <code>check</code>, <code>wait</code> (with <code>timeout</code>), <code>delay</code>, <code>notify</code>. Values refer to{' '}
        <code>{'{{ trigger.data.id }}'}</code>, <code>{'{{ trigger.inputs.<name> }}'}</code>, <code>{'{{ steps.<id>.<path> }}'}</code>.
      </p>
      <strong>Tools ({catalog.tools.length})</strong>
      <ul className="list small" aria-label="Tools">
        {catalog.tools.map((tool) => (
          <li key={tool.name}>
            <div className="message">
              <code>{tool.name}</code>
              <span className="muted">{tool.service}</span>
              {tool.destructive ? <span className="badge destructive">destructive</span> : tool.writes ? <span className="badge changed">writes</span> : null}
              <span className="snippet">{tool.description}</span>
              {tool.inputs.length > 0 && (
                <span className="snippet muted">
                  inputs:{' '}
                  {tool.inputs.map((input, index) => (
                    <span key={input.name}>
                      {index > 0 && ', '}
                      <code>{input.name}</code> {input.type}
                      {input.required && ' (required)'}
                    </span>
                  ))}
                </span>
              )}
            </div>
          </li>
        ))}
      </ul>
      <strong>Event types ({catalog.events.length})</strong>
      <ul className="events small" aria-label="Event types">
        {catalog.events.map((event) => (
          <li key={event}>
            <code>{event}</code>
          </li>
        ))}
      </ul>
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

function RunPage({ id, token, onSessionExpired, go }: ViewProps & { id: string }) {
  const { busy, error, setError, run } = useApi(onSessionExpired);
  const [shown, setShown] = useState<Run | null>(null);

  const load = useCallback(
    () =>
      run(async () => {
        const found = await getRun(token, id);
        if (found === null) setError('No run with this id (runs are kept 30 days after they end).');
        setShown(found);
      }),
    [id, run, setError, token],
  );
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

  return (
    <main className="content">
      <p className="breadcrumbs">
        <Go to="/automations" go={go}>Automations</Go>
        {shown?.rule != null && (
          <>
            {' / '}
            <Go to={ruleLink(shown.rule.id)} go={go}>{shown.rule.name}</Go>
          </>
        )}
      </p>
      <h1>Run{shown !== null && <> of {shown.ruleName}</>}</h1>
      {error !== null && <p className="error" role="alert">{error}</p>}

      {shown !== null && (
        <>
          <section className="card" aria-label="Run">
            <dl className="facts">
              <dt>Status</dt>
              <dd>
                <span className={`badge run-${shown.status.toLowerCase()}`}>{STATUS_TEXT[shown.status]}</span>
              </dd>
              <dt>Rule</dt>
              <dd>{shown.rule !== null ? <Go to={ruleLink(shown.rule.id)} go={go}>{shown.rule.name}</Go> : <>{shown.ruleName} (deleted)</>}</dd>
              <dt>Started</dt>
              <dd>{when(shown.startedAt)}</dd>
              <dt>Finished</dt>
              <dd>{when(shown.finishedAt, 'not yet')}</dd>
              {shown.error !== null && (
                <>
                  <dt>Error</dt>
                  <dd className="error">{shown.error}</dd>
                </>
              )}
              {shown.status === 'WAITING' && (
                <>
                  <dt>Goes on</dt>
                  <dd>{when(shown.resumeAt, 'when an event comes')}</dd>
                </>
              )}
            </dl>
            {shown.status === 'WAITING' && <Json label="Waiting for" value={shown.waitingFor} open />}
            <Json label="Trigger" value={shown.trigger} />
            <div className="actions">
              <button disabled={busy} onClick={() => void load()}>Refresh</button>
            </div>
          </section>

          <h2>Steps</h2>
          {shown.steps.length === 0 ? (
            <p className="muted">No step started yet.</p>
          ) : (
            <ol className="list steps" aria-label="Steps">
              {shown.steps.map((step, index) => (
                <li key={`${step.stepId}-${index}`}>
                  <div className="message">
                    <strong>{step.stepId}</strong>
                    <span className="muted">{step.kind}</span>
                    <span className={`badge step-${step.status.toLowerCase()}`}>{step.status.toLowerCase()}</span>
                    <span className="muted">
                      {step.attempts} {step.attempts === 1 ? 'try' : 'tries'} · {when(step.startedAt)}
                      {step.finishedAt !== null && <> to {when(step.finishedAt)}</>}
                    </span>
                    {step.error !== null && <span className="error snippet">{step.error}</span>}
                  </div>
                  <div className="step-json">
                    <Json label="Inputs" value={step.inputs} />
                    <Json label="Result" value={step.result} />
                  </div>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </main>
  );
}

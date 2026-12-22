import { useCallback, useEffect, useState } from 'react';
import type { PageProps } from '../shell/Shell.tsx';
import { count, when } from '../ui/format.ts';
import { Back, ErrorNote, Facts, PageHead, Pill, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import {
  approveGuidance,
  diffLines,
  guidanceLines,
  loadCore,
  loadGuidance,
  points,
  removeGuidance,
  voteOnMemory,
  type Core,
  type CoreMemory,
  type Guidance,
  type GuidanceText,
  type Vote,
} from './api.ts';
import { memoryPath } from './memories.ts';

const ROLE = { RULE: 'rule', SKILL: 'skill' } as const;
const MAKER = { OWNER: 'you', CLAUDE: 'Claude', AUTOMATIONS: 'an automation', SYSTEM: 'the system' } as const;
const at = (iso: string | null) => (iso === null ? null : new Date(iso).toLocaleString('en-GB'));
const pageOf = (g: Guidance) => `/mind?memory=${encodeURIComponent(g.memoryId)}`;
const corePageOf = (m: CoreMemory) => `/mind?core=${encodeURIComponent(m.memoryId)}`;

/**
 * Mind: what guides Claude in every conversation (rules), how it does recurring work (skills), and
 * what it knows from the start (the core: the memories with the most votes). Claude can save rules
 * and skills; only what the owner approves here is followed. The core is knowledge, never followed.
 * `?memory=<id>` opens a rule or skill: what waits, with what it changes, and what is in force.
 * `?core=<id>` opens a memory of the core, or one next in line: its votes, and the owner's own.
 */
export function MindPage(props: PageProps) {
  const memory = props.search.get('memory');
  if (memory !== null) return <GuidanceView key={memory} {...props} id={memory} />;
  const core = props.search.get('core');
  if (core !== null) return <CoreMemoryView key={core} {...props} id={core} />;
  return <Mind {...props} />;
}

function Mind({ token, navigate, onSessionExpired }: PageProps) {
  const { error, run } = useApi(onSessionExpired);
  const [all, setAll] = useState<Guidance[] | null>(null);
  const [core, setCore] = useState<Core | null>(null);
  const reload = useCallback(
    () =>
      run(async () => {
        const [guidance, top] = await Promise.all([loadGuidance(token), loadCore(token)]);
        setAll(guidance);
        setCore(top);
      }),
    [run, token],
  );
  useEffect(() => void reload(), [reload]);

  const list = (label: string, empty: string, items: Guidance[], waiting = false) => (
    <>
      <h2>{label}</h2>
      <div className="card list" aria-label={label}>
        {items.length === 0 && <p className="muted empty">{empty}</p>}
        {items.map((g) => {
          const text = waiting ? g.current : (g.inForce ?? g.current);
          return (
            <a
              key={g.memoryId}
              className="r link"
              href={pageOf(g)}
              onClick={(e) => {
                e.preventDefault();
                navigate(pageOf(g));
              }}
            >
              <div className="t">
                <b>{text.name}</b>
                <span>{waiting ? `${g.inForce === null ? 'New' : 'Changed'} ${ROLE[g.role]}, from ${MAKER[g.askedBy]}` : (text.appliesWhen ?? '')}</span>
              </div>
              <div className="end">{waiting ? when(g.askedAt) : g.waits ? <Pill tone="warn">change waits</Pill> : null}</div>
            </a>
          );
        })}
      </div>
    </>
  );

  const memories = (label: string, sub: string, empty: string, items: CoreMemory[]) => (
    <>
      <h2>{label}</h2>
      <p className="muted">{sub}</p>
      <div className="card list" aria-label={label}>
        {items.length === 0 && <p className="muted empty">{empty}</p>}
        {items.map((m) => (
          <a
            key={m.memoryId}
            className="r link"
            href={corePageOf(m)}
            onClick={(e) => {
              e.preventDefault();
              navigate(corePageOf(m));
            }}
          >
            <div className="t">
              <b>{m.title}</b>
              <span>{m.appliesWhen ?? m.text ?? ''}</span>
            </div>
            <div className="end">{points(m.score)}</div>
          </a>
        ))}
      </div>
    </>
  );

  return (
    <>
      <PageHead title="Mind" sub="What guides Claude, and what it knows from the start. It follows only what you approved here." />
      <ErrorNote message={error} onRetry={() => void reload()} />
      {all === null && error === null && <p className="muted">Loading…</p>}
      {all !== null && (
        <>
          {list('Waiting for you', 'Nothing waits for your approval.', all.filter((g) => g.waits), true)}
          {list('Rules', 'None in force. Claude reads these at the start of every conversation.', all.filter((g) => g.role === 'RULE' && g.inForce !== null))}
          {list('Skills', 'None in force. Claude reads a skill before the work it is for.', all.filter((g) => g.role === 'SKILL' && g.inForce !== null))}
          {core !== null &&
            memories(
              'Core memories',
              `The memories with the most votes, known at the start of every conversation: ${count(core.length)} of ${count(core.longest)} characters used.`,
              'None yet. Votes bring a memory here.',
              core.memories,
            )}
          {core !== null && core.next.length > 0 && memories('Next in line', 'With votes, but too few, or without room above.', '', core.next)}
        </>
      )}
    </>
  );
}

function GuidanceView({ token, id, navigate, onSessionExpired }: PageProps & { id: string }) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [guidance, setGuidance] = useState<Guidance | null | undefined>(undefined);
  const [removing, setRemoving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const reload = useCallback(
    () => run(async () => setGuidance((await loadGuidance(token)).find((g) => g.memoryId === id) ?? null)),
    [run, token, id],
  );
  useEffect(() => void reload(), [reload]);

  const back = <Back to="/mind" label="Mind" navigate={navigate} />;
  if (guidance === undefined) return <>{back}{error === null ? <p className="muted">Loading…</p> : <ErrorNote message={error} onRetry={() => void reload()} />}</>;
  if (guidance === null) return <>{back}<p className="muted">This memory does not guide Claude.</p></>;

  const { current, inForce, waits } = guidance;
  const approve = async () => {
    setNotice(null);
    // the digest of the text on this screen: a text changed since is refused, not approved unseen
    const result = await run(() => approveGuidance(token, guidance.memoryId, current.digest));
    if (succeeded(result) && result?.guidance) {
      setGuidance(result.guidance);
      setNotice('Approved: Claude follows it from its next conversation.');
    }
  };
  const remove = async () => {
    const result = await run(() => removeGuidance(token, guidance.memoryId));
    setRemoving(false);
    if (succeeded(result)) navigate('/mind');
  };

  return (
    <>
      {back}
      <PageHead title={waits ? current.name : (inForce ?? current).name} sub={`${guidance.role === 'RULE' ? 'Rule: read at the start of every conversation' : 'Skill: read before the work it is for'}`}>
        {waits && (
          <button className="btn primary" disabled={busy} onClick={() => void approve()}>
            Approve
          </button>
        )}
        <button className="btn" disabled={busy} onClick={() => setRemoving(true)}>
          {inForce === null ? 'Refuse' : 'Remove'}
        </button>
      </PageHead>
      <ErrorNote message={error} onRetry={() => void reload()} />
      {notice !== null && (
        <p className="ok" role="status">
          {notice}
        </p>
      )}
      <div className="card">
        <p>
          {waits && <Pill tone="warn">waits for you</Pill>} <Pill tone={inForce === null ? 'plain' : 'ok'}>{inForce === null ? 'not in force' : 'in force'}</Pill>
        </p>
        <Facts
          facts={[
            ['Asked by', MAKER[guidance.askedBy]],
            ['Asked', at(guidance.askedAt)],
            ['Approved', at(guidance.approvedAt) ?? 'never'],
          ]}
        />
      </div>
      {waits && inForce !== null && (
        <>
          <h2>What changes</h2>
          <pre className="card code diff" aria-label="What changes">
            {diffLines(guidanceLines(inForce), guidanceLines(current)).map((line, i) => (
              <span key={i} className={line.kind}>
                {{ same: '  ', added: '+ ', removed: '- ' }[line.kind] + line.text + '\n'}
              </span>
            ))}
          </pre>
        </>
      )}
      {waits && <Text title={inForce === null ? 'The text to approve' : 'The new text'} text={current} />}
      {inForce !== null && <Text title="In force now" text={inForce} />}
      {removing && (
        <Sheet title={inForce === null ? 'Refuse it?' : 'Remove it?'} onClose={() => setRemoving(false)}>
          <p>
            {inForce === null ? 'Claude will not follow it.' : 'Claude stops following it from its next conversation.'} The memory itself stays in the brain.
          </p>
          <button className="btn danger" disabled={busy} onClick={() => void remove()}>
            {inForce === null ? 'Refuse it' : 'Remove it'}
          </button>
        </Sheet>
      )}
    </>
  );
}

const VOTE = { VOTE: 'vote', STARTING: 'starting votes', OPENED: 'opened it' } as const;
const voteLabel = (v: Vote) => `${v.by === 'OWNER' ? 'You' : v.by === 'CLAUDE' ? 'Claude' : MAKER[v.by]}: ${v.kind === 'VOTE' ? (v.points < 0 ? 'down' : 'up') : VOTE[v.kind]}`;

function CoreMemoryView({ token, id, navigate, onSessionExpired }: PageProps & { id: string }) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [core, setCore] = useState<Core | null>(null);
  const [reason, setReason] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const reload = useCallback(() => run(async () => setCore(await loadCore(token))), [run, token]);
  useEffect(() => void reload(), [reload]);

  const vote = async (up: boolean) => {
    setNotice(null);
    const result = await run(() => voteOnMemory(token, id, up, reason));
    const counted = result?.counted[0];
    if (!succeeded(result) || counted === undefined) return;
    setReason('');
    setNotice(`Your vote counts. Its score is ${points(counted.score)} now: ${counted.inCore ? 'a core memory' : 'not in the core'}.`);
    await reload();
  };

  const back = <Back to="/mind" label="Mind" navigate={navigate} />;
  const said = notice !== null && (
    <p className="ok" role="status">
      {notice}
    </p>
  );
  if (core === null) return <>{back}{error === null ? <p className="muted">Loading…</p> : <ErrorNote message={error} onRetry={() => void reload()} />}</>;
  const inCore = core.memories.some((m) => m.memoryId === id);
  const memory = [...core.memories, ...core.next].find((m) => m.memoryId === id);
  if (memory === undefined) return <>{back}{said}<p className="muted">This memory is neither in the core nor next in line.</p></>;

  return (
    <>
      {back}
      <PageHead title={memory.title} sub={inCore ? 'Core memory: known at the start of every conversation' : 'Next in line for the core'} />
      <ErrorNote message={error} onRetry={() => void reload()} />
      {said}
      <div className="card">
        <Facts
          facts={[
            ['Score', points(memory.score)],
            ['Kind', memory.kind.toLowerCase()],
            ['When it matters', memory.appliesWhen],
          ]}
        />
      </div>
      <h2>Your vote</h2>
      <div className="card form">
        <label>
          Why (optional)
          <input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
        </label>
        <div>
          <button className="btn" disabled={busy} onClick={() => void vote(true)}>
            Vote up
          </button>{' '}
          <button className="btn" disabled={busy} onClick={() => void vote(false)}>
            Vote down
          </button>
        </div>
        <p className="muted">Your vote counts as three of Claude's. A second one on the same day replaces the first.</p>
      </div>
      <h2>What Claude reads</h2>
      <pre className="card code" aria-label="What Claude reads">
        {memory.text ?? '(only the title)'}
        {memory.isCut ? '\n(cut here: the memory says more)' : ''}
      </pre>
      <p>
        <a
          href={memoryPath(id)}
          onClick={(e) => {
            e.preventDefault();
            navigate(memoryPath(id));
          }}
        >
          Open the memory
        </a>
      </p>
      <h2>Votes</h2>
      <div className="card list" aria-label="Votes">
        {memory.votes.map((v, i) => (
          <div key={i} className="r">
            <div className="t wrap">
              <b>{voteLabel(v)}</b>
              <span>{[v.reason, `${points(v.points, true)}, counts ${points(v.countsNow, true)} now`].filter((part) => part !== null).join(' · ')}</span>
            </div>
            <div className="end">{when(v.at)}</div>
          </div>
        ))}
      </div>
    </>
  );
}

/** A text as it is written, nothing rendered away: what is read is what Claude gets. */
function Text({ title, text }: { title: string; text: GuidanceText }) {
  return (
    <>
      <h2>{title}</h2>
      <pre className="card code" aria-label={title}>
        {guidanceLines(text).join('\n')}
      </pre>
    </>
  );
}

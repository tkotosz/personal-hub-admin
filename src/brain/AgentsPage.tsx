import { count, when } from '@tkotosz/adventure-kit/words';
import { useCallback, useEffect, useState } from 'react';
import type { PageProps } from '../shell/Shell.tsx';
import { Back, Chips, ErrorNote, Facts, PageHead, Pill, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import {
  approveGuidance,
  loadCore,
  loadGuidance,
  points,
  removeGuidance,
  voteOnMemory,
  type Core,
  type CoreMemory,
  type Guidance,
  type Vote,
} from './api.ts';
import { Changes, WholeText } from './GuidanceText.tsx';
import { Linked } from './Linked.tsx';
import { AGENTS, agentName, makerName, type Agent } from './makers.ts';
import { linksOf, memoryPath, type Link } from './memories.ts';
import { MindLabel } from './MindLabel.tsx';

const ROLE = { RULE: 'rule', SKILL: 'skill' } as const;
const at = (iso: string | null) => (iso === null ? null : new Date(iso).toLocaleString('en-GB'));
const pageOf = (g: Guidance) => `/agents?memory=${encodeURIComponent(g.memoryId)}`;
const corePageOf = (m: CoreMemory, of: Agent) => `/agents?core=${encodeURIComponent(m.memoryId)}&of=${of.toLowerCase()}`;
const agentPageOf = (of: Agent) => `/agents?of=${of.toLowerCase()}`;
/** The agent whose core is looked at (`?of=chatgpt`); Claude when none is named. */
const agentIn = (search: URLSearchParams): Agent => AGENTS.find((a) => a.value.toLowerCase() === search.get('of'))?.value ?? 'CLAUDE';

/**
 * Agents: what guides the agents in every conversation (rules), how they do recurring work (skills),
 * the same for all of them, and what each knows from the start (its core: the memories with the most
 * votes, of the owner's mind and its own). An agent can save rules and skills; only what the owner
 * approves here is followed. The core is knowledge, never followed. `?of=<agent>` says whose core.
 * `?memory=<id>` opens a rule or skill: what waits, with what it changes, and what is in force.
 * `?core=<id>` opens a memory of the core, or one next in line: its votes, and the owner's own.
 */
export function AgentsPage(props: PageProps) {
  const memory = props.search.get('memory');
  if (memory !== null) return <GuidanceView key={memory} {...props} id={memory} />;
  const core = props.search.get('core');
  if (core !== null) return <CoreMemoryView key={core} {...props} id={core} />;
  return <Agents {...props} />;
}

function Agents({ token, search, navigate, onSessionExpired }: PageProps) {
  const of = agentIn(search);
  const { error, run } = useApi(onSessionExpired);
  const [all, setAll] = useState<Guidance[] | null>(null);
  const [loaded, setLoaded] = useState<{ of: Agent; core: Core } | null>(null);
  // never one agent's core under another's name, while the other one's is on its way
  const core = loaded?.of === of ? loaded.core : null;
  const reload = useCallback(
    () =>
      run(async () => {
        const [guidance, top] = await Promise.all([loadGuidance(token), loadCore(token, of)]);
        setAll(guidance);
        setLoaded({ of, core: top });
      }),
    [run, token, of],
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
                <span>{waiting ? `${g.inForce === null ? 'New' : 'Changed'} ${ROLE[g.role]}, from ${makerName(g.askedBy)}` : (text.appliesWhen ?? '')}</span>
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
            href={corePageOf(m, of)}
            onClick={(e) => {
              e.preventDefault();
              navigate(corePageOf(m, of));
            }}
          >
            <div className="t">
              <b>{m.title}</b>
              <span>{m.appliesWhen ?? m.text ?? ''}</span>
            </div>
            <div className="end">
              <MindLabel id={m.memoryId} />
              <span className="score">{points(m.score)}</span>
            </div>
          </a>
        ))}
      </div>
    </>
  );

  return (
    <>
      <PageHead title="Agents" sub="What guides your agents, and what each knows from the start. They follow only what you approved here." />
      <ErrorNote message={error} onRetry={() => void reload()} />
      {all === null && error === null && <p className="muted">Loading…</p>}
      {all !== null && (
        <>
          {list('Waiting for you', 'Nothing waits for your approval.', all.filter((g) => g.waits), true)}
          {list('Rules', 'None in force. Every agent reads these at the start of every conversation.', all.filter((g) => g.role === 'RULE' && g.inForce !== null))}
          {list('Skills', 'None in force. An agent reads a skill before the work it is for.', all.filter((g) => g.role === 'SKILL' && g.inForce !== null))}
          <h2>What each knows</h2>
          <Chips label="Whose core" value={of} choices={AGENTS} onChange={(agent) => navigate(agentPageOf(agent))} />
          {core !== null &&
            memories(
              'Core memories',
              `The memories with the most votes in your mind and ${agentName(of)}'s own, which ${agentName(of)} knows at the start of every conversation: ${count(core.length)} of ${count(core.longest)} characters used.`,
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

  const back = <Back to="/agents" label="Agents" navigate={navigate} />;
  if (guidance === undefined) return <>{back}{error === null ? <p className="muted">Loading…</p> : <ErrorNote message={error} onRetry={() => void reload()} />}</>;
  if (guidance === null) return <>{back}<p className="muted">This memory does not guide your agents.</p></>;

  const { current, inForce, waits } = guidance;
  const approve = async () => {
    setNotice(null);
    // the digest of the text on this screen: a text changed since is refused, not approved unseen
    const result = await run(() => approveGuidance(token, guidance.memoryId, current.digest));
    if (succeeded(result) && result?.guidance) {
      setGuidance(result.guidance);
      setNotice('Approved: your agents follow it from their next conversation.');
    }
  };
  const remove = async () => {
    const result = await run(() => removeGuidance(token, guidance.memoryId));
    setRemoving(false);
    if (succeeded(result)) navigate('/agents');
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
            ['Asked by', makerName(guidance.askedBy)],
            ['Asked', at(guidance.askedAt)],
            ['Approved', at(guidance.approvedAt) ?? 'never'],
          ]}
        />
      </div>
      {waits && inForce !== null && (
        <>
          <h2>What changes</h2>
          <Changes before={inForce} after={current} />
        </>
      )}
      {waits && <WholeText title={inForce === null ? 'The text to approve' : 'The new text'} text={current} />}
      {inForce !== null && <WholeText title="In force now" text={inForce} />}
      {removing && (
        <Sheet title={inForce === null ? 'Refuse it?' : 'Remove it?'} onClose={() => setRemoving(false)}>
          <p>
            {inForce === null ? 'No agent will follow it.' : 'Your agents stop following it from their next conversation.'} The memory itself stays in the brain.
          </p>
          <button className="btn danger" disabled={busy} onClick={() => void remove()}>
            {inForce === null ? 'Refuse it' : 'Remove it'}
          </button>
        </Sheet>
      )}
    </>
  );
}

/** What a memory of the core is linked to; failing to read it costs only this part of the page. */
function LinksOf({ token, id, navigate, onSessionExpired }: Pick<PageProps, 'token' | 'navigate' | 'onSessionExpired'> & { id: string }) {
  const { error, run } = useApi(onSessionExpired);
  const [links, setLinks] = useState<Link[] | null>(null);
  const load = useCallback(() => run(async () => setLinks(await linksOf(token, id))), [run, token, id]);
  useEffect(() => void load(), [load]);
  if (links === null) return error === null ? null : <ErrorNote message={error} onRetry={() => void load()} />;
  return <Linked links={links} navigate={navigate} />;
}

const VOTE = { VOTE: 'vote', STARTING: 'starting votes', OPENED: 'opened it' } as const;
const voteLabel = (v: Vote) => `${v.by === 'OWNER' ? 'You' : makerName(v.by)}: ${v.kind === 'VOTE' ? (v.points < 0 ? 'down' : 'up') : VOTE[v.kind]}`;

function CoreMemoryView({ token, search, id, navigate, onSessionExpired }: PageProps & { id: string }) {
  const of = agentIn(search);
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [core, setCore] = useState<Core | null>(null);
  const [reason, setReason] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const reload = useCallback(() => run(async () => setCore(await loadCore(token, of))), [run, token, of]);
  useEffect(() => void reload(), [reload]);

  const vote = async (up: boolean) => {
    setNotice(null);
    const result = await run(() => voteOnMemory(token, id, up, reason));
    const counted = result?.counted[0];
    if (!succeeded(result) || counted === undefined) return;
    setReason('');
    await run(async () => {
      const now = await loadCore(token, of);
      setCore(now);
      setNotice(`Your vote counts. Its score is ${points(counted.score)} now: ${now.memories.some((m) => m.memoryId === id) ? 'a core memory' : 'not in the core'}.`);
    });
  };

  const back = <Back to={agentPageOf(of)} label="Agents" navigate={navigate} />;
  const said = notice !== null && (
    <p className="ok" role="status">
      {notice}
    </p>
  );
  if (core === null) return <>{back}{error === null ? <p className="muted">Loading…</p> : <ErrorNote message={error} onRetry={() => void reload()} />}</>;
  const inCore = core.memories.some((m) => m.memoryId === id);
  const memory = [...core.memories, ...core.next].find((m) => m.memoryId === id);
  if (memory === undefined) return <>{back}{said}<p className="muted">This memory is neither in {agentName(of)}'s core nor next in line.</p></>;

  return (
    <>
      {back}
      <PageHead title={memory.title} sub={<><MindLabel id={id} /> {inCore ? `Core memory: ${agentName(of)} knows it at the start of every conversation` : `Next in line for ${agentName(of)}'s core`}</>} />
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
        <p className="muted">Your vote counts as three of an agent's. A second one on the same day replaces the first.</p>
      </div>
      <h2>What {agentName(of)} reads</h2>
      <pre className="card code" aria-label={`What ${agentName(of)} reads`}>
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
      <LinksOf id={id} token={token} navigate={navigate} onSessionExpired={onSessionExpired} />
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

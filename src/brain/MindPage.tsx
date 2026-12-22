import { useCallback, useEffect, useState } from 'react';
import type { PageProps } from '../shell/Shell.tsx';
import { when } from '../ui/format.ts';
import { Back, ErrorNote, Facts, PageHead, Pill, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { approveGuidance, diffLines, guidanceLines, loadGuidance, removeGuidance, type Guidance, type GuidanceText } from './api.ts';

const ROLE = { CORE: 'core memory', SKILL: 'skill' } as const;
const MAKER = { OWNER: 'you', CLAUDE: 'Claude', AUTOMATIONS: 'an automation', SYSTEM: 'the system' } as const;
const at = (iso: string | null) => (iso === null ? null : new Date(iso).toLocaleString('en-GB'));
const pageOf = (g: Guidance) => `/mind?memory=${encodeURIComponent(g.memoryId)}`;

/**
 * Mind: what guides Claude in every conversation (core memories) and how it does recurring work
 * (skills). Claude can save either; only what the owner approves here is followed.
 * `?memory=<id>` opens one: what waits, with what it changes, and what is in force.
 */
export function MindPage(props: PageProps) {
  const memory = props.search.get('memory');
  if (memory !== null) return <GuidanceView key={memory} {...props} id={memory} />;
  return <Mind {...props} />;
}

function Mind({ token, navigate, onSessionExpired }: PageProps) {
  const { error, run } = useApi(onSessionExpired);
  const [all, setAll] = useState<Guidance[] | null>(null);
  const reload = useCallback(() => run(async () => setAll(await loadGuidance(token))), [run, token]);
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

  return (
    <>
      <PageHead title="Mind" sub="What guides Claude. It follows only what you approved here." />
      <ErrorNote message={error} onRetry={() => void reload()} />
      {all === null && error === null && <p className="muted">Loading…</p>}
      {all !== null && (
        <>
          {list('Waiting for you', 'Nothing waits for your approval.', all.filter((g) => g.waits), true)}
          {list('Core memories', 'None in force. Claude reads these at the start of every conversation.', all.filter((g) => g.role === 'CORE' && g.inForce !== null))}
          {list('Skills', 'None in force. Claude reads a skill before the work it is for.', all.filter((g) => g.role === 'SKILL' && g.inForce !== null))}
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
      <PageHead title={waits ? current.name : (inForce ?? current).name} sub={`${guidance.role === 'CORE' ? 'Core memory: read at the start of every conversation' : 'Skill: read before the work it is for'}`}>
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

import { useCallback, useEffect, useState } from 'react';
import { graphql } from '../api.ts';
import { useAvailable } from '../available.ts';
import { memoryPath, referenceView } from '../brain/memories.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { InnerLink } from '../ui/ActOnOpen.tsx';
import { when } from '../ui/format.ts';
import { Chips, ErrorNote, PageHead, ServiceIcon } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { answerProposal, decisionLink, listDecided, outcome, type Decision } from './api.ts';
import { Answering, DecisionAbout } from './DecisionCard.tsx';
import { failedText, gather, type Proposal, type Waiting } from './waiting.ts';

/**
 * `/decisions`: everything that waits for the owner, from every service. A question's choices and a
 * proposal's are answered here; what has to be read first opens on its own page. `?show=decided`
 * lists the questions that are over.
 */
export function DecisionsPage(props: PageProps) {
  const decided = props.search.get('show') === 'decided';
  return (
    <>
      <PageHead title="To decide" sub="What waits for you, from every service" />
      <Chips
        label="Show"
        value={decided ? 'decided' : 'waiting'}
        choices={[
          { value: 'waiting', label: 'Waiting' },
          { value: 'decided', label: 'Decided' },
        ]}
        onChange={(show) => props.navigate(show === 'decided' ? '/decisions?show=decided' : '/decisions')}
      />
      {decided ? <Decided {...props} /> : <WaitingList {...props} />}
    </>
  );
}

function WaitingList({ token, navigate, onSessionExpired }: PageProps) {
  const { queries } = useAvailable();
  const { busy, error, run } = useApi(onSessionExpired);
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  /** What was answered on this visit, by id: its card says so and stays where it was. */
  const [answered, setAnswered] = useState<Record<string, string>>({});
  const load = useCallback(
    () =>
      run(async () => {
        const found = await gather((query, variables) => graphql(token, query, variables), queries);
        setWaiting(found);
        setAnswered({});
      }),
    [run, token, queries],
  );
  useEffect(() => void load(), [load]);

  if (waiting === null) return error === null ? <p className="muted">Loading…</p> : <ErrorNote message={error} onRetry={() => void load()} />;
  const { decisions, proposals, looks, total, failed } = waiting;
  const shown = decisions.length + proposals.length + looks.length;
  const done = (id: string, words: string) => setAnswered((all) => ({ ...all, [id]: words }));
  return (
    <>
      <ErrorNote message={error ?? (failed.length === 0 ? null : failedText(failed))} onRetry={() => void load()} />
      {shown === 0 && failed.length === 0 && <p className="muted">Nothing waits for you.</p>}
      {decisions.map((d) => (
        <article key={d.id} className="card decision" aria-label={d.question}>
          <h2>
            <InnerLink to={decisionLink(d.id)} navigate={navigate}>
              {d.question}
            </InnerLink>
          </h2>
          {answered[d.id] !== undefined ? (
            <Said words={answered[d.id]!} />
          ) : (
            <>
              <DecisionAbout decision={d} navigate={navigate} />
              <Answering token={token} decision={d} onAnswered={(now) => done(d.id, `Answered: ${outcome(now)}.`)} onStale={() => void load()} onSessionExpired={onSessionExpired} />
            </>
          )}
        </article>
      ))}
      {proposals.map((p) =>
        answered[p.proposalId] !== undefined ? (
          <article key={p.proposalId} className="card decision" aria-label={p.title}>
            <h2>{p.title}</h2>
            <Said words={answered[p.proposalId]!} />
          </article>
        ) : (
          <ProposalCard key={p.proposalId} token={token} proposal={p} navigate={navigate} onAnswered={(words) => done(p.proposalId, words)} onSessionExpired={onSessionExpired} />
        ),
      )}
      {looks.length > 0 && (
        <section>
          <h2>To look at</h2>
          <div className="card list" aria-label="To look at">
            {looks.map((l) => (
              <InnerLink key={l.key} to={l.to} navigate={navigate} className="r link">
                <ServiceIcon id={l.service} />
                <div className="t wrap">
                  <b>{l.title}</b>
                  <span>{l.sub}</span>
                </div>
                <div className="end">›</div>
              </InnerLink>
            ))}
          </div>
        </section>
      )}
      {total > shown && (
        <p className="muted">
          {shown} of {total}: decide some, then{' '}
          <button className="btn small" disabled={busy} onClick={() => void load()}>
            load again
          </button>
        </p>
      )}
    </>
  );
}

const Said = ({ words }: { words: string }) => (
  <p className="ok" role="status">
    {words}
  </p>
);

const OUTCOME: Record<string, string> = { KEEP: 'Keep it as a new memory', UPDATE: 'Update the memory', MARK_GONE: 'Mark it gone on the memory', FORGET: 'Leave it out' };
const outcomeText = (name: string) => OUTCOME[name] ?? name.toLowerCase().replaceAll('_', ' ');

/** Something the brain was offered and could not decide by itself. */
function ProposalCard({ token, proposal, navigate, onAnswered, onSessionExpired }: { token: string; proposal: Proposal; navigate: (to: string) => void; onAnswered: (words: string) => void; onSessionExpired: () => void }) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const record = referenceView({ address: proposal.address, smallCopy: null, goneAt: null, brokenAt: null }).to;
  return (
    <article className="card decision" aria-label={proposal.title}>
      <h2>{proposal.title}</h2>
      <p className="muted about">
        Brain, from {proposal.service}
        {proposal.sender !== null && ` · ${proposal.sender}`} · {when(proposal.arrivedAt)}
      </p>
      {proposal.reasons.length > 0 && <p>{proposal.reasons.join(' ')}</p>}
      {record !== null && (
        <p>
          <InnerLink to={record} navigate={navigate}>
            See what it is about
          </InnerLink>
        </p>
      )}
      <ErrorNote message={error} />
      {proposal.choices.map((choice) => (
        <div key={choice.index} className="choice">
          <button
            className="btn"
            disabled={busy}
            onClick={async () => {
              if (succeeded(await run(() => answerProposal(token, proposal.proposalId, choice.index)))) onAnswered(`Answered: ${outcomeText(choice.outcome)}.`);
            }}
          >
            {outcomeText(choice.outcome)}
          </button>
          <p className="muted does">
            {choice.reasons.join(' ')}{' '}
            {choice.memoryId !== null && (
              <InnerLink to={memoryPath(choice.memoryId)} navigate={navigate}>
                Open the memory
              </InnerLink>
            )}
          </p>
        </div>
      ))}
    </article>
  );
}

function Decided({ token, navigate, onSessionExpired }: PageProps) {
  const { error, run } = useApi(onSessionExpired);
  const available = useAvailable().queries.has('automationDecisions');
  const [decided, setDecided] = useState<Decision[] | null>(null);
  const load = useCallback(() => run(async () => setDecided(available ? await listDecided(token) : [])), [run, token, available]);
  useEffect(() => void load(), [load]);
  return (
    <>
      <ErrorNote message={error} onRetry={() => void load()} />
      {decided === null && error === null && <p className="muted">Loading…</p>}
      {decided?.length === 0 && <p className="muted">No question was decided in the last 90 days.</p>}
      {decided !== null && decided.length > 0 && (
        <div className="card list" aria-label="Decided">
          {decided.map((d) => (
            <InnerLink key={d.id} to={decisionLink(d.id)} navigate={navigate} className="r link">
              <div className="t wrap">
                <b>{d.question}</b>
                <span>{outcome(d)}</span>
              </div>
              <div className="end">{when(d.endedAt ?? d.askedAt)}</div>
            </InnerLink>
          ))}
        </div>
      )}
    </>
  );
}

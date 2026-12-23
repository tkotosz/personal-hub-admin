import { useCallback, useEffect, useState } from 'react';
import type { UserError } from '../api.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { InnerLink, OutcomeView, useOnce } from '../ui/ActOnOpen.tsx';
import { Back, ErrorNote, Facts, PageHead } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { answerDecision, decisionLink, getDecision, outcome, type Decision, type DecisionRoute } from './api.ts';
import { Actions, Answering, DecisionAbout } from './DecisionCard.tsx';

/**
 * One decision (`/decisions/<id>`), and the address a notification's button opens
 * (`/decisions/<id>/answer?choice=&key=`), which answers at once on opening. The key is only in the
 * notification, so no other link can answer.
 */
export function DecisionPages(props: PageProps & { route: DecisionRoute }) {
  const { route, search } = props;
  if (route.action === 'answer') return <AnswerNow key={`${route.id}|${search.toString()}`} {...props} id={route.id} choice={search.get('choice')} buttonKey={search.get('key')} />;
  return <DecisionView key={route.id} {...props} id={route.id} />;
}

const refusal = (errors: UserError[]) => `Nothing was changed. ${errors.map((e) => e.message).join(' ')}`;

function AnswerNow({ token, navigate, onSessionExpired, id, choice, buttonKey }: PageProps & { id: string; choice: string | null; buttonKey: string | null }) {
  const usable = /^\d{1,2}$/.test(choice ?? '') && buttonKey !== null && buttonKey !== '';
  const answered = useOnce(
    onSessionExpired,
    usable ? () => answerDecision(token, { id, choice: Number(choice), buttonKey: buttonKey! }).then(({ decision, userErrors }) => ({ value: decision, userErrors })) : null,
    usable ? null : 'This link is not whole, so nothing was answered. Answer on the question’s own page.',
    refusal,
  );
  return (
    <>
      <PageHead title="Your answer" />
      <OutcomeView outcome={answered} what="question" to={decisionLink(id)} navigate={navigate}>
        {(decision) => (
          <p className="ok" role="status">
            {decision.question} Answered: {outcome(decision)}.
          </p>
        )}
      </OutcomeView>
    </>
  );
}

const at = (iso: string | null) => (iso === null ? null : new Date(iso).toLocaleString('en-GB'));

function DecisionView({ token, navigate, onSessionExpired, id }: PageProps & { id: string }) {
  const { error, run } = useApi(onSessionExpired);
  const [decision, setDecision] = useState<Decision | null | undefined>(undefined);
  const load = useCallback(() => run(async () => setDecision(await getDecision(token, id))), [run, token, id]);
  useEffect(() => void load(), [load]);

  const chosen = decision?.choices.find((c) => c.index === decision.choice);
  return (
    <>
      <Back to="/decisions" label="To decide" navigate={navigate} />
      <PageHead title={decision?.question ?? 'Question'} />
      <ErrorNote message={error} onRetry={() => void load()} />
      {decision === undefined && error === null && <p className="muted">Loading…</p>}
      {decision === null && <p className="muted">There is no such question: one that is over is kept for 90 days.</p>}
      {decision != null && (
        <div className="card decision">
          <DecisionAbout decision={decision} navigate={navigate} />
          {decision.status === 'OPEN' ? (
            <Answering token={token} decision={decision} onAnswered={setDecision} onStale={() => void load()} onSessionExpired={onSessionExpired} />
          ) : (
            <>
              <p className="ok" role="status">
                {decision.status === 'ANSWERED' ? `Answered: ${outcome(decision)}.` : `${outcome(decision)}.`}
              </p>
              {chosen !== undefined && <Actions actions={chosen.actions} />}
              <Facts
                facts={[
                  ['When', at(decision.endedAt)],
                  ['Comment', decision.comment],
                  ['What it did', decision.runId === null ? null : <InnerLink key="run" to={`/automations?run=${encodeURIComponent(decision.runId)}`} navigate={navigate}>Open its run</InnerLink>],
                  ['Choices', decision.choices.map((c) => c.label).join(' · ')],
                ]}
              />
            </>
          )}
          {decision.ruleId !== null && (
            <p className="muted">
              Asked by a rule:{' '}
              <InnerLink to={`/automations?rule=${encodeURIComponent(decision.ruleId)}`} navigate={navigate}>
                {decision.askedBy}
              </InnerLink>
            </p>
          )}
        </div>
      )}
    </>
  );
}

import { WithLinks } from '@tkotosz/adventure-kit/ui';
import { when } from '@tkotosz/adventure-kit/words';
import { useState } from 'react';
import type { UserError } from '../api.ts';
import { InnerLink } from '../ui/ActOnOpen.tsx';
import { ErrorNote, Pill } from '../ui/parts.tsx';
import { adminRoute } from '../search/api.ts';
import { useApi } from '../useApi.ts';
import { actionDetails, actionText, answerDecision, isDestructive, type Action, type Choice, type Decision } from './api.ts';

const moment = (iso: string) => new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

/** What a choice does, step by step, with everything each step is given. */
export function Actions({ actions }: { actions: Action[] }) {
  if (actions.length === 0) return <p className="muted does">Does nothing: only your answer is kept.</p>;
  return (
    <ol className="does">
      {actions.map((action, i) => (
        <li key={i}>
          {actionText(action)} {action.destructive && <Pill tone="bad">may not be undone</Pill>}
          <Given value={action.details} />
          {action.conditions !== null && (
            <>
              <span className="muted">Only if</span>
              <Given value={action.conditions} />
            </>
          )}
        </li>
      ))}
    </ol>
  );
}

function Given({ value }: { value: unknown }) {
  return actionDetails(value).map(([name, text], i) => (
    <div key={i} className="given">
      {name !== '' && <span className="muted">{name}: </span>}
      <span>{text}</span>
    </div>
  ));
}

/** What is asked, by whom, and since when; for an open decision also why it is open again. */
export function DecisionAbout({ decision, navigate }: { decision: Decision; navigate: (to: string) => void }) {
  const { text, link, askedBy, askedAt, expiresAt, error, status } = decision;
  return (
    <>
      <p className="muted about">
        {askedBy} · {when(askedAt)}
        {status === 'OPEN' && expiresAt !== null && ` · until ${moment(expiresAt)}`}
      </p>
      {status === 'OPEN' && error !== null && <p className="error">Your last answer did not work: {error}</p>}
      {text !== null && (
        <p className="prose">
          <WithLinks text={text} />
        </p>
      )}
      {link !== null && (
        <p>
          <InnerLink to={adminRoute(link)} navigate={navigate}>
            See what it is about
          </InnerLink>
        </p>
      )}
    </>
  );
}

/**
 * The choices of an open decision, each with exactly what it does, and a comment to go with the answer.
 * One that may not be undone asks once more. `onChoose` null: they are answered elsewhere (the deck's
 * swipes), so they have no buttons here.
 */
export function Choices({ decision, busy = false, comment, onComment, onChoose }: {
  decision: Decision;
  busy?: boolean;
  /** Null until the owner wants to write one. */
  comment: string | null;
  onComment: (comment: string) => void;
  onChoose: ((choice: Choice) => void) | null;
}) {
  const [sure, setSure] = useState<number | null>(null);
  return (
    <>
      {decision.choices.map((choice) => (
        <div key={choice.index} className="choice">
          {onChoose === null ? (
            <b>{choice.label}</b>
          ) : (
            <button className={isDestructive(choice) ? 'btn danger' : 'btn'} disabled={busy} onClick={() => (isDestructive(choice) ? setSure(choice.index) : onChoose(choice))}>
              {choice.label}
            </button>
          )}
          <Actions actions={choice.actions} />
          {onChoose !== null && sure === choice.index && (
            <div className="confirm" role="alert">
              This may not be undone.
              <button className="btn danger" disabled={busy} onClick={() => onChoose(choice)}>
                Do it: {choice.label}
              </button>
              <button className="btn quiet" onClick={() => setSure(null)}>
                Not now
              </button>
            </div>
          )}
        </div>
      ))}
      {comment === null ? (
        <button className="btn quiet small" onClick={() => onComment('')}>
          Add a comment
        </button>
      ) : (
        <input aria-label="Comment" placeholder="Kept with your answer" value={comment} onChange={(e) => onComment(e.target.value)} autoFocus />
      )}
    </>
  );
}

/** An open decision answered at once, on its own page. `onAnswered` gets it as it is after the answer. */
export function Answering({ token, decision, onAnswered, onStale, onSessionExpired }: {
  token: string;
  decision: Decision;
  onAnswered: (decision: Decision) => void;
  /** It no longer waits (answered elsewhere, expired): read it again. */
  onStale: () => void;
  onSessionExpired: () => void;
}) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [comment, setComment] = useState<string | null>(null);

  const answer = async (choice: Choice) => {
    const words = comment?.trim() ?? '';
    const result = await run(() => answerDecision(token, { id: decision.id, choice: choice.index, ...(words === '' ? {} : { comment: words }) }));
    if (succeeded(result) && result?.decision != null) onAnswered(result.decision);
    else if (result?.userErrors.some((e: UserError) => e.code === 'NOT_OPEN' || e.code === 'NOT_FOUND')) onStale();
  };

  return (
    <>
      <ErrorNote message={error} />
      <Choices decision={decision} busy={busy} comment={comment} onComment={setComment} onChoose={(choice) => void answer(choice)} />
    </>
  );
}

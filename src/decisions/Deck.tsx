import { when } from '@tkotosz/adventure-kit/words';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useSwipeKeys } from '@tkotosz/deck-kit';
import type { UserError } from '../api.ts';
import { approveGuidance, keepGuidance, loadGuidance, removeGuidance, type Guidance } from '../brain/api.ts';
import { Changes, WholeText } from '../brain/GuidanceText.tsx';
import { makerName } from '../brain/makers.ts';
import { memoryPath, referenceView } from '../brain/memories.ts';
import { InnerLink } from '../ui/ActOnOpen.tsx';
import { ErrorNote, ServiceIcon } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { answerDecision, answerProposal, isDestructive, type Choice, type Decision } from './api.ts';
import { Choices, DecisionAbout } from './DecisionCard.tsx';
import { SwipeCard, type Side, type SwipeCardHandle } from './SwipeCard.tsx';
import { sidesOf, type Card, type Look, type Proposal } from './waiting.ts';

/** What a card needs of the page around it. */
export type DeckProps = {
  token: string;
  navigate: (to: string) => void;
  onSessionExpired: () => void;
  /** The owner answered: `said` in words, `send` does it. */
  onDecide: (said: string, send: () => Promise<{ userErrors: UserError[] }>) => void;
  /** Puts the card at the back; null when it is the only one. */
  onLater: (() => void) | null;
};

/** The card on top, by its kind. */
export function DeckCard({ card, ...props }: DeckProps & { card: Card }) {
  switch (card.kind) {
    case 'question':
      return <QuestionCard decision={card.decision} {...props} />;
    case 'proposal':
      return <ProposalCard proposal={card.proposal} {...props} />;
    case 'guidance':
      return <GuidanceCard title={card.title} memoryId={card.memoryId} {...props} />;
    case 'look':
      return <LookCard look={card.look} {...props} />;
  }
}

const KEYS = { ArrowLeft: 'left', ArrowRight: 'right' } as const;

/**
 * A card with its buttons under it, always in reach however long the card is. `sides`: the two answers it
 * is swiped to; without them its own buttons answer, through `leaving`, which sends the card off first.
 */
function Frame({ title, sides = null, onSide, onLater, end, children }: {
  title: string;
  sides?: Record<Side, string> | null;
  onSide?: (side: Side) => void;
  onLater: (() => void) | null;
  /** The button at the end of a card that is not swiped. */
  end?: ReactNode;
  children: (leaving: (then: () => void) => void) => ReactNode;
}) {
  const card = useRef<SwipeCardHandle>(null);
  useSwipeKeys(card, sides !== null, KEYS);
  const later = onLater !== null && (
    <button className="btn quiet" onClick={onLater}>
      Later
    </button>
  );
  return (
    <>
      <div className={onLater === null ? 'deck-cards' : 'deck-cards several'}>
        <SwipeCard ref={card} label={title} sides={sides} onSwipe={(side) => onSide?.(side)}>
          <h2>{title}</h2>
          {children((then) => void card.current?.leave('right').then(then))}
        </SwipeCard>
      </div>
      {(sides !== null || later || end) && (
        <div className="deck-bar" role="group" aria-label="Decide">
          {sides !== null && (
            <button className="btn" onClick={() => void card.current?.swipe('left')}>
              <span aria-hidden="true">←</span> {sides.left}
            </button>
          )}
          {later}
          {sides !== null && (
            <button className="btn primary" onClick={() => void card.current?.swipe('right')}>
              {sides.right} <span aria-hidden="true">→</span>
            </button>
          )}
          {end}
        </div>
      )}
    </>
  );
}

function QuestionCard({ decision, token, navigate, onDecide, onLater }: DeckProps & { decision: Decision }) {
  const [comment, setComment] = useState<string | null>(null);
  const sides = sidesOf(decision.choices, (choice) => !isDestructive(choice));
  const answer = (choice: Choice) => {
    const words = comment?.trim() ?? '';
    onDecide(choice.label, () => answerDecision(token, { id: decision.id, choice: choice.index, ...(words === '' ? {} : { comment: words }) }));
  };
  return (
    <Frame title={decision.question} sides={sides && { left: sides.left.label, right: sides.right.label }} onSide={(side) => sides && answer(sides[side])} onLater={onLater}>
      {(leaving) => (
        <>
          <DecisionAbout decision={decision} navigate={navigate} />
          <Choices decision={decision} comment={comment} onComment={setComment} onChoose={sides === null ? (choice) => leaving(() => answer(choice)) : null} />
        </>
      )}
    </Frame>
  );
}

const OUTCOME: Record<string, string> = { KEEP: 'Keep it as a new memory', UPDATE: 'Update the memory', MARK_GONE: 'Mark it gone on the memory', FORGET: 'Leave it out' };
const outcomeText = (name: string) => OUTCOME[name] ?? name.toLowerCase().replaceAll('_', ' ');

/** Something the brain was offered and could not decide by itself. */
function ProposalCard({ proposal, token, navigate, onDecide, onLater }: DeckProps & { proposal: Proposal }) {
  const record = referenceView({ address: proposal.address, smallCopy: null, goneAt: null, brokenAt: null }).to;
  const sides = sidesOf(proposal.choices, () => true, (choice) => choice.outcome === 'FORGET');
  const answer = (choice: Proposal['choices'][number]) => onDecide(outcomeText(choice.outcome), () => answerProposal(token, proposal.proposalId, choice.index));
  return (
    <Frame title={proposal.title} sides={sides && { left: outcomeText(sides.left.outcome), right: outcomeText(sides.right.outcome) }} onSide={(side) => sides && answer(sides[side])} onLater={onLater}>
      {(leaving) => (
        <>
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
          {proposal.choices.map((choice) => (
            <div key={choice.index} className="choice">
              {sides === null ? (
                <button className="btn" onClick={() => leaving(() => answer(choice))}>
                  {outcomeText(choice.outcome)}
                </button>
              ) : (
                <b>{outcomeText(choice.outcome)}</b>
              )}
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
        </>
      )}
    </Frame>
  );
}

/**
 * A rule or skill to approve, with all an approval covers: its whole text, or for a change of one in force
 * what changes. Refusing a change leaves in force what the owner approved before.
 */
function GuidanceCard({ title, memoryId, token, navigate, onSessionExpired, onDecide, onLater }: DeckProps & { title: string; memoryId: string }) {
  const { error, run } = useApi(onSessionExpired);
  const [guidance, setGuidance] = useState<Guidance | null | undefined>(undefined);
  const load = useCallback(() => run(async () => setGuidance((await loadGuidance(token)).find((g) => g.memoryId === memoryId && g.waits) ?? null)), [run, token, memoryId]);
  // Once: a renewed token must not change the text under the owner's eyes.
  useEffect(() => void load(), [memoryId]);

  const ready = guidance ?? null;
  const sides = ready === null ? null : { left: ready.inForce === null ? 'Refuse' : 'Keep the old one', right: 'Approve' };
  const answer = (side: Side) => {
    if (ready === null || sides === null) return;
    onDecide(sides[side], () => {
      // the digest of the text on this card: a text changed since is refused, not approved unseen
      if (side === 'right') return approveGuidance(token, memoryId, ready.current.digest);
      return ready.inForce === null ? removeGuidance(token, memoryId) : keepGuidance(token, ready);
    });
  };
  return (
    <Frame title={title} sides={sides} onSide={answer} onLater={onLater}>
      {() => (
        <>
          <ErrorNote message={error} onRetry={() => void load()} />
          {guidance === undefined && error === null && <p className="muted">Loading…</p>}
          {guidance === null && <p className="muted">It does not wait for you any more.</p>}
          {ready !== null && (
            <>
              <p className="muted about">
                {ready.role === 'RULE' ? 'Rule: read at the start of every conversation' : 'Skill: read before the work it is for'} · from {makerName(ready.askedBy)} · {when(ready.askedAt)}
              </p>
              {ready.inForce === null ? <WholeText title="The text to approve" text={ready.current} /> : (
                <>
                  <h2>What changes</h2>
                  <Changes before={ready.inForce} after={ready.current} folded />
                </>
              )}
            </>
          )}
          <p>
            <InnerLink to={`/agents?memory=${encodeURIComponent(memoryId)}`} navigate={navigate}>
              Open it in Agents
            </InnerLink>
          </p>
        </>
      )}
    </Frame>
  );
}

/** Something decided on its own page, where it can also be corrected. */
function LookCard({ look, navigate, onLater }: DeckProps & { look: Look }) {
  return (
    <Frame
      title={look.title}
      onLater={onLater}
      end={
        <button className="btn primary" onClick={() => navigate(look.to)}>
          Open <span aria-hidden="true">›</span>
        </button>
      }
    >
      {() => (
        <p className="deck-look">
          <ServiceIcon id={look.service} /> {look.sub}
        </p>
      )}
    </Frame>
  );
}

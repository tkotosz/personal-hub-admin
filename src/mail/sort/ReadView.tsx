import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronDown, FileText } from 'lucide-react';
import { actionLabels } from './actions.ts';
import type { ActionId, ConversationView, MailCard, MessageView, Person } from './types.ts';
import { actionUi } from './action-ui.ts';
import { fileSize, fullDateTime, shortDate } from './format.ts';
import { problemText } from './api.ts';
import { Avatar } from './MailCardView.tsx';
import { MessageBody } from './MessageBody.tsx';
import { closeRequestHandlers } from '@tkotosz/deck-kit';

/** The actions in the read view's top bar, as icons, the way Gmail shows them. */
const topActions: ActionId[] = ['archive', 'delete', 'markUnread', 'skip'];

/** A person with their address, such as "Jane Doe <jane@example.com>". */
const inFull = ({ name, address }: Person) => (name === address ? address : `${name} <${address}>`);

/** Who a message went to, in brief, as Gmail writes it: "me, Ann Smith". */
export function recipientsText(to: Person[], cc: Person[], me: string): string {
  const names = [...to, ...cc].map(person => (person.address.toLowerCase() === me.toLowerCase() ? 'me' : person.name));
  return [...new Set(names)].join(', ');
}

function IconAction({ action, label, onClick }: { action: ActionId; label: string; onClick(): void }) {
  const { Icon } = actionUi[action];
  return (
    <button type="button" className="icon-button" aria-label={label} title={label} onClick={onClick}>
      <Icon size={22} />
    </button>
  );
}

function Message({
  message,
  me,
  open,
  onOpen,
  loadImages,
}: {
  message: MessageView;
  /** The signed-in address, which the recipients show as "me". */
  me: string;
  open: boolean;
  onOpen(): void;
  loadImages: boolean;
}) {
  const [details, setDetails] = useState(false);
  if (!open) {
    return (
      <button type="button" className="message collapsed" onClick={onOpen}>
        <Avatar name={message.from.name} address={message.from.address} />
        <span className="message-collapsed-text">
          <strong>{message.from.name}</strong>
          <span>{message.preview}</span>
        </span>
        <time>{shortDate(message.date)}</time>
      </button>
    );
  }
  const recipients = recipientsText(message.to, message.cc, me);
  return (
    <section className="message">
      <header className="message-header">
        <Avatar name={message.from.name} address={message.from.address} />
        <div className="message-who">
          <div className="message-from">
            <strong>{message.from.name}</strong>{' '}
            <time dateTime={message.date}>{shortDate(message.date)}</time>
          </div>
          <button type="button" className="message-to" aria-expanded={details} onClick={() => setDetails(shown => !shown)}>
            {recipients ? `to ${recipients}` : 'Details'}
            <ChevronDown size={16} aria-hidden="true" />
          </button>
        </div>
      </header>
      {details && (
        <dl className="message-details">
          <dt>From</dt>
          <dd>
            {inFull(message.from)}
          </dd>
          {message.to.length > 0 && (
            <>
              <dt>To</dt>
              <dd>{message.to.map(inFull).join(', ')}</dd>
            </>
          )}
          {message.cc.length > 0 && (
            <>
              <dt>Cc</dt>
              <dd>{message.cc.map(inFull).join(', ')}</dd>
            </>
          )}
          <dt>Date</dt>
          <dd>{fullDateTime(message.date)}</dd>
        </dl>
      )}
      <MessageBody html={message.html} text={message.text} loadImages={loadImages} />
      {message.attachments.length > 0 && (
        <ul className="attachments" aria-label="Attachments">
          {message.attachments.map((attachment, index) => (
            <li key={index}>
              <FileText size={20} aria-hidden="true" />
              <span className="attachment-text">
                <span className="attachment-name">{attachment.name}</span>
                <span className="attachment-size">{fileSize(attachment.size)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * The whole conversation, full screen, laid out as Gmail does: the actions as icons in the top bar, the subject as the
 * page's title, and each message with its sender in brief.
 */
export function ReadView({
  card,
  read,
  email,
  loadImages,
  onAction,
  onClose,
}: {
  card: MailCard;
  /** Reads the conversation in full. */
  read(conversationId: string): Promise<ConversationView>;
  /** The signed-in address. */
  email: string;
  loadImages: boolean;
  onAction(action: ActionId): void;
  onClose(): void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const [conversation, setConversation] = useState<ConversationView | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [opened, setOpened] = useState<Set<string>>(new Set());

  useEffect(() => {
    dialog.current?.showModal();
    // Opening a dialog focuses its first button, Back, which Chrome may ring as keyboard focus even after a swipe. The
    // subject takes the focus instead: nothing shows, and a screen reader starts there.
    title.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    let current = true;
    read(card.conversationId).then(
      found => current && setConversation(found),
      error => current && setProblem(problemText(error)),
    );
    return () => {
      current = false;
    };
  }, [read, card.conversationId]);

  const newest = conversation?.messages[0]?.id;
  return (
    <dialog ref={dialog} className="read-view" aria-labelledby="read-subject" {...closeRequestHandlers(onClose)}>
      <header className="read-top">
        <button type="button" className="icon-button" onClick={onClose} aria-label="Back to the deck" title="Back">
          <ArrowLeft size={22} />
        </button>
        <span className="read-top-space" />
        {card.unsubscribe && (
          <IconAction action="unsubscribe" label="Unsubscribe and archive" onClick={() => onAction('unsubscribe')} />
        )}
        {topActions.map(action => (
          <IconAction key={action} action={action} label={actionLabels[action].verb} onClick={() => onAction(action)} />
        ))}
      </header>
      <div className="read-body">
        <h2 id="read-subject" className="read-subject" ref={title} tabIndex={-1}>
          {conversation?.subject ?? card.subject}
        </h2>
        {problem && <p className="read-problem">{problem}</p>}
        {!conversation && !problem && <div className="spinner" role="status" aria-label="Loading the conversation" />}
        {conversation && (
          <div className="read-messages">
            {conversation.messages.map(message => (
              <Message
                key={message.id}
                message={message}
                me={email}
                open={message.id === newest || opened.has(message.id)}
                onOpen={() => setOpened(current => new Set(current).add(message.id))}
                loadImages={loadImages}
              />
            ))}
            {conversation.messages.length > 1 && opened.size < conversation.messages.length - 1 && (
              <button
                type="button"
                className="text-button expand-all"
                onClick={() => setOpened(new Set(conversation.messages.map(message => message.id)))}
              >
                <ChevronDown size={16} aria-hidden="true" /> Show all {conversation.messages.length} messages
              </button>
            )}
          </div>
        )}
      </div>
    </dialog>
  );
}

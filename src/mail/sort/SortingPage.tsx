import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DeckApp, type Feed, type PileCount } from '@tkotosz/deck-kit';
import deckStyles from '@tkotosz/deck-kit/styles.css?inline';
import { X } from 'lucide-react';
import { SessionExpired } from '../../api.ts';
import { useAvailable } from '../../available.ts';
import { canSave } from '../../home/layoutStore.ts';
import type { PageProps } from '../../shell/Shell.tsx';
import { usePageStyles } from '../../ui/pageStyles.ts';
import { saver } from '../../ui/saver.ts';
import { actionDone, applySteps, coversSender, stepsFor, undoSteps } from './actions.ts';
import { applyChanges, countLabel, estimate, loadCards, loadFromSender, loadLabels, problemText, readConversation, unsubscribe, type LabelCounts } from './api.ts';
import { MailCardView } from './MailCardView.tsx';
import icon from './nilmail.svg';
import { countFromLabel, pileCount, pileSearch, swipeOf } from './pile.ts';
import { displaySwipe } from './PilePages.tsx';
import { ReadView } from './ReadView.tsx';
import { defaultSettings, withCurrentLabels } from './settings.ts';
import { SettingsForm } from './SettingsForm.tsx';
import pageCss from './sort.css?inline';
import { loadSettings, saveSettings } from './store.ts';
import type { MailCard, MailStep, PileFilters, Settings, Swipe, Unsubscribe } from './types.ts';

const styles = `${deckStyles}\n${pageCss}`;
/** Deck Kit's surface, light and dark. */
const theme = { light: '#fff8f4', dark: '#161310' };
const numbers = new Intl.NumberFormat('en-US');
const conversations = (count: number) => (count === 1 ? 'one conversation' : `${count} conversations`);

/** What the message after unsubscribing says. */
const unsubscribeDone: Record<Unsubscribe['way'], string> = {
  ONE_CLICK: 'Unsubscribed and archived',
  WEB: 'Archived. Finish unsubscribing in the new tab',
  MAIL: 'Archived. Send the email to unsubscribe',
};

/** nilmail: Gmail sorted by swiping, full screen, on Deck Kit and the hub's mail service. */
export default function SortingPage({ token, navigate, onSessionExpired, email }: PageProps & { email: string }) {
  usePageStyles(styles, theme);
  const available = useAvailable();
  const running = available.queries.has('mailConversations');
  const keeps = canSave(available);
  /** Null while they load. `kept`: the hub gave them, so changes may be saved over what it has. */
  const [start, setStart] = useState<{ settings: Settings; kept: boolean } | null>(null);
  useEffect(() => {
    if (!running) return;
    if (!keeps) {
      setStart({ settings: defaultSettings, kept: false });
      return;
    }
    let current = true;
    loadSettings(token).then(
      (settings) => {
        if (current) setStart({ settings, kept: true });
      },
      (error: unknown) => {
        if (!current) return;
        if (error instanceof SessionExpired) onSessionExpired();
        else setStart({ settings: defaultSettings, kept: false });
      },
    );
    return () => {
      current = false;
    };
    // Once per visit: a renewed token must not start the deck again.
  }, [running, keeps]);

  return (
    <>
      <button type="button" className="icon-button close-page" aria-label="Close nilmail" title="Close" onClick={() => navigate('/')}>
        <X size={22} />
      </button>
      {!running ? (
        <main className="page-message">
          <p>Not available: Mail is not running.</p>
        </main>
      ) : start === null ? (
        <main className="page-message">
          <div className="spinner" role="status" aria-label="Loading your piles" />
        </main>
      ) : (
        <Sorter token={token} email={email} start={start.settings} kept={start.kept} onSessionExpired={onSessionExpired} />
      )}
    </>
  );
}

function Sorter({
  token: latestToken,
  email,
  start,
  kept,
  onSessionExpired,
}: {
  token: string;
  email: string;
  start: Settings;
  kept: boolean;
  onSessionExpired(): void;
}) {
  const [settings, setSettings] = useState(start);
  // The deck's feed must stay the same while a token is renewed, or it would count and load again.
  const token = useRef(latestToken);
  token.current = latestToken;

  // Saved piles keep label names, which Gmail search needs; take the current ones, as a label may have been renamed.
  useEffect(() => {
    let current = true;
    loadLabels(token.current).then(
      (known) => {
        if (current) setSettings((settings) => withCurrentLabels(settings, known));
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, []);

  const saving = useMemo(() => saver<Settings>((settings) => saveSettings(token.current, settings)), []);
  useEffect(() => {
    // Leaving the page or the app saves what still waits.
    const onHide = () => {
      if (document.visibilityState === 'hidden') saving.flush();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      saving.flush();
    };
  }, [saving]);

  const read = useCallback((conversationId: string) => readConversation(token.current, conversationId), []);

  const feed = useMemo<Feed<MailCard, MailStep, Swipe, PileFilters>>(
    () => ({
      id: (card) => card.conversationId,
      key: (filters) => JSON.stringify(pileSearch(filters)),
      load: (filters, seen) => loadCards(token.current, pileSearch(filters), seen),
      counts(piles) {
        const result = new Map<string, Promise<PileCount>>();
        const labels = new Map<string, Promise<LabelCounts>>();
        const numbersOf = (labelId: string) => {
          if (!labels.has(labelId)) labels.set(labelId, countLabel(token.current, labelId));
          return labels.get(labelId)!;
        };
        for (const pile of piles) {
          const exact = pileCount(pile.filters);
          result.set(
            pile.id,
            exact
              ? numbersOf(exact.labelId).then((found) => ({ value: countFromLabel(found, exact.read), estimate: false }))
              : estimate(token.current, pileSearch(pile.filters)).then((value) => ({ value, estimate: true })),
          );
        }
        return result;
      },
      display: displaySwipe,
      plan(swipe, card) {
        const steps = stepsFor(swipe, card);
        return { steps, undo: undoSteps(steps, card) };
      },
      apply: (writes) =>
        applyChanges(
          token.current,
          writes.map(({ card, steps }) => ({ conversationId: card.conversationId, steps })),
        ),
      problem: problemText,
      onError(error) {
        if (!(error instanceof SessionExpired)) return false;
        onSessionExpired();
        return true;
      },
      beforeDecision(swipe, card, notify) {
        if (!card.unsubscribe || !swipe.actions.some((action) => action.id === 'unsubscribe')) return;
        const { way, address } = card.unsubscribe;
        if (way === 'WEB') window.open(address, '_blank', 'noopener');
        else if (way === 'MAIL') window.location.href = address;
        else {
          const failed = () => notify('Archived, but the sender did not accept the unsubscribe request.');
          unsubscribe(token.current, card.conversationId).then((accepted) => {
            if (!accepted) failed();
          }, failed);
        }
      },
      done: (swipe, card) =>
        card.unsubscribe && swipe.actions.some((action) => action.id === 'unsubscribe') ? unsubscribeDone[card.unsubscribe.way] : actionDone(swipe),
      group(swipe, card, filters) {
        if (!swipe.allFromSender || !coversSender(swipe) || card.from.address === '') return;
        return {
          find: () => loadFromSender(token.current, pileSearch(filters), card),
          pending: ': finding all from the sender…',
          failure: 'The sender’s other conversations could not be found. ',
          summary: (count) => `: ${conversations(count)}`,
        };
      },
      partialFailure: (count) => `${conversations(count)} could not be changed. `,
      detail: {
        opens: (swipe) => swipe.actions.some((action) => action.id === 'read'),
        update(card) {
          const steps = stepsFor(swipeOf('read'), card);
          if (steps.length) return { steps, updated: applySteps(card, steps) };
        },
        render: (card, close, decide) => (
          <ReadView card={card} read={read} email={email} loadImages={settings.loadImages} onClose={close} onAction={(action) => decide(swipeOf(action))} />
        ),
      },
    }),
    [read, email, onSessionExpired, settings.loadImages],
  );

  return (
    <DeckApp
      feed={feed}
      piles={settings.piles}
      brand={{ name: 'nilmail', icon, guideKey: 'nilmail.guide.seen' }}
      loading="Loading your mail…"
      guideIntro="Swipe a card to do something with it in Gmail."
      estimateTitle={(value) => `About ${numbers.format(value)} (Gmail's estimate)`}
      empty={(pile, count) =>
        count && !count.estimate && count.value > 0
          ? `${count.value === 1 ? 'One skipped conversation still belongs' : numbers.format(count.value) + ' skipped conversations still belong'} in ${pile.name}.`
          : `You emptied ${pile.name}. Nice work.`
      }
      renderCard={(card) => <MailCardView card={card} />}
      renderSettings={({ onClose, onGuide, notifyError }) => (
        <SettingsForm
          token={token.current}
          settings={settings}
          onClose={onClose}
          onGuide={onGuide}
          onChange={(changed) => {
            setSettings(changed);
            if (kept) saving.later(changed, (error) => notifyError(`The settings could not be saved. ${problemText(error)}`));
            else notifyError('The hub could not give your saved settings, so changes last only until you leave.');
          }}
        />
      )}
    />
  );
}

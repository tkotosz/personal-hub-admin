import type { Ask } from '../../home/widget.ts';
import { Tile } from '../../ui/parts.tsx';
import { estimateQuery } from './api.ts';
import { countFromLabel, pileCount, pileSearch } from './pile.ts';
import { restoreSettings } from './settings.ts';
import { settingsKey } from './store.ts';

type Count = { conversations: number; unread: number } | null;
/** How much the first pile still holds; `estimate`: Gmail's guess, for a pile no label counts. */
export type Left = { pile: string; value: number; estimate: boolean };
export type LeftAnswer = { left: Left };

/** The piles, and the inbox's numbers at once: most first piles are counted from them. */
export const leftQuery = `query MailLeft { preferences(key: "${settingsKey}") { document } mailLabelCount(labelId: "INBOX") { conversations unread } }`;

/** Counts the first pile. Only the count stays on the device, not the piles. */
export async function countLeft(data: unknown, ask: Ask): Promise<LeftAnswer> {
  const { preferences, mailLabelCount } = data as { preferences: { document: unknown } | null; mailLabelCount: Count };
  const [pile] = restoreSettings(preferences?.document ?? null).piles;
  const exact = pileCount(pile.filters);
  if (exact === null) {
    const { q, labelIds } = pileSearch(pile.filters);
    const { mailConversationEstimate } = (await ask(estimateQuery, { search: q, labelIds })) as { mailConversationEstimate: number };
    return { left: { pile: pile.name, value: mailConversationEstimate, estimate: true } };
  }
  const count =
    exact.labelId === 'INBOX'
      ? mailLabelCount
      : ((await ask('query MailPileCount($labelId: String!) { mailLabelCount(labelId: $labelId) { conversations unread } }', { labelId: exact.labelId })) as { mailLabelCount: Count })
          .mailLabelCount;
  const numbers = { total: count?.conversations ?? 0, unread: count?.unread ?? 0 };
  return { left: { pile: pile.name, value: countFromLabel(numbers, exact.read), estimate: false } };
}

/** The Home widget: how many conversations are left in the first pile. */
export function MailLeft({ left: { pile, value, estimate } }: LeftAnswer) {
  if (value === 0) return <Tile small big="All sorted" sub={pile} />;
  return <Tile big={`${estimate ? '~' : ''}${value.toLocaleString('en-US')} to sort`} sub={pile} />;
}

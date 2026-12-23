import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { countLeft, MailLeft } from './MailLeft.tsx';
import { emptyFilters, newPile } from './pile.ts';

const inbox = { conversations: 12, unread: 3 };
const neverAsked = () => Promise.reject(new Error('asked again'));
const settings = (filters: object) => ({ document: { piles: [{ ...newPile('p', 'Later'), filters: { ...emptyFilters, ...filters } }] } });

describe('the number left in the first pile', () => {
  it("comes from the inbox's numbers for the default piles, without asking again", async () => {
    expect(await countLeft({ preferences: null, mailLabelCount: inbox }, neverAsked)).toEqual({ left: { pile: 'Unread', value: 3, estimate: false } });
  });

  it("comes from the label's numbers for a pile of one label", async () => {
    const asked: object[] = [];
    const answer = await countLeft(
      { preferences: settings({ hasLabels: [{ id: 'Label_7', name: 'Later' }] }), mailLabelCount: inbox },
      async (_, variables) => {
        asked.push(variables);
        return { mailLabelCount: { conversations: 40, unread: 1 } };
      },
    );
    expect(answer).toEqual({ left: { pile: 'Later', value: 40, estimate: false } });
    expect(asked).toEqual([{ labelId: 'Label_7' }]);
  });

  it("is Gmail's estimate for a pile with a search", async () => {
    const asked: object[] = [];
    const answer = await countLeft({ preferences: settings({ search: 'subject:invoice' }), mailLabelCount: inbox }, async (_, variables) => {
      asked.push(variables);
      return { mailConversationEstimate: 1200 };
    });
    expect(asked).toEqual([{ search: '(subject:invoice)', labelIds: [] }]);
    expect(renderToStaticMarkup(<MailLeft {...answer} />)).toContain('~1,200 to sort');
  });

  it('says so when nothing is left', () => {
    expect(renderToStaticMarkup(<MailLeft left={{ pile: 'Unread', value: 0, estimate: false }} />)).toContain('All sorted');
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyChanges, changeOf, problemText } from './api.ts';
import { saver } from '../../ui/saver.ts';

describe('changeOf', () => {
  it("makes one change of a swipe's steps", () => {
    expect(changeOf('c1', [{ op: 'modify', add: ['Label_1'], remove: ['INBOX', 'UNREAD'] }, { op: 'trash' }])).toEqual({
      conversationId: 'c1',
      addLabelIds: ['Label_1'],
      removeLabelIds: ['INBOX', 'UNREAD'],
      trash: true,
    });
  });

  it('lets a later step win over an earlier one, as when undoing a labeled delete', () => {
    expect(
      changeOf('c1', [
        { op: 'untrash' },
        { op: 'modify', add: ['INBOX', 'UNREAD'], remove: [] },
        { op: 'modify', add: ['INBOX'], remove: ['Label_1', 'UNREAD'] },
      ]),
    ).toEqual({ conversationId: 'c1', addLabelIds: ['INBOX'], removeLabelIds: ['Label_1', 'UNREAD'], trash: false });
  });

  it('is nothing for a skip', () => expect(changeOf('c1', [])).toBeNull());
});

describe('applyChanges', () => {
  afterEach(() => vi.unstubAllGlobals());
  const write = (conversationId: string) => ({ conversationId, steps: [{ op: 'trash' as const }] });
  const answers = (...bodies: unknown[]) => {
    const sent: string[][] = [];
    vi.stubGlobal('fetch', (_: string, { body }: { body: string }) => {
      sent.push(JSON.parse(body).variables.input.changes.map((c: { conversationId: string }) => c.conversationId));
      return Promise.resolve(new Response(JSON.stringify(bodies.shift())));
    });
    return sent;
  };
  const changed = (failedConversationIds: string[] = []) => ({ data: { changeMailConversations: { failedConversationIds, userErrors: [] } } });

  it('sends 50 at most in a request, and goes on past one that fails', async () => {
    const sent = answers({ errors: [{ message: 'Gmail could not be read' }] }, changed(['c51']));
    const ids = Array.from({ length: 60 }, (_, i) => `c${i + 1}`);
    const { failed, error } = await applyChanges('token', ids.map(write));
    expect(sent.map((s) => s.length)).toEqual([50, 10]);
    expect(failed).toEqual([...ids.slice(0, 50), 'c51']);
    expect(problemText(error)).toBe('Gmail could not be read.');
  });

  it('asks nothing when nothing changes', async () => {
    const sent = answers();
    expect(await applyChanges('token', [{ conversationId: 'c1', steps: [] }])).toEqual({ failed: [] });
    expect(sent).toEqual([]);
  });
});

it('a problem is said in a sentence, also when there is no error', () => {
  expect(problemText(new TypeError('Failed to fetch'))).toBe('The hub could not be reached. Check your connection.');
  expect(problemText(undefined)).toBe('Gmail refused the change. Try again.');
});

describe('saver', () => {
  afterEach(() => vi.useRealTimers());

  it('saves only the newest value, once typing stops', async () => {
    vi.useFakeTimers();
    const saved: string[] = [];
    const { later, flush } = saver(async (value: string) => void saved.push(value), 600);
    later('a', () => undefined);
    later('ab', () => undefined);
    await vi.advanceTimersByTimeAsync(599);
    expect(saved).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(saved).toEqual(['ab']);
    later('abc', () => undefined);
    flush();
    await vi.advanceTimersByTimeAsync(0);
    flush();
    expect(saved).toEqual(['ab', 'abc']);
  });

  it('says a failure, and saves the next one all the same', async () => {
    const failures: unknown[] = [];
    let tries = 0;
    const { later, flush } = saver(async () => {
      if (++tries === 1) throw new Error('no');
    });
    later('a', (error) => failures.push(error));
    flush();
    later('b', (error) => failures.push(error));
    flush();
    await vi.waitFor(() => expect(tries).toBe(2));
    expect(failures).toHaveLength(1);
  });
});

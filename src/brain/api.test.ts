import { afterEach, describe, expect, it, vi } from 'vitest';
import { diffLines, foldDiff, guidanceLines, keepGuidance, points, type Guidance } from './api.ts';

const shown = (before: string[], after: string[]) => diffLines(before, after).map((l) => `${{ same: ' ', added: '+', removed: '-' }[l.kind]}${l.text}`);

describe('guidanceLines', () => {
  it('gives everything an approval covers, also what is missing', () => {
    expect(guidanceLines({ name: 'tea', appliesWhen: 'making tea', why: null, text: 'Warm the pot.\nWait.', digest: 'd' })).toEqual([
      'Name: tea',
      'When: making tea',
      'Why: (not given)',
      '',
      'Warm the pot.',
      'Wait.',
    ]);
    expect(guidanceLines({ name: 'tea', appliesWhen: null, why: null, text: null, digest: 'd' }).at(-1)).toBe('(no text)');
  });
});

describe('points', () => {
  it('rounds to one decimal, with a sign when asked', () => {
    expect([2.44, 3, 0.04, -1, -0.04].map((n) => points(n))).toEqual(['2.4', '3', '0', '\u22121', '0']);
    expect([2.95, 0.2, 0, -3].map((n) => points(n, true))).toEqual(['+3', '+0.2', '0', '\u22123']);
  });
});

describe('diffLines', () => {
  it('keeps the common lines and marks what went and what came', () => {
    expect(shown(['a', 'b', 'c', 'd'], ['a', 'x', 'c', 'd', 'e'])).toEqual([' a', '-b', '+x', ' c', ' d', '+e']);
  });

  it('shows equal texts without a change, and an empty side as all new or all gone', () => {
    expect(shown(['a', 'b'], ['a', 'b'])).toEqual([' a', ' b']);
    expect(shown([], ['a'])).toEqual(['+a']);
    expect(shown(['a'], [])).toEqual(['-a']);
  });

  it('counts a repeated line once on each side', () => {
    expect(shown(['a', 'a'], ['a'])).toEqual([' a', '-a']);
  });

  it('shows the changed part of very long texts whole, and loses no line', () => {
    const before = ['top', ...Array.from({ length: 2100 }, (_, i) => `old ${i}`), 'bottom'];
    const after = ['top', ...Array.from({ length: 2100 }, (_, i) => `new ${i}`), 'bottom'];
    const lines = diffLines(before, after);
    expect(lines.filter((l) => l.kind !== 'added').map((l) => l.text)).toEqual(before);
    expect(lines.filter((l) => l.kind !== 'removed').map((l) => l.text)).toEqual(after);
  });
});

describe('foldDiff', () => {
  it('folds what is far from a change, and loses no line', () => {
    const before = Array.from({ length: 30 }, (_, i) => `line ${i}`);
    const lines = diffLines(before, before.map((l, i) => (i === 10 ? 'new' : l)));
    const parts = foldDiff(lines);
    expect(parts.map((p) => [p.folded, p.lines.length])).toEqual([[true, 7], [false, 8], [true, 16]]);
    expect(parts.flatMap((p) => p.lines)).toEqual(lines);
  });

  it('does not fold a line or two', () => {
    expect(foldDiff(diffLines(['a', 'b', 'c', 'd', 'e'], ['a', 'b', 'c', 'd', 'x'])).every((p) => !p.folded)).toBe(true);
  });
});

describe('keepGuidance', () => {
  afterEach(() => vi.unstubAllGlobals());
  const text = { name: 'tea', appliesWhen: 'making tea', why: null, text: 'Warm the pot.', digest: 'd1' };
  const changed: Guidance = { memoryId: 'owner/g', role: 'RULE', waits: true, inForce: text, current: { ...text, why: 'It is better', text: 'Boil it.', digest: 'd2' }, askedBy: 'CLAUDE', askedAt: '', approvedAt: '' };
  const answer = (waits: boolean) => {
    const sent: { name: string; variables: unknown }[] = [];
    vi.stubGlobal('fetch', async (_url: string, { body }: { body: string }) => {
      const { query, variables } = JSON.parse(body) as { query: string; variables: unknown };
      sent.push({ name: /mutation (\w+)/.exec(query)![1]!, variables });
      return { status: 200, json: async () => ({ data: { changeBrainMemory: { userErrors: [] }, saveBrainGuidance: { guidance: { waits }, userErrors: [] } } }) };
    });
    return sent;
  };

  it('saves what is in force again, and empties what the change added', async () => {
    const sent = answer(false);
    expect((await keepGuidance('t', changed)).userErrors).toEqual([]);
    expect(sent).toEqual([
      { name: 'EmptyGuidanceFields', variables: { input: { memoryId: 'owner/g', why: null } } },
      { name: 'SaveBrainGuidance', variables: { input: { memoryId: 'owner/g', role: 'RULE', name: 'tea', appliesWhen: 'making tea', text: 'Warm the pot.' } } },
    ]);
  });

  it('says so when something of the change is still there', async () => {
    answer(true);
    expect((await keepGuidance('t', { ...changed, current: { ...text, text: 'Boil it.' } })).userErrors[0]?.code).toBe('STILL_WAITS');
  });
});

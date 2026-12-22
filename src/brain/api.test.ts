import { describe, expect, it } from 'vitest';
import { diffLines, guidanceLines, points } from './api.ts';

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

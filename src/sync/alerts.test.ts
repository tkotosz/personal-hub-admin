import { expect, test } from 'vitest';
import { discoveryRule, matchesRelease, movieRule, releaseFilters, words } from './alerts.ts';

test('release preview uses the same filters as the rule, with no executable title references', () => {
  const aliases = ['Paper: Kites', 'Papírsárkány', '{{ trigger.data.title }}'].map(words);
  const filters = releaseFilters(aliases, '2026', true, true);
  const rule = movieRule('Paper Kites', filters, 'tt123');
  expect(rule.document.ruleKey).toBe('release_tt123');
  expect(aliases).toEqual(['paper kites', 'papírsárkány', 'trigger data title']);
  const matches = (title: string, category = 'Film (HUN HD)') => matchesRelease({
    title, source: 'ncore', id: 'i1', firstSeenAt: '', publishedAt: null, url: null,
    fields: [{ name: 'category', values: [category] }],
  }, filters);
  expect(matches('Paper.Kites.2026.UHD.1080p')).toBe(false);
  expect(matches('Paper.Kites.2026.UHD', 'Film (ENG HD)')).toBe(false);
  expect(matches('Paper.Kites.2026.UHD', 'Sorozat (HUN HD)')).toBe(false);
  expect(matches('Papírsárkány.2026.2160p')).toBe(true);
  expect(matches('Paper-Kites 2026 4K')).toBe(true);
  expect(matches('Paper.Kites.2025.4K')).toBe(false);
});

test('a numeric minimum checks the first year and one matching genre is enough', () => {
  expect(discoveryRule(['Drama', 'Sci-Fi'], '2026').document.steps).toMatchObject([
    { check: [{ equals: 'imdbdiscovery' }, { hasAny: ['Drama', 'Sci-Fi'] }, { greaterThan: 2025 }] },
    { notify: { oncePer: '{{ trigger.data.fields.imdbId.0 }}' } },
  ]);
});

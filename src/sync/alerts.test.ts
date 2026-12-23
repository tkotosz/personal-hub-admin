import { expect, test } from 'vitest';
import { cinemaRule, discoveryRule, matchesRelease, movieRule, releaseFilters, words } from './alerts.ts';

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

test('cinema alerts pick the change, any of the genres or the film, each with a key of its own', () => {
  const steps = (alert: Parameters<typeof cinemaRule>[0]) => cinemaRule(alert).document.steps;
  expect(steps({ what: 'NEW', genres: ['Horror', 'Sci-Fi'] })).toMatchObject([
    { check: [{ equals: 'hucinema' }, { contains: 'NEW' }, { hasAny: ['Horror', 'Sci-Fi'] }] },
    { notify: { oncePer: '{{ trigger.data.fields.key.0 }}' } },
  ]);
  expect(steps({ what: 'OPENS', genres: [] })).toMatchObject([
    { check: [{ equals: 'hucinema' }, { contains: 'OPENS' }] },
    { notify: { oncePer: '{{ trigger.data.sourceItemId }}' } },
  ]);
  const film = cinemaRule({ what: 'FILM', imdbId: 'tt9000001', title: 'Papírsárkányok' });
  expect(film.name).toBe('Cinema · Papírsárkányok');
  expect(film.document.steps).toMatchObject([
    { check: [{ equals: 'hucinema' }, { contains: 'tt9000001' }, { hasAny: ['MOVED', 'OPENS'] }] },
    { notify: { oncePer: '{{ trigger.data.sourceItemId }}' } },
  ]);
});

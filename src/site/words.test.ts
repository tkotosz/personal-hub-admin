import { expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import type { OnSite, SitePage } from './api.ts';
import { addressBefore, inWords, kitInWords, whatIsShown, whyNotShown, withSite } from './words.ts';

const source = { name: 'The Lantern Society', url: 'https://lanterns.example.org/' };
const page: SitePage = { url: 'https://example.org/adventures/lantern-way-2026', slug: 'lantern-way-2026', withNotes: true, source: null };

test('every error the service can give has a sentence', () => {
  const schema = readFileSync(new URL('../../schema/admin.graphql', import.meta.url), 'utf8');
  const codesOf = (mutation: string) => new RegExp(String.raw`Codes: ([A-Z_, ]+)\.\s+"""\s+${mutation}\(`).exec(schema)![1].split(', ');
  for (const [mutation, words] of [['showOnSite', inWords], ['showKitOnSite', kitInWords]] as const) {
    const codes = codesOf(mutation);
    expect(codes).toContain('SLUG_TAKEN');
    for (const code of codes) expect(words({ path: null, code, message: 'as it came' }).message, code).toMatch(/^[A-Z].{10,}\.$/);
    expect(words({ path: null, code: 'NEWER', message: 'as it came' }).message).toBe('as it came');
  }
  expect(kitInWords({ path: null, code: 'SLUG_TAKEN', message: '' }).message).toMatch(/^Another kit /);
});

test('the address is shown in full, before and while it is on the site', () => {
  expect(addressBefore(page, 'elsewhere.example', 'adventures')).toBe('https://example.org/adventures/');
  expect(addressBefore(null, 'example.org', 'adventures')).toBe('https://example.org/adventures/');
  expect(addressBefore(null, 'example.org', 'gear')).toBe('https://example.org/gear/');
  expect(addressBefore(null, '', 'adventures')).toBe('/adventures/');
});

test('what the service says comes into the trip or the trail', () => {
  const trail: OnSite = { site: null, siteSlug: 'the-lantern-way', siteSource: null };
  const on = withSite(trail, { ...page, source });
  expect(on).toEqual({ site: { ...page, source }, siteSlug: 'lantern-way-2026', siteSource: source });
  // who made it and its address are kept for the next time
  expect(withSite(on, null)).toEqual({ ...on, site: null });
  expect(withSite({ site: null, siteSlug: 'a' }, page)).not.toHaveProperty('siteSource');
});

test('it is said before what visitors will see', () => {
  for (const what of ['trip', 'trail'] as const) {
    const all = whatIsShown(what).join(' ');
    for (const said of ['over for 24 hours', 'Whole routes', 'photos this page shows now', 'the chosen ones', 'change or rename later goes out by itself']) expect(all).toContain(said);
  }
});

test('it is said why visitors do not see a kit', () => {
  const bike = { id: 'bike', name: 'Gravel bike', brand: null, model: null, status: 'SOLD', weight: null } as const;
  expect(whyNotShown({ describes: bike })).toContain('it is about Gravel bike, which you no longer have');
  expect(whyNotShown({ describes: null })).toContain('only for you');
});

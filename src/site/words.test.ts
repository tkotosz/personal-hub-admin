import { expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import type { OnSite, SitePage } from './api.ts';
import { addressBefore, inWords, kitInWords, notesText, whatIsShown, whyNotShown, withoutAnswer, withSite } from './words.ts';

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
    // the switch of an activity is for the map alone
    expect(all).toContain('also of activities you keep off your site’s map');
  }
  expect(whatIsShown('trip').join(' ')).toContain('the titles of the days and the names of the activities, with your notes or without');
  expect(whatIsShown('trip').join(' ')).toContain('what is written under them');
  expect(whatIsShown('trail').join(' ')).toContain('the names of its stages and of the activities, with your notes or without');
  expect(whatIsShown('trail').join(' '), 'nothing can be written under a photo of a trail').not.toMatch(/written under|titles/);
});

test('without the notes it is said which words are shown all the same', () => {
  expect(notesText('trip', true)).toBe('With the text about the trip and your notes of the days.');
  expect(notesText('trip', false)).toBe('Without the text about the trip and your notes of the days. Its name, the titles of the days, the names of the activities and what is written under photos are shown.');
  expect(notesText('trail', false)).toBe('Without the text about the trail and your notes of the outings. Its name and the names of its stages and of the activities are shown.');
});

test('without a clear answer it is said what the page found when it was loaded again', () => {
  expect(withoutAnswer('Bad gateway', 'show', page)).toBe('There was no clear answer: Bad gateway. It is on your site.');
  expect(withoutAnswer('Not now.', 'show', null)).toBe('There was no clear answer: Not now. It is not on your site now, but may still come there: look again in a minute.');
  expect(withoutAnswer('Bad gateway', 'takeOff', page)).toBe('There was no clear answer: Bad gateway. It is still on your site.');
  expect(withoutAnswer('Bad gateway', 'takeOff', null)).toBe('There was no clear answer: Bad gateway. It is not on your site any more.');
  // the page's own notice says that nobody knows
  expect(withoutAnswer('Bad gateway', 'show', undefined)).toBe('There was no clear answer: Bad gateway.');
});

test('it is said why visitors do not see a kit', () => {
  const bike = { id: 'bike', name: 'Gravel bike', brand: null, model: null, status: 'SOLD', weight: null } as const;
  expect(whyNotShown({ describes: bike })).toContain('it is about Gravel bike, which you no longer have');
  expect(whyNotShown({ describes: null })).toContain('only for you');
});

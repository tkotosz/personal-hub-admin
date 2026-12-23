import assert from 'node:assert/strict';
import { test } from 'vitest';
import { cartScript, firefoxUrl, scriptVersion } from './cart-script.ts';

const run = (hash: string) => {
  const alerts: string[] = [];
  // Only a page's own globals: the script must not use anything of this app.
  const page = { location: { origin: 'https://www.teletal.hu', hash }, alert: (message: string) => alerts.push(message) };
  new Function(...Object.keys(page), cartScript('1.2.3'))(...Object.values(page));
  return alerts;
};

test('the cart script starts on a menu address with a plan, and leaves every other visit alone', () => {
  assert.match(run('#talvalogato=e30')[0]!, /könyvjelző régebbi/);
  assert.deepEqual(run(''), []);
  assert.deepEqual(run('#leves'), []);
});

test('the cart script says its version and where it runs', () => {
  const header = cartScript('1.2.3').split('// ==/UserScript==')[0]!;
  assert.match(header, /^\/\/ ==UserScript==\n/);
  assert.match(header, /@version +1\.2\.3\n/);
  assert.match(header, /@match +https:\/\/www\.teletal\.hu\/etlap\/\*\n/);
});

test('a later build has a higher script version', () => {
  const versions = ['2026-12-31T23:59Z', '2027-01-04T09:30Z', '2027-01-04T10:05Z', '2027-10-01T00:00Z'].map(at =>
    scriptVersion(new Date(at)).split('.').map(Number),
  );
  assert.deepEqual(versions[1], [2027, 104, 930]);
  const higher = (a: number[], b: number[]) => a.map((part, i) => part - b[i]!).find(difference => difference !== 0)! > 0;
  for (let i = 1; i < versions.length; i++) assert.ok(higher(versions[i]!, versions[i - 1]!));
});

test('the Firefox link keeps the plan in the address', () => {
  const url = 'https://www.teletal.hu/etlap/1#talvalogato=abc-_';
  const link = firefoxUrl(url);
  assert.equal(link.split('#').length, 2);
  assert.equal(new URLSearchParams(link.split('?')[1]!.split('#')[0]).get('url'), url);
});

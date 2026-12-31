// Summits: the view of them on the one map with its list, an opened summit, and the summits of an activity.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openApp, openMap, recordMutations, tapMap, TILES, WIDE } from './app.mjs';

const THIS_YEAR = new Date().getUTCFullYear();

test('summits: by the first visit, the height and the visits, and the new ones of a year', async (t) => {
  const page = await openApp(t, { path: '/map/summits' });
  await page.getByText('5 reached, 8 visits').waitFor();
  const names = page.getByRole('region', { name: 'Every summit' }).locator('.r .t > b');
  assert.equal(await names.first().textContent(), 'Lantern Rock');

  await page.getByRole('button', { name: 'Highest' }).click();
  await page.waitForURL(/\?order=highest$/);
  assert.deepEqual(await names.allTextContents(), ['Copper Top', 'Millstone Saddle', 'Foggy Notch', 'Kettle Hill', 'Lantern Rock']);
  await page.getByText('612 m · pass · 2 visits').waitFor();
  await page.getByText('540 m · pass · 1 visit, by photo').waitFor();

  await page.getByRole('button', { name: 'Most visited' }).click();
  await page.waitForURL(/\?order=visits$/);
  assert.equal(await names.first().textContent(), 'Kettle Hill');

  await page.getByRole('button', { name: /· 3 new$/ }).click();
  await page.waitForURL(/\?order=visits&year=\d{4}$/);
  assert.deepEqual(await names.allTextContents(), ['Kettle Hill', 'Millstone Saddle', 'Copper Top']);
  await page.getByRole('link', { name: 'OpenStreetMap contributors' }).waitFor();
});

test('summits: a summit shows its days with their photos, and an activity of a day opens', async (t) => {
  const page = await openApp(t, { path: '/map/summits' });
  await page.getByRole('link', { name: /^Millstone Saddle/ }).click();
  await page.waitForURL(/\/summits\?summit=node%2F3$/);
  await page.getByRole('heading', { name: 'Millstone Saddle' }).waitFor();
  const days = page.getByRole('region', { name: 'Days' }).getByRole('article');
  await days.nth(1).waitFor();
  assert.equal(await days.count(), 2);
  await days.first().locator('.photos img').nth(1).waitFor();
  assert.equal(await page.getByRole('button', { name: 'I was not there' }).count(), 0, 'an activity was there');
  await days.first().getByRole('link').first().click();
  await page.waitForURL(/\/activities\?activity=a1$/);
});

test('summits: one only a photo says the owner was on, and they were not', async (t) => {
  const page = await openApp(t, { path: '/map/summits', session: 'summits-denied' });
  const sent = recordMutations(page);
  await page.getByRole('link', { name: /^Foggy Notch/ }).click();
  await page.getByText('540 m · pass · 1 visit, by photo').waitFor();
  await page.getByRole('region', { name: 'Days' }).getByRole('article').waitFor();
  await page.getByRole('button', { name: 'I was not there' }).press('Enter');
  await page.getByText('540 m · pass · not reached yet').waitFor();
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Take it back', 'the focus stays');
  await page.getByText('You said you were not there, so its photos do not count.').waitFor();

  await page.getByRole('link', { name: 'Summits' }).last().click();
  await page.getByText('4 reached, 7 visits').waitFor();
  assert.equal(await page.getByRole('region', { name: 'Every summit' }).locator('.r').count(), 4);
  await page.getByText('1 summit you said you were not on').click();
  await page.getByRole('link', { name: /^Foggy Notch/ }).click();
  await page.getByRole('button', { name: 'Take it back' }).click();
  await page.getByText('540 m · pass · 1 visit, by photo').waitFor();
  assert.deepEqual(sent.map(({ variables }) => variables), [{ id: 'node/5', ignore: true }, { id: 'node/5', ignore: false }]);
});

test("summits: a country's peaks, those still to reach by height, and one opened", async (t) => {
  const page = await openApp(t, { path: '/map/summits' });
  await page.getByRole('button', { name: 'Hungary' }).click();
  await page.waitForURL(/\/summits\?country=HU$/);
  await page.getByText('3 of 63 reached in Hungary').waitFor();
  await openMap(page);
  const left = page.getByRole('region', { name: 'Still to reach' }).locator('.r');
  assert.equal(await left.count(), 50);
  assert.match(await left.first().textContent(), /^Anvil Top1\s190 m$/);
  await page.getByRole('button', { name: 'Show more' }).click();
  assert.equal(await left.count(), 60);

  await page.getByRole('button', { name: '700 m+' }).click();
  await page.waitForURL(/country=HU&height=700$/);
  // of the reached ones only Copper Top is that high; Lantern Rock has no height
  await page.getByText('1 of 29 reached in Hungary').waitFor();
  assert.equal(await left.count(), 28);

  await left.first().click();
  await page.waitForURL(/country=HU&height=700&summit=node%2F100$/);
  await page.getByRole('heading', { name: 'Anvil Top' }).waitFor();
  await page.getByText(/^1\s190 m · not reached yet$/).waitFor();
  await page.getByRole('link', { name: 'Hungary' }).click();
  await page.waitForURL(/country=HU&height=700$/);
  await page.getByRole('button', { name: 'Reached' }).click();
  await page.waitForURL(/\/summits$/);
  await page.getByText('5 reached, 8 visits').waitFor();
});

test('summits: a reached and an unreached peak open from their own address, a country without peaks says so', async (t) => {
  const page = await openApp(t, { path: '/map/summits?country=HU&summit=node%2F1' });
  await page.getByRole('region', { name: 'Days' }).waitFor();
  await page.goto(new URL('/map/summits?country=HU&summit=node%2F104', page.url()).href);
  await page.getByRole('heading', { name: 'Ember Rock' }).waitFor();
  await page.goto(new URL('/map/summits?country=HU&summit=node%2F9', page.url()).href);
  await page.getByText('Not a peak the hub knows here.').waitFor();
  await page.goto(new URL('/map/summits?country=AT', page.url()).href);
  await page.getByText('No peaks are known here.').waitFor();
});

test("summits: a country's peaks that can't be loaded say so, and the choice of the country stays", async (t) => {
  const page = await openApp(t, { path: '/map/summits?country=HU', fail: ['Peaks'] });
  await page.getByRole('button', { name: 'Retry' }).waitFor();
  await page.getByRole('button', { name: 'Reached' }).click();
  await page.getByText('5 reached, 8 visits').waitFor();
});

test('summits: a tap on the map opens the summit, and without the map the list still works', async (t) => {
  // the one summit new this year, in the middle of the map
  const page = await openApp(t, { path: `/map/summits?year=${THIS_YEAR}` });
  await tapMap(page, [0.5, 0.5], new RegExp(`\\?summit=node%2F2&year=${THIS_YEAR}$`));
  await page.getByRole('heading', { name: 'Lantern Rock' }).waitFor();

  const without = await openApp(t);
  await without.context().route(TILES, (route) => route.fulfill({ status: 404 }));
  await without.goto(new URL('/map/summits', without.url()).href);
  await without.getByText("The map can't be shown now.").waitFor();
  assert.equal(await without.getByRole('region', { name: 'Every summit' }).locator('.r').count(), 5);
});

test('summits: the others of the list stay on the map around an opened one, and back finds the map as it was left', async (t) => {
  // Millstone Saddle was new last year: it is there beside the one of this year
  const page = await openApp(t, { path: `/map/summits?summit=node%2F3&year=${THIS_YEAR}`, viewport: WIDE });
  await page.getByRole('heading', { name: 'Millstone Saddle' }).waitFor();
  const { x, y, width, height } = await openMap(page);
  const middle = [x + width / 2, y + height / 2];
  await page.mouse.move(...middle);
  await page.mouse.down();
  await page.mouse.move(middle[0] - 60, middle[1] - 70, { steps: 5 });
  await page.mouse.move(middle[0] - 120, middle[1] - 140, { steps: 5 });
  await page.waitForTimeout(300); // or it would glide on
  await page.mouse.up();
  // Lantern Rock is 165 pixels to the right of it and 244 below, and the opened one 8 below the middle
  const lantern = [0.5 + (165 - 120) / width, 0.5 + (8 + 244 - 140) / height];
  const opened = new RegExp(`\\?summit=node%2F2&year=${THIS_YEAR}$`);
  await tapMap(page, lantern, opened);
  await page.getByRole('heading', { name: 'Lantern Rock' }).waitFor();

  await page.goBack();
  await page.getByRole('heading', { name: 'Millstone Saddle' }).waitFor();
  await tapMap(page, lantern, opened);
});

test("summits: a tap on a country's peak keeps the country and the height, and coming back the longer list", async (t) => {
  const page = await openApp(t, { path: '/map/summits?country=HU&height=1100', viewport: WIDE });
  await page.getByText('1 of 7 reached in Hungary').waitFor();
  // Copper Top is the farthest south and west of them
  const { width, height } = await openMap(page);
  await tapMap(page, [0.5 - (0.484 * (height - 96)) / width, 1 - 40 / height], /\?country=HU&height=1100&summit=node%2F4$/);
  await page.getByRole('region', { name: 'Days' }).waitFor();

  await page.getByRole('link', { name: 'Hungary' }).click();
  await page.getByRole('button', { name: 'Any height' }).click();
  await page.getByRole('button', { name: 'Show more' }).click();
  const left = page.getByRole('region', { name: 'Still to reach' }).locator('.r');
  assert.equal(await left.count(), 60);
  await left.last().click();
  await page.getByText('not reached yet').waitFor();
  await page.goBack();
  assert.equal(await left.count(), 60);
  assert.ok((await page.locator('.map-list').evaluate((list) => list.scrollTop)) > 1000, 'as far down as before');
});

test('an opened activity shows the summits it reached, on its map too', async (t) => {
  const page = await openApp(t);
  await page.goto(new URL('/activities?activity=a1', page.url()).href);
  const summits = page.getByRole('region', { name: 'Summits' });
  await summits.getByRole('heading', { name: '2 summits' }).waitFor();
  await page.getByRole('region', { name: 'Map of the track' }).locator('.track-marker.summit').nth(1).waitFor();
  await summits.getByRole('link', { name: /Kettle Hill/ }).click();
  await page.waitForURL(/\/summits\?summit=node%2F1$/);
});

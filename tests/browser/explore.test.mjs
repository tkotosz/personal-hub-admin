// Explore: the countries, a country with its regions, a region with its days, the filters that stay on, and the marks by hand.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { APP, openApp, recordMutations, WIDE } from './app.mjs';

const rows = (page, list) => page.getByRole('region', { name: list, exact: true }).locator('.r');
const names = (page, list) => rows(page, list).locator('.t > b').allTextContents();
const sheet = (page) => page.getByRole('dialog', { name: 'Filter' });
const openSheet = (page) => page.getByRole('button', { name: 'Filter', exact: true }).click();
const number = (page, text) => page.locator('.explore-number', { hasText: text }).waitFor();
/** The names of the operations the page asks for from now on. */
function recordQueries(page) {
  const asked = [];
  page.on('request', (request) => {
    const name = request.url().endsWith('/graphql') ? /query\s+(\w+)/.exec(request.postDataJSON().query)?.[1] : undefined;
    if (name !== undefined) asked.push(name);
  });
  return asked;
}
/** Taps a place of the map, as shares of its width and height, until the page is there: the color comes a moment after the canvas. */
async function tapUntil(page, map, [across, down], address) {
  const box = page.getByRole('region', { name: map });
  await box.locator('canvas.maplibregl-canvas').waitFor();
  const { x, y, width, height } = await box.boundingBox();
  for (let tries = 0; tries < 40 && !address.test(page.url()); tries++) {
    await page.mouse.click(x + width * across, y + height * down);
    await page.waitForTimeout(250);
  }
  await page.waitForURL(address);
}

test('explore: the world, a country and a region, and the way back up', async (t) => {
  const page = await openApp(t, { path: '/explore' });
  await number(page, '5 countries');
  assert.deepEqual(await names(page, 'Countries'), ['France', 'Iceland', 'Japan', 'Chile', 'Kenya']);
  const list = page.getByRole('region', { name: 'Countries', exact: true });
  await list.getByText('3 days · 3 of 4 regions').waitFor();
  await list.getByText('0 of 2 regions · only marked by you, 2012').waitFor();
  assert.match(await rows(page, 'Countries').nth(3).textContent(), /^Chile2 daysfirst 20 Jan 2018$/, 'no number of regions before they are read');
  await page.getByText('Still reading the regions of Chile.').waitFor();
  await page.getByRole('link', { name: 'OpenStreetMap contributors' }).waitFor();
  await page.getByRole('link', { name: 'Natural Earth' }).waitFor();

  await page.getByRole('link', { name: /^France/ }).click();
  await page.waitForURL(/\/explore\/FR$/);
  await number(page, '4 of 6 regions');
  assert.deepEqual((await names(page, 'Regions you were in')).sort(), ['Bruyère-sur-Vent', 'Clos-Rond', 'Hautes-Lanternes', 'Val-Cuivre']);
  assert.deepEqual(await names(page, 'Other regions'), ['Pierre-Haute', 'Île-du-Loin']);
  assert.equal(await page.getByRole('link', { name: 'Natural Earth' }).count(), 0);

  await page.getByRole('link', { name: /^Val-Cuivre/ }).click();
  await page.waitForURL(/\/explore\/FR\/104$/);
  await number(page, '3 days');
  await page.getByRole('link', { name: '‹ France' }).click();
  await page.waitForURL(/\/explore\/FR$/);
  await page.getByRole('link', { name: '‹ Explore' }).click();
  await page.waitForURL(/\/explore$/);
});

test('explore: the filters are kept from level to level, and do not load the borders again', async (t) => {
  const page = await openApp(t, { path: '/explore' });
  await number(page, '5 countries');
  const asked = recordQueries(page);
  await openSheet(page);
  assert.equal(await sheet(page).getByText('Distance').count(), 0);
  assert.equal(await sheet(page).getByText(/near a place/).count(), 0);
  await sheet(page).getByRole('button', { name: 'Hiking' }).click();
  // a photo has no sport
  await sheet(page).getByRole('button', { name: 'Photos' }).click();
  assert.equal(await sheet(page).getByRole('group', { name: 'Sports' }).count(), 0);
  await sheet(page).getByRole('button', { name: 'Custom' }).click();
  await sheet(page).getByLabel('From').fill('2019-01-01');
  await sheet(page).getByLabel('To').fill('2022-12-31');
  await sheet(page).getByRole('button', { name: 'Show', exact: true }).click();
  await page.waitForURL(/\/explore\?source=photos&from=2019-01-01&to=2022-12-31$/);
  await number(page, '3 countries');
  assert.deepEqual(await names(page, 'Countries'), ['France', 'Iceland', 'Japan']);
  assert.deepEqual([...new Set(asked)], ['ExploreWorld']);

  await page.getByRole('link', { name: /^France/ }).click();
  await page.waitForURL(/\/explore\/FR\?source=photos&from=2019-01-01&to=2022-12-31$/);
  await number(page, '1 of 6 regions');
  await page.getByRole('button', { name: 'Remove filter: Photos' }).click();
  await page.waitForURL(/\/explore\/FR\?from=2019-01-01&to=2022-12-31$/);
  await page.getByRole('link', { name: /^Val-Cuivre/ }).click();
  await page.waitForURL(/\/explore\/FR\/104\?from=/);
  await page.getByRole('link', { name: '‹ France' }).click();
  await page.getByRole('button', { name: 'Clear all' }).or(page.getByRole('button', { name: /^Remove filter/ })).first().click();
  await number(page, '4 of 6 regions');
  assert.equal(asked.filter((name) => name === 'ExploreCountryShapes').length, 1);
});

test('explore: sports come from the service, and filters that leave nothing say so', async (t) => {
  const page = await openApp(t, { path: '/explore?sport=hiking&min=5' });
  await number(page, '1 country');
  assert.equal(await page.getByRole('button', { name: /^Remove filter/ }).count(), 1, 'a distance is no filter here');
  await openSheet(page);
  assert.deepEqual(await sheet(page).getByRole('group', { name: 'Sports' }).getByRole('button').allTextContents(), ['All', 'Hiking', 'Road biking', 'Running', 'Gravel cycling']);
  await page.goto(`${APP}/explore?from=1990-01-01&to=1990-12-31`);
  await page.getByText('No countries with these filters.').waitFor();
});

test("explore: a region's days, page by page, with activities and photos", async (t) => {
  const page = await openApp(t, { path: '/explore/FR/101' });
  const days = page.getByRole('region', { name: 'Days' }).getByRole('article');
  await days.first().waitFor();
  assert.equal(await days.count(), 20);
  await page.getByRole('button', { name: 'Show more days' }).click();
  await page.getByRole('article', { name: '2 May 2024' }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Show more days' }).count(), 0);
  const all = await days.count();

  // the photos of a day are asked for when it comes near; the fourth one is gone
  const day = page.getByRole('article', { name: '2 May 2024' });
  await day.scrollIntoViewIfNeeded();
  await day.getByRole('link', { name: /^IMG_2000\.jpg/ }).waitFor();
  assert.equal(await day.locator('.photos a').count(), 5);
  await day.getByText('and 20 more photos').waitFor();

  // back from an activity the list is as long as it was
  await days.first().getByRole('link').first().click();
  await page.waitForURL(/\/activities\?activity=/);
  await page.goBack();
  await page.waitForURL(/\/explore\/FR\/101$/);
  assert.equal(await days.count(), all);
});

test('explore: a deleted activity is left out of its day', async (t) => {
  const page = await openApp(t, { path: '/explore/FR/101', session: 'explore-deleted' });
  const days = page.getByRole('region', { name: 'Days' }).getByRole('article');
  await days.first().getByRole('link').first().waitFor();
  assert.equal(await days.count(), 20);
  assert.equal(await days.first().getByRole('link').count(), 1);
});

test('explore: without the photos service a day says how many photos it has', async (t) => {
  const page = await openApp(t, { path: '/explore/FR/103', missing: ['photo', 'photos'] });
  await page.getByRole('article', { name: '11 Aug 2023' }).getByText('9 photos').waitFor();
  assert.equal(await page.locator('.photos').count(), 0);
});

test('explore: a country whose regions are not read is drawn as a whole, one without regions is its own', async (t) => {
  const page = await openApp(t, { path: '/explore/CL' });
  await number(page, '2 days');
  await page.getByText('Its regions are being read. Until then the country is drawn as a whole.').waitFor();
  await page.getByRole('region', { name: 'Map of Chile' }).locator('canvas.maplibregl-canvas').waitFor();
  await page.goto(`${APP}/explore/IS`);
  await page.getByRole('region', { name: 'Regions you were in' }).getByRole('link', { name: /^Iceland/ }).click();
  await page.waitForURL(/\/explore\/IS\/IS$/);
  await number(page, '3 days');
});

test('explore: a tap on the map opens a country, and a region that has only its border', async (t) => {
  const page = await openApp(t, { viewport: WIDE, path: '/explore?from=2021-09-01&to=2021-09-30' });
  // the one country of that month, in the middle of its map
  await tapUntil(page, 'Map of the countries', [0.5, 0.45], /\/explore\/IS\?from=2021-09-01&to=2021-09-30$/);
  await page.goto(`${APP}/explore/KE`);
  await number(page, '0 of 2 regions');
  await tapUntil(page, 'Map of Kenya', [0.5, 0.25], /\/explore\/KE\/302$/);
});

test('explore: a region is marked by hand, and the mark taken back', async (t) => {
  const page = await openApp(t, { path: '/explore/FR/105' });
  const sent = recordMutations(page);
  await number(page, '0 days');
  const mark = page.getByRole('dialog', { name: 'Pierre-Haute' });
  await page.getByRole('button', { name: 'Mark by hand' }).click();
  await mark.getByLabel('Year, if you know it').fill('1492');
  await mark.getByRole('button', { name: 'I was here' }).click();
  await mark.getByRole('alert').getByText('Give a year from 1900 on.').waitFor();
  await mark.getByLabel('Year, if you know it').fill('2008');
  await mark.getByRole('button', { name: 'I was here' }).click();
  await page.getByText('You said you were here in 2008.').waitFor();
  await page.getByRole('link', { name: '‹ France' }).click();
  await number(page, '5 of 6 regions');
  await page.getByRole('link', { name: /^Pierre-Haute/ }).getByText('only marked by you, 2008').waitFor();

  await page.getByRole('link', { name: /^Pierre-Haute/ }).click();
  await page.getByRole('button', { name: 'Change my mark' }).click();
  await mark.getByRole('button', { name: 'I was not here' }).click();
  await page.getByText('You said you were not here.').waitFor();
  await page.getByRole('button', { name: 'Change my mark' }).click();
  await mark.getByRole('button', { name: 'Take back what I said' }).click();
  await page.getByRole('button', { name: 'Mark by hand' }).waitFor();
  assert.deepEqual(sent.slice(1), [
    { name: 'MarkExplored', variables: { input: { place: 'relation/105', been: true, year: 2008 } } },
    { name: 'MarkExplored', variables: { input: { place: 'relation/105', been: false, year: null } } },
    { name: 'UnmarkExplored', variables: { place: 'relation/105' } },
  ]);
});

test('explore: a country is added by its name, and is on the map', async (t) => {
  const page = await openApp(t, { path: '/explore' });
  await number(page, '5 countries');
  const asked = recordQueries(page);
  await page.getByRole('button', { name: 'Add a country' }).click();
  const add = page.getByRole('dialog', { name: 'Add a country' });
  await add.getByRole('button', { name: /^Norway/ }).getByText('You said you were not here.').waitFor();
  await add.getByLabel('Find a country').fill('france');
  await add.getByText(/^No country to add with this name/).waitFor();
  await add.getByLabel('Find a country').fill('cote');
  await add.getByRole('button', { name: "Côte d'Ivoire" }).click();
  const mark = page.getByRole('dialog', { name: "Côte d'Ivoire" });
  assert.equal(await mark.getByRole('button', { name: 'I was not here' }).count(), 0);
  await mark.getByRole('button', { name: 'I was here' }).click();
  await page.getByText("Côte d'Ivoire is added.").waitFor();
  await number(page, '6 countries');
  await page.getByRole('link', { name: /^Côte d'Ivoire/ }).getByText('only marked by you').waitFor();
  await page.waitForLoadState('networkidle');
  assert.equal(asked.filter((name) => name === 'ExploreWorldShapes').length, 1, 'its border was not there yet');
});

test('explore: what fails can be asked for again, each on its own', async (t) => {
  const page = await openApp(t, { path: '/explore', fail: ['ExploreWorld'] });
  await page.getByText('ExploreWorld: made-up failure').waitFor();
  await page.context().clearCookies({ name: 'mock-fail' });
  await page.getByRole('button', { name: 'Retry' }).click();
  await number(page, '5 countries');

  const without = await openApp(t, { path: '/explore/FR', fail: ['ExploreCountryShapes'] });
  await without.getByText('The map: ExploreCountryShapes: made-up failure').waitFor();
  await number(without, '4 of 6 regions');

  const problem = await openApp(t, { path: '/explore', session: 'explore-problem' });
  await problem.getByText('Not everything could be read the last time: The photos service did not answer.').waitFor();
});

test('explore: a place that is not there says so', async (t) => {
  const page = await openApp(t, { path: '/explore/XX' });
  await page.getByText('There is no country with this code.').waitFor();
  await page.goto(`${APP}/explore/FR/999`);
  await page.getByText('There is no region with this number.').waitFor();
  await page.goto(`${APP}/explore/france`);
  await page.getByRole('heading', { name: 'Not found' }).waitFor();
});

// Explore: the countries, a country with its regions, a region with its towns and days, a town, all towns, the filters that stay on, and the marks by hand.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { APP, openApp, recordMutations, TILES, WIDE } from './app.mjs';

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
  await list.getByText(/^\d+ days · 4 of 6 regions · 6 of 32 towns$/).waitFor();
  await page.getByText('Still reading the regions of Chile.').waitFor();
  await page.getByText('Still reading the towns of Japan.').waitFor();
  await page.getByRole('link', { name: 'OpenStreetMap contributors' }).waitFor();
  await page.getByRole('link', { name: 'Natural Earth' }).waitFor();

  await page.getByRole('link', { name: /^France/ }).click();
  await page.waitForURL(/\/explore\/FR$/);
  await number(page, '4 of 6 regions');
  await number(page, '6 of 32 towns');
  await page.getByText('fewer towns').waitFor();
  await page.getByRole('link', { name: /^Hautes-Lanternes/ }).getByText('0 of 3 towns').waitFor();
  assert.deepEqual((await names(page, 'Regions you were in')).sort(), ['Bruyère-sur-Vent', 'Clos-Rond', 'Hautes-Lanternes', 'Val-Cuivre']);
  assert.deepEqual(await names(page, 'Other regions'), ['Pierre-Haute', 'Île-du-Loin']);
  assert.equal(await page.getByRole('link', { name: 'Natural Earth' }).count(), 0);

  await page.getByRole('link', { name: /^Val-Cuivre/ }).click();
  await page.waitForURL(/\/explore\/FR\/104$/);
  await number(page, '1 of 6 towns');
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
  await number(page, '1 of 4 towns');
  await page.getByRole('link', { name: /^Ullarnes/ }).click();
  await page.waitForURL(/\/explore\/towns\/2102$/);
  await page.getByRole('link', { name: '‹ Iceland' }).click();
  await page.waitForURL(/\/explore\/IS\/IS$/);
});

test('explore: a country goes by the days while its towns are not read, or never are', async (t) => {
  const page = await openApp(t, { path: '/explore/JP' });
  await page.getByText('Its towns are still being read. Until then the colors go by the days.').waitFor();
  await page.getByText('fewer days').waitFor();
  assert.equal(await page.getByText(/of \d+ towns/).count(), 0);
  await page.goto(`${APP}/explore/KE`);
  await number(page, '0 of 2 regions');
  assert.equal(await page.getByText('Its towns are still being read').count(), 0);

  // a region without towns has only its days
  await page.goto(`${APP}/explore/JP/201`);
  await number(page, '2 days');
  await page.getByRole('article', { name: '4 Apr 2019' }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Routes' }).count(), 0);
  assert.equal(await page.locator('.town-names').count(), 0);
});

test("explore: a region's towns: those visited, those only passed, and the others", async (t) => {
  const page = await openApp(t, { path: '/explore/FR/101' });
  await number(page, '4 of 20 towns');
  assert.deepEqual(await names(page, 'Towns you were in'), ['Moulin-Bleu', 'Roche-Tordue', 'Sainte-Plume', 'Champ-Muet']);
  await rows(page, 'Towns you were in').last().getByText('only marked by you, 2009').waitFor();
  const towns = (text) => page.locator('.town-names', { hasText: text });
  assert.deepEqual(await towns('2 still to visit').getByRole('link', { includeHidden: true }).allTextContents(), ['Mare-aux-Hiboux', 'Vieux-Grelot']);
  assert.equal(await page.getByRole('link', { name: 'Vieux-Grelot' }).isVisible(), false, 'closed at first');
  await towns('14 never visited').locator('summary').click();
  await page.getByRole('link', { name: 'Trois-Chouettes' }).click();
  await page.waitForURL(/\/explore\/towns\/1115$/);
  await number(page, '0 days');
  await page.getByRole('link', { name: '‹ Bruyère-sur-Vent' }).click();

  // with a filter the others may have been visited all the same
  await page.goto(`${APP}/explore/FR/101?source=photos`);
  await number(page, '2 of 20 towns');
  await towns('18 not visited with these filters').waitFor();
});

test("explore: the routes over a region's towns are loaded once they are asked for", async (t) => {
  const page = await openApp(t, { path: '/explore/FR/101' });
  const asked = recordQueries(page);
  const routes = page.getByRole('button', { name: 'Routes' });
  assert.equal(await routes.getAttribute('aria-pressed'), 'false');
  await page.reload();
  await routes.waitFor();
  await page.waitForLoadState('networkidle');
  assert.ok(!asked.includes('ActivityRoutes'));
  await routes.click();
  await page.locator('.map-switch button[aria-pressed="true"][aria-busy="false"]').waitFor();
  assert.equal(asked.filter((name) => name === 'ActivityRoutes').length, 1);
  assert.match(page.url(), /\/explore\/FR\/101$/, 'the button opens no town under it');

  // a photo has no route
  await page.goto(`${APP}/explore/FR/101?source=photos`);
  await number(page, '2 of 20 towns');
  assert.equal(await routes.count(), 0);

  const failing = await openApp(t, { path: '/explore/FR/101', fail: ['ActivityRoutes'] });
  await failing.getByRole('button', { name: 'Routes' }).click();
  await failing.getByText('The routes: ActivityRoutes: made-up failure').waitFor();
  const without = await openApp(t, { path: '/explore/FR/101', missing: ['activityOverview'] });
  await number(without, '4 of 20 towns');
  assert.equal(await without.getByRole('button', { name: 'Routes' }).count(), 0);
});

test('explore: a town has its days, with activities and photos', async (t) => {
  const page = await openApp(t, { path: '/explore/towns/1101' });
  await page.getByRole('heading', { name: 'Moulin-Bleu' }).waitFor();
  await page.getByText('Bruyère-sur-Vent · France', { exact: true }).waitFor();
  const day = page.getByRole('article', { name: '1 May 2024' });
  await day.scrollIntoViewIfNeeded();
  await day.locator('.photos a').first().waitFor();
  assert.equal(await page.getByRole('link', { name: 'On OpenStreetMap ↗' }).getAttribute('href'), 'https://www.openstreetmap.org/relation/1101');
  await page.getByRole('region', { name: 'Days' }).getByRole('link').first().click();
  await page.waitForURL(/\/activities\?activity=/);

  // the filters stay on, on the way up too
  await page.goto(`${APP}/explore/towns/1101?source=photos`);
  await number(page, '2 days');
  await page.getByRole('link', { name: '‹ Bruyère-sur-Vent' }).click();
  await page.waitForURL(/\/explore\/FR\/101\?source=photos$/);
});

test('explore: a town whose border was only crossed says so, until it is marked', async (t) => {
  const page = await openApp(t, { path: '/explore/towns/1104' });
  await page.getByText('You crossed its border, but never came within a kilometer of its center, and there are fewer than 20 photos.').waitFor();
  assert.ok((await page.getByRole('region', { name: 'Days' }).getByRole('article').count()) > 0, 'the days of passing');
  const sent = recordMutations(page);
  await page.getByRole('button', { name: 'Mark by hand' }).click();
  await page.getByRole('dialog', { name: 'Vieux-Grelot' }).getByRole('button', { name: 'I was here' }).click();
  await page.getByText('You said you were here.').waitFor();
  assert.equal(await page.getByText('You crossed its border').count(), 0);
  assert.deepEqual(sent, [{ name: 'MarkExplored', variables: { input: { place: 'relation/1104', been: true, year: null } } }]);
  await page.getByRole('link', { name: '‹ Bruyère-sur-Vent' }).click();
  await number(page, '5 of 20 towns');
});

test('explore: a city that is a region and a town has a page for each', async (t) => {
  const page = await openApp(t, { path: '/explore/FR/103' });
  await number(page, '1 of 1 town');
  await page.getByRole('region', { name: 'Towns you were in' }).getByRole('link', { name: /^Clos-Rond/ }).click();
  await page.waitForURL(/\/explore\/towns\/103$/);
  await number(page, '1 day');
  await page.getByText('Clos-Rond · France', { exact: true }).waitFor();
  await page.getByRole('link', { name: '‹ Clos-Rond' }).click();
  await page.waitForURL(/\/explore\/FR\/103$/);
  await number(page, '1 of 1 town');
});

test('explore: all towns, by the first day, the days and the name, and the new ones of a year', async (t) => {
  const page = await openApp(t, { path: '/explore' });
  await page.getByRole('link', { name: 'All towns · 7 visited' }).click();
  await page.waitForURL(/\/explore\/towns$/);
  await number(page, '7 towns and villages');
  await page.getByText('6 in France, 1 in Iceland').waitFor();
  assert.deepEqual(await names(page, 'Every town'), ['Roche-Tordue', 'Sainte-Plume', 'Moulin-Bleu', 'Clos-Rond', 'Tuile-Cuivrée', 'Ullarnes', 'Champ-Muet']);
  await page.getByText('2 still to visit').click();
  await page.getByRole('link', { name: 'Vieux-Grelot' }).waitFor();

  await page.getByRole('button', { name: 'By name' }).click();
  await page.waitForURL(/\?order=name$/);
  assert.equal((await names(page, 'Every town'))[0], 'Champ-Muet');
  await page.getByRole('button', { name: 'Most days' }).click();
  await page.waitForURL(/\?order=days$/);
  assert.equal((await names(page, 'Every town'))[0], 'Moulin-Bleu');
  await page.getByRole('button', { name: '2024 · 2 new' }).click();
  await page.waitForURL(/\?order=days&year=2024$/);
  assert.deepEqual(await names(page, 'Every town'), ['Moulin-Bleu', 'Sainte-Plume']);
  assert.equal(await page.getByText('still to visit').count(), 0, 'the new ones of a year are only visited ones');

  // a filter keeps the order; a period has first days of its own, so there are no years
  await openSheet(page);
  await sheet(page).getByRole('button', { name: 'Custom' }).click();
  await sheet(page).getByLabel('To').fill('2024-05-01');
  await sheet(page).getByRole('button', { name: 'Show', exact: true }).click();
  await page.waitForURL(/\/explore\/towns\?to=2024-05-01&order=days$/);
  // the one marked with 2009 counts too
  await number(page, '5 towns and villages');
  assert.equal(await page.getByRole('group', { name: 'New in' }).count(), 0);
  await page.getByRole('link', { name: /^Moulin-Bleu/ }).click();
  await page.waitForURL(/\/explore\/towns\/1101\?to=2024-05-01$/);
  await number(page, '1 day');
});

test('explore: the lines of the regions on the map of all towns are switched off and on, and stay so', async (t) => {
  const page = await openApp(t, { path: '/explore/towns' });
  const regions = page.getByRole('button', { name: 'Regions' });
  const is = (pressed) => page.locator(`.map-switch button[aria-pressed="${pressed}"]`).waitFor();
  await is(true);
  await regions.click();
  await is(false);
  await page.reload();
  await is(false);
  await regions.click();
  await is(true);
});

test('explore: the addresses of the towns from before lead to those of today', async (t) => {
  const page = await openApp(t, { path: '/explore' });
  await page.goto(`${APP}/towns?town=relation/1101`);
  await page.waitForURL(/\/explore\/towns\/1101$/);
  await page.getByRole('heading', { name: 'Moulin-Bleu' }).waitFor();
  await page.goto(`${APP}/towns?order=visits`);
  await page.waitForURL(/\/explore\/towns\?order=days$/);
  await page.goBack();
  await page.waitForURL(/\/explore\/towns\/1101$/);
});

test('an opened activity shows the towns it went through, the new ones marked', async (t) => {
  const page = await openApp(t, { path: '/activities?activity=a1' });
  const towns = page.getByRole('region', { name: 'Towns' });
  await towns.getByRole('heading', { name: '3 towns, 1 new' }).waitFor();
  assert.deepEqual(await towns.getByRole('link').allTextContents(), ['Moulin-Bleu', 'Sainte-Plume · new', 'Roche-Tordue']);
  await towns.getByRole('link', { name: 'Moulin-Bleu' }).click();
  await page.waitForURL(/\/explore\/towns\/1101$/);
});

test('explore: a tap on the map opens a country, and a region that has only its border', async (t) => {
  const page = await openApp(t, { viewport: WIDE, path: '/explore?from=2021-09-01&to=2021-09-30' });
  // the one country of that month, in the middle of its map
  await tapUntil(page, 'Map of the countries', [0.5, 0.45], /\/explore\/IS\?from=2021-09-01&to=2021-09-30$/);
  await page.goto(`${APP}/explore/KE`);
  await number(page, '0 of 2 regions');
  await tapUntil(page, 'Map of Kenya', [0.5, 0.25], /\/explore\/KE\/302$/);

  // a town that was never visited, on its region's map
  await page.goto(`${APP}/explore/FR/101`);
  await tapUntil(page, 'Map of Bruyère-sur-Vent', [0.5, 0.35], /\/explore\/towns\/11\d\d$/);
  await number(page, '0 days');
  await page.goto(`${APP}/explore/towns?from=2023-01-01&to=2023-12-31`);
  await tapUntil(page, 'Map of the towns', [0.5, 0.45], /\/explore\/towns\/103\?from=/);
});

test("explore: without the map the towns' list still works", async (t) => {
  const page = await openApp(t);
  await page.context().route(TILES, (route) => route.fulfill({ status: 404 }));
  await page.goto(`${APP}/explore/towns`);
  await page.getByText("The map can't be shown now.").waitFor();
  assert.equal(await rows(page, 'Every town').count(), 7);
  assert.equal(await page.getByRole('button', { name: 'Regions' }).count(), 0);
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
  await page.goto(`${APP}/explore/towns/999`);
  await page.getByText('There is no town with this number.').waitFor();
  await page.goto(`${APP}/explore/france`);
  await page.getByRole('heading', { name: 'Not found' }).waitFor();
});

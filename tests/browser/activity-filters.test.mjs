// The activities: the list with its filters, and the map of the routes with the same ones.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openApp } from './app.mjs';

/** The activities as the compact list; they open as cards (activity-cards.test.mjs). */
async function openList(t, options) {
  const page = await openApp(t, options);
  await page.getByRole('button', { name: 'List', exact: true }).click();
  return page;
}

const rows = (page) => page.locator('.list .r');
const sheet = (page) => page.getByRole('dialog', { name: 'Filter activities' });
const openSheet = (page) => page.getByRole('button', { name: 'Filter', exact: true }).click();
const show = (page) => sheet(page).getByRole('button', { name: /^Show / }).click();
const query = (page) => new URL(page.url()).search;
/** The sport is the first word of the line under the name. */
const sports = (page) => rows(page).locator('.t > span').evaluateAll((all) => [...new Set(all.map((s) => s.textContent.split(' · ')[0]))]);

test('activities: every one is counted, fifty listed at a time', async (t) => {
  const page = await openList(t, { path: '/activities' });
  await page.getByText(/^68 in the hub · 1 \d{3} km$/).waitFor();
  assert.equal(await rows(page).count(), 50);
  await page.getByRole('button', { name: 'Show more' }).click();
  assert.equal(await rows(page).count(), 68);
  assert.equal(await page.getByRole('button', { name: 'Show more' }).count(), 0);
});

test('activities: filtered by period, sport and distance, and each filter taken off again', async (t) => {
  const page = await openList(t, { path: '/activities' });
  await openSheet(page);
  await sheet(page).getByRole('button', { name: 'Hiking' }).click();
  await sheet(page).getByRole('button', { name: 'Running' }).click();
  await sheet(page).getByRole('button', { name: 'Custom' }).click();
  await sheet(page).getByLabel('From').fill('2020-01-01');
  await sheet(page).getByLabel('At least (km)').fill('9');
  const counted = Number(/\d+/.exec(await sheet(page).getByRole('button', { name: /^Show / }).textContent())[0]);
  await show(page);
  assert.equal(await rows(page).count(), counted, 'as many as the button said');
  assert.deepEqual((await sports(page)).sort(), ['Hiking', 'Running']);
  assert.equal(query(page), '?from=2020-01-01&sport=hiking,running&min=9');

  await page.getByRole('button', { name: 'Remove filter: Running' }).click();
  assert.deepEqual(await sports(page), ['Hiking']);
  await page.getByRole('button', { name: 'Remove filter: from 9 km' }).click();
  await page.getByRole('button', { name: 'Remove filter: since 1 Jan 2020' }).click();
  assert.equal(query(page), '?sport=hiking');
  // the browser's back takes the last change back
  await page.goBack();
  await page.getByRole('button', { name: 'Remove filter: since 1 Jan 2020' }).waitFor();
  await page.getByRole('button', { name: 'Clear all' }).click();
  await page.getByText(/^68 in the hub/).waitFor();
  assert.equal(query(page), '');
});

test('activities: the distance slider, one end at a time and both at the edge', async (t) => {
  const page = await openList(t, { path: '/activities' });
  await openSheet(page);
  const shortest = sheet(page).getByLabel('Shortest distance');
  await shortest.press('End');
  assert.equal(await sheet(page).getByLabel('At least (km)').inputValue(), await shortest.getAttribute('max'));
  // both ends are at the right now: a tap there has to reach the one that can still move
  const box = await shortest.boundingBox();
  await page.mouse.move(box.x + box.width - 12, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  const atLeast = Number(await sheet(page).getByLabel('At least (km)').inputValue());
  assert.ok(atLeast > 30 && atLeast < 60, `at least ${atLeast} km`);
  assert.equal(await sheet(page).getByLabel('At most (km)').inputValue(), '', 'the other end is still open');
});

test('activities: those that start near a place, which stays out of the address', async (t) => {
  const page = await openList(t, { path: '/activities' });
  await openSheet(page);
  await sheet(page).getByLabel('Starts near a place').check();
  assert.ok(await sheet(page).getByRole('button', { name: 'Choose the place on the map' }).isDisabled());
  const places = sheet(page).getByRole('region', { name: 'Map of the starts' }).getByRole('button', { name: /started here$/ });
  await places.first().waitFor();
  assert.equal(await places.count(), 4, 'every place but the one in the game');
  await places.first().click();
  const near = await sheet(page).getByRole('button', { name: /^Show / }).textContent();
  assert.notEqual(near, 'Show 68 activities');
  // the end begins with the same place, and every one here is a loop
  await sheet(page).getByLabel('Ends near a place').check();
  assert.equal(await sheet(page).getByRole('button', { name: /^Show / }).textContent(), near);
  await sheet(page).getByLabel('Ends near a place').uncheck();
  await show(page);
  const found = await rows(page).count();
  assert.equal(`Show ${found} activities`, near);
  assert.equal(query(page), '?near=start');

  // closer, at the same address
  await openSheet(page);
  await sheet(page).getByLabel(/^Near is within/).press('Home');
  await show(page);
  await page.getByRole('button', { name: 'Remove filter: starts within 100 m' }).waitFor();
  assert.equal(query(page), '?near=start');
  assert.ok((await rows(page).count()) < found, 'fewer start within 100 m');
});

test("activities: a widget's address opens the list from its day on", async (t) => {
  const from = new Date(Date.now() - 10 * 86400_000).toISOString().slice(0, 10);
  const page = await openApp(t, { path: `/activities?from=${from}` });
  await page.getByText(/^5 found · /).waitFor();
});

test('activities: an opened one goes back to the list as it was', async (t) => {
  const page = await openList(t, { path: '/activities?sport=hiking' });
  const found = await rows(page).count();
  await rows(page).nth(1).click();
  await page.waitForURL(/\?activity=/);
  await page.getByRole('link', { name: '‹ Activities' }).click();
  await page.waitForURL(/\?sport=hiking$/);
  assert.equal(await rows(page).count(), found);

  // opened by its address there is no list to go back to
  const direct = await openApp(t, { path: '/activities?activity=a1' });
  await direct.getByRole('link', { name: '‹ Activities' }).click();
  await direct.getByText(/^68 in the hub/).waitFor();
});

test('activities: a list that does not load can be asked for again', async (t) => {
  const page = await openList(t, { path: '/activities', fail: ['ActivityOverview'] });
  await page.getByRole('alert').getByRole('button', { name: 'Retry' }).waitFor();
  await page.context().clearCookies({ name: 'mock-fail' });
  await page.getByRole('alert').getByRole('button', { name: 'Retry' }).click();
  await rows(page).first().waitFor();
});

test('routes: the map has the filters of the list, and leaves virtual rides out until they are picked', async (t) => {
  const page = await openList(t, { path: '/activities?sport=hiking' });
  await page.getByRole('link', { name: 'Map', exact: true }).click();
  await page.waitForURL(/\/activities\/map\?sport=hiking$/);
  await page.getByText(/^17 routes · \d+ km$/).waitFor();
  await page.getByRole('region', { name: 'Map of the routes' }).locator('canvas').waitFor();

  await page.getByRole('button', { name: 'Remove filter: Hiking' }).click();
  await page.getByText(/^51 routes · .* km · 9 without a route · 8 virtual, shown when you pick their sport$/).waitFor();
  await openSheet(page);
  await sheet(page).getByRole('button', { name: 'Virtual ride' }).click();
  await show(page);
  await page.getByText(/^8 routes · \d+ km$/).waitFor();
  await page.getByRole('link', { name: 'List', exact: true }).click();
  await page.waitForURL(/\/activities\?sport=virtual_ride$/);
  assert.equal(await rows(page).count(), 8);
});

test('routes: a tap on a route says who went there, and an opened one goes back to the map as it was', async (t) => {
  // a single ride, so its route is in the middle of the map
  const page = await openApp(t, { path: '/activities/map?sport=road_biking&max=10' });
  const map = page.getByRole('region', { name: 'Map of the routes' });
  await map.locator('canvas').waitFor();
  await page.waitForLoadState('networkidle');
  const here = page.getByRole('region', { name: 'Activities here' });
  const box = await map.boundingBox();
  // along the middle, from the left, until the finger is on the line
  for (let x = 12; x < box.width && (await here.count()) === 0; x += 12) await map.click({ position: { x, y: box.height / 2 } });
  await here.getByText('1 activity here').waitFor();
  await here.getByRole('link', { name: /Morning loop/ }).click();
  await page.waitForURL(/\/activities\?activity=a1$/);
  await page.getByRole('link', { name: '‹ Routes' }).click();
  await page.waitForURL(/\/activities\/map\?sport=road_biking&max=10$/);
  await here.getByText('Morning loop').waitFor();
  await here.getByRole('button', { name: 'Close' }).click();
  assert.equal(await here.count(), 0);
});

test('routes: opened by its address, with filters nothing matches', async (t) => {
  const page = await openApp(t, { path: '/activities/map?min=5000' });
  await page.getByText('No routes to show with these filters.').waitFor();
  await page.getByRole('button', { name: 'Remove filter: from 5000 km' }).click();
  await page.getByText(/^51 routes/).waitFor();
});

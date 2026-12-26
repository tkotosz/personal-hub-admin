// The activities as cards: what is on them, their maps, and the switch to the list.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openApp, TILES } from './app.mjs';

const cards = (page) => page.locator('.act');
const card = (page, name) => cards(page).filter({ has: page.getByRole('heading', { name, exact: true }) }).first();
/** The operations (by name) the page asks for. */
function recordQueries(page) {
  const asked = [];
  page.on('request', (request) => {
    const name = /^\s*query\s+(\w+)/.exec(request.url().endsWith('/graphql') ? (request.postDataJSON()?.query ?? '') : '')?.[1];
    if (name !== undefined) asked.push(name);
  });
  return asked;
}

test('cards: an activity with its map, numbers, weather, place, photos and what was new', async (t) => {
  const page = await openApp(t, { path: '/activities' });
  const one = card(page, 'Valley walk');
  await one.getByRole('img', { name: 'The route on a map' }).waitFor();
  assert.ok(await one.getByRole('img', { name: 'The route on a map' }).evaluate((img) => img.decode().then(() => img.naturalWidth > 0)), 'the map is drawn');
  await one.getByText('Hiking', { exact: true }).waitFor();
  await one.getByText('· Moulin-Bleu ·').waitFor();
  await one.getByRole('img', { name: 'showers' }).waitFor();
  await one.getByText('7°').waitFor();
  assert.deepEqual(await one.locator('.act-numbers > div').allInnerTexts(), ['2.2 km\ndistance', '50m\ntime', '120 m\nclimb']);
  await one.getByText('First time on Lantern Rock').waitFor();
  await one.getByText('New town: Sainte-Plume').waitFor();
  await one.getByRole('img', { name: '70 photos' }).getByText('+68').waitFor();
});

test('cards: the map waits for the photos, which lie on it', async (t) => {
  const page = await openApp(t);
  let answer;
  const mayCome = new Promise((resolve) => (answer = resolve));
  await page.route('**/graphql**', async (route) => {
    if (route.request().postDataJSON()?.query?.includes('query CardPhotos')) await mayCome;
    await route.continue();
  });
  await page.goto(new URL('/activities', page.url()).href);
  const one = card(page, 'Morning loop');
  await one.getByText('First time on Lantern Rock').waitFor();
  assert.equal(await one.locator('.act-map').count(), 0);
  answer();
  await one.getByRole('img', { name: 'The route on a map' }).waitFor();
  await one.getByRole('img', { name: '70 photos' }).waitFor();
});

test('cards: a virtual ride is only a line, one without a route has no picture', async (t) => {
  const page = await openApp(t, { path: '/activities?sport=virtual_ride,indoor_cycling' });
  const ride = card(page, 'Island laps');
  await ride.scrollIntoViewIfNeeded();
  await ride.getByRole('img', { name: 'The route', exact: true }).waitFor();
  assert.equal(await ride.locator('.act-map').count(), 0);
  const indoors = card(page, 'Rainy day ride');
  await indoors.getByText('Indoor cycling').waitFor();
  assert.equal(await indoors.locator('.act-picture').count(), 0);
});

test("cards: without the map's server they show the plain line", async (t) => {
  const page = await openApp(t, { path: '/activities' });
  await page.context().route(TILES, (route) => route.fulfill({ status: 404 }));
  await page.reload();
  await card(page, 'Morning loop').getByRole('img', { name: 'The route', exact: true }).waitFor();
  assert.equal(await page.locator('body > .still-map').count(), 0);
});

test('cards: asked for in groups, when they come near', async (t) => {
  const page = await openApp(t);
  const asked = recordQueries(page);
  await page.goto(new URL('/activities', page.url()).href);
  await card(page, 'Morning loop').getByRole('img', { name: 'The route on a map' }).waitFor();
  const before = asked.filter((name) => name === 'ActivityCards').length;
  assert.ok(before >= 1 && before <= 2, `${before} groups at the top`);
  await cards(page).nth(49).scrollIntoViewIfNeeded();
  await cards(page).nth(49).locator('.act-map img, .act-line, .act-firsts').first().waitFor();
  assert.ok(asked.filter((name) => name === 'ActivityCards').length <= 5, 'one request for ten cards');
  assert.equal(await cards(page).count(), 50);
  await page.getByRole('button', { name: 'Show more' }).click();
  await cards(page).nth(67).waitFor();
});

test('cards: an opened one goes back to where it was', async (t) => {
  const page = await openApp(t, { path: '/activities' });
  const far = cards(page).nth(20);
  await far.scrollIntoViewIfNeeded();
  await far.locator('.act-firsts').waitFor();
  const name = await far.getByRole('heading').textContent();
  await far.click();
  await page.waitForURL(/\?activity=/);
  await page.getByRole('heading', { name, level: 1 }).waitFor();
  await page.getByRole('link', { name: '‹ Activities' }).click();
  await page.waitForURL(/\/activities$/);
  await page.waitForFunction(() => {
    const { top, bottom } = document.querySelectorAll('.act')[20].getBoundingClientRect();
    return bottom > 0 && top < innerHeight;
  });
});

test('cards or list: the device remembers which', async (t) => {
  const page = await openApp(t, { path: '/activities?sport=hiking' });
  const found = await cards(page).count();
  await page.getByRole('button', { name: 'List', exact: true }).click();
  assert.equal(await page.locator('.list .r').count(), found);
  assert.equal(await cards(page).count(), 0);
  await page.reload();
  await page.locator('.list .r').first().waitFor();
  await page.getByRole('button', { name: 'Cards', exact: true }).click();
  await cards(page).first().waitFor();
});

test('cards: still whole without photos, and what fails can be asked for again', async (t) => {
  const withoutPhotos = await openApp(t, { path: '/activities', fail: ['CardPhotos'] });
  await card(withoutPhotos, 'Morning loop').getByRole('img', { name: 'The route on a map' }).waitFor();
  assert.equal(await withoutPhotos.getByRole('alert').count(), 0);
  assert.equal(await withoutPhotos.locator('.act-photos').count(), 0);

  const page = await openApp(t, { path: '/activities', fail: ['ActivityCards'] });
  const alert = page.getByRole('alert').first();
  await alert.getByText(/^Maps, weather and firsts: /).waitFor();
  await card(page, 'Morning loop').getByText('distance').waitFor();
  await page.context().clearCookies({ name: 'mock-fail' });
  await alert.getByRole('button', { name: 'Retry' }).click();
  await card(page, 'Morning loop').getByRole('img', { name: 'The route on a map' }).waitFor();
});

// The small pictures of photos: no answer of the hub has them in it. Each has its address, which needs the login, and is loaded when it comes near the screen.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openApp, WIDE } from './app.mjs';

const SMALL = '**/thumbnails/*.webp';
const day = (page, number) => page.getByRole('region', { name: `Day ${number}`, exact: true });
/** The addresses of the small pictures the page asks for from now on, and the answers of the hub that had one in them. */
function watch(page) {
  const asked = new Set();
  const withPictures = [];
  page.on('request', (request) => request.url().includes('/thumbnails/') && asked.add(new URL(request.url()).pathname));
  page.on('response', async (response) => {
    if (response.url().endsWith('/graphql') && (await response.text().catch(() => '')).includes('UklGR')) withPictures.push(response.request().postData());
  });
  return { asked, withPictures };
}
/** How many images are drawn. */
const drawn = (images) => images.evaluateAll((all) => all.filter((image) => image.naturalWidth > 0).length);
const until = async (isSo, what) => {
  for (let tries = 0; tries < 100; tries++) {
    if (await isSo()) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.fail(what);
};
const openPicker = async (page, number, text) => {
  await day(page, number).getByRole('button', { name: text }).click();
  const picks = page.getByRole('dialog', { name: `Photos of day ${number}` }).locator('.trip-picks');
  await picks.locator('button').nth(119).waitFor();
  return picks;
};

test('a trip: its answer has no pictures, and those far down the page wait until they are scrolled to', async (t) => {
  const page = await openApp(t);
  const { asked, withPictures } = watch(page);
  await page.goto(page.url().replace(/\/$/, '/trips/kettle'));
  const first = day(page, 1).locator('.trip-shot img');
  const last = day(page, 4).locator('.trip-shot');
  await until(async () => (await drawn(first)) > 1, 'the first day has its pictures');
  await page.waitForTimeout(500);
  const before = asked.size;
  assert.equal(await drawn(last.locator('img')), 0);
  const empty = await last.first().boundingBox();
  await last.first().scrollIntoViewIfNeeded();
  await until(async () => (await drawn(last.locator('img'))) > 1, 'the last day has its pictures once it is there');
  assert.ok(asked.size > before);
  const { width, height } = await last.first().boundingBox();
  assert.deepEqual([width, height], [empty.width, empty.height], 'its place was kept');
  assert.deepEqual(withPictures, []);
});

test('the photos on the map have their small pictures, and one that can not be loaded is an empty pin', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle', viewport: WIDE });
  const pins = page.getByRole('region', { name: 'Map of the trip' }).locator('.trip-pin');
  await until(async () => (await pins.count()) > 1 && (await drawn(pins.locator('img'))) === (await pins.count()), 'every pin has its picture');
  await page.route(SMALL, (route) => route.fulfill({ status: 404 }));
  await page.reload();
  await until(async () => (await pins.count()) > 1, 'the pins are there');
  await page.waitForTimeout(500);
  assert.equal(await pins.locator('img').count(), 0);
});

test('the picker: 120 places at once, the pictures as they come near, and none where it fails', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle' });
  const { asked, withPictures } = watch(page);
  let failing = '';
  await page.route(SMALL, (route) => (new URL(route.request().url()).pathname === failing ? route.fulfill({ status: 404 }) : route.fallback()));
  page.on('response', async (response) => {
    if (failing !== '' || !response.request().postData()?.includes('query Photos(')) return;
    failing = (await response.json()).data.photos.nodes.at(-1).thumbnailPath;
  });
  // the first page of the answer is the end of the day: the one that fails is the last of it, far down
  const picks = await openPicker(page, 3, '1 of 120 photos shown');
  const images = picks.locator('img');
  await until(async () => (await drawn(images)) > 8, 'those on the screen are drawn');
  await page.waitForTimeout(500);
  assert.ok(asked.size < 110, `${asked.size} of 120 are asked for`);
  await picks.locator('button').last().scrollIntoViewIfNeeded();
  await until(async () => (await drawn(picks.locator('button:last-child img'))) === 1, 'the last one is drawn');
  for (const pick of await picks.locator('button').all()) await pick.scrollIntoViewIfNeeded();
  // one has no picture, and one could not be loaded
  await until(async () => (await drawn(images)) === 118, 'all are drawn but two');
  assert.equal(await images.evaluateAll((all) => all.filter((image) => image.hasAttribute('src') && image.complete && image.naturalWidth === 0).length), 0, 'no broken picture');
  assert.deepEqual(withPictures, []);
});

test('the page Photos shows the name of the file where a picture can not be loaded', async (t) => {
  const page = await openApp(t, { path: '/photos' });
  const photos = page.locator('.photos a');
  await until(async () => (await drawn(photos.first().locator('img'))) === 1, 'the first is drawn');
  assert.equal(await photos.nth(5).textContent(), 'IMG_1005.jpg', 'it has none');
  await page.route(SMALL, (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await page.reload();
  await photos.first().getByText('IMG_1000.jpg').waitFor();
});

test('the deck and the viewer have the small pictures of the next photos ready', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle' });
  // the photos themselves never come
  await page.route(/\/ids\/trip-picture-\d+$/, () => {});
  const images = (await openPicker(page, 3, '1 of 120 photos shown')).locator('img');
  // until those of the picker are in
  for (let before = -1, now = 0; now === 0 || now !== before; ) {
    await page.waitForTimeout(500);
    [before, now] = [now, await drawn(images)];
  }
  const { asked } = watch(page);
  await page.getByRole('button', { name: 'Sort the rest (119)' }).click();
  const deck = page.locator('.photo-deck');
  await until(async () => asked.size === 5, 'its own and four more');
  await until(async () => (await drawn(deck.locator('.swipe-card img'))) === 1 && (await drawn(deck.locator('.photo-deck-next img'))) === 1, 'this one and the next are drawn');
  await page.keyboard.press('ArrowLeft');
  await deck.getByText('2 of 119').waitFor();
  assert.equal(await drawn(deck.locator('.swipe-card img')), 1, 'the next one is there at once');
  await page.goBack();
  await page.goBack();

  await day(page, 1).getByRole('button', { name: 'The kettle at the crossroads' }).click();
  await until(async () => (await drawn(page.locator('.trip-slide img'))) === 6, 'all of the day, as they are so near');
});

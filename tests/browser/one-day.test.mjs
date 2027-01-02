// A trip of one day: its climb, the day by the clock, what the owner does there, and what a guest sees.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ask, fingers, mapButtons, mapFills, noScreenError, openApp, openGuest, PHONE, recordMutations, WIDE, WIDTHS } from './app.mjs';

const path = '/trips/kettle-hill-day';
const climb = (page) => page.getByRole('img', { name: 'Heights along the way: 104 m at the start, 1 345 m on Kettle Hill, 187 km in all' });
const map = (page) => page.getByRole('region', { name: 'Map of the trip' });
const viewer = (page) => page.getByRole('dialog', { name: 'Photos of the trip' });
const dot = (page) => page.locator('.trail-dot');
const told = (page) => page.locator('.trip-clock > li').evaluateAll((all) => all.map((one) => [...one.querySelectorAll('time, b, .trip-where')].map((part) => part.textContent).join(' ')));

for (const viewport of WIDTHS) {
  test(`one day, ${viewport.width} pixels wide: the climb, the numbers and the clock, in the time of the trip wherever the browser is`, async (t) => {
    const page = await openApp(t, { viewport, path, timezoneId: 'America/New_York' });
    await climb(page).waitFor();
    const { width } = await climb(page).boundingBox();
    assert.equal(width, viewport.width, 'as wide as the page');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), viewport.width);
    const moments = await told(page);
    assert.match(moments[0], /^05:48 Set off$/);
    assert.match(moments[1], /^08:18 after 48 km, at 1\d\d m$/);
    assert.match(moments.at(-3), /^19:12 Arrived at the top, Kettle Hill$/);
    assert.match(moments.at(-2), /^19:18$/);
    assert.doesNotMatch(await page.locator('.trip').innerText(), /Day 1|1 day|Whole trip/i);
    await page.getByText(/^187 km$/).first().waitFor();
    await page.getByText('9h 20m').waitFor();
    await map(page).locator('canvas.maplibregl-canvas').waitFor();
    await map(page).scrollIntoViewIfNeeded();
    assert.deepEqual(await mapButtons(page), ['Photos', 'Full screen']);
    await noScreenError(page, path);
  });
}

test('the mouse on the climb: how far and how high it is there, and the place on the map, until it leaves', async (t) => {
  const page = await openApp(t, { viewport: WIDE, path });
  await map(page).locator('canvas.maplibregl-canvas').waitFor();
  const { x, y, width, height } = await climb(page).boundingBox();
  await page.getByText('Lower Whistle', { exact: true }).first().waitFor();
  await page.mouse.move(x + width / 2, y + height - 10);
  await climb(page).getByText(/^94 km, 1\d\d m$/).waitFor();
  const at = await dot(page).boundingBox();
  await page.mouse.move(x + width - 1, y + 10);
  await climb(page).getByText(/^187 km, 1 3\d\d m$/).waitFor();
  const later = await dot(page).boundingBox();
  assert.ok(later.x > at.x + 50 && later.y < at.y - 50, 'the dot went along');
  await page.mouse.move(x + width / 2, y - 40);
  await dot(page).waitFor({ state: 'detached' });
  assert.equal(await climb(page).locator('.trip-climb-cursor').count(), 0);
});

test('a finger on the climb: what it touched stays until the next touch elsewhere, and a move up scrolls the page', async (t) => {
  const page = await openApp(t, { path });
  await map(page).locator('canvas.maplibregl-canvas').waitFor();
  const { x, y, width, height } = await climb(page).boundingBox();
  const touch = await fingers(page);
  await touch('touchStart', [x + width / 2, y + height - 20]);
  await touch('touchMove', [x + width * 0.6, y + height - 20]);
  await touch('touchMove', [x + width * 0.75, y + height - 20]);
  await touch('touchEnd');
  await climb(page).getByText(/^140 km, 1\d\d m$/).waitFor();
  assert.equal(await dot(page).count(), 1);
  await page.getByRole('heading', { name: 'Up Kettle Hill in a Day' }).tap();
  await dot(page).waitFor({ state: 'detached' });
  await touch('touchStart', [x + width / 2, y + height - 20]);
  for (const up of [40, 90, 150]) await touch('touchMove', [x + width / 2, y + height - 20 - up]);
  await touch('touchEnd');
  await page.waitForFunction(() => scrollY > 50);
  assert.equal(await dot(page).count(), 0);
});

test('on a phone one finger on the map scrolls the page; in full screen it moves the map', async (t) => {
  const page = await openApp(t, { path });
  await map(page).locator('canvas.maplibregl-canvas').waitFor();
  await map(page).scrollIntoViewIfNeeded();
  const isInPage = () => page.locator('.map-frame .maplibregl-cooperative-gesture-screen').count();
  assert.equal(await isInPage(), 1);
  await page.getByRole('button', { name: 'Full screen' }).click();
  assert.equal(await mapFills(page), 'window');
  assert.equal(await isInPage(), 0);
  await page.goBack();
  await page.getByRole('button', { name: 'Full screen' }).waitFor();
  assert.equal(await isInPage(), 1);
});

test('photos: those under the climb open as a group, those of a moment among all of the day', async (t) => {
  const page = await openApp(t, { viewport: WIDE, path });
  const under = page.locator('.trip-climb-photos button');
  assert.ok((await under.count()) >= 5);
  const overlaps = await under.evaluateAll((all) => all.filter((one, i) => i > 0 && one.offsetLeft < all[i - 1].offsetLeft + all[i - 1].offsetWidth).length);
  assert.equal(overlaps, 0);
  const last = under.last();
  const many = Number(/^(\d+) photos$/.exec(await last.getAttribute('aria-label'))[1]);
  await last.click();
  await viewer(page).getByText(`1 of ${many}`).waitFor();
  await page.goBack();
  await viewer(page).waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Soup at the ferry' }).click();
  await viewer(page).getByText('4 of 17').waitFor();
  await viewer(page).getByText('Sat 13 Jun at 13:06').waitFor();
  await viewer(page).getByRole('button', { name: 'Main photo of the day' }).waitFor();
});

test('what the owner does on a trip is there on one of a single day, too', async (t) => {
  const page = await openApp(t, { path });
  const sent = recordMutations(page);
  assert.equal(await page.getByRole('link', { name: 'To the top and not back' }).getAttribute('href'), '/activities?activity=o1');
  for (const name of ['Share', 'Edit']) assert.equal(await page.getByRole('navigation', { name: 'Trip' }).getByRole('button', { name, exact: true }).count(), 1);
  await page.getByRole('button', { name: 'Edit the day' }).click();
  const form = page.getByRole('dialog', { name: 'The day' });
  await form.getByRole('textbox', { name: 'How was it?' }).fill('');
  await form.getByRole('button', { name: 'Save' }).click();
  await form.waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Write something about this day' }).waitFor();
  await page.getByRole('button', { name: '17 of 120 photos shown' }).click();
  await page.getByRole('dialog', { name: 'Photos of the day' }).waitFor();
  await page.goBack();
  await page.getByRole('button', { name: 'Edit the day' }).click();
  await form.getByRole('checkbox', { name: /^To the top/ }).uncheck();
  await form.getByRole('button', { name: 'Save' }).click();
  await form.waitFor({ state: 'detached' });
  // without its only activity there is no climb, and nothing else is lost
  await climb(page).waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Edit the day' }).waitFor();
  assert.deepEqual(sent.map((s) => s.name), ['ChangeTripDay', 'LeaveOutTripActivity']);
});

test('with a second day it is a trip as any other, and with one again it is not', async (t) => {
  const page = await openApp(t, { path });
  const lastDay = async (to) => {
    await page.getByRole('navigation', { name: 'Trip' }).getByRole('button', { name: 'Edit' }).click();
    const form = page.getByRole('dialog', { name: 'Edit the trip' });
    await form.getByLabel('Last day').fill(to);
    await form.getByRole('button', { name: 'Save' }).click();
    await form.waitFor({ state: 'detached' });
  };
  await climb(page).waitFor();
  await lastDay('2026-06-14');
  await page.getByRole('region', { name: 'Day 2', exact: true }).waitFor();
  assert.equal(await climb(page).count(), 0);
  await lastDay('2026-06-13');
  await climb(page).waitFor();
});

for (const [name, viewport] of [['a phone', PHONE], ['a wide screen', WIDE]]) {
  test(`a guest on ${name} sees the day as the owner does, with nothing to change`, async (t) => {
    const owner = await openApp(t, { path });
    await ask(owner, 'mutation { shareTrip(input: { tripId: "kettle-hill-day", withPhotos: true, withNotes: true }) { trip { id } } }');
    const { url } = (await ask(owner, '{ trip(id: "kettle-hill-day") { share { url } } }')).trip.share;
    const { page } = await openGuest(t, url, { viewport, timezoneId: 'Asia/Tokyo' });
    await climb(page).waitFor();
    assert.deepEqual(await told(page), await told(owner));
    assert.ok((await page.locator('.trip-climb-photos button').count()) >= 3);
    assert.equal(await page.getByRole('button', { name: /^(Edit|Share|Write|\d+ of)/ }).count(), 0);
    assert.equal(await page.getByRole('link', { name: 'To the top and not back' }).count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), viewport.width);
  });
}

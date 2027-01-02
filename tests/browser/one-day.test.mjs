// A trip of one day: its climb, the day by the clock, what the owner does there, and what a guest sees.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ask, fingers, mapButtons, mapFills, noScreenError, openApp, openGuest, PHONE, recordMutations, WIDE, WIDTHS } from './app.mjs';

const path = '/trips/kettle-hill-day';
const climb = (page) => page.getByRole('img', { name: 'Heights along the way: 104 m at the start, 1 345 m on Kettle Hill, 187 km in all' });
const anyClimb = (page) => page.getByRole('img', { name: /^Heights along the way/ });
const map = (page) => page.getByRole('region', { name: 'Map of the trip' });
const viewer = (page) => page.getByRole('dialog', { name: 'Photos of the trip' });
const dot = (page) => page.locator('.trail-dot');
/** The trip with something changed, as the hub answers it. */
const withTrip = (page, change) =>
  page.route('**/graphql', async (route) => {
    const response = await route.fetch();
    const answer = await response.json();
    if (answer.data?.trip?.days) change(answer.data.trip, answer.data.trip.days[0]);
    await route.fulfill({ response, json: answer });
  });
/** Opens it again with that changed. */
const openWith = async (t, viewport, change) => {
  const page = await openApp(t, { viewport, path });
  await withTrip(page, change);
  await page.reload();
  await page.locator('.trip-climb').waitFor();
  return page;
};
const boxOf = (one) => one.boundingBox();
const meet = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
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

for (const viewport of WIDTHS) {
  test(`what was taken at the top is marked at the top, ${viewport.width} pixels wide`, async (t) => {
    const page = await openApp(t, { viewport, path });
    await climb(page).waitFor();
    const [stem, top] = [await boxOf(page.locator('.trip-climb-stem').last()), await boxOf(climb(page).locator('.trip-climb-dot').nth(1))];
    assert.ok(stem.y < top.y + 20, `its line ends at ${stem.y}, the top is at ${top.y}`);
  });
}

test('a photo opened with the keys has them again when the viewer is closed', async (t) => {
  const page = await openApp(t, { viewport: WIDE, path });
  const photo = page.getByRole('button', { name: 'Soup at the ferry' });
  await photo.focus();
  await page.keyboard.press('Enter');
  await viewer(page).waitFor();
  await page.keyboard.press('Escape');
  await viewer(page).waitFor({ state: 'detached' });
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Soup at the ferry');
});

test('of two summits near each other the higher one has its name on the map, and the other where there is room', async (t) => {
  for (const viewport of WIDTHS) {
    const page = await openWith(t, viewport, (_, day) => day.summits.unshift({ ...day.summits[0], name: 'Lesser Goose Peak', elevationMeters: 1290, latitude: day.summits[0].latitude - 0.012, longitude: day.summits[0].longitude - 0.012 }));
    await map(page).locator('canvas.maplibregl-canvas').waitFor();
    const peaks = map(page).locator('.trip-peak');
    assert.deepEqual(await peaks.evaluateAll((all) => all.map((peak) => [peak.textContent, peak.offsetWidth > 20])), [['Lesser Goose Peak', false], ['Kettle Hill', true]]);
  }
});

test('on a day without much height the number of the top stands above its place', async (t) => {
  for (const viewport of WIDTHS) {
    const page = await openWith(t, viewport, (_, day) => {
      day.summits = [];
      day.activities[0].heights = Array.from({ length: 496 }, (_, i) => 190 + Math.round(20 * Math.sin(i / 60)));
      day.activities[0].distanceMeters = day.distanceMeters = 12_300;
    });
    const top = await boxOf(anyClimb(page).getByText('210 m', { exact: true }));
    const dot = await boxOf(anyClimb(page).locator('.trip-climb-dot').nth(1));
    assert.ok(dot.y > top.y + top.height && dot.y < top.y + top.height + 20, `the number ends at ${top.y + top.height}, its place is at ${dot.y}`);
    assert.equal(await page.locator('.trip-climb-ends').innerText().then((text) => text.endsWith('12.3 km')), true);
  }
});

test('where the way rises at once, the name of the start is below it', async (t) => {
  for (const viewport of WIDTHS) {
    const page = await openWith(t, viewport, (_, day) => (day.activities[0].heights = Array.from({ length: 496 }, (_, i) => 110 + Math.round(1235 * Math.sin((Math.PI * i) / 495) ** 1.3))));
    await page.locator('.trip-climb-ends').getByText(/Lower Whistle/).waitFor();
    assert.equal(await anyClimb(page).getByText('Lower Whistle').isVisible(), false);
  }
  const flat = await openApp(t, { path });
  assert.equal(await climb(flat).getByText('Lower Whistle').isVisible(), true);
});

test('moments with one photo each are side by side', async (t) => {
  const hours = (_, day) => day.photos.forEach((photo, i) => (photo.takenAt = new Date(Date.parse('2026-06-13T04:00:00Z') + i * 45 * 60_000).toISOString()));
  for (const [viewport, across] of [[WIDTHS[0], 2], [WIDTHS[1], 3], [WIDE, 2]]) {
    const page = await openWith(t, viewport, hours);
    const shots = await page.locator('.trip-clock .is-single .trip-shot').evaluateAll((all) => all.map((one) => one.getBoundingClientRect().toJSON()));
    assert.equal(shots.filter(({ y }) => Math.abs(y - shots[0].y) < 2).length, across);
    assert.ok(!shots.some((one, i) => shots.some((other, j) => j > i && meet(one, other))));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), viewport.width);
    // a tall photo does not make its place taller
    const first = page.locator('.trip-clock .is-single .trip-shot').first();
    await first.locator('img').evaluate((img) => {
      img.src = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="900"/>');
      return img.decode();
    });
    assert.ok(Math.abs((await boxOf(first)).height - shots[0].height) < 2);
  }
});

test('on a phone a photo at the northern end is on the map as a whole', async (t) => {
  const page = await openApp(t, { viewport: WIDTHS[0], path });
  await map(page).locator('canvas.maplibregl-canvas').waitFor();
  await page.getByRole('button', { name: 'Photos', exact: true }).click();
  const tops = await map(page).locator('.trip-pin em').evaluateAll((all) => all.map((one) => one.getBoundingClientRect().top));
  assert.ok(Math.min(...tops) >= (await boxOf(map(page))).y, 'their numbers, too');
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
  test(`a guest on ${name} of a day without photos has the name right above the climb`, async (t) => {
    const owner = await openApp(t, { path });
    await ask(owner, 'mutation { shareTrip(input: { tripId: "kettle-hill-day", withPhotos: false, withNotes: false }) { trip { id } } }');
    const { page } = await openGuest(t, (await ask(owner, '{ trip(id: "kettle-hill-day") { share { url } } }')).trip.share.url, { viewport });
    const [numbers, shape] = [await boxOf(page.locator('.trip-sums')), await boxOf(climb(page))];
    if (viewport === WIDE) assert.ok(shape.y - numbers.y - numbers.height < 30, 'no empty area between them');
    assert.ok((await boxOf(page.getByRole('heading', { level: 1 }))).y >= 15);
  });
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

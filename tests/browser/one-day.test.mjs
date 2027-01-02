// A trip of one day, laid out as a trail: the day by the clock, the map, the heights, what the owner does there, and what a guest sees.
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

const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth);
/** Whether a moment is the one that is read, by its time. */
const isRead = (page, time) => page.locator('.trip-clock > li.on').filter({ hasText: time }).waitFor();

for (const viewport of WIDTHS) {
  test(`one day, ${viewport.width} pixels wide: the heights, the numbers and the clock, in the time of the trip wherever the browser is`, async (t) => {
    const page = await openApp(t, { viewport, path, timezoneId: 'America/New_York' });
    await climb(page).waitFor();
    assert.equal((await boxOf(climb(page))).width, viewport.width, 'as wide as the page');
    assert.equal(await overflow(page), viewport.width);
    const moments = await told(page);
    assert.match(moments[0], /^05:48 Set off$/);
    assert.match(moments[1], /^08:18 after 48 km, at 1\d\d m$/);
    assert.match(moments.at(-3), /^19:12 Arrived at the top, Kettle Hill$/);
    assert.match(moments.at(-2), /^19:18$/);
    assert.doesNotMatch(await page.locator('.trail').innerText(), /Day 1|1 day|Whole/i);
    await page.getByText(/^187 km$/).first().waitFor();
    await page.getByText('9h 20m riding').waitFor();
    await map(page).locator('canvas.maplibregl-canvas').waitFor();
    assert.deepEqual(await mapButtons(page), ['Photos', 'Full screen']);
    await noScreenError(page, path);
  });
}

test('on a wide screen the day is on the left, the map on the right and the heights at the bottom, and both stay while the day is read', async (t) => {
  const page = await openApp(t, { viewport: WIDE, path });
  await climb(page).waitFor();
  for (const isScrolled of [false, true]) {
    if (isScrolled) await page.locator('.trip-clock > li').last().evaluate((li) => li.scrollIntoView());
    const [side, frame, heights] = [await boxOf(page.locator('.trail main')), await boxOf(map(page)), await boxOf(page.locator('.trip-climb'))];
    assert.ok(side.x === 0 && Math.abs(frame.x - side.width) < 2, 'side by side');
    assert.equal(frame.x + frame.width, WIDE.width);
    assert.ok(frame.y === 0 && Math.abs(frame.y + frame.height - heights.y) < 2, 'the heights are below the map');
    assert.equal(heights.y + heights.height, WIDE.height);
  }
});

for (const [name, viewport] of [['a phone', PHONE], ['a wide screen', WIDE]]) {
  test(`what is read on ${name} is marked on the map and below the heights, and a time there leads to it`, async (t) => {
    const page = await openApp(t, { viewport, path });
    await map(page).locator('canvas.maplibregl-canvas').waitFor();
    const line = page.locator('.trip-climb .trail-cursor');
    assert.equal(await dot(page).count() + (await line.count()), 0, 'nothing is read at the top of the page');
    const times = page.getByRole('group', { name: 'The day along the way' }).getByRole('button');
    assert.deepEqual([await times.first().innerText(), await times.last().innerText()], ['05:48', '19:12']);
    const boxes = await times.evaluateAll((all) => all.map((one) => one.getBoundingClientRect().toJSON()));
    assert.ok(boxes.length >= 4 && boxes.every((one, i) => one.left >= 0 && one.right <= viewport.width && (i === 0 || one.left >= boxes[i - 1].right - 1)), 'none over another or beyond the edge');
    await page.getByRole('button', { name: 'The day at 08:18' }).click();
    await isRead(page, '08:18');
    const [early, at] = [await boxOf(dot(page)), await boxOf(line)];
    assert.ok(Math.abs(at.x - (48 / 187) * viewport.width) < 4, `the line is at ${at.x}`);
    assert.equal(await page.getByRole('button', { name: 'The day at 08:18' }).getAttribute('aria-pressed'), 'true');
    // off the heights, where the place under the mouse goes before what is read, and after the way to it is over
    await page.mouse.move(viewport.width / 4, viewport.height / 2);
    await page.waitForTimeout(1200);
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForFunction((x) => document.querySelector('.trip-climb .trail-cursor')?.getBoundingClientRect().x > x + 100, at.x);
    const late = await boxOf(dot(page));
    assert.ok(Math.hypot(late.x - early.x, late.y - early.y) > 30, 'the dot went along');
  });
}

test('the mouse on the heights: how far and how high it is there, and the place on the map, until it leaves', async (t) => {
  const page = await openApp(t, { viewport: WIDE, path });
  await map(page).locator('canvas.maplibregl-canvas').waitFor();
  const strip = page.locator('.trip-climb');
  const { x, y, width, height } = await boxOf(climb(page));
  await climb(page).getByText('Lower Whistle').waitFor();
  await page.mouse.move(x + width / 2, y + height - 10);
  await strip.getByText(/^94 km, 1\d\d m$/).waitFor();
  const at = await boxOf(dot(page));
  await page.mouse.move(x + width - 1, y + 10);
  await strip.getByText(/^187 km, 1 3\d\d m$/).waitFor();
  const later = await boxOf(dot(page));
  assert.ok(later.x > at.x + 50 && later.y < at.y - 50, 'the dot went along');
  await page.mouse.move(x + width * 0.27, y + height - 10);
  await page.mouse.down();
  await page.mouse.up();
  await isRead(page, '08:18');
  await page.mouse.move(x + width / 2, y - 200);
  await page.waitForFunction((to) => Math.abs(document.querySelector('.trip-climb .trail-cursor').getBoundingClientRect().x - to) < 4, (48 / 187) * width);
  assert.equal(await dot(page).count(), 1, 'it is where the moment was that is read');
});

test('a finger on the heights shows a place while it moves along, and a move up scrolls the page', async (t) => {
  const page = await openApp(t, { path });
  await map(page).locator('canvas.maplibregl-canvas').waitFor();
  const { x, y, width, height } = await boxOf(climb(page));
  const touch = await fingers(page);
  await touch('touchStart', [x + width / 2, y + height - 10]);
  await touch('touchMove', [x + width * 0.6, y + height - 10]);
  await touch('touchMove', [x + width * 0.75, y + height - 10]);
  await page.locator('.trip-climb').getByText(/^140 km, 1\d\d m$/).waitFor();
  assert.equal(await dot(page).count(), 1);
  await touch('touchEnd');
  await dot(page).waitFor({ state: 'detached' });
  await touch('touchStart', [x + width / 2, y + height - 10]);
  for (const up of [40, 90, 150]) await touch('touchMove', [x + width / 2, y + height - 10 - up]);
  await touch('touchEnd');
  await page.waitForFunction(() => scrollY > 50);
});

test('a map that was moved has a way back to the whole way', async (t) => {
  const page = await openApp(t, { viewport: WIDE, path });
  await map(page).locator('canvas.maplibregl-canvas').waitFor();
  const start = page.locator('.trip-start');
  const before = await boxOf(start);
  const { x, y, width, height } = await boxOf(map(page));
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width / 2 + 150, y + height / 2 + 20, { steps: 5 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Whole way' }).click();
  await page.waitForFunction((to) => Math.abs(document.querySelector('.trip-start').getBoundingClientRect().x - to) < 2, before.x);
  await page.getByRole('button', { name: 'Whole way' }).waitFor({ state: 'detached' });
});

test('a photo of a moment opens among all of the day', async (t) => {
  const page = await openApp(t, { viewport: WIDE, path });
  await page.getByRole('button', { name: 'Soup at the ferry' }).click();
  await viewer(page).getByText('4 of 17').waitFor();
  await viewer(page).getByText('Sat 13 Jun at 13:06').waitFor();
  await viewer(page).getByRole('button', { name: 'Main photo of the day' }).waitFor();
});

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

test('on a day without much height the name of the top stands right above its place', async (t) => {
  for (const viewport of WIDTHS) {
    const page = await openWith(t, viewport, (_, day) => {
      day.summits = [];
      day.activities[0].heights = Array.from({ length: 496 }, (_, i) => 190 + Math.round(20 * Math.sin(i / 60)));
      day.activities[0].distanceMeters = day.distanceMeters = 12_300;
    });
    const [name, shape] = [await boxOf(anyClimb(page).getByText('210 m', { exact: true })), await boxOf(anyClimb(page))];
    // 40 of 200 meters, and some ground under them
    const level = shape.y + shape.height * 0.91 * (1 - 40 / 200);
    assert.ok(Math.abs(level - name.y - name.height) < 12, `the name ends at ${name.y + name.height}, its place is at ${level}`);
    assert.match(await anyClimb(page).getAttribute('aria-label'), /12\.3 km in all$/);
  }
});

test('where the way rises at once, the name of the start is left out', async (t) => {
  for (const viewport of WIDTHS) {
    const page = await openWith(t, viewport, (_, day) => (day.activities[0].heights = Array.from({ length: 496 }, (_, i) => 110 + Math.round(1235 * Math.sin((Math.PI * i) / 495) ** 0.5))));
    await anyClimb(page).getByText('Kettle Hill').waitFor();
    assert.equal(await anyClimb(page).getByText('Lower Whistle').isVisible(), false);
  }
  const flat = await openApp(t, { path });
  assert.equal(await climb(flat).getByText('Lower Whistle').isVisible(), true);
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
  test(`a guest on ${name} sees the day as the owner does, with nothing to change`, async (t) => {
    const owner = await openApp(t, { path });
    await ask(owner, 'mutation { shareTrip(input: { tripId: "kettle-hill-day", withPhotos: true, withNotes: true }) { trip { id } } }');
    const { url } = (await ask(owner, '{ trip(id: "kettle-hill-day") { share { url } } }')).trip.share;
    const { page } = await openGuest(t, url, { viewport, timezoneId: 'Asia/Tokyo' });
    await climb(page).waitFor();
    assert.deepEqual(await told(page), await told(owner));
    assert.equal(await page.getByRole('button', { name: /^(Edit|Share|Write|\d+ of)/ }).count(), 0);
    assert.equal(await page.getByRole('link', { name: 'To the top and not back' }).count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), viewport.width);
  });
}

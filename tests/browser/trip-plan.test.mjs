// The plan of a trip: before and while it is on, its days beside one map, what the owner changes by hand, its files, and what stays of it
// once the trip is over. In the mock it is 6 May 2027, day 3 of The Lantern Coast, so the browser's clock says so, too.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { APP, ask, fingers, mapButtons, mapFills, noScreenError, openApp, PHONE, recordMutations, WIDE, WIDTHS } from './app.mjs';

/** Opens a page of a trip on the day it is in the mock. */
async function openTrip(t, path, options = {}) {
  const page = await openApp(t, { ...options, path: '/apps' });
  await page.clock.setFixedTime(new Date('2027-05-06T08:10:00+02:00'));
  await page.goto(APP + path);
  await page.getByRole('navigation', { name: 'Trip' }).waitFor();
  await page.waitForLoadState('networkidle');
  return page;
}
const map = (page) => page.getByRole('region', { name: 'Map of the trip' });
const rows = (page) => page.locator('.plan-days a');
const heading = (page, name) => page.getByRole('heading', { name, level: 1 });
const fold = (page, title) => page.locator('summary').filter({ hasText: title });
const isPressed = (button) => button.getAttribute('aria-pressed');
/** When it is, as it stands under the title. */
const when = (page) => page.locator('.trip-heading p').textContent();
/** The totals: each number and what it counts. */
const figures = (page) => page.locator('.trip-totals > div').evaluateAll((all) => all.map((one) => [...one.children].map((part) => part.textContent).join(' ')));
/** The headings of the parts of the page, and where its map is, from top to bottom. */
const parts = (page) => page.locator('main').evaluate((main) => [...main.querySelectorAll('h1, h2, summary, .trip-totals, .trip-text, main > .plan-acts, .plan-weather, .plan-stage, .plan-next')]
  .filter((one) => one.closest('.plan-map') === null)
  .map((one) => ({ 'trip-totals': 'TOTALS', 'trip-text': 'TEXT', 'plan-acts': 'BUTTONS', 'plan-stage': 'MAP', 'plan-next': 'NEXT' })[one.className] ?? (one.classList.contains('plan-weather') ? 'WEATHER' : one.firstChild.textContent)));
/** What a button downloads: its name and its bytes. */
async function download(page, button) {
  const [file] = await Promise.all([page.waitForEvent('download'), button.click()]);
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
}

test('a trip under way: the numbers, the days with what was ridden, and what is folded', async (t) => {
  const page = await openTrip(t, '/trips/lantern-coast');
  await heading(page, 'The Lantern Coast').waitFor();
  assert.equal(await when(page), 'Under way: 2027 May 4–9');
  assert.deepEqual(await figures(page), ['6 days', '180 km distance', '1 480 m climb']);
  await page.getByText('From the old mill to the island with the lanterns, and home by train. With Robin, who has the stove.').waitFor();
  assert.deepEqual(await parts(page), ['The Lantern Coast', 'TOTALS', 'TEXT', 'BUTTONS', 'WEATHER', 'MAP', 'The days', 'To do', 'Done', 'Where you sleep', 'Tickets', 'Files', 'Not taken over from the old page']);
  assert.equal(await page.getByText(/Changed since|To pack|Not settled|Where this comes from|days off work/).count(), 0);
  await rows(page).first().getByText('Planned 19 km').waitFor();
  assert.equal(await rows(page).count(), 6);
  assert.deepEqual(await page.locator('.plan-days .today b').allTextContents(), ['6', 'Over Fog Pass to the island']);
  // what is over needs no reminder, and what is to come has it
  assert.equal(await rows(page).nth(1).getByText('Sleep in Copperton, or ride on?').count(), 0);
  await rows(page).nth(2).getByText('The boat at 11:30').waitFor();
  // day 4 has a climb and no heights: neither it nor the trip says how far down it goes
  assert.deepEqual(await rows(page).locator('.far small').allTextContents(), ['↑ 260 m ↓ 630 m', '240 m', '↑ 410 m ↓ 270 m']);
  assert.equal(await page.getByRole('link', { name: 'Today' }).getAttribute('href'), '/trips/lantern-coast/today');
  await map(page).locator('canvas.maplibregl-canvas').waitFor();
  assert.deepEqual(await map(page).locator('.plan-date-pin').allTextContents(), ['4', '5', '6', '8']);

  await page.getByText('Where you sleep').click();
  assert.equal(await page.locator('details[open] .plan-table tr').count(), 5);
  assert.deepEqual(await page.locator('.plan-weather tbody td:first-child').allTextContents(), ['Copperton, 380 m', 'Lantern Island, 5 m']);
  await page.getByText('Not taken over from the old page').click();
  await page.getByText('The number of the bike shop in Dovetail').waitFor();
  assert.equal(await page.getByText('Without it day 3 is another one.').evaluate((bold) => getComputedStyle(bold).display), 'inline', 'bold words stay in their sentence');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), PHONE.width, 'nothing is wider than the phone');
  await noScreenError(page, 'a plan');
});

test('to-dos and the days off are ticked, and what is done can be taken back', async (t) => {
  const page = await openTrip(t, '/trips/quince');
  const sent = recordMutations(page);
  await page.getByText('Three in the first week of August, when everybody asks.').waitFor();
  const off = page.getByRole('checkbox', { name: 'Days off approved: 2 to 4 August' });
  const hut = page.getByRole('checkbox', { name: 'Book the hut at the spring' });
  await hut.click();
  await hut.waitFor({ state: 'hidden' });
  await off.click();
  await fold(page, 'Done').click();
  assert.deepEqual([await off.isChecked(), await hut.isChecked()], [true, true]);
  await hut.click();
  await page.waitForFunction(() => document.querySelectorAll('.plan-todos :checked').length === 1);
  assert.deepEqual(sent, [
    { name: 'TickTripTodo', variables: { tripId: 'quince', todoId: 'quince-hut', isDone: true } },
    { name: 'ChangeTripPlan', variables: { input: { tripId: 'quince', areDaysOffApproved: true } } },
    { name: 'TickTripTodo', variables: { tripId: 'quince', todoId: 'quince-hut', isDone: false } },
  ]);
  await page.context().addCookies([{ name: 'mock-fail', value: 'TickTripTodo', url: APP }]);
  await hut.click();
  await page.getByText(/made-up failure/).waitFor();
  assert.equal(await hut.isChecked(), false, 'what was not saved is not ticked');
});

test('a name, the dates and a sentence are changed by hand, whether the dates are settled, and what is on the site', async (t) => {
  const page = await openTrip(t, '/trips/marmalade');
  const sent = recordMutations(page);
  const form = page.getByRole('dialog', { name: 'Edit the trip' });
  assert.equal(await when(page), 'Perhaps: 2027 October 8–11');
  await page.getByRole('button', { name: 'Edit' }).click();
  await form.getByRole('textbox', { name: 'Name' }).fill('Seven Mills');
  await form.getByLabel('Last day').fill('2027-10-12');
  await form.getByLabel('In one sentence').fill('Seven mills in five days.');
  await form.getByLabel('The dates are settled').check();
  await form.getByLabel('On my site until it begins').check();
  await form.getByRole('button', { name: 'Save' }).click();
  await form.waitFor({ state: 'detached' });
  await heading(page, 'Seven Mills').waitFor();
  await page.getByText('Seven mills in five days.').waitFor();
  assert.equal(await when(page), 'Planned: 2027 October 8–12');
  assert.equal(await rows(page).count(), 5);
  assert.deepEqual(sent, [
    { name: 'ChangeTripPlan', variables: { input: { tripId: 'marmalade', summary: 'Seven mills in five days.', areDatesSettled: true, isOnSite: true } } },
    { name: 'ChangeTrip', variables: { input: { id: 'marmalade', name: 'Seven Mills', to: '2027-10-12' } } },
  ]);
  // nothing changed, nothing sent
  await page.getByRole('button', { name: 'Edit' }).click();
  await form.getByRole('button', { name: 'Save' }).click();
  await form.waitFor({ state: 'detached' });
  assert.equal(sent.length, 2);
  await page.getByRole('button', { name: 'Edit' }).click();
  await form.getByRole('button', { name: 'Remove…' }).click();
  await form.getByRole('button', { name: 'Remove', exact: true }).click();
  await page.waitForURL(/\/adventures$/);
});

test('the form says what was saved when a half of it was not, and takes no longer sentence than the hub', async (t) => {
  const page = await openTrip(t, '/trips/marmalade', { fail: ['ChangeTrip'] });
  const form = page.getByRole('dialog', { name: 'Edit the trip' });
  await page.getByRole('button', { name: 'Edit' }).click();
  assert.equal(await form.getByLabel('In one sentence').getAttribute('maxlength'), '200');
  await form.getByLabel('In one sentence').fill('Seven mills in five days.');
  await form.getByLabel('Last day').fill('2027-10-12');
  await form.getByRole('button', { name: 'Save' }).click();
  await form.getByText(/made-up failure.* The rest is saved: only the name, the dates/).waitFor();
  const sent = recordMutations(page);
  await page.context().addCookies([{ name: 'mock-fail', value: '', url: APP }]);
  await form.getByRole('button', { name: 'Save' }).click();
  await form.waitFor({ state: 'detached' });
  await page.getByText('Seven mills in five days.').waitFor();
  assert.deepEqual(sent, [{ name: 'ChangeTrip', variables: { input: { id: 'marmalade', to: '2027-10-12' } } }]);
});

test('the text about a trip that is still to come is on its plan, and changed there', async (t) => {
  const page = await openTrip(t, '/trips/quince');
  const form = page.getByRole('dialog', { name: 'Edit the trip' });
  await page.getByRole('button', { name: 'Edit' }).click();
  assert.equal(await form.getByLabel('About the trip').count(), 0, 'a trip without one has its sentence');
  await ask(page, 'mutation { changeTrip(input: { id: "quince", text: "Robin brings the map." }) { trip { id } } }');
  await page.reload();
  await page.getByText('Robin brings the map.').waitFor();
  await page.getByRole('button', { name: 'Edit' }).click();
  await form.getByLabel('About the trip').fill('Alex brings the map.');
  await form.getByRole('button', { name: 'Save' }).click();
  await form.waitFor({ state: 'detached' });
  await page.getByText('Alex brings the map.').waitFor();
  await page.getByRole('button', { name: 'Edit' }).click();
  await form.getByLabel('About the trip').fill('');
  await form.getByRole('button', { name: 'Save' }).click();
  await form.waitFor({ state: 'detached' });
  assert.equal(await page.getByText('brings the map.').count(), 0);
});

test('a trip and a day nothing was planned for say so, and a day that is not in the trip, too', async (t) => {
  const page = await openTrip(t, '/trips/tin-bridge');
  await page.getByText('Nothing is planned yet. Tell Claude').waitFor();
  assert.equal(await rows(page).count(), 0);
  await page.getByRole('button', { name: 'Edit' }).waitFor();
  await page.goto(`${APP}/trips/quince/day/4`);
  await page.getByText('Nothing is planned for this day yet. Tell Claude').waitFor();
  await page.goto(`${APP}/trips/quince/day/40`);
  await page.getByText('The trip has no such day.').waitFor();
});

test('a trip that moves and gets shorter shows the days it has, and the others again when it gets longer', async (t) => {
  const page = await openTrip(t, '/trips/quince');
  const form = page.getByRole('dialog', { name: 'Edit the trip' });
  const titles = page.locator('.plan-days a > span:nth-child(2) > b');
  const all = await titles.allTextContents();
  assert.equal(all.length, 9);
  const move = async (from, to) => {
    await page.getByRole('button', { name: 'Edit' }).click();
    await form.getByLabel('First day').fill(from);
    await form.getByLabel('Last day').fill(to);
    await form.getByRole('button', { name: 'Save' }).click();
    await form.waitFor({ state: 'detached' });
  };
  await move('2027-08-31', '2027-09-02');
  await page.getByRole('checkbox', { name: 'Days off approved: 2 September' }).waitFor();
  assert.deepEqual(await titles.allTextContents(), all.slice(0, 3));
  await rows(page).nth(2).click();
  await page.getByText('Thursday 2 September').waitFor();
  assert.equal(await page.getByRole('link', { name: 'The next day' }).count(), 0);
  await page.goto(`${APP}/trips/quince/day/5`);
  await page.getByText('The trip has no such day.').waitFor();
  await page.goto(`${APP}/trips/quince`);
  await move('2027-08-31', '2027-09-08');
  await page.getByRole('checkbox', { name: 'Days off approved: 2 to 4 September' }).waitFor();
  assert.deepEqual(await titles.allTextContents(), all);
});

test('a trip without a plan that begins, and one that is over, are the page of what was done', async (t) => {
  const page = await openTrip(t, '/trips/tin-bridge');
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('First day').fill('2027-05-05');
  await page.getByLabel('Last day').fill('2027-05-07');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByText('Write something about this day').first().waitFor();
  assert.equal(await page.getByRole('dialog').count(), 0);
  assert.equal(new URL(page.url()).pathname, '/trips/tin-bridge');
  await page.goto(`${APP}/trips/kettle`);
  await heading(page, 'The Copper Kettle Way').waitFor();
  assert.equal(await page.getByRole('link', { name: 'The plan' }).count() + (await page.getByText(/^Planned/).count()), 0);
  await page.goto(`${APP}/trips/kettle?view=plan`);
  await page.getByText('Nothing was planned for this trip.').waitFor();
  assert.equal(await when(page), 'Finished: 2026 May 1–5');
  assert.match((await figures(page)).join(), /^5 days,[\d  ]+ km distance,↑ [\d  ]+ m ↓ [\d  ]+ m up and down$/);
  await page.goto(`${APP}/trips/kettle/day/2`);
  await page.getByText('Nothing was planned for this day.').waitFor();
});

test('a day: its times, the night, what to know, and one list of the sights and what is along the way', async (t) => {
  const page = await openTrip(t, '/trips/lantern-coast/day/3');
  await heading(page, 'Over Fog Pass to the island').waitFor();
  await page.getByText('Thursday 6 May').waitFor();
  assert.deepEqual(await figures(page), ['53 km distance', '↑ 260 m ↓ 630 m up and down', '45 min ferry']);
  assert.deepEqual(await parts(page), ['Over Fog Pass to the island', 'TOTALS', 'TEXT', 'Warnings', 'MAP', 'Resources', 'Times', 'The night', 'Another way', 'No boat: around over the causeway', 'Along the way', 'NEXT']);
  assert.equal(await page.getByText('The boat at 11:30', { exact: true }).count(), 0, 'the short line is for the list of the days');
  const boat = page.getByRole('list', { name: 'Times' }).getByRole('listitem').nth(3);
  assert.match(await boat.textContent(), /^11:30Boat to Lantern IslandThe small one, at the end of the pier\. · be there by 11:10, leave at 8:30 at the latestNot confirmed: A timetable of 2024\. Another page knows only one boat a day\.km 40$/);
  assert.equal(await boat.getAttribute('class'), 'fixed');
  assert.equal(await page.locator('.plan-night').getByRole('link', { name: 'Call' }).getAttribute('href'), 'tel:+33199004455');
  await page.getByText('No boat: around over the causeway').click();
  await page.getByText('Ride to the causeway and over it').waitFor();

  const along = page.getByRole('list', { name: 'Along the way' }).getByRole('listitem');
  assert.equal(await along.count(), 7, 'every kind is shown from the start');
  assert.match(await along.nth(3).textContent(), /^39Harbor Storeopen 7:00–21:00$/);
  await map(page).locator('canvas.maplibregl-canvas').waitFor();
  assert.equal(await map(page).locator('.plan-point').count(), 7, 'on the map, too');
  await page.getByRole('button', { name: 'Tunnels 1' }).click();
  assert.deepEqual([await along.count(), await map(page).locator('.plan-point').count()], [6, 6]);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), PHONE.width, 'nothing is wider than the phone');

  // the next day has sights with pictures, and no line of its own
  await page.getByRole('link', { name: /^Friday 7 May/ }).click();
  await page.waitForURL(/\/day\/4$/);
  await heading(page, 'Around the island on foot').waitFor();
  assert.equal((await figures(page))[0], 'about 15 km distance');
  await page.waitForFunction(() => document.querySelectorAll('.plan-points img').length === 2);
  assert.deepEqual(await page.getByRole('list', { name: 'Sights' }).locator('div > b').allTextContents(), ['The old lighthouse', 'Whistling Arch', 'The Soup House']);
  await page.getByText('Who took the photos').click();
  assert.equal(await page.getByRole('link', { name: 'no rights kept' }).getAttribute('href'), 'https://example.com/license');
});

test('another version of a day is chosen, with the day that goes with it', async (t) => {
  const page = await openTrip(t, '/trips/lantern-coast/day/3', { viewport: WIDE });
  const sent = recordMutations(page);
  await page.getByText('Choosing another one changes 5 May, too.').waitFor();
  const other = page.getByRole('button', { name: 'From Quince Point' });
  await other.click();
  await heading(page, 'Quince Point to the island').waitFor();
  assert.equal(await isPressed(other), 'true');
  assert.equal((await figures(page))[0], '43 km distance');
  await page.getByRole('link', { name: 'The day before' }).click();
  await heading(page, 'Lower Whistle to Quince Point').waitFor();
  await page.getByText('Open to all, six places, no water.').waitFor();
  assert.deepEqual(sent, [{ name: 'ChoosePlanVersion', variables: { tripId: 'lantern-coast', number: 3, version: 1 } }]);
});

test('the map of a plan stays where it was moved to when the window gets another size, until all of it is asked for', async (t) => {
  const page = await openTrip(t, '/trips/lantern-coast/day/2', { viewport: WIDE });
  await map(page).locator('canvas.maplibregl-canvas').waitFor();
  const pins = map(page).locator('.plan-sight-pin, .plan-point');
  const apart = async () => {
    const [a, b] = [await pins.first().boundingBox(), await pins.last().boundingBox()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  await page.waitForTimeout(500);
  const whole = await apart();
  const box = await map(page).boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + 30);
  await page.mouse.wheel(0, -300);
  await page.waitForTimeout(900);
  const close = await apart();
  assert.ok(close > whole * 1.2, 'it was moved closer');
  await page.setViewportSize({ width: WIDE.width - 60, height: WIDE.height - 40 });
  await page.waitForTimeout(600);
  assert.ok(Math.abs((await apart()) - close) < 6);
  await page.getByRole('button', { name: 'Whole day' }).click();
  await page.waitForTimeout(1500);
  assert.ok((await apart()) < close * 0.9);
});

test('a turn of the wheel over the map of a whole plan is taken back with a button', async (t) => {
  const page = await openTrip(t, '/trips/lantern-coast', { viewport: WIDE });
  await map(page).locator('canvas.maplibregl-canvas').waitFor();
  await page.waitForTimeout(500);
  const pins = map(page).locator('.plan-date-pin');
  const apart = async () => Math.abs((await pins.first().boundingBox()).x - (await pins.last().boundingBox()).x);
  const whole = await apart();
  const button = page.getByRole('button', { name: 'Whole trip' });
  assert.equal(await button.count(), 0);
  const box = await map(page).boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -300);
  await page.waitForTimeout(900);
  assert.ok((await apart()) > whole * 1.2, 'it was moved closer');
  await button.click();
  await page.waitForTimeout(1500);
  assert.ok(Math.abs((await apart()) - whole) < 3);
  assert.equal(await button.count(), 0);
});

test('the map of a plan in full screen: its buttons have room, a date leads to its day, and Back to the page of it', async (t) => {
  const fullScreen = (page) => page.getByRole('button', { name: 'Full screen' });
  for (const viewport of WIDTHS) {
    const page = await openTrip(t, '/trips/lantern-coast', { viewport });
    await map(page).locator('canvas.maplibregl-canvas').waitFor();
    await fullScreen(page).scrollIntoViewIfNeeded();
    assert.deepEqual(await mapButtons(page), ['Planned', 'Full screen']);
    const scrolled = await page.evaluate(() => scrollY);
    await fullScreen(page).click();
    assert.equal(await mapFills(page), 'window');
    assert.deepEqual(await mapButtons(page), ['Planned', 'Leave full screen']);
    await map(page).getByRole('button', { name: /^Wed 5/ }).click();
    await page.waitForURL(/\/day\/2$/);
    await map(page).getByRole('button', { name: /^Chapel of the Umbrella/ }).waitFor();
    await page.waitForTimeout(1200);
    assert.equal(await mapFills(page), 'window');
    assert.deepEqual(await mapButtons(page), ['Whole day', 'Planned', 'Leave full screen']);
    await page.goBack();
    await fullScreen(page).waitFor();
    assert.match(page.url(), /\/day\/2$/);
    await page.getByText('Rode 53 km, 640 m up').waitFor();
    await fullScreen(page).scrollIntoViewIfNeeded();
    assert.deepEqual(await mapButtons(page), ['Whole day', 'Planned', 'Full screen']);

    // a sight is told on the page
    await fullScreen(page).click();
    await map(page).getByRole('button', { name: /^Chapel of the Umbrella/ }).click();
    await fullScreen(page).waitFor();
    await page.waitForTimeout(900);
    assert.equal(await page.evaluate(() => document.activeElement.querySelector('b')?.textContent), 'Chapel of the Umbrella');
    const { top, bottom } = await page.evaluate(() => document.activeElement.getBoundingClientRect().toJSON());
    assert.ok(top < viewport.height && bottom > 0, `the sight is in the window: ${top} to ${bottom}`);
    await page.goBack();
    await page.waitForURL(/\/trips\/lantern-coast$/);
    await rows(page).first().waitFor();
    await page.waitForTimeout(300);
    assert.ok(Math.abs((await page.evaluate(() => scrollY)) - scrolled) < 5, 'the trip is where it was');
    await noScreenError(page, 'a plan');
  }
});

test('on a phone one finger moves the map of a plan in full screen only', async (t) => {
  const page = await openTrip(t, '/trips/lantern-coast');
  await map(page).locator('canvas.maplibregl-canvas').waitFor();
  const touch = await fingers(page);
  const pin = map(page).locator('.plan-date-pin').first();
  const button = (name) => page.getByRole('button', { name });
  const moved = async () => {
    const [box, before] = [await map(page).boundingBox(), await pin.boundingBox()];
    const [x, y] = [box.x + box.width / 2, box.y + box.height - 30];
    await touch('touchStart', [x, y]);
    for (const by of [20, 40, 60, 80]) await touch('touchMove', [x - by, y]);
    await touch('touchEnd');
    await page.waitForTimeout(700);
    return Math.round(before.x - (await pin.boundingBox()).x);
  };
  await map(page).evaluate((box) => box.scrollIntoView({ block: 'center' }));
  assert.equal(await moved(), 0);
  await button('Full screen').click();
  await page.waitForTimeout(500);
  assert.ok((await moved()) > 50);
  await button('Leave full screen').click();
  await button('Full screen').waitFor();
  await page.waitForTimeout(500);
  assert.equal(await moved(), 0);
});

test('on a wide screen the map stays beside the days, and another way is shown on it', async (t) => {
  const page = await openTrip(t, '/trips/lantern-coast', { viewport: WIDE });
  await map(page).locator('canvas.maplibregl-canvas').waitFor();
  await map(page).evaluate((box) => box.setAttribute('data-first', ''));
  // the heights of the trip lead to a day as well as its date on the map
  const heights = await page.locator('.plan-heights').boundingBox();
  await page.mouse.move(heights.x + heights.width - 40, heights.y + 60);
  await page.getByText(/^Over the causeway to Marmalade, \d+ m$/).waitFor();
  await page.mouse.click(heights.x + heights.width - 40, heights.y + 60);
  await page.waitForURL(/\/day\/5$/);
  await page.getByRole('link', { name: 'The Lantern Coast' }).click();
  await map(page).getByRole('button', { name: /^Wed 5/ }).click();
  await page.waitForURL(/\/day\/2$/);
  await page.getByText('Rode 53 km, 640 m up, 450 m down').waitFor();
  await page.getByText('Planned 51 km, 570 m up and 400 m down.').waitFor();
  assert.equal(await map(page).getAttribute('data-first'), '', 'it is the same map all along');
  const planned = page.getByRole('button', { name: 'Planned', exact: true });
  await planned.click();
  assert.equal(await isPressed(planned), 'false');
  const show = page.locator('.plan-ways').getByRole('button', { name: 'Show' });
  await show.click();
  await page.locator('.plan-ways').getByRole('button', { name: 'Hide' }).waitFor();
  await noScreenError(page, 'a day of a plan');
});

test('a swipe leads to the next day, and Back to the trip', async (t) => {
  const page = await openTrip(t, '/trips/lantern-coast');
  await rows(page).nth(3).click();
  await page.waitForURL(/\/day\/4$/);
  const touch = await fingers(page);
  await touch('touchStart', [330, 150]);
  await touch('touchMove', [200, 155]);
  await touch('touchMove', [120, 158]);
  await touch('touchEnd');
  await page.waitForURL(/\/day\/5$/);
  await page.goBack();
  await page.waitForURL(/\/day\/4$/);
  await page.getByRole('link', { name: 'The Lantern Coast' }).click();
  await page.waitForURL(/\/trips\/lantern-coast$/);
  await rows(page).first().waitFor();
});

test('the files of a trip, each with a button: every GPX file with its day, then the others', async (t) => {
  const page = await openTrip(t, '/trips/lantern-coast/day/2');
  const own = await download(page, page.getByRole('button', { name: 'GPX file for the bike computer' }));
  assert.deepEqual([own.name, own.bytes.toString()], ['lantern-2.gpx', 'A made-up file body.\n']);
  assert.equal((await download(page, page.getByRole('button', { name: 'GPX file of By the road' }))).name, 'lantern-2-road.gpx');
  await page.goto(`${APP}/trips/lantern-coast`);
  const files = page.getByRole('list', { name: 'Files' }).getByRole('listitem');
  await files.first().waitFor();
  assert.deepEqual(await files.locator('b').allTextContents(), ['lantern-1.gpx', 'lantern-2.gpx', 'lantern-2-quince.gpx', 'lantern-2-road.gpx', 'lantern-3.gpx', 'lantern-3-quince.gpx', 'lantern-5.gpx', 'The coast, all six days', 'Train to Umbrella Row.pdf']);
  assert.deepEqual(await files.nth(2).locator('small').allTextContents(), ['Wednesday 5 May, Ride on to Quince Point']);
  for (const [i, name] of ['lantern-1.gpx', 'lantern-2.gpx', 'lantern-2-quince.gpx', 'lantern-2-road.gpx', 'lantern-3.gpx', 'lantern-3-quince.gpx', 'lantern-5.gpx', 'The coast, all six days.gpx', 'Train to Umbrella Row.pdf'].entries()) {
    assert.equal((await download(page, files.nth(i).getByRole('button'))).name, name);
  }
});

test('a way without a file is downloaded as a GPX of its line', async (t) => {
  const page = await openTrip(t, '/trips/quince/day/2');
  const { name, bytes } = await download(page, page.getByRole('button', { name: 'GPX file for the watch' }));
  assert.equal(name, 'From the spring to Quince.gpx');
  assert.ok(bytes.toString().split('<trkpt').length > 100);
});

test('a planned trip is shared as any other, and its form says what guests see now and after the trip', async (t) => {
  const page = await openTrip(t, '/trips/quince');
  const form = page.getByRole('dialog', { name: 'Share the trip' });
  assert.equal(await page.getByRole('link', { name: 'Photos and notes' }).count(), 0);
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  await form.getByText(/^Everyone with the link will see the plan as you do, without a login: .* Days off, and whether the trip is on your site, stay with you\.$/).waitFor();
  await form.getByText('After the trip the same link shows what was done instead, with:').waitFor();
  await form.getByRole('button', { name: 'Make the link' }).click();
  assert.match(await form.getByRole('textbox', { name: 'The link' }).inputValue(), /\/trip\/[\w-]{22}$/);
  await form.getByText(/^Everyone with this link sees the plan as you do\. What you change in it reaches them a few seconds later\./).waitFor();
  await page.goBack();
  await page.getByRole('button', { name: 'Shared', exact: true }).waitFor();
  // what its guests get after the trip
  await page.getByRole('link', { name: 'Photos and notes' }).click();
  await page.getByRole('region', { name: 'Day 1', exact: true }).waitFor();
});

test('a finished trip keeps its page, with what was planned beside each day, and its plan', async (t) => {
  const page = await openTrip(t, '/trips/geese', { viewport: WIDE });
  const day = page.getByRole('region', { name: 'Day 2', exact: true });
  await day.getByText('Wind from behind all day.').waitFor();
  assert.equal(await day.getByRole('link', { name: 'Planned: 45 km, 380 m up and 550 m down' }).getAttribute('href'), '/trips/geese/day/2');
  await page.getByRole('region', { name: 'Day 1', exact: true }).getByText('Planned: Train after work').waitFor();
  const planned = page.getByRole('button', { name: 'Planned', exact: true });
  assert.equal(await isPressed(planned), 'true');
  await planned.click();
  assert.equal(await isPressed(planned), 'false');

  await page.getByRole('link', { name: 'The plan' }).click();
  await page.waitForURL(/\/trips\/geese\?view=plan$/);
  await page.getByText(/^Planned: \d+ km, .* m up and .* m down$/).waitFor();
  assert.match((await figures(page)).join(), /^3 days,\d+ km distance,/);
  assert.equal(await page.getByText('To do').count(), 0, 'nothing is left to do');
  await rows(page).nth(1).getByText('Planned 45 km').waitFor();
  await page.getByRole('link', { name: 'Photos and notes' }).click();
  await day.waitFor();
});

test('a finished trip that gets another name and dates on its page has them in its plan, too', async (t) => {
  const page = await openTrip(t, '/trips/geese', { viewport: WIDE });
  const form = page.getByRole('dialog', { name: 'Edit the trip' });
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await form.getByRole('textbox', { name: 'Name' }).fill('Four Geese');
  await form.getByLabel('Last day').fill('2027-04-05');
  await form.getByRole('button', { name: 'Save' }).click();
  await form.waitFor({ state: 'detached' });
  await page.getByRole('link', { name: 'The plan' }).click();
  await page.waitForURL(/\?view=plan$/);
  await heading(page, 'Four Geese').waitFor();
  await page.waitForFunction(() => document.querySelectorAll('.plan-days a').length === 4);
  assert.equal(await when(page), 'Finished: 2027 April 2–5');
});

test('an outing on a trail: its stages, and two days on foot', async (t) => {
  const page = await openTrip(t, '/trips/kettle-hill');
  assert.equal(await when(page), 'Planned: 2027 August 21–22');
  assert.deepEqual(await figures(page), ['2 days', '44 km distance', '↑ 890 m ↓ 1 060 m up and down']);
  await page.getByText('Two days on foot over the highest place of the trail. With Robin, in two cars. Stages 4 and 5 of The Lantern Way.').waitFor();
  assert.equal(await page.getByRole('link', { name: 'The Lantern Way' }).getAttribute('href'), '/trails/lantern');
  assert.equal(await page.getByRole('button', { name: 'Move it there' }).count() + (await page.getByText(/4 to 5 September|no day off/).count()), 0);
  // Share and Edit stand beside each other at the right
  const [share, edit] = [await page.getByRole('button', { name: 'Share', exact: true }).boundingBox(), await page.getByRole('button', { name: 'Edit' }).boundingBox()];
  assert.ok(share.y === edit.y && edit.x - share.x - share.width < 12 && PHONE.width - edit.x - edit.width < 24);
  for (const name of ['Share', 'Edit']) assert.ok(await page.getByRole('button', { name, exact: true }).locator('svg').isVisible(), `${name} has its sign on a phone, too`);
  await noScreenError(page, 'an outing on foot');

  await rows(page).first().click();
  await heading(page, 'Quince to Kettle Hill').waitFor();
  assert.equal(await when(page), 'Saturday 21 August · Stage 4');
  assert.deepEqual(await parts(page), ['Quince to Kettle Hill', 'TOTALS', 'TEXT', 'Warnings', 'MAP', 'Resources', 'Times', 'The night', 'Good to know', 'Along the way', 'Who took the photos', 'NEXT']);
  assert.match(await page.getByRole('list', { name: 'Times' }).textContent(), /Leave the first car in Copperton.*Park the second car in Quince.*Supper in the hut/);
  await page.getByRole('button', { name: 'GPX file for the watch' }).waitFor();
  assert.equal(await page.getByText(/\b(rid(e|ing|den)|rode|bike)\b/i).count(), 0, 'nobody rides');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), PHONE.width, 'nothing is wider than the phone');
});

test('a day: its warnings look like warnings, and its resources lead to the file, the travel and pages elsewhere', async (t) => {
  const page = await openTrip(t, '/trips/kettle-hill/day/1');
  const warnings = page.getByRole('list', { name: 'Warnings' }).getByRole('listitem');
  assert.deepEqual(await warnings.locator('div > b').allTextContents(), ['No water after the ford', 'Hunters are out on Saturdays', 'The shop in Quince is closed until Monday']);
  await warnings.first().getByText('Fill all bottles at kilometer 5: the next tap is in the hut.').waitFor();
  assert.equal(await warnings.locator('svg').count(), 3);
  const boxes = await warnings.evaluateAll((all) => all.map((one) => ({ ...one.getBoundingClientRect().toJSON(), color: getComputedStyle(one).backgroundColor })));
  assert.ok(boxes.every(({ color }, i) => color === boxes[0].color && color !== 'rgba(0, 0, 0, 0)' && (i === 0 || boxes[i].top >= boxes[i - 1].bottom + 8)), 'each in a box of its own');
  assert.equal(await warnings.getByRole('link', { name: 'days' }).getAttribute('href'), 'https://hunters.example.com/days');

  const resources = page.getByRole('list', { name: 'Resources' });
  assert.deepEqual(await resources.locator('b').allTextContents(), ['GPX file for the watch', 'Home → Copperton, behind the church → Quince, the old mill', 'Stage 4 on the page of the Lantern Way', 'Webcam on Kettle Hill']);
  const drive = resources.getByRole('link', { name: /^Home → / });
  assert.equal(await drive.getAttribute('href'), 'https://www.google.com/maps/dir/?api=1&origin=44.9%2C5.1&destination=45.36%2C5.75&waypoints=45.38%2C6.2&travelmode=driving');
  assert.deepEqual(await drive.locator('small').allTextContents(), ['To the start · 1 h 55 min · 131 km · in Google Maps', 'Copperton, behind the church: leave the first car · Quince, the old mill: park the second one']);
  assert.equal(await resources.getByRole('link', { name: /^Webcam/ }).getAttribute('href'), 'https://webcam.example.com/kettle-hill');
  assert.equal((await download(page, resources.getByRole('button'))).name, 'kettle-1.gpx');
});

test('along the way: points and sights in one list, a place that is both only once, and a kind that is hidden has no sign on the map', async (t) => {
  const page = await openTrip(t, '/trips/kettle-hill/day/1', { viewport: WIDE });
  const along = page.getByRole('list', { name: 'Along the way' }).getByRole('listitem');
  assert.deepEqual(await along.allTextContents(), [
    '0Parking at the old millFree, ten places.', '5Spring at the ford', '9Lookout over the QuinceThe river makes three bends at once here. Best before ten.', '10The Goose Innopen 11:00–18:00 · Soup all day.',
    '13The Humming StoneA path to the left, behind the third gate · 250 m off the routePut an ear to it.', '17Stamp at the Fog Hut', '17Fog HutThree walls and a bench.', '23The Sea of Fog80 m off the routeOn most mornings the valley is full to the brim.',
  ]);
  const elsewhere = page.getByRole('list', { name: 'Not on the way' }).getByRole('listitem');
  assert.deepEqual(await elsewhere.allTextContents(), ['The Museum of KettlesIn Copperton, near the churchFour hundred kettles, and one that sings. Open until noon.']);
  assert.equal(await elsewhere.getByRole('link', { name: 'The Museum of Kettles' }).first().getAttribute('href'), 'https://kettles.example.com');
  await page.waitForFunction(() => document.querySelectorAll('.plan-points img').length === 3);

  const signs = map(page).locator(':is(.plan-point, .plan-sight-pin)');
  await map(page).locator('canvas.maplibregl-canvas').waitFor();
  assert.equal(await map(page).locator('.plan-sight-pin').count(), 4);
  for (const kind of ['Sights 4', 'Views 2', 'Parking 1']) assert.equal(await isPressed(page.getByRole('button', { name: kind })), 'true');
  const all = await signs.count();
  await page.getByRole('button', { name: 'Parking 1' }).click();
  assert.deepEqual([await along.count(), await signs.count()], [7, all - 1]);
  await page.getByRole('button', { name: 'Sights 4' }).click();
  assert.deepEqual([await along.count(), await elsewhere.count(), await map(page).locator('.plan-sight-pin').count(), await page.locator('.plan-points :is(.sight, img)').count()], [6, 0, 0, 0]);
  assert.deepEqual([(await along.allTextContents())[1], (await along.allTextContents())[5]], ['9Lookout over the Quince', '23Edge of Kettle Hill80 m off the route'], 'a sight that is a view, too, is only the view');
  await page.getByRole('button', { name: 'Views 2' }).click();
  assert.equal(await along.count(), 4);
});

/** The names of the signs on the map that something else lies on, so a finger would not get them. */
const covered = (page) =>
  map(page).locator(':is(.plan-point, .plan-sight-pin)').evaluateAll((signs) =>
    signs.filter((sign) => {
      const { left, top, width, height } = sign.getBoundingClientRect();
      return !sign.contains(document.elementFromPoint(left + width / 2, top + height / 2));
    }).map((sign) => sign.title));

/** The names of the stops by car that a sign or another name lies on. */
const unreadable = (page) =>
  map(page).locator('.plan-stop').evaluateAll((names) => {
    const all = [...document.querySelectorAll('.plan-stop, .plan-point, .plan-sight-pin')].map((one) => [one, one.getBoundingClientRect()]);
    return names.filter((name) => {
      const box = name.getBoundingClientRect();
      return all.some(([one, { left, right, top, bottom }]) => one !== name && left < box.right && right > box.left && top < box.bottom && bottom > box.top);
    }).map((name) => name.title);
  });

for (const [name, viewport] of [['a phone', PHONE], ['a wide screen', WIDE]]) {
  test(`no sign of the map lies on another one, on ${name}`, async (t) => {
    const page = await openTrip(t, '/trips/lantern-coast/day/3', { viewport });
    await map(page).locator('canvas.maplibregl-canvas').waitFor();
    await map(page).scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    assert.deepEqual(await covered(page), []);
    // the campsite is where the night is
    await map(page).getByRole('button', { name: 'Camping in the Dunes, km 53' }).click();
    await page.waitForFunction(() => document.activeElement.querySelector('b')?.textContent === 'Camping in the Dunes');
    // the sights of the other trip are larger, and one of them is off the way, outside of the map
    await page.goto(`${APP}/trips/kettle-hill/day/1`);
    await map(page).locator('canvas.maplibregl-canvas').waitFor();
    await map(page).scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    assert.deepEqual((await covered(page)).filter((sign) => sign !== 'The Museum of Kettles'), []);
    assert.deepEqual(await unreadable(page), []);
    // closer they are still apart
    await page.mouse.move(...(await map(page).boundingBox().then(({ x, y, width, height }) => [x + width / 2, y + height / 2])));
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, 300);
    await page.keyboard.up('Control');
    await page.waitForTimeout(900);
    assert.deepEqual((await covered(page)).filter((sign) => sign !== 'The Museum of Kettles'), []);
    assert.deepEqual(await unreadable(page), []);
  });

  test(`a tap on a sign of the map leads to its item in the list, on ${name}`, async (t) => {
    const page = await openTrip(t, '/trips/kettle-hill/day/1', { viewport });
    await page.waitForFunction(() => document.querySelectorAll('.plan-points img').length === 3);
    for (const [sign, item] of [['Spring at the ford, km 5', 'Spring at the ford'], ['The Humming Stone, km 13', 'The Humming Stone'], ['The Museum of Kettles', 'The Museum of Kettles']]) {
      await page.evaluate(() => scrollTo(0, 0));
      if (sign === 'The Museum of Kettles') await page.getByRole('button', { name: 'Whole day' }).click();
      // it is off the way, so it may be outside of what the map shows
      await map(page).getByRole('button', { name: sign, exact: true }).evaluate((one) => one.click());
      const isSeen = (text) => {
        const one = [...document.querySelectorAll('.plan-points li')].find((each) => each.querySelector('b').textContent === text);
        const { top, bottom, left, width } = one.getBoundingClientRect();
        return document.activeElement === one && top >= 0 && bottom <= innerHeight && one.contains(document.elementFromPoint(left + width / 2, (top + bottom) / 2));
      };
      await page.waitForFunction(isSeen, item);
      assert.ok(await page.evaluate(() => document.activeElement.getAnimations().length > 0), 'it is marked');
    }
  });
}

test('the travel is on the map and can be hidden, and never make it show more than the hike', async (t) => {
  const page = await openTrip(t, '/trips/kettle-hill/day/1', { viewport: WIDE });
  const stops = map(page).locator('.plan-stop');
  await stops.first().waitFor();
  await page.waitForTimeout(600);
  assert.deepEqual(await stops.allTextContents(), ['Home', 'Copperton, behind the church', 'Quince, the old mill']);
  const box = await map(page).boundingBox();
  const ends = async () => {
    const all = await Promise.all(['Parking at the old mill, km 0', 'The Sea of Fog, km 23'].map((name) => map(page).getByRole('button', { name, exact: true }).boundingBox()));
    return all.flatMap(({ x, y }) => [Math.round(x), Math.round(y)]);
  };
  const first = await ends();
  assert.ok(Math.hypot(first[2] - first[0], first[3] - first[1]) > box.width / 2, 'the hike fills the map');
  const home = await stops.first().evaluate((one) => one.getBoundingClientRect().bottom);
  assert.ok(home < box.y || home > box.y + box.height, 'home is far outside');
  await page.getByRole('button', { name: 'Whole day' }).click();
  await page.waitForTimeout(1200);
  assert.deepEqual(await ends(), first);
  const travel = page.getByRole('button', { name: 'Travel' });
  await travel.click();
  assert.deepEqual([await isPressed(travel), await stops.count()], ['false', 0]);
  assert.deepEqual(await ends(), first);
  await travel.click();
  assert.equal(await stops.count(), 3);
  // the other day has no roads, only stops; the trip has no cars at all
  await page.getByRole('link', { name: 'The next day' }).click();
  await heading(page, 'Kettle Hill to Copperton').waitFor();
  const wayHome = page.getByRole('link', { name: /^Copperton, behind the church → Quince, the old mill → Home/ });
  const colorOf = (one) => one.evaluate((element) => getComputedStyle(element).color);
  assert.equal(await colorOf(wayHome.locator('svg').first()), 'rgb(183, 155, 255)', 'the color of the way home on the map');
  assert.equal(await colorOf(wayHome.locator('b')), await colorOf(page.getByRole('list', { name: 'Resources' }).locator('b').first()), 'its name is as the others');
  assert.equal(await stops.count(), 3);
  await page.getByRole('link', { name: 'Over Kettle Hill' }).click();
  await rows(page).first().waitFor();
  assert.deepEqual([await stops.count(), await travel.count()], [0, 0]);
});

test('a day that has only its travel is on the map, too', async (t) => {
  const page = await openTrip(t, '/trips/tin-bridge');
  await ask(page, `mutation { saveTripPlanDay(input: { tripId: "tin-bridge", number: 1, version: 0, day: { kind: HIKE, title: "To the bridge", drives: [{ name: "To the start", line: "",
    stops: [{ name: "Home", latitude: 44.9, longitude: 5.1 }, { name: "Tin Bridge", latitude: 45.3, longitude: 5.6 }] }] } }) { plan { trip { id } } } }`);
  for (const viewport of [PHONE, WIDE]) {
    await page.setViewportSize(viewport);
    await page.goto(`${APP}/trips/tin-bridge/day/1`);
    const stops = map(page).locator('.plan-stop');
    await stops.first().waitFor();
    await page.waitForTimeout(500);
    assert.deepEqual(await stops.allTextContents(), ['Home', 'Tin Bridge']);
    const box = await map(page).boundingBox();
    for (const stop of await stops.all()) {
      const { x, y, width, height } = await stop.boundingBox();
      assert.ok(x >= box.x && y >= box.y && x + width <= box.x + box.width && y + height <= box.y + box.height, 'without a hike the map shows the whole drive');
    }
    await page.getByRole('button', { name: 'Travel' }).click();
    assert.equal(await stops.count(), 0);
  }
});

test('an outing that is part of its trail: planned beside done, and its photos and notes are on the page of the trail', async (t) => {
  const page = await openTrip(t, '/trips/owl-rock');
  await heading(page, 'Past Owl Rock').waitFor();
  await page.getByText('Stages 2 and 3, 37 km of The Lantern Way').waitFor();
  await page.getByText('Planned: stages 2 and 3.').waitFor();
  assert.equal(await page.getByRole('link', { name: 'Photos and notes' }).first().getAttribute('href'), '/trails/lantern');
  assert.equal(await page.getByText(/photos shown|Write something/).count(), 0, 'no second place for them');
  await rows(page).nth(1).click();
  await page.getByText(/^Walked 38 km/).waitFor();
  await page.getByRole('link', { name: 'Photos and your note' }).click();
  await page.waitForURL(/\/trails\/lantern$/);

  const failing = await openTrip(t, '/trips/owl-rock', { fail: ['TrailOutings'] });
  await failing.getByText(/made-up failure/).waitFor();
  await failing.context().addCookies([{ name: 'mock-fail', value: '', url: APP }]);
  await failing.getByRole('button', { name: 'Retry' }).click();
  await heading(failing, 'Past Owl Rock').waitFor();
});

test('what a trip has besides its outing on a trail stays on its own page, and so does what is on the site', async (t) => {
  const page = await openTrip(t, '/trips/owl-rock');
  const day = (number) => page.getByRole('region', { name: `Day ${number}`, exact: true });
  const own = page.getByRole('link', { name: 'Photos and notes', exact: true });
  const form = page.getByRole('dialog');
  // nothing of its own yet: the switch for the site leads there all the same
  await page.getByRole('button', { name: 'Show on my site' }).click();
  await page.waitForURL(/\/trips\/owl-rock\?view=done$/);
  await day(2).getByRole('link', { name: 'Part of The Lantern Way, with its photos and notes' }).waitFor();
  assert.equal(await day(1).getByRole('link', { name: /^Part of/ }).count(), 0);
  await page.getByRole('button', { name: 'Show on my site' }).click();
  await form.getByRole('button', { name: 'Show on my site' }).click();
  await form.getByRole('link', { name: /^https:/ }).waitFor();
  await page.goBack();
  await page.getByRole('link', { name: 'The plan' }).click();
  await page.getByRole('button', { name: 'On my site' }).waitFor();
  // a small phone has room for the three of them, and for the sign of sharing
  await page.setViewportSize({ width: 360, height: 740 });
  assert.deepEqual(await page.locator('.trip-bar .btn').evaluateAll((all) => all.map((one) => `${one.textContent.trim()} ${one.querySelector('svg').checkVisibility()}`)), ['On my site false', 'Share true', 'Edit false']);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360);
  await page.setViewportSize(PHONE);
  assert.equal(await own.getAttribute('href'), '/trips/owl-rock?view=done');
  await own.click();
  await page.getByRole('button', { name: 'On my site' }).click();
  await form.getByRole('button', { name: 'Take it off' }).click();
  await form.getByText('Everyone can see it there').waitFor();
  await page.goBack();

  await day(1).getByRole('button', { name: 'Write something about this day' }).click();
  await form.getByLabel('How was it?').fill('The train was late.');
  await form.getByRole('button', { name: 'Save' }).click();
  await form.waitFor({ state: 'detached' });
  await page.goto(`${APP}/trips/owl-rock`);
  await page.getByRole('button', { name: 'Show on my site' }).waitFor();
  assert.equal(await own.getAttribute('href'), '/trips/owl-rock?view=done');
  await rows(page).nth(1).click();
  assert.equal(await page.getByRole('link', { name: 'Photos and your note' }).getAttribute('href'), '/trails/lantern', 'that day is on the trail alone');
  await page.goBack();
  await own.click();
  await day(1).getByText('The train was late.').waitFor();
  await noScreenError(page, 'the page of a trip with an outing on a trail');
  await day(2).getByRole('link', { name: /^Part of/ }).click();
  await page.waitForURL(/\/trails\/lantern$/);
});

test('a trip under way has its photos and notes, too', async (t) => {
  const page = await openTrip(t, '/trips/lantern-coast/day/2');
  await page.getByRole('link', { name: 'Photos and your note' }).click();
  await page.waitForURL(/\/trips\/lantern-coast\?view=done$/);
  await page.getByText('The bakery was closed, the hill was not.').waitFor();
  await page.getByRole('link', { name: 'The plan' }).click();
  await page.getByRole('heading', { name: 'The days' }).waitFor();
});

test('a plan that can not be loaded offers to try again', async (t) => {
  const page = await openTrip(t, '/trips/quince', { fail: ['TripPlan'] });
  await page.getByText(/made-up failure/).waitFor();
  await page.context().addCookies([{ name: 'mock-fail', value: '', url: APP }]);
  await page.getByRole('button', { name: 'Retry' }).click();
  await heading(page, 'Down the Quince River').waitFor();
});

test('a day without its pictures, as they come after it and may fail, is all there and offers them again', async (t) => {
  const page = await openTrip(t, '/trips/lantern-coast/day/4', { fail: ['PlanPictures'] });
  await page.getByText('The pictures are missing: PlanPictures: made-up failure').waitFor();
  const sights = page.getByRole('list', { name: 'Sights' });
  assert.deepEqual([await sights.getByRole('listitem').count(), await sights.locator('img').count()], [3, 0]);
  await page.context().clearCookies({ name: 'mock-fail' });
  await page.getByRole('button', { name: 'Retry' }).click();
  await sights.locator('img').nth(1).waitFor();
  assert.equal(await page.getByText(/The pictures are missing/).count(), 0);
});

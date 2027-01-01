// The plan of a trip: before and while it is on, its days beside one map, what the owner changes by hand, its GPX files, and what stays of it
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
const figures = (page) => page.locator('.plan-figures > div').evaluateAll((all) => all.map((one) => `${one.querySelector('dd').textContent} ${one.querySelector('dt').textContent}`));
/** What a button downloads: its name and its bytes. */
async function download(page, button) {
  const [file] = await Promise.all([page.waitForEvent('download'), button.click()]);
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
}

test('a trip under way: the numbers, the days with what was ridden, and what is folded', async (t) => {
  const page = await openTrip(t, '/trips/lantern-coast');
  await heading(page, 'The Lantern Coast').waitFor();
  assert.deepEqual(await figures(page), ['4 to 9 May 2027 Under way', '180 km 3 days of riding', '1 480 m climbing', 'Tent, one night in a room 4 days off work']);
  await rows(page).first().getByText('Planned 19 km').waitFor();
  assert.equal(await rows(page).count(), 6);
  assert.deepEqual(await page.locator('.plan-days .today b').allTextContents(), ['6', 'Over Fog Pass to the island']);
  // what is over needs no reminder, and what is to come has it
  assert.equal(await rows(page).nth(1).getByText('Sleep in Copperton, or ride on?').count(), 0);
  await rows(page).nth(2).getByText('The boat at 11:30').waitFor();
  // day 4 has a climb and no heights: neither it nor the trip says how far down it goes
  assert.deepEqual(await rows(page).locator('.far small').allTextContents(), ['↑ 260 m ↓ 630 m', '240 m', '↑ 410 m ↓ 270 m']);
  await rows(page).nth(2).getByText('Not settled yet').waitFor();
  assert.equal(await page.getByRole('link', { name: 'Today' }).getAttribute('href'), '/trips/lantern-coast/today');
  await map(page).locator('canvas.maplibregl-canvas').waitFor();
  assert.deepEqual(await map(page).locator('.plan-date-pin').allTextContents(), ['4', '5', '6', '8']);

  await page.getByText('Where you sleep').click();
  assert.equal(await page.locator('details[open] .plan-table tr').count(), 5);
  await page.getByText('Where this comes from').click();
  assert.equal(await page.getByRole('link', { name: 'The Copper Kettle Road' }).getAttribute('href'), '/adventures/ideas?place=copper');
  await page.getByText('Not taken over from the old page').click();
  await page.getByText('The number of the bike shop in Dovetail').waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), PHONE.width, 'nothing is wider than the phone');
  await noScreenError(page, 'a plan');
});

test('what changed since the owner looked is told until they have seen it', async (t) => {
  const page = await openTrip(t, '/trips/lantern-coast');
  const news = page.getByRole('region', { name: 'Changed since you last looked' });
  await news.getByText('The room in Marmalade is booked.').waitFor();
  await news.getByRole('button', { name: 'Seen' }).click();
  assert.equal(await news.count(), 0);
  await page.reload();
  await heading(page, 'The Lantern Coast').waitFor();
  assert.equal(await news.count(), 0);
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
  await page.getByText('Only a possibility').waitFor();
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
  assert.equal((await figures(page))[0], '8 to 12 October 2027 Planned');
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

test('the ideas a trip came from are named once they are there, and nothing else waits for them', async (t) => {
  const page = await openTrip(t, '/trips/lantern-coast', { fail: ['Spots'] });
  const ideas = page.locator('details[open] a[href^="/adventures/ideas"]');
  await rows(page).first().waitFor();
  await fold(page, 'Where this comes from').click();
  assert.deepEqual(await ideas.allTextContents(), ['An idea you saved', 'An idea you saved']);
  assert.equal(await page.getByText(/made-up failure/).count(), 0);
  await page.goto(`${APP}/adventures`);
  await page.getByRole('region', { name: 'Planned' }).getByText('To Tin Bridge and back').waitFor();

  // one that was removed since is left out
  await page.context().clearCookies({ name: 'mock-fail' });
  await page.route('**/graphql', async (route) => {
    if (!route.request().postData().includes('query Spots ')) return route.fallback();
    const answer = await route.fetch();
    const { data } = await answer.json();
    return route.fulfill({ response: answer, json: { data: { spots: data.spots.filter(({ id }) => id !== 'canal') } } });
  });
  await page.goto(`${APP}/trips/lantern-coast`);
  await fold(page, 'Where this comes from').click();
  await page.getByRole('link', { name: 'The Copper Kettle Road' }).waitFor();
  assert.deepEqual(await ideas.allTextContents(), ['The Copper Kettle Road']);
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
  assert.match((await figures(page)).join(), /^1 to 5 May 2026 Finished,[\d  ]+ km done,↑ [\d  ]+ m ↓ [\d  ]+ m up and down$/);
  await page.goto(`${APP}/trips/kettle/day/2`);
  await page.getByText('Nothing was planned for this day.').waitFor();
});

test('a day: its times, the night, what to know, its sights and what is along the way', async (t) => {
  const page = await openTrip(t, '/trips/lantern-coast/day/3');
  await heading(page, 'Over Fog Pass to the island').waitFor();
  await page.getByText('Thursday 6 May').waitFor();
  assert.deepEqual(await figures(page), ['53 km distance', '↑ 260 m ↓ 630 m up and down', '45 min ferry']);
  await page.getByText('Does the 11:30 boat go in May?').waitFor();
  const boat = page.getByRole('list', { name: 'Times' }).getByRole('listitem').nth(3);
  assert.match(await boat.textContent(), /^11:30Boat to Lantern IslandThe small one, at the end of the pier\. · be there by 11:10, leave at 8:30 at the latestNot confirmed: A timetable of 2024\. Another page knows only one boat a day\.km 40$/);
  assert.equal(await boat.getAttribute('class'), 'fixed');
  assert.equal(await page.locator('.plan-night').getByRole('link', { name: 'Call' }).getAttribute('href'), 'tel:+33199004455');
  await page.getByText('No boat: around over the causeway').click();
  await page.getByText('Ride to the causeway and over it').waitFor();

  const along = page.getByRole('list', { name: 'Along the way' }).getByRole('listitem');
  assert.equal(await along.count(), 5);
  const shops = page.getByRole('button', { name: 'Shops 1' });
  assert.equal(await isPressed(shops), 'false');
  await shops.click();
  assert.match(await along.nth(3).textContent(), /^39Harbor Storeopen Mo-Su 07:00-21:00$/);
  await map(page).locator('canvas.maplibregl-canvas').waitFor();
  assert.equal(await map(page).locator('.plan-point').count(), 6, 'on the map, too');
  await page.getByRole('button', { name: 'Tunnels 1' }).click();
  assert.deepEqual([await along.count(), await map(page).locator('.plan-point').count()], [5, 5]);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), PHONE.width, 'nothing is wider than the phone');

  // the next day has sights with pictures, and no line of its own
  await page.getByRole('link', { name: /^Friday 7 May/ }).click();
  await page.waitForURL(/\/day\/4$/);
  await heading(page, 'Around the island on foot').waitFor();
  assert.equal((await figures(page))[0], 'about 15 km distance');
  await page.waitForFunction(() => document.querySelectorAll('.plan-sights img').length === 2);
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
    await map(page).getByRole('button', { name: 'Chapel of the Umbrella' }).waitFor();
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
    await map(page).getByRole('button', { name: 'Chapel of the Umbrella' }).click();
    await fullScreen(page).waitFor();
    await page.waitForTimeout(900);
    const { top, bottom } = await page.evaluate(() => document.querySelector('#plan-sight-0').getBoundingClientRect().toJSON());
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
  await map(page).getByRole('button', { name: 'Chapel of the Umbrella' }).click();
  await page.waitForFunction(() => document.querySelector('#plan-sight-0').getBoundingClientRect().top < innerHeight);
  await noScreenError(page, 'a day of a plan');
});

test('a swipe leads to the next day, and Back to the trip', async (t) => {
  const page = await openTrip(t, '/trips/lantern-coast');
  await rows(page).nth(3).click();
  await page.waitForURL(/\/day\/4$/);
  const touch = await fingers(page);
  await touch('touchStart', [330, 300]);
  await touch('touchMove', [200, 305]);
  await touch('touchMove', [120, 308]);
  await touch('touchEnd');
  await page.waitForURL(/\/day\/5$/);
  await page.goBack();
  await page.waitForURL(/\/day\/4$/);
  await page.getByRole('link', { name: 'The Lantern Coast' }).click();
  await page.waitForURL(/\/trips\/lantern-coast$/);
  await rows(page).first().waitFor();
});

test('the GPX files: that of a day as it is in the hub, and all of them in one ZIP', async (t) => {
  const page = await openTrip(t, '/trips/lantern-coast/day/2');
  const own = await download(page, page.getByRole('button', { name: 'GPX file for the bike computer' }));
  assert.deepEqual([own.name, own.bytes.toString()], ['lantern-2.gpx', 'A made-up file body.\n']);
  assert.equal((await download(page, page.getByRole('button', { name: 'GPX file of By the road' }))).name, 'lantern-2-road.gpx');
  await page.goto(`${APP}/trips/lantern-coast`);
  const all = await download(page, page.getByRole('button', { name: 'GPX files' }));
  assert.equal(all.name, 'The Lantern Coast.zip');
  const names = [...all.bytes.toString('latin1').matchAll(/PK\x01\x02[\s\S]{42}([ -~]+\.gpx)/g)].map(([, name]) => name);
  assert.deepEqual(names, ['00 The coast, all six days.gpx', '01 lantern-1.gpx', '02 lantern-2.gpx', '02 lantern-2-quince.gpx', '02 lantern-2-road.gpx', '03 lantern-3.gpx', '03 lantern-3-quince.gpx', '05 lantern-5.gpx']);
  await fold(page, 'Files').click();
  assert.equal((await download(page, page.getByRole('button', { name: 'Train to Umbrella Row.pdf' }))).name, 'Train to Umbrella Row.pdf');
  assert.equal((await download(page, page.getByRole('button', { name: 'The coast, all six days' }))).name, 'The coast, all six days.gpx');
});

test('a way without a file is downloaded as a GPX of its line', async (t) => {
  const page = await openTrip(t, '/trips/quince/day/2');
  const { name, bytes } = await download(page, page.getByRole('button', { name: 'GPX file for the watch' }));
  assert.equal(name, 'From the spring to Quince.gpx');
  assert.ok(bytes.toString().split('<trkpt').length > 100);
});

test('a planned trip is shared as any other, and its form says that the plan is not in it', async (t) => {
  const page = await openTrip(t, '/trips/quince');
  const form = page.getByRole('dialog', { name: 'Share the trip' });
  assert.equal(await page.getByRole('link', { name: 'Photos and notes' }).count(), 0);
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  await form.getByText(/^Everyone with the link will see what was done, .* Nothing of the plan is in it/).waitFor();
  await form.getByRole('button', { name: 'Make the link' }).click();
  assert.match(await form.getByRole('textbox', { name: 'The link' }).inputValue(), /\/trip\/[\w-]{22}$/);
  await form.getByText(/^Everyone with this link sees what was done on the trip\..* Nothing of the plan is in it/).waitFor();
  await page.goBack();
  await page.getByRole('button', { name: 'Shared', exact: true }).waitFor();
  // what its guests get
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
  await page.getByText(/^done, \d+ km planned$/).waitFor();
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
  assert.equal((await figures(page))[0], '2 to 5 April 2027 Finished');
});

test('an outing on a trail: its stages, two days on foot, and the other dates it can be moved to', async (t) => {
  const page = await openTrip(t, '/trips/kettle-hill');
  assert.deepEqual(await figures(page), ['21 to 22 August 2027 Planned', '44 km 2 days on foot', '↑ 890 m ↓ 1 060 m up and down', 'Hut no day off']);
  await page.getByText('Stages 4 and 5 of The Lantern Way').waitFor();
  assert.equal(await page.getByRole('link', { name: 'The Lantern Way' }).getAttribute('href'), '/trails/lantern');
  await page.getByText('Or 4 to 5 September: Two weeks later, if it rains.').waitFor();
  await page.getByRole('button', { name: 'Move it there' }).click();
  await page.getByText('Or 21 to 22 August').waitFor();
  assert.equal((await figures(page))[0], '4 to 5 September 2027 Planned');
  await rows(page).first().getByText('Sat4').waitFor();
  await noScreenError(page, 'an outing on foot');

  await rows(page).first().click();
  await heading(page, 'Quince to Kettle Hill').waitFor();
  assert.match(await page.getByRole('list', { name: 'Times' }).textContent(), /Leave the first car in Copperton.*Park the second car in Quince.*Supper in the hut/);
  const along = page.getByRole('list', { name: 'Along the way' }).getByRole('listitem');
  assert.deepEqual(await along.allTextContents(), [
    '0Parking at the old millFree, ten places.', '5Spring at the ford', '9Lookout over the Quince', '10The Goose Innopen We-Su 11:00-18:00 · Soup all day.',
    '17Stamp at the Fog Hut', '17Fog HutThree walls and a bench.', '23Edge of Kettle Hill80 m off the route',
  ]);
  await map(page).locator('canvas.maplibregl-canvas').waitFor();
  assert.equal(await map(page).locator('.plan-point').count(), 7);
  await page.getByRole('button', { name: 'Views 2' }).click();
  await page.getByRole('button', { name: 'Parking 1' }).click();
  assert.deepEqual([await along.count(), await map(page).locator('.plan-point').count()], [4, 4]);
  await page.getByRole('button', { name: 'GPX file for the watch' }).waitFor();
  assert.equal(await page.getByText(/\b(rid(e|ing|den)|rode|bike)\b/i).count(), 0, 'nobody rides');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), PHONE.width, 'nothing is wider than the phone');
});

test('dates it can not be moved to stay as they are, and say why', async (t) => {
  const page = await openTrip(t, '/trips/kettle-hill', { fail: ['ChangeTrip'] });
  await page.getByRole('button', { name: 'Move it there' }).click();
  await page.getByText(/made-up failure/).waitFor();
  await page.getByText('Or 4 to 5 September: Two weeks later, if it rains.').waitFor();
  assert.equal((await figures(page))[0], '21 to 22 August 2027 Planned');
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
  const sights = page.locator('.plan-sights');
  assert.deepEqual([await sights.getByRole('listitem').count(), await sights.locator('img').count()], [3, 0]);
  await page.context().clearCookies({ name: 'mock-fail' });
  await page.getByRole('button', { name: 'Retry' }).click();
  await sights.locator('img').nth(1).waitFor();
  assert.equal(await page.getByText(/The pictures are missing/).count(), 0);
});

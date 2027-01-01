// The page for the road and the file to take along: today of The Lantern Coast, 6 May 2027 in the mock, and its other days.
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { APP, homeLook, noScreenError, openApp, PHONE, WIDE } from './app.mjs';

const TODAY = '/trips/lantern-coast/today';
const card = (page) => page.getByRole('group', { name: 'Now' });
const bar = (page) => page.getByRole('navigation', { name: 'On the road' });
const sheet = (page, name) => page.getByRole('dialog', { name });
const press = (page, name) => bar(page).getByRole('button', { name }).click();
const lines = (page) => card(page).locator('p').allTextContents();
const times = (page) => page.getByRole('list', { name: 'Times' }).locator('time').allTextContents();

/** Today's page at a moment; the clocks of the trip are two hours ahead of UTC, which the browser of the tests has. */
async function onTheRoad(t, now, { path = TODAY, ...options } = {}) {
  const page = await openApp(t, { path: '/adventures', ...options });
  await page.clock.setFixedTime(new Date(now));
  await page.goto(APP + path);
  await card(page).waitFor();
  return page;
}
const slideTo = (page, km) => page.getByRole('slider').evaluate((input, value) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, String(value));
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}, km);

test('today on the road: the boat, late for it, the way around, and what was chosen stays', async (t) => {
  const page = await onTheRoad(t, '2027-05-06T05:10Z');
  await page.getByRole('heading', { name: 'Over Fog Pass to the island' }).waitFor();
  await page.getByText('Thursday 6 May, 7:10 Paris time', { exact: true }).waitFor();
  await page.getByText('All times are Paris time (Europe/Paris).').waitFor();
  assert.deepEqual(await lines(page), ['Leave by 7:30, at the latest 8:30. In 20 minutes.', '2 h 40 on the way, be there by 11:10 (It takes six bikes, the first ones there).', 'Not confirmed: A timetable of 2024. Another page knows only one boat a day.']);
  assert.equal(await card(page).getByRole('link', { name: 'Call' }).getAttribute('href'), 'tel:+33199001234');

  await press(page, 'We are late');
  await sheet(page, 'How late are you?').getByRole('button', { name: '1 hour' }).click();
  assert.match((await lines(page))[0], /^Leave by 8:30, not later\./);
  assert.deepEqual((await times(page)).slice(0, 5), ['8:30', '10:00', '11:15', '11:30', '13:00'], 'the boat does not wait, and takes up the delay');

  await page.clock.setFixedTime(new Date('2027-05-06T06:10Z'));
  await press(page, 'We are late');
  await sheet(page, 'How late are you?').getByRole('button', { name: '1 hour' }).click();
  await page.clock.setFixedTime(new Date('2027-05-06T07:00Z'));
  await page.reload();
  await page.getByText('9:00 Paris time').waitFor();
  await page.getByText('Times, 60 min late').waitFor();

  await press(page, 'Another way');
  const around = sheet(page, 'The way around');
  await around.getByText('If you leave now, at 9:00, you are there at about 12:45').waitFor();
  assert.equal(await around.getByRole('listitem').count(), 5);
  await around.getByRole('button', { name: 'From Quince Point' }).click();
  await page.getByRole('heading', { name: 'Quince Point to the island' }).waitFor();
  assert.equal(await page.getByText('min late').count(), 0, 'another version starts on time');
  await noScreenError(page, 'on the road');
});

test('today on the road: too late for the boat is red, and back on time is not', async (t) => {
  const page = await onTheRoad(t, '2027-05-06T05:10Z');
  // the version from Quince Point leaves an hour later, and has less time
  await press(page, 'Another way');
  await sheet(page, 'The way around').getByRole('button', { name: 'From Quince Point' }).click();
  await press(page, 'We are late');
  await sheet(page, 'How late are you?').getByRole('button', { name: '1 hour' }).click();
  await card(page).getByText('Too late for this one').waitFor();
  assert.deepEqual((await lines(page)).slice(0, 2), ['If you leave at 9:30: 9:10 is the latest, to be there by 11:10.', 'Perhaps one at 15:00: call first.']);
  await card(page).getByRole('button', { name: 'The way around' }).click();
  await page.keyboard.press('Escape');
  await sheet(page, 'The way around').waitFor({ state: 'detached' });
  await press(page, 'We are late');
  await sheet(page, 'How late are you?').getByRole('button', { name: 'Back on time' }).click();
  await card(page).getByText('Next fixed time').waitFor();
});

test('today on the road: the kilometer, what comes next on the way, and whom to call', async (t) => {
  const page = await onTheRoad(t, '2027-05-06T08:00Z');
  const ahead = page.getByRole('list', { name: 'Ahead of you' }).getByRole('listitem');
  await slideTo(page, 20);
  await page.getByText('At km 20, as you set it at 10:00').waitFor();
  assert.deepEqual(await ahead.allTextContents(), ['Trough at the last farmkm 222 km', 'Harbor Storekm 39 · open until 21:0019 km', 'Bell Beachkm 4424 km', 'Camping in the Duneskm 5333 km']);
  await page.getByText('33 km to go · sunset 20:48').waitFor();
  await page.reload();
  await page.getByText('At km 20, as you set it at 10:00').waitFor();
  await press(page, 'Call');
  assert.deepEqual(await sheet(page, 'Call').getByRole('link').allTextContents(), ['Boat to Lantern Island+33 1 99 00 12 34', 'Camping in the Dunes+33 1 99 00 44 55', 'Emergency112']);
});

test('today on the road: the kilometer one is at can be set where the slider stands, by pointer and by keyboard, each time once', async (t) => {
  const page = await onTheRoad(t, '2027-05-06T05:10Z');
  const slider = page.getByRole('slider');
  await page.getByText('At km 0, by the plan').waitFor();
  await page.evaluate(() => {
    window.saved = 0;
    const { setItem } = Storage.prototype;
    Storage.prototype.setItem = function (...item) {
      window.saved++;
      return setItem.apply(this, item);
    };
  });
  const saved = () => page.evaluate(() => window.saved);
  await slider.scrollIntoViewIfNeeded();
  const { x, y, width, height } = await slider.boundingBox();
  const drag = async (...places) => {
    await page.mouse.move(x + places[0] * width, y + height / 2);
    await page.mouse.down();
    for (const place of places.slice(1)) await page.mouse.move(x + place * width, y + height / 2);
    await page.mouse.up();
  };
  /** The page looks at the clock when it is seen again. */
  const later = async (now) => {
    await page.clock.setFixedTime(new Date(now));
    await page.evaluate(() => dispatchEvent(new Event('focus')));
    await page.getByText(/, 7:(15|20) Paris time/).waitFor();
  };
  await drag(0.02);
  await page.getByText('At km 0, as you set it at 7:10').waitFor();
  const once = await saved();
  assert.ok(once > 0);

  await later('2027-05-06T05:15Z');
  await drag(0.02, 0.5, 0.02);
  await page.getByText('At km 0, as you set it at 7:15').waitFor();
  assert.equal(await saved(), 2 * once, 'away and back is one choice');
  await drag(0.02, 0.5);
  await page.getByText(/At km 2\d, as you set it at 7:15/).waitFor();
  assert.equal(await saved(), 3 * once, 'letting go and the change after it are one choice');

  await slider.press('Home');
  await page.getByText('At km 0, as you set it at 7:15').waitFor();
  assert.equal(await saved(), 4 * once);
  await later('2027-05-06T05:20Z');
  await slider.press('ArrowLeft');
  await page.getByText('At km 0, as you set it at 7:20').waitFor();
  assert.equal(await saved(), 5 * once);
  await slider.press('Shift');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  assert.equal(await saved(), 5 * once, 'passing by says nothing');
});

test('a day on foot on the road: the supper to be there for, and water, food and a shelter ahead', async (t) => {
  const page = await onTheRoad(t, '2027-08-21T08:00Z', { path: '/trips/kettle-hill/today' });
  await page.getByText('Saturday 21 August, 10:00').waitFor();
  await card(page).getByText('Supper in the hut').waitFor();
  await slideTo(page, 12);
  const ahead = page.getByRole('list', { name: 'Ahead of you' }).getByRole('listitem');
  assert.deepEqual(await ahead.allTextContents(), ['Fog Hutkm 175 km']);
  await slideTo(page, 2);
  assert.match((await ahead.allTextContents()).join(), /^Spring at the ford.*,The Goose Inn.*open.*,Fog Hut/);
  // the second day has nothing one has to be in time for after the morning
  await page.clock.setFixedTime(new Date('2027-08-22T05:30Z'));
  await page.reload();
  await page.getByRole('heading', { name: 'Kettle Hill to Copperton' }).waitFor();
  assert.equal(await page.getByText(/\b(rid(e|ing|den)|rode|bike)\b/i).count(), 0, 'nobody rides');
});

test('the file to take along for a day on foot', async (t) => {
  const file = await takenAlong(t, { from: '/trips/kettle-hill/today', now: '2027-08-21T08:00Z', name: 'over-kettle-hill.html' });
  await card(file).getByText('Supper in the hut').waitFor();
  await file.getByRole('link', { name: 'The whole day' }).click();
  for (const kind of ['Food', 'Views', 'Parking', 'Shelters']) await file.locator('summary').filter({ hasText: kind }).waitFor();
  await file.getByText('Route file for the watch').waitFor();
  assert.equal(await file.getByText(/\b(rid(e|ing|den)|rode|bike)\b/i).count(), 0, 'nobody rides');
});

test('today on the road: a road the tide closes, after midnight, and a day by other clocks', async (t) => {
  const page = await onTheRoad(t, '2027-05-08T05:30Z');
  await card(page).getByText('This road closes').waitFor();
  await press(page, 'We are late');
  await sheet(page, 'How late are you?').getByRole('button', { name: '30 min' }).click();
  await card(page).getByRole('button', { name: 'A slow morning' }).click();
  await card(page).getByText('This road is closed until').waitFor();
  // 0:10 of Sunday: still the evening of Saturday, whose last time is 0:30
  await page.clock.setFixedTime(new Date('2027-05-08T22:10Z'));
  await page.reload();
  await page.getByText('Saturday 8 May, 0:10 Paris time').waitFor();
  assert.match(await card(page).textContent(), /^Next0:30Perhaps at the roomIn 20 minutes\./);
  // then the day at home begins, by the clocks of London
  await page.clock.setFixedTime(new Date('2027-05-09T07:00Z'));
  await page.reload();
  await page.getByText('Sunday 9 May, 8:00 London time').waitFor();
  assert.match((await lines(page))[0], /^Leave by 8:15, at the latest 8:31\. In 15 minutes\.$/);
});

test('today on the road: what was changed meanwhile is there when the page is seen again, and the old plan stays when that fails', async (t) => {
  const page = await onTheRoad(t, '2027-05-06T05:10Z');
  const back = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  let [asked, isDown] = [0, false];
  await page.route('**/graphql**', async (route) => {
    if (!route.request().postData().includes('query TripPlan(')) return route.fallback();
    asked++;
    if (isDown) return route.fulfill({ json: { errors: [{ message: 'The trips can not be reached.' }] } });
    const answer = await route.fetch();
    return route.fulfill({ response: answer, body: (await answer.text()).replaceAll('Over Fog Pass to the island', 'Around Fog Pass to the island') });
  });
  await back();
  await page.getByRole('heading', { name: 'Around Fog Pass to the island' }).waitFor();
  isDown = true;
  const failed = page.waitForResponse('**/graphql**');
  await back();
  await (await failed).finished();
  await page.getByRole('heading', { name: 'Around Fog Pass to the island' }).waitFor();
  assert.equal(asked, 2);
});

test('the file to take along has the plan as it is by now, not as it was when the page was opened', async (t) => {
  const page = await openApp(t, { path: TODAY });
  await page.getByRole('button', { name: 'Take it along' }).waitFor();
  await page.route('**/graphql**', async (route) => {
    if (!route.request().postData().includes('query TripPlan(')) return route.fallback();
    const answer = await route.fetch();
    return route.fulfill({ response: answer, body: (await answer.text()).replaceAll('Over Fog Pass to the island', 'Around Fog Pass to the island') });
  });
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Take it along' }).click()]);
  const text = await readFile(await download.path(), 'utf8');
  assert.deepEqual([text.includes('Around Fog Pass to the island'), text.includes('Over Fog Pass to the island')], [true, false]);
});

test('today on the road: the links stay in the app, whose own look comes back', async (t) => {
  const page = await openApp(t, { viewport: WIDE });
  const before = await homeLook(page);
  await page.clock.setFixedTime(new Date('2027-05-06T06:10Z'));
  await page.goto(APP + TODAY);
  await page.getByRole('img', { name: 'The line of the day' }).waitFor();
  const isSame = await page.evaluate(() => ((window.isSamePage = true), getComputedStyle(document.body).backgroundColor));
  assert.equal(isSame, 'rgb(255, 255, 255)');
  await page.getByRole('link', { name: 'All days' }).click();
  await page.waitForURL(/\/trips\/lantern-coast$/);
  await page.evaluate(() => { history.pushState(null, '', '/'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.locator('.home [data-widget]').first().waitFor();
  assert.equal(await page.evaluate(() => window.isSamePage), true);
  assert.deepEqual(await homeLook(page), before);
});

test('today on the road: outside the trip it says when it is for, an unknown trip and a failure too', async (t) => {
  const page = await openApp(t, { path: '/trips/quince/today' });
  await page.getByText('This page is for the days of the trip, 31 July to 8 August.').waitFor();
  await page.goto(`${APP}/trips/gone/today`);
  await page.getByText('There is no such trip.').waitFor();
  const failing = await openApp(t, { path: TODAY, fail: ['TripPlan'] });
  await failing.getByRole('alert').getByRole('button', { name: 'Retry' }).waitFor();
});

/** Saves the file from the app and opens it as the phone does: from its storage, without a network. */
async function takenAlong(t, { now = '2027-05-06T05:10Z', canKeep = true, from = TODAY, name = 'the-lantern-coast.html' } = {}) {
  const page = await openApp(t, { path: from });
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Take it along' }).click()]);
  assert.equal(download.suggestedFilename(), name);
  const folder = await mkdtemp(join(tmpdir(), 'road-'));
  const path = join(folder, download.suggestedFilename());
  await download.saveAs(path);
  const context = await page.context().browser().newContext({ viewport: PHONE, offline: true, timezoneId: 'Europe/Paris' });
  const file = await context.newPage();
  const [problems, asked] = [[], []];
  file.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  file.on('pageerror', (error) => problems.push(error.message));
  file.on('request', (request) => /^https?:/.test(request.url()) && asked.push(request.url()));
  t.after(async () => {
    await context.close();
    await rm(folder, { recursive: true });
    assert.deepEqual([problems, asked], [[], []], 'no errors, and nothing asked of the network');
  });
  if (!canKeep) await file.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('not here', 'SecurityError'); } }));
  await file.clock.setFixedTime(new Date(now));
  await file.goto(`file://${path}`);
  return file;
}

test('the file to take along, without a network: it opens on today, and has every day with its pictures', async (t) => {
  const file = await takenAlong(t);
  await card(file).getByText('Leave by 7:30').waitFor();
  assert.equal(await file.title(), 'The Lantern Coast');
  await file.getByText('Thursday 6 May, 7:10', { exact: true }).waitFor();
  await file.getByRole('link', { name: 'All days' }).click();
  await file.getByRole('heading', { name: 'The Lantern Coast' }).waitFor();
  await file.getByRole('img', { name: 'The line of the trip' }).waitFor();
  const days = file.locator('.days a');
  assert.equal(await days.count(), 6);
  for (let number = 1; number <= 6; number++) {
    await file.goto(`${file.url().split('#')[0]}#day/${number}`);
    await file.locator('.date').filter({ hasText: `${number + 3} May` }).waitFor();
    assert.ok(await file.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `day ${number} fits a phone`);
  }
  await file.getByText('All times are London time (Europe/London).').waitFor();
  await file.goto(`${file.url().split('#')[0]}#day/4`);
  const pictures = file.locator('.sights img');
  await pictures.first().waitFor();
  assert.deepEqual(await pictures.evaluateAll(async (all) => { await Promise.all(all.map((image) => image.decode())); return all.map((image) => image.naturalWidth > 0); }), [true, true]);
});

for (const canKeep of [true, false]) {
  test(`the file to take along keeps what was chosen ${canKeep ? 'in the browser' : 'in its address, where it may keep nothing'}`, async (t) => {
    const file = await takenAlong(t, { canKeep });
    await press(file, 'We are late');
    await sheet(file, 'How late are you?').getByRole('button', { name: '15 min' }).click();
    await slideTo(file, 12);
    await file.getByText('At km 12, as you set it at 7:10').waitFor();
    await file.getByRole('link', { name: 'The whole day' }).click();
    await file.getByRole('button', { name: 'From Quince Point' }).click();
    await file.getByRole('heading', { name: 'Quince Point to the island' }).waitFor();
    await file.getByRole('link', { name: 'The Lantern Coast' }).click();
    await file.getByLabel('Lamp for the tunnel').check();
    assert.equal(file.url().includes('~'), !canKeep);
    // as after Android closed the tab: the same address once more
    await file.reload();
    assert.equal(await file.getByLabel('Lamp for the tunnel').isChecked(), true);
    await file.getByRole('link', { name: 'Today', exact: true }).click();
    await file.getByRole('heading', { name: 'Quince Point to the island' }).waitFor();
    await file.getByText('At km 12, as you set it at 7:10').waitFor();
    // the day before goes with it
    await file.goBack();
    await file.locator('.days a').nth(1).click();
    await file.getByRole('heading', { name: 'Lower Whistle to Quince Point' }).waitFor();
  });
}

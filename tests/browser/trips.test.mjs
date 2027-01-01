// Trips: a new one, a trip on a phone and on a wide screen, its photos, and what the owner writes and chooses.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { APP, ask, mapButtons, mapFills, noScreenError, ON_THE_COAST, openApp, openGuest, PHONE, recordMutations, showOthersMeanwhile, WIDE, WIDTHS } from './app.mjs';

const day = (page, number) => page.getByRole('region', { name: `Day ${number}`, exact: true });
const ribbon = (page) => page.getByRole('group', { name: 'Days' });
const map = (page) => page.getByRole('region', { name: 'Map of the trip' });
const viewer = (page) => page.getByRole('dialog', { name: 'Photos of the trip' });
/** The day the page says is read: on the heights and beside its text. */
const read = async (page) => [await ribbon(page).locator('[aria-pressed="true"]').allTextContents(), await page.locator('.trip-day.on').evaluateAll((all) => all.map((d) => d.dataset.day))];
const fullScreen = (page) => page.getByRole('button', { name: 'Full screen' });
const leave = (page) => page.getByRole('button', { name: 'Leave full screen' });
const waitForDay = (page, number) => page.locator(`.trip-day.on[data-day="${number}"]`).waitFor();

test('trips: in the list, and a new trip from a name and two dates', async (t) => {
  const page = await openApp(t, { path: '/adventures', now: ON_THE_COAST });
  await page.getByRole('link', { name: /^The Copper Kettle Way/ }).waitFor();
  await page.getByText('31 December 2025 to 1 January 2026 · 2 days').waitFor();
  const sent = recordMutations(page);
  await page.getByRole('button', { name: 'New trip' }).click();
  const form = page.getByRole('dialog', { name: 'New trip' });
  await form.getByRole('textbox', { name: 'Name' }).fill('Two days in the fog');
  await form.getByLabel('First day').fill('2032-03-28');
  assert.equal(await form.getByLabel('Last day').inputValue(), '2032-03-28', 'the last day is not before the first');
  await form.getByLabel('Last day').fill('2032-03-29');
  await form.getByLabel('Time zone of the trip').selectOption('Atlantic/Reykjavik');
  await form.getByRole('button', { name: 'Make the trip' }).click();
  await page.waitForURL(/\/trips\/[\w-]{36}$/);
  await page.getByRole('heading', { name: 'Two days in the fog' }).waitFor();
  await page.getByText('Nothing is planned yet. Tell Claude').waitFor();
  assert.deepEqual(sent, [{ name: 'CreateTrip', variables: { input: { name: 'Two days in the fog', from: '2032-03-28', to: '2032-03-29', timeZone: 'Atlantic/Reykjavik', ideaIds: [], areDatesSettled: true } } }]);
  await page.getByRole('link', { name: 'Adventures' }).click();
  await page.waitForURL(/\/adventures$/);
  await page.goto(`${APP}/adventures?year=2032`);
  await page.getByRole('region', { name: 'Planned' }).getByRole('link', { name: /Two days in the fog/ }).waitFor();
});

test('trips: without any the page says what one is, and an unknown one says so', async (t) => {
  const page = await openApp(t, { path: '/adventures', session: 'trips-none' });
  await page.getByText('No adventures yet.').waitFor();
  await page.goto(`${APP}/trips/gone`);
  await page.getByText('There is no such trip.').waitFor();
  await page.getByRole('link', { name: 'Adventures' }).click();
  await page.waitForURL(/\/adventures$/);
});

test('a trip on a phone: the map stays and follows the day that is read, and the heights lead to a day', async (t) => {
  const page = await openApp(t, { path: '/adventures' });
  await page.getByRole('link', { name: /^The Copper Kettle Way/ }).click();
  await page.getByRole('heading', { name: 'The Copper Kettle Way' }).waitFor();
  await map(page).locator('canvas.maplibregl-canvas').waitFor();
  assert.deepEqual(await page.locator('.trip-totals > div').allTextContents(), ['5days', '210 kmdistance', '↑ 2 310 m ↓ 2 265 mup and down', '16towns', '3summits']);
  const rowsOf = (selector) => page.locator(selector).evaluateAll((all) => new Set(all.map((one) => Math.round(one.getBoundingClientRect().top))).size);
  assert.equal(await rowsOf('.trip-totals > div'), 1, 'how far down stands below how far up, so the numbers stay in one row');
  assert.deepEqual(await day(page, 1).locator('.trip-numbers > div').allInnerTexts(), ['62.4 km\ndistance', '5h 15m\ntime', '↑ 410 m\n↓ 220 m']);
  assert.deepEqual(await read(page), [[], []], 'the whole trip first');
  await day(page, 1).getByText('Fri 1 May · 08:30 to 13:45 · ⛅ 10 to 16° · 💨 11 km/h W', { exact: true }).waitFor();
  await day(page, 5).getByText('💨 11 km/h W, gusts 47').waitFor();
  const list = (number, what) => day(page, number).getByRole('list', { name: what }).getByRole('listitem').allTextContents();
  assert.deepEqual([(await list(1, 'Towns')).length, (await list(1, 'Towns')).at(-1)], [13, '3 more']);
  await day(page, 1).getByRole('button', { name: '3 more' }).click();
  assert.deepEqual([(await list(1, 'Towns')).length, (await list(1, 'Towns')).at(-1)], [15, 'Copperton']);
  // known ones too, where the day before had been
  assert.deepEqual([await list(2, 'Towns'), await list(2, 'Summits')], [[], ['Kettle Hill 1 345 m', 'Goose Saddle']]);
  assert.deepEqual([await list(4, 'Towns'), await list(4, 'Summits')], [['Copperton', 'Harbor of Lanterns'], ['Fog Pass 612 m']]);
  await day(page, 3).getByRole('heading', { name: 'A day without an activity' }).waitFor();

  await ribbon(page).getByRole('button', { name: 'Day 4, Down to the harbor' }).click();
  await waitForDay(page, 4);
  await day(page, 4).getByRole('heading').waitFor();
  await page.waitForFunction(() => {
    const [top, under] = [document.querySelector('[data-day="4"]').getBoundingClientRect().top, document.querySelector('.trip-stuck').getBoundingClientRect()];
    return under.top === 0 && top >= under.bottom - 1 && top < under.bottom + 60;
  });
  await page.waitForTimeout(400);
  assert.deepEqual(await read(page), [['4'], ['4']], 'the days passed on the way are not the one read');
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await waitForDay(page, 5);
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForFunction(() => document.querySelector('.trip-day.on') === null);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), PHONE.width, 'nothing is wider than the phone');

  await page.getByRole('link', { name: 'Adventures' }).click();
  await page.waitForURL(/\/adventures$/);
});

test('a trip on the map: its days and summits, and its photos once they are asked for', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle', viewport: WIDE });
  await map(page).locator('canvas.maplibregl-canvas').waitFor();
  assert.deepEqual((await map(page).locator('.trip-number').allTextContents()).sort(), ['1', '2', '3', '4', '5']);
  assert.deepEqual(await map(page).locator('.trip-peak').allTextContents(), ['Kettle Hill', 'Goose Saddle', 'Fog Pass']);
  assert.deepEqual(await day(page, 1).locator('.trip-numbers > div').allInnerTexts(), ['62.4 km\ndistance', '5h 15m\ntime', '↑ 410 m ↓ 220 m\nup and down']);
  const pins = map(page).locator('.trip-pin');
  const photos = page.getByRole('button', { name: 'Photos', exact: true });
  assert.deepEqual([await pins.count(), await photos.getAttribute('aria-pressed')], [0, 'false'], 'the way can be seen at first');
  await photos.click();
  assert.ok((await pins.count()) > 1);
  await photos.click();
  assert.equal(await pins.count(), 0);
  await photos.click();
  // a number leads to its day, where only its own photos are left
  await map(page).getByRole('button', { name: 'Day 5' }).click();
  await waitForDay(page, 5);
  assert.equal(await pins.count(), 0, 'day 5 has no photos');
  await page.getByRole('button', { name: 'Whole trip' }).click();
  assert.deepEqual(await read(page), [[], []]);
  assert.equal(await page.getByRole('button', { name: 'Whole trip' }).count(), 0, 'it is shown');
  await pins.first().click();
  await viewer(page).getByText(/^1 of \d+$/).waitFor();
});

test('the map stays where it was moved to while a photo is looked at, and when the window gets another size', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle', viewport: WIDE, hasScrollbars: true });
  await map(page).locator('canvas.maplibregl-canvas').waitFor();
  await page.getByRole('button', { name: 'Photos', exact: true }).click();
  await page.waitForTimeout(500);
  /** How far apart two days start, in pixels: twice as far is one step closer. */
  const apart = async () => {
    const [a, b] = [await map(page).getByRole('button', { name: 'Day 1' }).boundingBox(), await map(page).getByRole('button', { name: 'Day 4' }).boundingBox()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const isStill = (before, after) => assert.ok(Math.abs(after - before) < 6, `${Math.round(before)} pixels apart, then ${Math.round(after)}`);
  const width = () => page.evaluate(() => document.documentElement.clientWidth);
  const whole = await apart();
  for (const where of ['the whole trip', 'a day']) {
    if (where === 'a day') {
      await map(page).getByRole('button', { name: 'Day 2' }).dispatchEvent('click');
      await waitForDay(page, 2);
      await page.waitForTimeout(1500);
    }
    const pin = await map(page).locator('.trip-pin').first().boundingBox();
    await page.mouse.move(pin.x + pin.width / 2, pin.y + pin.height + 12);
    await page.mouse.wheel(0, -300);
    await page.waitForTimeout(900);
    const close = await apart();
    assert.ok(close > whole * 1.3, `${where}: it was moved closer`);
    const before = await width();
    await map(page).locator('.trip-pin').first().dispatchEvent('click');
    await viewer(page).getByText(/^1 of \d+$/).waitFor();
    assert.ok((await width()) > before, 'the scrollbar is gone');
    await page.waitForTimeout(300);
    await viewer(page).getByRole('button', { name: 'Close' }).click();
    await viewer(page).waitFor({ state: 'detached' });
    await page.waitForTimeout(1200);
    isStill(close, await apart());
  }
  const close = await apart();
  await page.setViewportSize({ width: WIDE.width - 60, height: WIDE.height - 40 });
  await page.waitForTimeout(600);
  isStill(close, await apart());
  // the page moves it again, and then it follows the size again
  await page.getByRole('button', { name: 'Whole trip' }).click();
  await page.waitForTimeout(1600);
  const fitted = await apart();
  assert.ok(fitted < close, 'the whole trip is shown');
  await page.setViewportSize({ width: WIDE.width - 260, height: WIDE.height - 200 });
  await page.waitForTimeout(600);
  assert.ok((await apart()) < fitted * 0.95, 'all of it in the smaller window, too');
});

test('the buttons of the map have room at every width, in the page and in full screen', async (t) => {
  for (const viewport of WIDTHS) {
    const page = await openApp(t, { viewport, now: ON_THE_COAST });
    // planned and with photos, so that it has all the buttons
    await ask(page, 'mutation { chooseTripPhotos(input: { tripId: "geese", day: "2027-04-03", photoIds: ["2027-04-03-0", "2027-04-03-8"] }) { userErrors { code } } }');
    await page.goto(`${APP}/trips/geese`);
    await map(page).locator('canvas.maplibregl-canvas').waitFor();
    assert.deepEqual(await mapButtons(page), ['Planned', 'Photos', 'Full screen']);
    await ribbon(page).getByRole('button', { name: /^Day 2/ }).click();
    await waitForDay(page, 2);
    await page.waitForTimeout(1000);
    assert.deepEqual(await mapButtons(page), ['Whole trip', 'Planned', 'Photos', 'Full screen']);
    assert.equal(await mapFills(page), 'place');
    await fullScreen(page).click();
    assert.equal(await mapFills(page), 'window');
    assert.deepEqual(await mapButtons(page), ['Whole trip', 'Planned', 'Photos', 'Leave full screen']);
    const [size, canvas] = [page.viewportSize(), await map(page).locator('canvas.maplibregl-canvas').boundingBox()];
    assert.deepEqual([canvas.width, canvas.height], [size.width, size.height]);
    await leave(page).click();
    await fullScreen(page).waitFor();
    assert.equal(await mapFills(page), 'place');
  }
});

test('the map in full screen: a day on it is the one the page is at, photos come over it, and Back or Escape lead back', async (t) => {
  for (const viewport of [PHONE, WIDE]) {
    const page = await openApp(t, { path: '/trips/kettle', viewport, hasScrollbars: viewport === WIDE });
    await map(page).locator('canvas.maplibregl-canvas').waitFor();
    await map(page).evaluate((box) => box.setAttribute('data-first', ''));
    const steps = await page.evaluate(() => history.length);
    const hasFocus = (button) => button.evaluate((one) => one === document.activeElement);
    /** How far day 4 is from where a way to it ends. */
    const fromDay = () => day(page, 4).evaluate((one) => Math.round(one.getBoundingClientRect().top - parseFloat(getComputedStyle(one).scrollMarginTop)));
    const isAtDay = async (when) => assert.ok(Math.abs(await fromDay()) < 60, `${when}: ${await fromDay()} pixels from day 4`);

    await fullScreen(page).focus();
    await page.keyboard.press('Enter');
    await leave(page).waitFor();
    assert.ok(await hasFocus(leave(page)));
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press('Tab');
      assert.ok(await page.evaluate(() => document.activeElement === document.body || document.activeElement.closest('.map-frame') !== null), 'the focus stays in it');
    }
    await page.mouse.move(viewport.width / 2, viewport.height / 2);
    await map(page).getByRole('button', { name: 'Day 4' }).click();
    await waitForDay(page, 4);
    await page.waitForTimeout(1300);
    assert.equal(await mapFills(page), 'window');
    await isAtDay('behind the map');
    const scrolled = await page.evaluate(() => scrollY);
    await page.evaluate(() => document.querySelector('.map-frame').dispatchEvent(new WheelEvent('wheel', { deltaY: 300, bubbles: true })));
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY), 'hidden', 'the page does not scroll');

    await page.getByRole('button', { name: 'Photos', exact: true }).click();
    for (const close of [() => page.goBack(), () => page.keyboard.press('Escape'), () => viewer(page).getByRole('button', { name: 'Close' }).click()]) {
      await map(page).locator('.trip-pin').first().click();
      await viewer(page).getByText(/^1 of \d+$/).waitFor();
      await close();
      await viewer(page).waitFor({ state: 'detached' });
      await page.waitForTimeout(200);
      assert.equal(await mapFills(page), 'window', 'closing the photos leads back to it');
    }
    await page.keyboard.press('Escape');
    await fullScreen(page).waitFor();
    await page.waitForTimeout(300);
    assert.equal(await mapFills(page), 'place');
    assert.ok(await hasFocus(fullScreen(page)), 'the focus is back');
    assert.ok(Math.abs((await page.evaluate(() => scrollY)) - scrolled) < 30);
    await isAtDay('back in the page');
    assert.deepEqual(await read(page), [['4'], ['4']]);

    await fullScreen(page).click();
    await page.getByRole('button', { name: 'Whole trip' }).click();
    await page.waitForFunction(() => scrollY === 0);
    await page.goBack();
    await fullScreen(page).waitFor();
    assert.deepEqual(await read(page), [[], []]);
    assert.equal(await page.evaluate(() => scrollY), 0);
    assert.equal(await map(page).getAttribute('data-first'), '', 'it is the same map all along');
    await page.waitForFunction(() => history.scrollRestoration === 'auto'); // a step back to the page scrolls as ever
    assert.deepEqual(await page.evaluate(() => [location.pathname, history.length]), ['/trips/kettle', steps + 1]);
  }
});

test('the map in full screen is fitted to it, and one that was moved stays, also when the phone is turned', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle', viewport: { width: 430, height: 932 } });
  await map(page).locator('canvas.maplibregl-canvas').waitFor();
  await page.waitForTimeout(500);
  const apart = async () => {
    const [a, b] = [await map(page).getByRole('button', { name: 'Day 1' }).boundingBox(), await map(page).getByRole('button', { name: 'Day 4' }).boundingBox()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  /** How far down the window the days are. */
  const middle = () => map(page).locator('.trip-number').evaluateAll((all) => all.reduce((sum, one) => sum + one.getBoundingClientRect().top, 0) / all.length);
  const small = await apart();
  assert.ok((await middle()) < 300);
  await fullScreen(page).click();
  await page.waitForTimeout(600);
  const fitted = await apart();
  assert.ok(Math.abs((await middle()) - 466) < 130, `in the middle of the window: ${await middle()}`);
  await leave(page).click();
  await page.waitForTimeout(600);
  assert.ok(Math.abs((await apart()) - small) < 6);

  await fullScreen(page).click();
  await page.getByRole('button', { name: 'Photos', exact: true }).click();
  await page.mouse.move(215, 200);
  await page.mouse.wheel(0, -300);
  await page.waitForTimeout(900);
  const close = await apart();
  assert.ok(close > fitted * 1.2, 'it was moved closer');
  await map(page).evaluate((box) => box.setAttribute('data-first', ''));
  // so wide that the page has its other layout
  await page.setViewportSize({ width: 932, height: 430 });
  await page.waitForTimeout(600);
  assert.deepEqual([await mapFills(page), await map(page).getAttribute('data-first')], ['window', '']);
  assert.deepEqual(await mapButtons(page), ['Whole trip', 'Photos', 'Leave full screen']);
  assert.equal(await page.getByRole('button', { name: 'Photos', exact: true }).getAttribute('aria-pressed'), 'true');
  await page.setViewportSize({ width: 430, height: 932 });
  await leave(page).click();
  await fullScreen(page).waitFor();
  await page.waitForTimeout(600);
  assert.ok(Math.abs((await apart()) - close) < 6, 'back in the page, too');
  // no day is read, but the map was moved
  await page.getByRole('button', { name: 'Whole trip' }).click();
  await page.waitForTimeout(1300);
  assert.ok(Math.abs((await apart()) - small) < 6, 'the whole trip is shown again');
  assert.deepEqual(await mapButtons(page), ['Photos', 'Full screen']);
});

test('the page loaded again while the map is in full screen: Back still leads to where a list was', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle' });
  const restores = () => page.evaluate(() => history.scrollRestoration);
  await map(page).locator('canvas.maplibregl-canvas').waitFor();
  await page.waitForTimeout(400);
  await fullScreen(page).click();
  await leave(page).waitFor();
  await page.reload();
  await fullScreen(page).waitFor();
  assert.equal(await restores(), 'auto');
  await page.goBack();
  await page.waitForTimeout(500);
  assert.equal(await restores(), 'auto', 'the step of the page, too');
  await page.getByRole('link', { name: 'Adventures' }).first().click();
  const trip = page.getByRole('link', { name: /^The Copper Kettle Way/ });
  await trip.waitFor();
  await page.evaluate(() => scrollTo(0, 300));
  await page.waitForFunction(() => scrollY === 300);
  await page.waitForTimeout(300);
  await trip.dispatchEvent('click');
  await map(page).waitFor();
  await page.goBack();
  await trip.waitFor();
  await page.waitForFunction(() => scrollY === 300);
});

test('the routes on the map: a color for each day, one stands out under the mouse, and a click beside them shows the whole trip', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle', viewport: WIDE });
  await map(page).locator('canvas.maplibregl-canvas').waitFor();
  const colors = await ribbon(page).getByRole('button').evaluateAll((all) => all.map((b) => b.style.getPropertyValue('--day')));
  assert.equal(new Set(colors).size, 5);
  const pointed = async () => [await map(page).locator('.trip-number.pointed').allTextContents(), await ribbon(page).locator('.pointed').allTextContents()];
  await ribbon(page).getByRole('button', { name: 'Day 2, Up Kettle Hill' }).hover();
  assert.deepEqual(await pointed(), [['2'], ['2']], 'from the heights');

  // the route of day 5 leaves its number somewhere
  const number = await map(page).getByRole('button', { name: 'Day 5' }).boundingBox();
  const around = Array.from({ length: 48 }, (_, i) => [number.x + 11 + 24 * Math.cos((i * Math.PI) / 24), number.y + 11 + 24 * Math.sin((i * Math.PI) / 24)]);
  let onRoute = null;
  for (const place of around) {
    await page.mouse.move(...place);
    if ((await pointed())[0][0] !== '5') continue;
    onRoute = place;
    break;
  }
  assert.ok(onRoute, 'the route stands out under the mouse');
  assert.deepEqual(await pointed(), [['5'], ['5']]);
  assert.deepEqual(await read(page), [[], []], 'only a click leads there');
  await page.mouse.click(...onRoute);
  await waitForDay(page, 5);
  const box = await map(page).boundingBox();
  await page.waitForTimeout(1200);
  assert.ok(await page.evaluate(() => scrollY > 0));
  await page.mouse.click(box.x + 12, box.y + box.height / 2);
  assert.deepEqual(await read(page), [[], []]);
  await page.waitForFunction(() => scrollY === 0);
  assert.deepEqual(await read(page), [[], []], 'the days passed on the way back are not read');
  assert.deepEqual(await pointed(), [[], []]);
});

test('a trip on a wide screen: the days beside a map that stays, the cover, and a photo that stands for the rest', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle', viewport: WIDE });
  await page.waitForFunction(() => document.querySelector('.trip-cover img')?.naturalWidth === 1600);
  assert.equal(await day(page, 1).locator('.trip-shot').count(), 5);
  await day(page, 1).locator('.trip-shot').last().getByText('+2').waitFor();
  await day(page, 1).getByRole('button', { name: 'The kettle at the crossroads' }).waitFor();
  const [left, right] = [await day(page, 1).boundingBox(), await map(page).boundingBox()];
  assert.ok(left.x + left.width <= right.x && right.height === WIDE.height);
  await page.evaluate(() => scrollTo(0, 1500));
  assert.equal((await map(page).boundingBox()).y, 0);
  await noScreenError(page, 'a trip');
});

test('the photos of a day: one after the other, a caption and the cover, and Back closes them', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle' });
  const sent = recordMutations(page);
  await day(page, 1).getByRole('button', { name: 'The kettle at the crossroads' }).click();
  await viewer(page).getByText('2 of 6').waitFor();
  await viewer(page).getByText('Day 1, Fri 1 May at 09:12').waitFor();
  await page.waitForFunction(() => document.querySelectorAll('.trip-slide img')[1].naturalWidth === 1600);
  await page.keyboard.press('ArrowRight');
  await viewer(page).getByText('3 of 6').waitFor();
  await viewer(page).getByRole('button', { name: 'Write a caption' }).click();
  await viewer(page).getByLabel('Caption').fill('The heron again');
  await viewer(page).getByRole('button', { name: 'Save' }).click();
  await viewer(page).getByText('The heron again').waitFor();
  await viewer(page).getByRole('button', { name: 'Make it the cover' }).click();
  await viewer(page).getByText('The cover of the trip').waitFor();
  assert.deepEqual(sent, [
    { name: 'CaptionTripPhoto', variables: { input: { tripId: 'kettle', photoId: '2026-05-01-31', caption: 'The heron again' } } },
    { name: 'ChangeTrip', variables: { input: { id: 'kettle', coverPhotoId: '2026-05-01-31' } } },
  ]);
  await page.goBack();
  assert.equal(await viewer(page).count(), 0);
  assert.match(page.url(), /\/trips\/kettle$/);
  await day(page, 1).getByRole('button', { name: 'The heron again' }).click();
  await page.keyboard.press('Escape');
  await viewer(page).waitFor({ state: 'detached' });
  await page.reload();
  await day(page, 1).getByRole('button', { name: 'The heron again' }).waitFor();
});

/** The photos of a day as they stand on the page: on a wide screen the large one first. */
const shots = (page, number) => day(page, number).locator('.trip-shot').evaluateAll((all) => all.map((b) => b.getAttribute('aria-label')));

test('a day has a main photo of its own: the cover changes no day, one photo can be both, and the choice is taken back', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle', viewport: WIDE });
  const sent = recordMutations(page);
  const before = await shots(page, 2);
  assert.equal(before[0], 'Video', 'the first wide one, though the cover is of this day');
  await day(page, 2).getByRole('button', { name: 'Fog below, sun above' }).click();
  await viewer(page).getByText('The cover of the trip').waitFor();
  await viewer(page).getByRole('button', { name: 'Main photo of day 2' }).click();
  await viewer(page).getByText('The main photo of day 2').waitFor();
  await viewer(page).getByText('The cover of the trip').waitFor();
  await page.keyboard.press('Escape');
  assert.equal((await shots(page, 2))[0], 'Fog below, sun above');
  await day(page, 1).getByRole('button', { name: 'The kettle at the crossroads' }).click();
  const first = (await shots(page, 1))[0];
  await viewer(page).getByRole('button', { name: 'Make it the cover' }).click();
  await viewer(page).getByText('The cover of the trip').waitFor();
  await viewer(page).getByRole('button', { name: 'Main photo of day 1' }).waitFor();
  await page.keyboard.press('Escape');
  assert.deepEqual([(await shots(page, 1))[0], (await shots(page, 2))[0]], [first, 'Fog below, sun above'], 'another cover changes no day');
  await page.reload();
  await day(page, 2).getByRole('button', { name: 'Fog below, sun above' }).click();
  await viewer(page).getByRole('button', { name: 'Undo' }).click();
  await viewer(page).getByRole('button', { name: 'Main photo of day 2' }).waitFor();
  await page.keyboard.press('Escape');
  assert.deepEqual(await shots(page, 2), before);
  const main = (photoId) => ({ name: 'ChooseMainPhoto', variables: { input: { tripId: 'kettle', day: '2026-05-02', photoId } } });
  assert.deepEqual(sent, [main('2026-05-02-40'), { name: 'ChangeTrip', variables: { input: { id: 'kettle', coverPhotoId: '2026-05-01-12' } } }, main(null)]);
});

test('on a phone the main photo comes first in its day, and a guest sees it so', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle' });
  assert.equal((await shots(page, 2)).indexOf('Fog below, sun above'), 1);
  await day(page, 2).locator('.trip-strip').evaluate((row) => row.scrollTo(200, 0));
  await day(page, 2).getByRole('button', { name: 'Fog below, sun above' }).click();
  await viewer(page).getByText('2 of 4').waitFor();
  await viewer(page).getByRole('button', { name: 'Main photo of day 2' }).click();
  await viewer(page).getByText('The main photo of day 2').waitFor();
  await viewer(page).getByText('2 of 4').waitFor(); // looked at one after the other they stay in the order of time
  await page.goBack();
  await viewer(page).waitFor({ state: 'detached' });
  assert.equal((await shots(page, 2))[0], 'Fog below, sun above');
  assert.equal(await day(page, 2).locator('.trip-strip').evaluate((row) => row.scrollLeft), 0, 'it is in sight');
  const url = await shareIt(page);
  for (const viewport of [PHONE, WIDE]) {
    const { page: guest } = await openGuest(t, url, { viewport });
    await day(guest, 2).locator('.trip-shot').first().waitFor();
    assert.equal((await shots(guest, 2))[0], 'Fog below, sun above');
    await day(guest, 2).locator('.trip-shot').first().click();
    await viewer(guest).getByText('2 of 4').waitFor();
    assert.equal(await viewer(guest).locator('.trip-tools').count(), 0);
  }
});

test('a main photo taken off the page waits until it is back, and suggested photos stay suggestions', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle' });
  const choose = async (photoId) => (await ask(page, `mutation { chooseMainPhoto(input: { tripId: "kettle", day: "2026-05-02", photoId: "${photoId}" }) { userErrors { path code } } }`)).chooseMainPhoto.userErrors;
  const show = (...ids) => ask(page, `mutation { chooseTripPhotos(input: { tripId: "kettle", day: "2026-05-02", photoIds: ${JSON.stringify(ids)} }) { userErrors { code } } }`);
  const now = async () => { const [, { mainPhotoId, arePhotosChosen }] = (await ask(page, 'query { trip(id: "kettle") { days { mainPhotoId arePhotosChosen } } }')).trip.days; return [mainPhotoId, arePhotosChosen]; };
  assert.deepEqual(await choose('2026-05-01-12'), [{ path: ['photoId'], code: 'NOT_OF_DAY' }]);
  assert.deepEqual(await choose('2026-05-02-66'), []);
  assert.deepEqual(await now(), ['2026-05-02-66', false]);
  await show('2026-05-02-8');
  assert.deepEqual(await now(), [null, true]);
  await show('2026-05-02-8', '2026-05-02-66');
  assert.deepEqual(await now(), ['2026-05-02-66', true]);
});

test('a main photo that is not among those shown by now: the page says so and shows those of now', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle' });
  const show = (...ids) => `mutation { chooseTripPhotos(input: { tripId: "kettle", day: "2026-05-02", photoIds: ${JSON.stringify(ids)} }) { userErrors { code } } }`;
  const said = 'That photo is not among those shown of this day any more. To make it the main one, choose it for the page first.';
  // the hub suggests others while it answers
  await showOthersMeanwhile(page, 'ChooseMainPhoto', show('2026-05-02-0', '2026-05-02-8'));
  await day(page, 2).getByRole('button', { name: 'Fog below, sun above' }).click();
  await viewer(page).getByRole('button', { name: 'Main photo of day 2' }).click();
  await viewer(page).getByText(said).waitFor();
  await viewer(page).getByText('1 of 1').waitFor();
  await page.goBack();
  await viewer(page).waitFor({ state: 'detached' });
  await day(page, 2).getByRole('button', { name: '2 of 120 photos shown' }).waitFor();
  assert.equal(await day(page, 2).getByRole('button', { name: 'Fog below, sun above' }).count(), 0);
  // others were chosen on another device: none of those looked at is left
  await page.unrouteAll();
  await ask(page, show('2026-05-02-90'));
  await day(page, 2).locator('.trip-shot').first().click();
  await viewer(page).getByRole('button', { name: 'Main photo of day 2' }).click();
  await viewer(page).waitFor({ state: 'detached' });
  await page.getByText(said).waitFor();
  await day(page, 2).getByRole('button', { name: '1 of 120 photos shown' }).waitFor();
});

test('what is chosen and written for a day stays with its date when the trip got other dates on another device', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle' });
  await ask(page, 'mutation { changeTrip(input: { id: "kettle", from: "2026-05-02" }) { userErrors { code } } }');
  await day(page, 2).getByRole('button', { name: 'Fog below, sun above' }).click();
  await viewer(page).getByRole('button', { name: 'Main photo of day 2' }).click();
  await viewer(page).getByText('The main photo of day 2').waitFor();
  await page.goBack();
  await viewer(page).waitFor({ state: 'detached' });
  await day(page, 2).getByRole('button', { name: 'Edit the day' }).click();
  const form = page.getByRole('dialog', { name: 'Day 2' });
  await form.getByLabel('Title').fill('Above the fog');
  await form.getByRole('button', { name: 'Save' }).click();
  await form.waitFor({ state: 'detached' });
  await day(page, 2).getByRole('heading', { name: 'Above the fog' }).waitFor();
  await day(page, 1).getByRole('heading', { name: 'Along the canal' }).waitFor();
});

test('choosing the photos of a day, and trying again when it could not be saved', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle' });
  const sent = recordMutations(page);
  await day(page, 2).getByRole('button', { name: '4 of 120 photos shown' }).click();
  const picker = page.getByRole('dialog', { name: 'Photos of day 2' });
  const all = picker.locator('.trip-picks button');
  await all.nth(119).waitFor();
  assert.equal(await all.count(), 120);
  assert.equal(await picker.locator('.trip-picks [aria-pressed="true"]').count(), 4);
  await picker.getByRole('button', { name: 'Photo at 08:00' }).click();
  await all.nth(40).click();
  await picker.getByText('4 of 120 shown.').waitFor();
  await page.goBack(); // the phone's Back saves the choice as Done does
  await day(page, 2).locator('.trip-shot').nth(3).waitFor();
  await page.waitForFunction(() => document.querySelector('[data-day="2"] .trip-tools button').textContent === '4 of 120 photos shown');
  assert.deepEqual(sent.map((s) => s.variables.input.photoIds.toSorted()), [['2026-05-02-0', '2026-05-02-66', '2026-05-02-8', '2026-05-02-90']]);

  // closed without a change nothing is sent
  await day(page, 2).getByRole('button', { name: '4 of 120 photos shown' }).click();
  await page.goBack();
  await picker.waitFor({ state: 'detached' });
  assert.equal(sent.length, 1);

  await page.context().addCookies([{ name: 'mock-fail', value: 'ChooseTripPhotos', url: APP }]);
  await day(page, 3).getByRole('button', { name: '1 of 120 photos shown' }).click();
  await page.locator('.trip-picks button').nth(2).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await page.getByText('The photos of day 3 are not saved').waitFor();
  await page.context().addCookies([{ name: 'mock-fail', value: '', url: APP }]);
  await page.getByRole('button', { name: 'Retry' }).click();
  await day(page, 3).getByRole('button', { name: '2 of 120 photos shown' }).waitFor();
  assert.equal(await page.getByText('are not saved').count(), 0);
});

test('a day gets a title and a note, and an activity is taken out or put back', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle' });
  const sent = recordMutations(page);
  const form = page.getByRole('dialog', { name: 'Day 4' });
  await day(page, 4).getByRole('button', { name: 'Write something about this day' }).click();
  await form.getByLabel('How was it?').fill('Wind from behind.\nAll day.');
  // closed by accident, what was written is still there
  await page.goBack();
  await form.waitFor({ state: 'detached' });
  await day(page, 4).getByRole('button', { name: 'Edit the day' }).click();
  assert.equal(await form.getByLabel('How was it?').inputValue(), 'Wind from behind.\nAll day.');
  await form.getByLabel('Title').fill('To the lanterns');
  await form.getByLabel('Evening walk').uncheck();
  await form.getByLabel('A swim before dinner').check();
  await form.getByRole('button', { name: 'Save' }).click();
  await form.waitFor({ state: 'detached' });
  await day(page, 4).getByRole('heading', { name: 'To the lanterns' }).waitFor();
  await day(page, 4).getByText('Wind from behind.').waitFor();
  assert.deepEqual(await page.getByRole('list', { name: 'Activities of day 4' }).getByRole('link').allTextContents(), ['Down to the harbor', 'A swim before dinner']);
  assert.deepEqual(sent.map((s) => s.variables.input), [
    { tripId: 'kettle', day: '2026-05-04', title: 'To the lanterns', note: 'Wind from behind.\nAll day.' },
    { tripId: 'kettle', activityId: 'k4c', leftOut: true },
    { tripId: 'kettle', activityId: 'k4b', leftOut: false },
  ]);
  // one alone has its link at the same place
  await page.getByRole('list', { name: 'Activities of day 5' }).getByRole('link', { name: 'The last one' }).click();
  await page.waitForURL(/\/activities\?activity=k5$/);
  await page.goBack();
  await page.waitForURL(/\/trips\/kettle$/);
});

test('a trip gets another name, text and dates, and is removed', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle' });
  const form = page.getByRole('dialog', { name: 'Edit the trip' });
  const edit = () => page.getByRole('button', { name: 'Edit', exact: true }).click();
  await edit();
  await form.getByRole('textbox', { name: 'Name' }).fill('The Kettle Way');
  await form.getByLabel('About the trip').fill('');
  await form.getByRole('button', { name: 'Save' }).click();
  await form.waitFor({ state: 'detached' });
  await page.getByRole('heading', { name: 'The Kettle Way' }).waitFor();
  assert.equal(await page.getByText('From the old mill').count(), 0);
  await edit();
  await form.getByLabel('Last day').fill('2026-05-02');
  await form.getByRole('button', { name: 'Save' }).click();
  await form.waitFor({ state: 'detached' });
  assert.equal(await page.locator('.trip-day').count(), 2);
  await edit();
  await form.getByRole('button', { name: 'Remove…' }).click();
  await form.getByRole('button', { name: 'Remove', exact: true }).click();
  await page.waitForURL(/\/adventures$/);
  await page.getByRole('link', { name: /^The Lantern Coast/ }).last().waitFor();
  await page.waitForFunction(() => !document.body.textContent.includes('Kettle Way'));
});

const shareForm = (page) => page.getByRole('dialog', { name: 'Share the trip' });
/** Shares the trip that is open; its address. */
async function shareIt(page) {
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  await shareForm(page).getByRole('button', { name: 'Make the link' }).click();
  return shareForm(page).getByRole('textbox', { name: 'The link' }).inputValue();
}

test('a trip is shared, what guests see is changed, and sharing ends', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle' });
  const sent = recordMutations(page);
  const url = await shareIt(page);
  assert.match(url, /\/trip\/[\w-]{22}$/);
  await shareForm(page).getByRole('checkbox', { name: /^The photos/ }).uncheck();
  await page.waitForFunction(() => !document.querySelector('.trip-parts').disabled);
  assert.equal(await shareForm(page).getByRole('textbox', { name: 'The link' }).inputValue(), url, 'the link stays');
  await page.goBack();
  await shareForm(page).waitFor({ state: 'detached' });
  await page.getByRole('link', { name: 'Adventures' }).click();
  await page.getByText('5 days · shared').waitFor();
  await page.getByRole('link', { name: /^The Copper Kettle Way/ }).click();
  await page.getByRole('button', { name: 'Shared', exact: true }).click();
  assert.equal(await shareForm(page).getByRole('checkbox', { name: /^The photos/ }).isChecked(), false);
  await shareForm(page).getByRole('button', { name: 'Stop sharing…' }).click();
  await shareForm(page).getByRole('button', { name: 'Stop sharing', exact: true }).click();
  await shareForm(page).waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Share', exact: true }).waitFor();
  assert.deepEqual(sent, [
    { name: 'ShareTrip', variables: { input: { tripId: 'kettle', withPhotos: true, withNotes: true } } },
    { name: 'ShareTrip', variables: { input: { tripId: 'kettle', withPhotos: false, withNotes: true } } },
    { name: 'StopSharingTrip', variables: { tripId: 'kettle' } },
  ]);
});

for (const [name, viewport] of [['a phone', PHONE], ['a wide screen', WIDE]]) {
  test(`a guest on ${name} sees the shared trip without a login, and nothing to change`, async (t) => {
    const owner = await openApp(t, { path: '/trips/kettle' });
    const url = await shareIt(owner);
    const { page, asked } = await openGuest(t, url, { viewport });
    await page.getByRole('heading', { name: 'The Copper Kettle Way' }).waitFor();
    assert.equal(await page.title(), 'The Copper Kettle Way');
    await map(page).locator('canvas.maplibregl-canvas').waitFor();
    await day(page, 1).getByText('Flat all morning.').waitFor();
    assert.equal(await page.getByRole('button', { name: /^(Edit|Share|Write|\d+ of)/ }).count(), 0);
    assert.equal(await page.getByRole('link', { name: /^(Adventures|The last one|Down to the harbor)/ }).count(), 0);
    assert.equal(await page.getByRole('list', { name: 'Activities of day 5' }).count(), 0, 'one alone is the day itself');
    await day(page, 1).getByRole('button', { name: 'The kettle at the crossroads' }).click();
    await page.waitForFunction(() => [...document.querySelectorAll('.trip-slide img')].some((i) => i.naturalWidth === 1600));
    assert.equal(await viewer(page).getByRole('button', { name: /caption|cover|main photo|undo/i }).count(), 0);
    await page.goBack();
    await viewer(page).waitFor({ state: 'detached' });
    await ribbon(page).getByRole('button', { name: 'Day 4, Down to the harbor' }).click();
    await waitForDay(page, 4);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), viewport.width);
    const own = new URL(url).pathname;
    assert.deepEqual(asked.filter((path) => !path.startsWith(own) && !/^\/(src|packages|node_modules|@)/.test(path)), [], 'only what belongs to the address is asked for');
  });
}

test('a guest gets no photos or texts that are not shared, and nothing once sharing ended', async (t) => {
  const owner = await openApp(t, { path: '/trips/kettle' });
  const url = await shareIt(owner);
  await shareForm(owner).getByRole('checkbox', { name: /^The photos/ }).uncheck();
  await owner.waitForFunction(() => !document.querySelector('.trip-parts').disabled);
  await shareForm(owner).getByRole('checkbox', { name: /^The text/ }).uncheck();
  await owner.waitForFunction(() => !document.querySelector('.trip-parts').disabled);
  const { page } = await openGuest(t, url);
  await page.getByRole('heading', { name: 'The Copper Kettle Way' }).waitFor();
  await day(page, 1).getByRole('heading', { name: 'Along the canal' }).waitFor();
  assert.equal(await page.locator('.trip-shot, .trip-pin, .trip-note, .trip-text').count(), 0);
  await shareForm(owner).getByRole('button', { name: 'Stop sharing…' }).click();
  await shareForm(owner).getByRole('button', { name: 'Stop sharing', exact: true }).click();
  await shareForm(owner).waitFor({ state: 'detached' });
  await page.reload();
  await page.getByRole('heading', { name: 'There is no trip here' }).waitFor();
});

test('a guest can try again when the trip could not be loaded', async (t) => {
  const owner = await openApp(t, { path: '/trips/kettle' });
  const { page } = await openGuest(t, await shareIt(owner), { fail: ['guest'] });
  await page.getByText('The trip could not be loaded.').waitFor();
  await page.context().clearCookies();
  await page.getByRole('button', { name: 'Try again' }).click();
  await page.getByRole('heading', { name: 'The Copper Kettle Way' }).waitFor();
});

test('a trip that can not be loaded offers to try again', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle', fail: ['Trip'] });
  await page.getByText(/made-up failure/).waitFor();
  await page.context().addCookies([{ name: 'mock-fail', value: '', url: APP }]);
  await page.getByRole('button', { name: 'Retry' }).click();
  await page.getByRole('heading', { name: 'The Copper Kettle Way' }).waitFor();
});

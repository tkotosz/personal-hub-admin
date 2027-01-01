// A day's photos as a deck: gone through one by one on a phone, what was said of them remembered, and the photos themselves loaded.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openApp, recordMutations, WIDE } from './app.mjs';

const day = (page, number) => page.getByRole('region', { name: `Day ${number}`, exact: true });
const picker = (page, number) => page.getByRole('dialog', { name: `Photos of day ${number}` });
const deck = (page) => page.locator('.photo-deck');
const top = (page) => deck(page).locator('.swipe-card img');
const says = (page, text) => deck(page).getByRole('status').filter({ hasText: text }).first().waitFor();
const press = (page, name) => deck(page).getByRole('button', { name, exact: true }).click();
const openPicker = async (page, number, text) => {
  await day(page, number).getByRole('button', { name: text }).click();
  await picker(page, number).waitFor();
};
/** With a finger, as far as it takes. */
async function swipe(page, [across, down]) {
  const box = await deck(page).locator('.swipe-card').boundingBox();
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + across / 2, y + down / 2, { steps: 4 });
  await page.mouse.move(x + across, y + down, { steps: 4 });
  await page.mouse.up();
}
const chosen = (sent) => sent.filter((s) => s.name === 'ChooseTripPhotos').map((s) => [s.variables.input.day, s.variables.input.photoIds.toSorted()]);
const isLoaded = (page) => page.waitForFunction(() => document.querySelector('.photo-deck .swipe-card img')?.src.startsWith('blob:'));

test('sorting the photos of a day: swiped and with the keys, taken back, and remembered', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle' });
  const sent = recordMutations(page);
  await openPicker(page, 3, '1 of 120 photos shown');
  // 120 without the 13 videos and the chosen one
  await picker(page, 3).getByRole('button', { name: 'Sort the rest (106)' }).click();
  await says(page, '1 of 106 · 1 chosen');
  assert.equal(await top(page).getAttribute('alt'), 'Photo at 08:00');
  await isLoaded(page);
  await swipe(page, [160, 10]);
  await says(page, '2 of 106 · 2 chosen');
  await swipe(page, [-160, 0]);
  await says(page, '3 of 106 · 2 chosen');
  await swipe(page, [5, -160]); // maybe
  await says(page, '4 of 106 · 2 chosen');
  await page.keyboard.press('ArrowLeft');
  await says(page, '5 of 106 · 2 chosen');
  await swipe(page, [0, 160]); // the last one again
  await says(page, '4 of 106 · 2 chosen');
  await swipe(page, [20, 0]); // not far enough
  await says(page, '4 of 106 · 2 chosen');
  await press(page, 'Add');
  await says(page, '5 of 106 · 3 chosen');

  await page.goBack(); // the phone's Back leads to the grid, and then to the page
  await deck(page).waitFor({ state: 'detached' });
  await picker(page, 3).getByText('3 of 120 shown.').waitFor();
  await picker(page, 3).getByText('1 passed over.').waitFor();
  await picker(page, 3).getByRole('button', { name: 'Sort the rest (103)' }).waitFor();
  assert.deepEqual(chosen(sent), []);
  await page.goBack();
  await day(page, 3).getByRole('button', { name: '3 of 120 photos shown' }).waitFor();
  assert.deepEqual(chosen(sent), [['2026-05-03', ['2026-05-03-0', '2026-05-03-3', '2026-05-03-30']]]);

  await page.reload();
  await openPicker(page, 3, '3 of 120 photos shown');
  await picker(page, 3).getByRole('button', { name: 'Sort the rest (103)' }).waitFor();
  await picker(page, 3).getByRole('button', { name: 'Start over' }).click();
  await picker(page, 3).getByRole('button', { name: 'Sort the rest (104)' }).click();
  await page.keyboard.press('Escape');
  await deck(page).waitFor({ state: 'detached' });
  await picker(page, 3).waitFor();
});

test('reviewing what is chosen, the maybes at the end, and on to the next day', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle', viewport: WIDE });
  const sent = recordMutations(page);
  await openPicker(page, 2, '4 of 120 photos shown');
  // one of the four is a video
  await picker(page, 2).getByRole('button', { name: 'Review the chosen (3)' }).click();
  await says(page, '1 of 3 · 4 chosen');
  await press(page, 'Maybe');
  await says(page, '2 of 3 · 4 chosen');
  await press(page, 'Keep');
  await says(page, '3 of 3 · 4 chosen');
  await press(page, 'Keep');
  await says(page, 'Maybes: 1 of 1 · 4 chosen');
  await press(page, 'Take out');
  await deck(page).getByRole('heading', { name: 'That was day 2.' }).waitFor();
  await press(page, 'Undo the last swipe');
  await says(page, 'Maybes: 1 of 1 · 4 chosen');
  await page.keyboard.press('ArrowLeft');
  await press(page, 'Sort day 3 ›');
  await says(page, '1 of 106 · 1 chosen');
  await page.waitForFunction(() => document.querySelector('[data-day="2"] .trip-tools button').textContent === '3 of 120 photos shown');
  assert.deepEqual(chosen(sent), [['2026-05-02', ['2026-05-02-66', '2026-05-02-8', '2026-05-02-90']]]);
  await page.goBack();
  await picker(page, 3).waitFor();
  await page.goBack();
  await picker(page, 3).waitFor({ state: 'detached' });
  assert.match(page.url(), /\/trips\/kettle$/);
  assert.equal(chosen(sent).length, 1, 'nothing was chosen on the third day');
});

test('what is chosen is saved when the phone turns to something else', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle' });
  const sent = recordMutations(page);
  await openPicker(page, 3, '1 of 120 photos shown');
  await picker(page, 3).getByRole('button', { name: 'Sort the rest (106)' }).click();
  await press(page, 'Add');
  await says(page, '2 of 106 · 2 chosen');
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForFunction(() => document.querySelector('[data-day="3"] .trip-tools button').textContent === '2 of 120 photos shown');
  await press(page, 'Undo');
  await says(page, '1 of 106 · 1 chosen');
  await page.goBack();
  await page.goBack();
  await day(page, 3).getByRole('button', { name: '1 of 120 photos shown' }).waitFor();
  assert.deepEqual(chosen(sent).map(([, ids]) => ids), [['2026-05-03-0', '2026-05-03-30'], ['2026-05-03-30']]);
});

test('the photos themselves: in the deck and the viewer, a large picture of one browsers can not draw, and the small one else', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle' });
  const sent = recordMutations(page);
  await openPicker(page, 3, '1 of 120 photos shown');
  await picker(page, 3).getByRole('button', { name: 'Sort the rest (106)' }).click();
  await says(page, '1 of 106');
  // the eighth of the day has no thumbnail, the ninth is a video, the eleventh a HEIC file, and the twelfth's is damaged
  for (let i = 2; i <= 10; i++) {
    await page.keyboard.press('ArrowLeft');
    await says(page, `${i} of 106`);
  }
  assert.equal(await top(page).getAttribute('alt'), 'Photo at 09:00');
  await isLoaded(page);
  // asked for before its turn, and the next ones did not wait for it
  assert.deepEqual(sent.filter((s) => s.name === 'MakeLargePicture').map((s) => s.variables.id), ['2026-05-03-10']);
  await page.keyboard.press('ArrowLeft');
  await says(page, '11 of 106');
  await deck(page).locator('.swipe-card').getByText('only the small picture could be loaded').waitFor();
  assert.match(await top(page).getAttribute('src'), /^data:image\/webp/);
  await page.goBack();
  await page.goBack();

  const asked = page.waitForRequest((request) => request.postData()?.includes('PhotoFiles') === true && request.postData().includes('2026-05-01-12'));
  await day(page, 1).getByRole('button', { name: 'The kettle at the crossroads' }).click();
  await asked;
  await page.waitForFunction(() => document.querySelector('.trip-slide[aria-hidden="false"] img').src.startsWith('blob:'));
});

test('a deck whose photos or memory can not be loaded says so and tries again', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle', fail: ['SavePassedPhotos'] });
  await openPicker(page, 3, '1 of 120 photos shown');
  await picker(page, 3).getByRole('button', { name: 'Sort the rest (106)' }).click();
  await press(page, 'Nope');
  await page.getByText('What you passed over is not saved').waitFor();
  await page.context().clearCookies({ name: 'mock-fail' });
  await page.getByRole('button', { name: 'Retry' }).click();
  await page.getByText('What you passed over is not saved').waitFor({ state: 'detached' });
});

test('a fast finger: a card touched on its way out still counts, and two fingers decide nothing', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle' });
  await openPicker(page, 3, '1 of 120 photos shown');
  await picker(page, 3).getByRole('button', { name: 'Sort the rest (106)' }).click();
  await says(page, '1 of 106 · 1 chosen');
  const box = await deck(page).locator('.swipe-card').boundingBox();
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await press(page, 'Add');
  await page.mouse.move(x, y);
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.photo-deck .swipe-card')).opacity < 1);
  await page.mouse.down();
  await page.mouse.up();
  await says(page, '2 of 106 · 2 chosen');
  await press(page, 'Nope');
  await says(page, '3 of 106 · 2 chosen');

  const finger = (type, pointerId, isPrimary, [across, down]) =>
    deck(page).locator('.swipe-card').evaluate((card, e) => card.dispatchEvent(new PointerEvent(e.type, { bubbles: true, cancelable: true, pointerType: 'touch', ...e })), { type, pointerId, isPrimary, clientX: x + across, clientY: y + down, button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1 });
  const spread = async (withSecond) => {
    await finger('pointerdown', 21, true, [0, 0]);
    if (withSecond) await finger('pointerdown', 22, false, [-40, 0]);
    for (const across of [40, 90, 150]) {
      await finger('pointermove', 21, true, [across, 0]);
      await page.waitForTimeout(40);
    }
    if (withSecond) await finger('pointerup', 22, false, [-40, 0]);
    await finger('pointerup', 21, true, [150, 0]);
  };
  await spread(true);
  await page.waitForTimeout(500);
  await says(page, '3 of 106 · 2 chosen');
  // one finger beside the deck's photo, then lifted out of order: nothing is stuck
  await finger('pointerdown', 31, true, [0, 0]);
  await finger('pointerdown', 32, false, [-40, 0]);
  await finger('pointerup', 31, true, [0, 0]);
  await finger('pointerdown', 33, false, [0, 0]);
  await finger('pointerup', 32, false, [-40, 0]);
  await finger('pointerup', 33, false, [0, 0]);
  await spread(false); // the same with one finger is an answer
  await says(page, '4 of 106 · 3 chosen');
});

test('a day opened again before its choice is saved starts from that choice', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle' });
  const sent = recordMutations(page);
  let letGo = () => {};
  const held = new Promise((resolve) => (letGo = resolve));
  await page.route(/\/graphql$/, async (route) => {
    if (route.request().postData()?.includes('mutation ChooseTripPhotos')) await held;
    await route.continue();
  });
  await openPicker(page, 2, '4 of 120 photos shown');
  await picker(page, 2).getByRole('button', { name: 'Photo at 08:00' }).click();
  await page.goBack();
  await openPicker(page, 3, '1 of 120 photos shown');
  await picker(page, 3).getByRole('button', { name: 'Photo at 08:00' }).click();
  await page.goBack();
  await picker(page, 3).waitFor({ state: 'detached' });
  // the third day waits behind the second
  await openPicker(page, 3, '1 of 120 photos shown');
  await picker(page, 3).getByText('2 of 120 shown.').waitFor();
  await picker(page, 3).getByRole('button', { name: 'Photo at 08:06' }).click();
  await page.goBack();
  letGo();
  await day(page, 3).getByRole('button', { name: '3 of 120 photos shown' }).waitFor();
  assert.deepEqual(chosen(sent).at(-1), ['2026-05-03', ['2026-05-03-0', '2026-05-03-1', '2026-05-03-30']]);
});

test('a suggestion that was gone through is saved as it is, and only then', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle' });
  const sent = recordMutations(page);
  await openPicker(page, 3, '1 of 120 photos shown');
  await page.goBack();
  await picker(page, 3).waitFor({ state: 'detached' });
  // a swipe that was taken back is none
  await openPicker(page, 3, '1 of 120 photos shown');
  await picker(page, 3).getByRole('button', { name: 'Sort the rest (106)' }).click();
  await press(page, 'Nope');
  await says(page, '2 of 106');
  await press(page, 'Undo');
  await says(page, '1 of 106');
  await page.goBack();
  await page.goBack();
  await picker(page, 3).waitFor({ state: 'detached' });
  await openPicker(page, 3, '1 of 120 photos shown');
  await picker(page, 3).getByRole('button', { name: 'Review the chosen (1)' }).click();
  assert.deepEqual(chosen(sent), []);
  await press(page, 'Keep');
  await deck(page).getByRole('heading', { name: 'That was day 3.' }).waitFor();
  await press(page, 'Back to all photos');
  await page.goBack();
  await page.waitForFunction(() => document.querySelector('[data-day="3"] .trip-tools button').textContent === '1 of 120 photos shown');
  assert.deepEqual(chosen(sent), [['2026-05-03', ['2026-05-03-30']]]);
});

test('the photo on top is loaded before the next ones', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle' });
  const asked = [];
  let letGo = () => {};
  const held = new Promise((resolve) => (letGo = resolve));
  await openPicker(page, 3, '1 of 120 photos shown');
  await page.route(/\/ids\/trip-picture-\d+$/, async (route) => {
    asked.push(Number(/\d+$/.exec(route.request().url())[0]));
    if (asked.length === 1) await held;
    await route.continue();
  });
  await picker(page, 3).getByRole('button', { name: 'Sort the rest (106)' }).click();
  await deck(page).locator('.swipe-card').getByText('loading…').waitFor();
  await page.waitForTimeout(500);
  assert.deepEqual(asked, [0]);
  letGo();
  await isLoaded(page);
  while (asked.length < 5) await page.waitForTimeout(50);
  assert.deepEqual(asked.toSorted((a, b) => a - b), [0, 1, 2, 3, 4]);
});

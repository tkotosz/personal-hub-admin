// A day's photos as a deck: gone through one by one on a phone, what was said of them remembered, and the photos themselves loaded.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openApp, recordMutations, WIDE } from './app.mjs';

const day = (page, number) => page.getByRole('region', { name: `Day ${number}`, exact: true });
const picker = (page, number) => page.getByRole('dialog', { name: `Photos of day ${number}` });
const deck = (page) => page.locator('.photo-deck');
const top = (page) => deck(page).locator('.swipe-card img');
/** A picture has its words once its address is there. */
const isOnTop = (page, alt) => deck(page).locator(`.swipe-card img[alt="${alt}"]`).waitFor();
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
/** The photo itself, or its large picture: the small ones are not that wide. */
const isLoaded = (page) => page.waitForFunction(() => document.querySelector('.photo-deck .swipe-card img')?.naturalWidth === 1600);

test('sorting the photos of a day: swiped and with the keys, taken back, and remembered', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle' });
  const sent = recordMutations(page);
  await openPicker(page, 3, '1 of 120 photos shown');
  // 120 without the chosen one
  await picker(page, 3).getByRole('button', { name: 'Sort the rest (119)' }).click();
  await says(page, '1 of 119 · 1 chosen');
  await isLoaded(page);
  await isOnTop(page, 'Photo at 08:00');
  await swipe(page, [160, 10]);
  await says(page, '2 of 119 · 2 chosen');
  await says(page, 'Added');
  await swipe(page, [-160, 0]);
  await says(page, '3 of 119 · 2 chosen');
  await swipe(page, [5, 160]); // maybe
  await says(page, '4 of 119 · 2 chosen');
  await page.keyboard.press('ArrowLeft');
  await says(page, '5 of 119 · 2 chosen');
  await says(page, 'Passed over');
  await page.keyboard.press('Backspace'); // the last one again
  await says(page, '4 of 119 · 2 chosen');
  assert.equal(await deck(page).getByRole('button', { name: 'Undo' }).count(), 0, 'what was taken back is not offered again');
  await page.keyboard.press('ArrowLeft');
  await says(page, '5 of 119 · 2 chosen');
  // the offer goes after a while, the key still works
  await deck(page).getByRole('button', { name: 'Undo' }).waitFor({ state: 'detached', timeout: 8000 });
  await page.keyboard.press('Control+z');
  await says(page, '4 of 119 · 2 chosen');
  await swipe(page, [20, 0]); // not far enough
  await says(page, '4 of 119 · 2 chosen');
  await press(page, 'Add');
  await says(page, '5 of 119 · 3 chosen');

  await page.goBack(); // the phone's Back leads to the grid, and then to the page
  await deck(page).waitFor({ state: 'detached' });
  await picker(page, 3).getByText('3 of 120 shown.').waitFor();
  await picker(page, 3).getByText('1 passed over.').waitFor();
  await picker(page, 3).getByRole('button', { name: 'Sort the rest (116)' }).waitFor();
  assert.deepEqual(chosen(sent), []);
  await page.goBack();
  await day(page, 3).getByRole('button', { name: '3 of 120 photos shown' }).waitFor();
  assert.deepEqual(chosen(sent), [['2026-05-03', ['2026-05-03-0', '2026-05-03-3', '2026-05-03-30']]]);

  await page.reload();
  await openPicker(page, 3, '3 of 120 photos shown');
  await picker(page, 3).getByRole('button', { name: 'Sort the rest (116)' }).waitFor();
  await picker(page, 3).getByRole('button', { name: 'Start over' }).click();
  await picker(page, 3).getByRole('button', { name: 'Sort the rest (117)' }).click();
  await page.keyboard.press('Escape');
  await deck(page).waitFor({ state: 'detached' });
  await picker(page, 3).waitFor();
});

test('reviewing what is chosen, the maybes at the end, and on to the next day', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle', viewport: WIDE });
  const sent = recordMutations(page);
  await openPicker(page, 2, '4 of 120 photos shown');
  await picker(page, 2).getByRole('button', { name: 'Review the chosen (4)' }).click();
  await says(page, '1 of 4 · 4 chosen');
  await isOnTop(page, 'Video at 08:48');
  await press(page, 'Keep');
  await says(page, '2 of 4 · 4 chosen');
  await press(page, 'Maybe');
  await says(page, '3 of 4 · 4 chosen');
  await press(page, 'Keep');
  await says(page, '4 of 4 · 4 chosen');
  await press(page, 'Keep');
  await says(page, 'Maybes: 1 of 1 · 4 chosen');
  await press(page, 'Take out');
  await deck(page).getByRole('heading', { name: 'That was day 2.' }).waitFor();
  await press(page, 'Undo the last swipe');
  await says(page, 'Maybes: 1 of 1 · 4 chosen');
  await page.keyboard.press('ArrowLeft');
  await press(page, 'Sort day 3 ›');
  await says(page, '1 of 119 · 1 chosen');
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
  await picker(page, 3).getByRole('button', { name: 'Sort the rest (119)' }).click();
  await press(page, 'Add');
  await says(page, '2 of 119 · 2 chosen');
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForFunction(() => document.querySelector('[data-day="3"] .trip-tools button').textContent === '2 of 120 photos shown');
  await press(page, 'Undo');
  await says(page, '1 of 119 · 1 chosen');
  // taken back at once, before the card is gone: that one, not the one before
  await press(page, 'Add');
  await page.keyboard.press('Backspace');
  await page.waitForTimeout(600);
  await says(page, '1 of 119 · 1 chosen');
  await page.goBack();
  await page.goBack();
  await day(page, 3).getByRole('button', { name: '1 of 120 photos shown' }).waitFor();
  assert.deepEqual(chosen(sent).map(([, ids]) => ids), [['2026-05-03-0', '2026-05-03-30'], ['2026-05-03-30']]);
});

test('the photos themselves: in the deck and the viewer, a large picture of one browsers can not draw, and the small one else', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle' });
  const sent = recordMutations(page);
  await openPicker(page, 3, '1 of 120 photos shown');
  await picker(page, 3).getByRole('button', { name: 'Sort the rest (119)' }).click();
  await says(page, '1 of 119');
  // the eighth of the day has no thumbnail, the ninth is a video, the eleventh a HEIC file, and the twelfth's is damaged
  for (let i = 2; i <= 11; i++) {
    await page.keyboard.press('ArrowLeft');
    await says(page, `${i} of 119`);
  }
  await isLoaded(page);
  await isOnTop(page, 'Photo at 09:00');
  // asked for before its turn, and the next ones did not wait for it
  assert.deepEqual(sent.filter((s) => s.name === 'MakeLargePicture').map((s) => s.variables.id), ['2026-05-03-10']);
  await page.keyboard.press('ArrowLeft');
  await says(page, '12 of 119');
  await deck(page).locator('.swipe-card').getByText('only the small picture could be loaded').waitFor();
  assert.equal(await top(page).evaluate((image) => image.naturalWidth), 40);
  await page.goBack();
  await page.goBack();

  const asked = page.waitForRequest((request) => request.postData()?.includes('PhotoFiles') === true && request.postData().includes('2026-05-01-12'));
  await day(page, 1).getByRole('button', { name: 'The kettle at the crossroads' }).click();
  await asked;
  await page.waitForFunction(() => document.querySelector('.trip-slide[aria-hidden="false"] img').naturalWidth === 1600);
});

test('a deck whose photos or memory can not be loaded says so and tries again', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle', fail: ['SavePassedPhotos'] });
  await openPicker(page, 3, '1 of 120 photos shown');
  await picker(page, 3).getByRole('button', { name: 'Sort the rest (119)' }).click();
  await press(page, 'Nope');
  await page.getByText('What you passed over is not saved').waitFor();
  await page.context().clearCookies({ name: 'mock-fail' });
  await page.getByRole('button', { name: 'Retry' }).click();
  await page.getByText('What you passed over is not saved').waitFor({ state: 'detached' });
});

test('a fast finger: a card touched on its way out still counts, and two fingers decide nothing', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle' });
  await openPicker(page, 3, '1 of 120 photos shown');
  await picker(page, 3).getByRole('button', { name: 'Sort the rest (119)' }).click();
  await says(page, '1 of 119 · 1 chosen');
  const box = await deck(page).locator('.swipe-card').boundingBox();
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await press(page, 'Add');
  await page.mouse.move(x, y);
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.photo-deck .swipe-card')).opacity < 1);
  await page.mouse.down();
  await page.mouse.up();
  await says(page, '2 of 119 · 2 chosen');
  await press(page, 'Nope');
  await says(page, '3 of 119 · 2 chosen');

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
  await says(page, '3 of 119 · 2 chosen');
  // one finger beside the deck's photo, then lifted out of order: nothing is stuck
  await finger('pointerdown', 31, true, [0, 0]);
  await finger('pointerdown', 32, false, [-40, 0]);
  await finger('pointerup', 31, true, [0, 0]);
  await finger('pointerdown', 33, false, [0, 0]);
  await finger('pointerup', 32, false, [-40, 0]);
  await finger('pointerup', 33, false, [0, 0]);
  await spread(false); // the same with one finger is an answer
  await says(page, '4 of 119 · 3 chosen');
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
  await picker(page, 3).getByRole('button', { name: 'Sort the rest (119)' }).click();
  await press(page, 'Nope');
  await says(page, '2 of 119');
  await press(page, 'Undo');
  await says(page, '1 of 119');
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
  await picker(page, 3).getByRole('button', { name: 'Sort the rest (119)' }).click();
  await deck(page).locator('.swipe-card').getByText('loading…').waitFor();
  await page.waitForTimeout(500);
  assert.deepEqual(asked, [0]);
  letGo();
  await isLoaded(page);
  while (asked.length < 5) await page.waitForTimeout(50);
  assert.deepEqual(asked.toSorted((a, b) => a - b), [0, 1, 2, 3, 4]);
});

test('a photo looked at closely: up, larger with two fingers, and back to the same card', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle' });
  const large = page.getByRole('dialog', { name: 'Photo at 08:00, large' });
  const scale = () => large.locator('img').evaluate((image) => new DOMMatrix(getComputedStyle(image).transform).a);
  await openPicker(page, 3, '1 of 120 photos shown');
  await picker(page, 3).getByRole('button', { name: 'Sort the rest (119)' }).click();
  await isLoaded(page);
  await swipe(page, [5, -160]);
  await large.waitFor();
  assert.equal(await large.locator('img').evaluate((image) => image.naturalWidth), 1600);
  const finger = (type, pointerId, clientX, clientY) =>
    large.evaluate((box, e) => {
      box.setPointerCapture = () => {};
      box.dispatchEvent(new PointerEvent(e.type, { bubbles: true, pointerType: 'touch', ...e }));
    }, { type, pointerId, clientX, clientY });
  await finger('pointerdown', 41, 180, 400);
  await finger('pointerdown', 42, 210, 400);
  await finger('pointermove', 42, 270, 400);
  await finger('pointerup', 42, 270, 400);
  await finger('pointerup', 41, 180, 400);
  assert.equal(await scale(), 3);
  await page.mouse.dblclick(195, 400);
  assert.equal(await scale(), 1);
  const wheel = (deltaY) => large.evaluate((box, by) => box.dispatchEvent(new WheelEvent('wheel', { deltaY: by, ctrlKey: true, clientX: 195, clientY: 400, bubbles: true, cancelable: true })), deltaY);
  assert.equal(await wheel(-100), false, 'the page itself is not zoomed');
  // the picture follows with the next frame
  const reaches = async (isIt) => {
    for (let i = 0; i < 80 && !isIt(await scale()); i++) await page.waitForTimeout(25);
    assert.ok(isIt(await scale()), `it is ${await scale()}`);
  };
  await reaches((now) => now > 2);
  await wheel(200);
  await reaches((now) => now === 1);
  // another button than the first is no finger
  await page.mouse.move(195, 300);
  await page.mouse.down({ button: 'middle' });
  await page.mouse.move(195, 450, { steps: 4 });
  assert.equal(await large.locator('img').evaluate((image) => new DOMMatrix(getComputedStyle(image).transform).f), 0);
  await page.mouse.up({ button: 'middle' });
  await page.mouse.dblclick(195, 400);
  assert.equal(await scale(), 3);
  // zoomed in, a pull moves the photo and closes nothing
  await page.mouse.move(195, 300);
  await page.mouse.down();
  await page.mouse.move(195, 500, { steps: 4 });
  await page.mouse.up();
  await large.waitFor();
  await page.keyboard.press('Escape');
  await large.waitFor({ state: 'detached' });
  await says(page, '1 of 119 · 1 chosen');
  // turned while zoomed in: still held at its edges
  await page.keyboard.press('ArrowUp');
  await large.waitFor();
  await page.mouse.dblclick(195, 400);
  await page.mouse.move(195, 200);
  await page.mouse.down();
  await page.mouse.move(195, 700, { steps: 4 });
  await page.mouse.up();
  const size = page.viewportSize();
  await page.setViewportSize({ width: size.height, height: size.width });
  await page.waitForTimeout(200);
  const [first, second] = await large.locator('img').evaluate((image) => {
    const { f, a } = new DOMMatrix(getComputedStyle(image).transform);
    const fits = Math.min(innerWidth / image.naturalWidth, innerHeight / image.naturalHeight);
    return [Math.abs(f), (image.naturalHeight * fits * a - innerHeight) / 2];
  });
  assert.ok(first <= second + 1, `${first} is past the edge at ${second}`);
  await page.setViewportSize(size);
  await page.keyboard.press('Escape');
  await large.waitFor({ state: 'detached' });
  // the focus comes back to where it was
  await deck(page).getByRole('button', { name: 'View', exact: true }).focus();
  await page.keyboard.press('Enter');
  await large.waitFor();
  await page.keyboard.press('ArrowRight'); // no choice from here
  await page.goBack();
  await large.waitFor({ state: 'detached' });
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'View');
  await press(page, 'View');
  await large.waitFor();
  await page.mouse.move(195, 300);
  await page.mouse.down();
  await page.mouse.move(195, 450, { steps: 4 });
  await page.mouse.up();
  await large.waitFor({ state: 'detached' });
  await says(page, '1 of 119 · 1 chosen');
  await press(page, 'Add');
  await says(page, '2 of 119 · 2 chosen');
  // a swipe that starts on what the last one did; its Undo tapped twice takes back one
  const words = await deck(page).locator('.photo-deck-done').boundingBox();
  await page.mouse.move(words.x + 20, words.y + words.height / 2);
  await page.mouse.down();
  await page.mouse.move(words.x + 200, words.y + words.height / 2, { steps: 6 });
  await page.mouse.up();
  await says(page, '3 of 119 · 3 chosen');
  await page.waitForTimeout(300);
  await deck(page).evaluate((box) => {
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    setTimeout(() => box.querySelector('.photo-deck-done button').click(), 80);
    setTimeout(() => box.querySelector('.photo-deck-done button').click(), 200);
  });
  await page.waitForTimeout(900);
  await says(page, '3 of 119 · 3 chosen');
  await page.keyboard.press('Control+Shift+Z'); // that is for doing it again
  await page.waitForTimeout(100);
  await says(page, '3 of 119 · 3 chosen');
  // closed while the card is on its way up: the deck goes, not only the photo
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Escape');
  await deck(page).waitFor({ state: 'detached' });
  await picker(page, 3).waitFor();
});

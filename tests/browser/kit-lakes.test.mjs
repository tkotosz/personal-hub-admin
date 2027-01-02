// The pages of lakes as the package adventure-kit gives them to visitors, without anything of the owner's (kit/lakes.html).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { APP, openGuest, PHONE, WIDE } from './app.mjs';

const openKit = async (t, viewport, search = '') => {
  const { page } = await openGuest(t, `${APP}/tests/browser/kit/lakes.html${search}`, { viewport });
  await page.locator('canvas').waitFor();
  return page;
};
const openList = async (t, viewport) => {
  const page = await openKit(t, viewport);
  await page.locator('.adventure-label:not([hidden])').first().waitFor();
  return page;
};
const all = (page) => page.getByRole('group', { name: '8 lakes at the same scale' });
const lit = (page) => page.locator('.adventure-label.on');
const back = (page, name) => page.getByRole('button', { name, exact: true });
/** Waits until an element stands right below the map, or at the top of the window where the map is beside it. */
const atTop = (page, name, most) =>
  page.waitForFunction(([label, room]) => {
    const top = document.querySelector(`main > [aria-label="${label}"]`).getBoundingClientRect().top - (document.querySelector('.trail-stuck')?.offsetHeight ?? 0);
    return top > -40 && top < room;
  }, [name, most]);

for (const [where, viewport] of [['phone', PHONE], ['wide', WIDE]]) {
  test(`kit, lakes: one that is touched in the drawing is lit on the map and comes into view (${where})`, async (t) => {
    const page = await openList(t, viewport);
    assert.equal(await back(page, 'All lakes').count(), 0, 'all of them are shown');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing is wider than the page');
    await all(page).getByRole('button', { name: 'Mirror Lake' }).click();
    await atTop(page, 'Mirror Lake', 60);
    await lit(page).filter({ hasText: 'Mirror Lake' }).waitFor({ state: 'attached' });
    await all(page).getByRole('button', { name: 'Umbrella Water' }).click();
    await page.getByRole('article', { name: 'Umbrella Water' }).getByRole('button', { pressed: true }).waitFor();
    await lit(page).filter({ hasText: 'Umbrella Water' }).waitFor({ state: 'attached' });
    await page.waitForTimeout(1200); // the page is there, and reads on
    assert.equal(await all(page).getByRole('button', { pressed: true }).innerText().then((text) => text.split('\n')[0].trim()), 'Umbrella Water');
    await back(page, 'All lakes').click();
    await back(page, 'All lakes').waitFor({ state: 'detached' });
    assert.equal(await lit(page).count(), 0);
  });
}

test('kit, lakes: the map follows what is read, and a name on it leads to its lake', async (t) => {
  const page = await openList(t, WIDE);
  const read = await page.evaluate(async () => {
    const names = [];
    for (let y = 0; y < document.documentElement.scrollHeight; y += 40) {
      scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 60));
      const name = document.querySelector('.adventure-label.on > span')?.textContent ?? 'all';
      if (names.at(-1) !== name) names.push(name);
    }
    scrollTo(0, 0);
    return names;
  });
  assert.deepEqual(read, ['all', 'Mirror Lake', 'Lantern Lake', 'Kettle Pond', 'Fog Mere', 'all']);
  await lit(page).waitFor({ state: 'detached' });
  // the map is there again
  await page.waitForTimeout(1200);
  await page.locator('.adventure-label', { hasText: 'Mirror Lake' }).click();
  await atTop(page, 'Mirror Lake', 60);
});

test('kit, lakes: only a lake with a page is a link, and the app goes there', async (t) => {
  const page = await openList(t, WIDE);
  const links = page.getByRole('main').getByRole('link').filter({ hasText: /Lake|Water|Pond|Mere|Reservoir/ });
  assert.equal(await links.count(), 1);
  // all of the part leads there, its numbers too
  const numbers = await page.getByRole('region', { name: 'Mirror Lake' }).getByText('times around').elementHandle();
  await numbers.scrollIntoViewIfNeeded();
  const { x, y } = await numbers.boundingBox();
  await page.mouse.click(x + 5, y + 5);
  assert.deepEqual(await page.evaluate(() => window.went), ['/adventures/around-mirror-lake']);
  assert.match(page.url(), /kit\/lakes\.html$/, 'the app goes there, not the browser');
});

for (const [where, viewport] of [['phone', PHONE], ['wide', WIDE]]) {
  test(`kit, lakes: a lap that is touched says what it was, and goes again (${where})`, async (t) => {
    const page = await openKit(t, viewport, '?lake');
    const laps = page.getByRole('group', { name: 'The laps' });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing is wider than the page');
    await page.getByText('Touch a lap to see it on the map').waitFor();
    await laps.getByRole('button', { name: /^The quick one/ }).click();
    const quick = page.getByRole('article', { name: 'The quick one' });
    await quick.getByText('* I forgot to resume after the pier').waitFor();
    await laps.getByRole('button', { name: /^To Northtown/ }).click();
    await page.getByText('95 km in about 5h 36m, 457 m up. On a ride of 182 km.').waitFor();
    assert.equal(await quick.count(), 0);
    await laps.getByRole('button', { pressed: true }).click();
    await page.getByText('Touch a lap to see it on the map').waitFor();
  });
}

test('kit, lakes: the photos of all laps are over the page one after the other, and Back closes them', async (t) => {
  const page = await openKit(t, PHONE, '?lake');
  await page.getByRole('region', { name: 'Photos of Around it in a day' }).getByRole('button', { name: 'Photo' }).click();
  const viewer = page.getByRole('dialog', { name: 'Photos of the lake' });
  await viewer.getByText('4 of 10').waitFor();
  await viewer.getByText('Around it in a day, 21 May 2022').waitFor();
  assert.equal(await viewer.getByRole('button', { name: /cover|main/i }).count(), 0);
  await page.goBack();
  await viewer.waitFor({ state: 'detached' });
});

test('kit, lakes: the map stays fitted, also over the whole window, until it is moved by hand', async (t) => {
  const page = await openKit(t, WIDE, '?lake');
  const whole = back(page, 'Whole lake');
  await page.waitForTimeout(500);
  assert.equal(await whole.count(), 0);
  await page.getByRole('button', { name: 'Full screen' }).click();
  await page.waitForTimeout(500);
  await page.setViewportSize({ width: 1100, height: 800 });
  await page.waitForTimeout(500);
  assert.equal(await whole.count(), 0, 'another size is not a hand');
  await page.mouse.move(500, 400);
  await page.mouse.down();
  await page.mouse.move(650, 480, { steps: 5 });
  await page.mouse.up();
  await whole.click();
  await whole.waitFor({ state: 'detached' });
});

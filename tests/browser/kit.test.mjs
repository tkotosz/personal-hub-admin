// What the package adventure-kit has for other apps and no page here shows: adventures on the map (kit/map.html).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { APP, openGuest, PHONE, WIDE } from './app.mjs';

const openKit = async (t, viewport, search = '') => {
  const { page } = await openGuest(t, `${APP}/tests/browser/kit/map.html${search}`, { viewport });
  await page.locator('body[data-ready]').waitFor();
  return page;
};
const link = (page) => page.getByRole('link', { name: 'The Lantern Way' });
const button = (page) => page.getByRole('button', { name: 'Around Kettle Lake' });
const opened = (page) => page.evaluate(() => window.opened);

test('kit: the adventures on the map have names that are links and buttons, clear of what lies over the map', async (t) => {
  const page = await openKit(t, WIDE);
  await link(page).waitFor();
  assert.equal(await link(page).getAttribute('href'), '/adventures/lantern-way');
  const [a, b] = [await link(page).boundingBox(), await button(page).boundingBox()];
  for (const box of [a, b]) assert.ok(box.x >= 260 && box.y >= 60 && box.x + box.width <= WIDE.width - 40 && box.y + box.height <= 600, JSON.stringify(box));
  assert.ok(a.y + a.height < b.y || b.y + b.height < a.y || a.x + a.width < b.x || b.x + b.width < a.x, 'beside each other');
  await link(page).click();
  await button(page).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: '2 photos' }).click();
  assert.deepEqual(await opened(page), ['lantern', 'kettle', 'owl,mill']);
  assert.equal(new URL(page.url()).pathname, '/tests/browser/kit/map.html', 'the app goes there, not the browser');
});

test('kit: a tap on a line opens its adventure, and the one that is lit stands out', async (t) => {
  const page = await openKit(t, WIDE);
  await button(page).waitFor();
  // the name stands beside the outermost point of its line
  const { x, y, width, height } = await button(page).boundingBox();
  for (let tries = 0; tries < 20 && !(await opened(page)).includes('kettle'); tries++) {
    for (const [dx, dy] of [[0, height / 2 + 13], [0, -height / 2 - 13]]) await page.mouse.click(x + width / 2 + dx, y + height / 2 + dy);
    await page.waitForTimeout(100);
  }
  assert.ok((await opened(page)).includes('kettle'));
  await page.mouse.move(5, 700);
  await page.evaluate(() => window.light('lantern'));
  await page.locator('.adventure-label.on', { hasText: 'The Lantern Way' }).waitFor();
  await button(page).hover();
  await page.locator('.adventure-label.on', { hasText: 'Around Kettle Lake' }).waitFor();
  assert.equal(await page.locator('.adventure-label.on').count(), 1);
});

test('kit: on a phone the page scrolls past the map, which flew to the adventures', async (t) => {
  const page = await openKit(t, { ...PHONE, height: 500 }, '?flight');
  assert.equal(await page.locator('.adventure-label').count(), 0, 'no names on the way');
  await page.locator('.adventure-label:visible').first().waitFor({ timeout: 10_000 });
  await page.mouse.move(200, 300);
  await page.mouse.wheel(0, 300);
  await page.waitForFunction(() => scrollY > 0);
});

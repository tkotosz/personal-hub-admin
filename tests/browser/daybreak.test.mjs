// Daybreak, the morning edition, and its Home widget.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { APP, homeWidgets, openApp, WIDE } from './app.mjs';

test('Daybreak keeps each swipe in the hub: another device goes on from there, and saved stories stay whatever the morning', async (t) => {
  const session = randomUUID();
  let page = await openApp(t, { session });
  await page.locator('.home [data-widget="sync.daybreak"]').click();
  let top = page.locator('.db-story');
  await top.getByText('City Journal').waitFor();
  await top.getByText('In 3 papers').waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const rect = await top.boundingBox();
  await page.mouse.move(rect.x + 70, rect.y + 110);
  await page.mouse.down();
  await page.mouse.move(rect.x + 270, rect.y + 110, { steps: 12 });
  await page.mouse.up();
  await top.getByText('YouTube', { exact: true }).waitFor();
  assert.equal(await top.getByRole('link').getAttribute('href'), 'https://www.youtube.com/watch?v=example0000');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await top.getByText('City Journal').waitFor();
  await page.keyboard.press('ArrowRight');
  await top.getByText('YouTube', { exact: true }).waitFor();
  const kept = page.waitForResponse((answer) => answer.request().postData()?.includes('"PASSED"'));
  await page.getByRole('button', { name: 'Pass', exact: true }).click();
  await top.getByText('Science Weekly').waitFor();
  await kept;

  page = await openApp(t, { session, path: '/morning' });
  top = page.locator('.db-story');
  await top.getByText('Science Weekly').waitFor();
  await page.getByRole('button', { name: 'Previous morning' }).click();
  await top.getByText('City Journal').waitFor();
  await page.getByRole('button', { name: 'Saved 1' }).click();
  await page.getByRole('dialog').getByText(/night train/).waitFor();
  await page.getByRole('button', { name: 'Mark as read' }).click();
  await page.getByText('Swipe right to save a story here.').waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Next morning' }).click();
  await top.getByText('Science Weekly').waitFor();
  await page.getByRole('button', { name: 'Saved 0' }).waitFor();
  await page.getByRole('button', { name: /Edition [0-9]/ }).click();
  await page.getByRole('dialog').getByText(/City Journal.*Read/).waitFor();
  await page.getByRole('dialog').getByText(/Hungary 2 of 227/).waitFor();
  await page.getByRole('button', { name: 'Save again' }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Saved 1' }).waitFor();
});

test('Daybreak names the other papers that wrote about a story, and opens a film without a page in the calendar', async (t) => {
  const page = await openApp(t, { path: '/morning', viewport: WIDE });
  await page.locator('.db-story').waitFor();
  await page.keyboard.press('ArrowUp');
  const other = page.getByRole('dialog').getByRole('link', { name: /By night train to the sea/ });
  assert.equal(await other.getAttribute('href'), 'https://example.com/also/Morning%20Post');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /Edition [0-9]/ }).click();
  assert.equal(await page.getByRole('dialog').getByRole('link', { name: /Early Birds/ }).getAttribute('href'), '/sources?releases=HU');
});

test('Daybreak says when a swipe was not saved, and saves it again', async (t) => {
  const page = await openApp(t, { path: '/morning', viewport: WIDE, fail: ['ChooseSyncStory'] });
  await page.locator('.db-story').waitFor();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByText(/Your last swipe was not saved/).waitFor();
  await page.context().clearCookies({ name: 'mock-fail' });
  await page.getByRole('button', { name: 'Retry' }).click();
  await page.getByText(/not saved/).waitFor({ state: 'detached' });
  await page.reload();
  await page.getByRole('button', { name: 'Saved 1' }).waitFor();
});

test('Daybreak offers to try again when the edition cannot be loaded', async (t) => {
  const page = await openApp(t, { path: '/morning', fail: ['MorningEdition'] });
  await page.getByText(/Couldn’t load the edition/).waitFor();
  await page.context().clearCookies({ name: 'mock-fail' });
  await page.getByRole('button', { name: 'Retry' }).click();
  await page.locator('.db-story').waitFor();
});

test('Daybreak on Home is a widget: it counts what is left, and can be removed and added', async (t) => {
  const page = await openApp(t);
  const tile = page.locator('.home [data-widget="sync.daybreak"]');
  const left = async () => Number(/(\d+) to flip/.exec(await tile.innerText())?.[1]);
  await tile.getByText(/to flip/).waitFor();
  const before = await left();
  await tile.click();
  await page.locator('.db-story').waitFor();
  const kept = page.waitForResponse((answer) => answer.request().postData()?.includes('"PASSED"'));
  await page.getByRole('button', { name: 'Pass', exact: true }).click();
  await page.getByText(/^1 \/ /).waitFor();
  await kept;
  await page.getByRole('button', { name: 'Close Daybreak' }).click();
  await tile.getByText(`${before - 1} to flip`).waitFor();

  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Remove Daybreak' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByText('Home saved').waitFor();
  assert.equal(await page.locator('.home').getByText('Daybreak').count(), 0);
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Add Daybreak' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await tile.getByText(`${before - 1} to flip`).waitFor();
  assert.equal((await homeWidgets(page)).at(-1), 'sync.daybreak');
});

test('Daybreak rolls over at 08:00 in Budapest on a short phone', async (t) => {
  const page = await openApp(t, { path: '/apps', viewport: { width: 375, height: 667 } });
  await page.clock.install({ time: new Date('2026-03-29T05:59:49.000Z') });
  await page.getByRole('link', { name: 'Home', exact: true }).click();
  await page.locator('.home [data-widget="sync.daybreak"]').click();
  await page.locator('.db-story').waitFor();
  assert.equal(await page.locator('.db-date time').getAttribute('datetime'), '2026-03-28');
  await page.clock.fastForward(14000);
  await page.locator('.db-date time[datetime="2026-03-29"]').waitFor();
  await page.locator('.db-story').waitFor();
  const controls = await page.locator('.db-controls').boundingBox();
  assert.equal(await page.locator('.tabs, .top').count(), 0);
  assert.ok(controls.y + controls.height <= 667);
  assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight));
  await page.getByRole('button', {name:'Close Daybreak'}).click();
  await page.locator('.home [data-widget="sync.daybreak"]').waitFor();
  await page.locator('.tabs').waitFor();
});

test('Daybreak article links tolerate finger movement without starting a swipe', async t => {
  const page = await openApp(t, {path:'/morning'});
  const link = page.locator('.db-story').getByRole('link', {name:'Read article'});
  await link.evaluate(a => {
    a.addEventListener('click', event => {
      event.preventDefault();
      a.dataset.clicks = String(Number(a.dataset.clicks || 0) + 1);
    });
  });
  await link.tap();
  const {x, y} = await link.boundingBox();
  await page.mouse.move(x + 25, y + 15);
  await page.mouse.down();
  await page.mouse.move(x + 33, y + 16, {steps: 5});
  await page.mouse.up();
  assert.equal(await link.getAttribute('data-clicks'), '2');
  await page.getByRole('button', {name:'Close Daybreak'}).click();
  await page.waitForURL(APP + '/');
});

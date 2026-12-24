// Base, the hub as a tower of rooms.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { APP, homeLook, openApp, PHONE, WIDE } from './app.mjs';
import { openAndReplayAll } from './base.mjs';

for (const [size, viewport] of [['phone', PHONE], ['desktop', WIDE]]) {
  test(`Base: every room opens and every replay starts, on the ${size}`, async (t) => {
    const page = await openApp(t, { path: '/base', viewport });
    await page.locator('#event').getByText('·').waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the page fits the width');
    assert.ok(await page.getByRole('button', { name: 'Close Base' }).evaluate((button) => button.getBoundingClientRect().right <= innerWidth));

    const { opened, silent, replays } = await openAndReplayAll(page);
    assert.deepEqual(silent, []);
    assert.ok(opened > 30, `${opened} parts`);
    assert.ok(replays > 10, `${replays} replays`);
  });
}

test('Base: the Home widget opens it, a room leads to its page, and nothing of it stays behind', async (t) => {
  const page = await openApp(t);
  page.setDefaultTimeout(5000);
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Add Base' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByText('Home saved').waitFor();
  const tile = page.locator('.home [data-widget="journal.base"]');
  await tile.getByRole('img', { name: /glowing core/ }).waitFor();
  const before = await homeLook(page);
  await page.evaluate(() => {
    window.framesAsked = 0;
    const ask = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) => (window.framesAsked++, ask(callback));
  });
  const framesIn = async (ms) => {
    const start = await page.evaluate(() => window.framesAsked);
    await page.waitForTimeout(ms);
    return (await page.evaluate(() => window.framesAsked)) - start;
  };

  await tile.click();
  await page.waitForURL(APP + '/base');
  await page.locator('#event').getByText('·').waitFor();
  assert.ok((await framesIn(500)) > 2, 'the tower moves');
  await page.getByRole('button', { name: 'Close Base' }).click();
  await page.waitForURL(APP + '/');
  await tile.waitFor();
  assert.deepEqual(await homeLook(page), before);
  assert.equal(await framesIn(500), 0, 'the tower has stopped');

  await tile.click();
  await page.locator('#room-activities').dispatchEvent('click');
  await page.getByRole('button', { name: 'Open Activities' }).click();
  await page.waitForURL(/\/activities$/);
  await page.getByRole('heading', { name: 'Activities', exact: true }).waitFor();
});

test('Base: with less motion asked for, styles animate nothing and what happens still arrives', async (t) => {
  const page = await openApp(t);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(APP + '/base');
  await page.locator('#event').getByText('·').waitFor();
  assert.equal(await page.evaluate(() => document.getAnimations().filter((a) => a instanceof CSSAnimation).length), 0);
  await page.getByRole('button', { name: 'Log' }).click();
  await page.locator('#dialog .entry').first().waitFor();
});

/** Without these the roof is all there is to say something about. */
const BELOW_THE_ROOF = ['serviceStates', 'journalEvents', 'brokerQueues', 'automationRules', 'syncSources', 'notifications'];

test('Base: the roof shows how the connections are, and says so when the hub does not answer', async (t) => {
  const page = await openApp(t, { path: '/base', missing: BELOW_THE_ROOF });
  page.setDefaultTimeout(5000);
  const mast = (name) => page.getByRole('button', { name, exact: true });
  await mast('Ride with GPS, Something broke').waitFor();
  await mast('Garmin, Needs you').waitFor();
  await mast('Goodreads, Not connected').waitFor();
  assert.equal(await page.locator('.mast').count(), 13);
  assert.equal(await page.locator('#issues').textContent(), '2 issues');
  assert.equal(await page.locator('#room-connections .lamp.fail').count(), 1);
  assert.deepEqual(await page.locator('.mast.busy').evaluateAll((all) => all.map((el) => el.dataset.ext)), ['google-drive', 'gmail', 'ncore']);

  await mast('Gmail, Connected').dispatchEvent('click');
  const details = page.locator('#dialog-body');
  for (const text of ['Reading mail', 'Sending mail']) await details.getByText(text).waitFor();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await mast('Ride with GPS, Something broke').dispatchEvent('click');
  await details.getByText('Refused: invalid_grant: the token was revoked').waitFor();

  // The hub stops answering while the page is open: coming back to it asks again, and nothing stays green.
  await page.context().addCookies([{ name: 'mock-fail', value: 'ConnectionsStatus', url: APP }]);
  const back = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await back();
  await mast('Gmail, Not known').waitFor({ state: 'attached' });
  assert.equal(await page.locator('.mast .lamp.unknown').count(), 13);
  assert.equal(await page.locator('.mast.busy').count(), 0);
  assert.equal(await page.locator('#issues').textContent(), '? issues');
  await page.context().addCookies([{ name: 'mock-fail', value: '', url: APP }]);
  await back();
  await mast('Garmin, Needs you').waitFor({ state: 'attached' });
  assert.equal(await page.locator('.mast.busy').count(), 3);

  await page.getByRole('button', { name: 'Fix it' }).click();
  await page.waitForURL(/\/connections$/);
});

test('Base: without the Connections service nothing is claimed about the masts', async (t) => {
  const page = await openApp(t, { path: '/base', missing: ['connectionsStatus', ...BELOW_THE_ROOF] });
  await page.locator('#room-ext-gmail').waitFor();
  assert.equal(await page.locator('.mast .lamp.unknown').count(), 13);
  assert.equal(await page.locator('#issues').textContent(), '? issues');
});

/** Clicked in the page: some of what is on the rooms moves. */
const openPart = (page, id) => page.locator(`#${id}`).dispatchEvent('click');
const details = (page) => page.locator('#dialog-body');
const close = (page) => page.getByRole('button', { name: 'Close', exact: true }).click();

test('Base: rooms show what the hub tells of them, with the entries of the journal and the way to their page', async (t) => {
  const page = await openApp(t, { path: '/base' });
  page.setDefaultTimeout(5000);
  await page.locator('[data-sign="brain"]').getByText('1 183 memories').waitFor({ state: 'attached' });
  // A small part with trouble glows, and the pad says how many sources fail.
  await page.locator('#room-sync[data-health="warn"] .pad-sign').first().getByText('1 failing').waitFor();
  assert.ok(await page.locator('#room-sync .alarm').isVisible());
  assert.ok(!(await page.locator('#room-shares .alarm').isVisible()));
  await openPart(page, 'room-inventory');
  for (const text of ['380 items', 'Cordless drill', 'Purchase created: Example Tools']) await details(page).getByText(text).first().waitFor();
  await details(page).getByRole('button', { name: 'All of it in the Journal' }).click();
  await page.waitForURL(/\/journal\?service=inventory$/);
  await page.goBack();

  await openPart(page, 'tank-claude');
  await details(page).getByText('402 memories').waitFor();
  await details(page).getByRole('button', { name: 'Open Claude’s mind' }).click();
  await page.waitForURL(/\/brain\/memories\?mind=claude$/);
});

test('Base: the boards show the queues, and messages nobody reads need attention', async (t) => {
  const page = await openApp(t, { path: '/base' });
  page.setDefaultTimeout(8000);
  await page.locator('#svg').getByText('14 QUEUES').waitFor({ state: 'attached' });
  await openPart(page, 'room-core');
  await details(page).getByRole('row', { name: /rentals\s*Nobody reads it\s*3/ }).waitFor();
  await close(page);
  await page.getByRole('button', { name: /issues$/ }).click();
  await details(page).getByRole('button', { name: /3 messages wait in rentals, which no service reads/ }).waitFor();
});

test('Base: what happens in the hub arrives, and a hub that stops telling is not made up for', async (t) => {
  const page = await openApp(t, { path: '/base' });
  page.setDefaultTimeout(15_000);
  const line = page.locator('#event');
  await line.getByText('·').waitFor();
  const before = await line.textContent();
  await page.waitForFunction((text) => document.querySelector('#event').textContent !== text, before);

  await page.context().addCookies([{ name: 'mock-fail', value: 'BaseEvents,BaseQueues,ServiceStates', url: APP }]);
  const back = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  for (let i = 0; i < 3; i++) {
    await back();
    await page.waitForTimeout(300);
  }
  await line.getByText('The hub does not say what happens right now.').waitFor();
  assert.equal(await page.locator('#svg').getByText('not known').count(), 2, 'on both boards');
  await openPart(page, 'room-mail');
  await details(page).getByText('The hub has not said how this one is.').waitFor();
});

test('Base: with nothing running but the app, every room opens and none claims anything', async (t) => {
  const missing = ['journalActivity', 'connectionsStatus', 'brainMemories', 'bills', 'mailStatus', 'activities', 'syncItems', 'files', 'shares', 'searchStatus', 'mediaEntries', 'items'];
  const page = await openApp(t, { path: '/base', missing: [...missing, ...BELOW_THE_ROOF] });
  await page.getByText('The hub does not say what happens right now.').waitFor();
  assert.equal(await page.locator('#issues').textContent(), '? issues');
  assert.deepEqual(await page.locator('[data-sign]').evaluateAll((all) => all.map((el) => el.textContent).filter((text) => /\d/.test(text))), []);
  assert.deepEqual((await openAndReplayAll(page)).silent, []);
});

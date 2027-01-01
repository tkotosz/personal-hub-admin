// Tálválogató, the lunch planner, and its Home widget.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { APP, openApp, PHONE, pressLeaving, recordMutations, WIDE } from './app.mjs';

/** Opens Tálválogató; Teletál's photos are answered here, so nothing asks the real site. */
async function openLunch(t, options = {}) {
  const page = await openApp(t, { ...options, path: '/lunch' });
  page.setDefaultTimeout(5000);
  const photos = [];
  await page.context().route('https://www.teletal.hu/**', (route) => {
    photos.push(route.request().url());
    return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="60"><rect width="80" height="60" fill="#7a5"/></svg>' });
  });
  return { page, sent: recordMutations(page), photos };
}

const lunchStep = (page, name) => page.locator('.step-progress').getByRole('button', { name }).click();
const lunchSaved = (page, key) => page.waitForResponse((response) => (response.request().postData() ?? '').includes(`"key":"${key}`));
const lunchDay = async (page) => (await page.locator('.week-progress [aria-current="step"]').getAttribute('aria-label')).split(',')[0];

/** Adds a row to the day's tray and picks the top card of its deck. */
async function pickLunch(page, row) {
  await page.locator('.tray-add').getByRole('button', { name: row, exact: true }).click();
  await page.locator('.tray-row button', { hasText: row }).first().click();
  await page.locator('.swipe-card').first().waitFor();
  await page.getByRole('button', { name: 'Kiválasztom' }).click();
  await page.locator('.custom-summary', { hasText: row }).waitFor();
}

/** Picks a set menu for the day on the screen and goes on to the next one, which saves the day. */
async function planLunchDay(page) {
  await pickLunch(page, 'Teletál menü');
  const day = await lunchDay(page);
  await page.locator('.step-bar').getByRole('button', { name: 'Következő nap' }).click();
  await page.locator(`.week-progress button[aria-label="${day}, étel kiválasztva"]`).waitFor();
}

for (const viewport of [PHONE, WIDE]) {
  test('Tálválogató: days planned by swiping reach the link to the cart at ' + viewport.width, async (t) => {
    const { page, photos } = await openLunch(t, { viewport });
    assert.equal(await page.locator('.tabs, .top').count(), 0, 'no tab bar and no header of the hub');
    assert.equal(await page.locator('#week option').count(), 2);
    await page.getByText('Étlap frissítve: ma', { exact: false }).waitFor();
    await page.getByRole('button', { name: 'Válogatás indítása' }).click();
    await planLunchDay(page);
    await pickLunch(page, 'Leves');
    await page.locator('.day-calories', { hasText: /^Ma \d+/ }).waitFor();
    assert.ok(photos.length > 0, 'the photos of the cards were asked for');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

    await lunchStep(page, 'Áttekintés');
    await page.getByRole('button', { name: 'Kosárhoz adás' }).click();
    const link = await page.locator('dialog[open] a.button.primary').getAttribute('href');
    const cart = JSON.parse(Buffer.from(link.split('#talvalogato=')[1], 'base64url').toString());
    assert.deepEqual(cart.lines.map(([day, , quantity]) => [day, quantity]), [[1, 1], [2, 1]]);
  });
}

test('Tálválogató: a card touched on its way out still counts', async (t) => {
  const { page } = await openLunch(t);
  await page.getByRole('button', { name: 'Válogatás indítása' }).click();
  await page.locator('.tray-add').getByRole('button', { name: 'Leves', exact: true }).click();
  await page.locator('.tray-row button', { hasText: 'Leves' }).first().click();
  const box = await page.locator('.swipe-card').boundingBox();
  await page.keyboard.press('ArrowRight');
  await pressLeaving(page, '.swipe-card', [box.x + box.width / 2, box.y + box.height / 2]);
  await page.locator('.custom-summary', { hasText: 'Leves' }).waitFor();
});

test('Tálválogató: on an Android phone the cart is filled in Firefox, by the script this app serves', async (t) => {
  const { page } = await openLunch(t);
  await page.evaluate(() => Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (Linux; Android 16) Chrome/150' }));
  await page.getByRole('button', { name: 'Válogatás indítása' }).click();
  await planLunchDay(page);
  await lunchStep(page, 'Áttekintés');
  await page.getByRole('button', { name: 'Kosárhoz adás' }).click();
  const dialog = page.locator('dialog[open]');
  /** What a link opens, which must be Firefox. */
  const inFirefox = async (name) => {
    const [, url, target] = (await dialog.getByRole('link', { name }).getAttribute('href')).match(/^intent:\/\/open\?url=([^#]+)#Intent;(.+);end$/);
    assert.equal(target, 'scheme=fenix;package=org.mozilla.firefox');
    return new URL(decodeURIComponent(url));
  };
  const menu = await inFirefox('Megnyitás Firefoxban');
  assert.equal(menu.origin, 'https://www.teletal.hu');
  assert.equal(JSON.parse(Buffer.from(menu.hash.split('=')[1], 'base64url').toString()).lines.length, 1);
  assert.equal(await dialog.locator('.bookmark-chip').count(), 0, 'no bookmark, which the phone cannot run');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  const script = await page.request.get((await inFirefox('Telepítsd a kosárszkriptet')).href);
  assert.match(script.headers()['content-type'], /javascript/);
  assert.match(await script.text(), /^\/\/ ==UserScript==/);
});

test('Tálválogató: a plan is kept in the hub without the details, for the next visit and other devices', async (t) => {
  const session = randomUUID();
  const { page, sent } = await openLunch(t, { session });
  await page.getByRole('button', { name: 'Válogatás indítása' }).click();
  const [saved] = await Promise.all([lunchSaved(page, 'lunch.plan.'), planLunchDay(page)]);
  assert.ok(saved.ok());

  // The computer, open next to the phone, then takes over what the phone planned since.
  const { page: computer, sent: fromComputer } = await openLunch(t, { session, viewport: WIDE });
  await computer.getByRole('button', { name: 'Folytatás' }).click();
  await computer.locator('.week-progress button[aria-label="Hétfő, étel kiválasztva"]').waitFor();
  await Promise.all([lunchSaved(page, 'lunch.plan.'), planLunchDay(page)]);
  await page.waitForTimeout(900);
  assert.equal(await computer.locator('.week-progress button[aria-label="Kedd, étel kiválasztva"]').count(), 0);
  await computer.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await computer.locator('.week-progress button[aria-label="Kedd, étel kiválasztva"]').waitFor();
  assert.deepEqual(fromComputer, [], 'looking saves nothing');

  const plans = sent.filter((m) => m.variables.key.startsWith('lunch.plan.'));
  assert.ok(plans.length > 0);
  assert.ok(!JSON.stringify(plans).includes('ingredients'));

  await page.getByRole('button', { name: 'Beállítások' }).click();
  await page.getByLabel('Heti költségkeret').check();
  await page.locator('#weekly-budget').fill('9000');
  await Promise.all([lunchSaved(page, 'lunch.settings'), page.getByRole('button', { name: 'Mentés' }).click()]);
  await page.reload();
  await page.locator('.filter-summary', { hasText: 'heti költségkeret' }).waitFor();
});

test('Tálválogató: a dish whose details fail can be asked for again', async (t) => {
  const { page } = await openLunch(t);
  await page.getByRole('button', { name: 'Válogatás indítása' }).click();
  await page.locator('.tray-add').getByRole('button', { name: 'Főétel', exact: true }).click();
  await page.locator('.tray-row button', { hasText: 'Főétel' }).first().click();
  const card = page.locator('.meal-card').first();
  await card.locator('.meal-ingredients').waitFor();
  await page.getByRole('button', { name: 'Passz' }).click();
  await card.getByText('A részletek nem töltődtek be.').waitFor();
  await page.getByRole('button', { name: 'Újra', exact: true }).click();
  await card.locator('.meal-ingredients').waitFor();
  assert.equal(await page.locator('.details-status').count(), 0);
});

test('Tálválogató: what cannot be loaded says so, and a plan that cannot be read is never saved over', async (t) => {
  const { page, sent } = await openLunch(t, { fail: ['Lunch'] });
  await page.getByText('A mentett terveidet nem sikerült betölteni.').waitFor();
  await page.context().addCookies([{ name: 'mock-fail', value: 'LunchMenu,SaveLunch', url: APP }]);
  await page.getByRole('button', { name: 'Újra' }).click();
  await page.getByRole('button', { name: 'Válogatás indítása' }).click();
  await page.getByText('Az étlapot nem sikerült betölteni.').waitFor();
  await page.getByText('A mentés nem sikerült.', { exact: false }).waitFor();
  await page.context().addCookies([{ name: 'mock-fail', value: '', url: APP }]);
  sent.length = 0;
  await page.getByRole('button', { name: 'Újra' }).click();
  // The next change saves what failed before.
  await Promise.all([lunchSaved(page, 'lunch.plan.'), pickLunch(page, 'Leves')]);
  assert.ok(sent.length > 0);
});

test('Tálválogató: the Home widget counts the planned days and opens it; closing leads back to Home as it was', async (t) => {
  const page = await openApp(t);
  page.setDefaultTimeout(5000);
  await page.context().route('https://www.teletal.hu/**', (route) => route.fulfill({ status: 204 }));
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Add Tálválogató' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByText('Home saved').waitFor();
  const tile = page.locator('.home [data-widget="sync.lunch"]');
  await tile.getByText('0 of 7 days').waitFor();
  const look = () => page.evaluate(() => [getComputedStyle(document.body).font, getComputedStyle(document.body).backgroundColor, document.documentElement.lang, document.querySelector('meta[name="theme-color"]').content]);
  const before = await look();

  await tile.click();
  await page.getByRole('button', { name: 'Válogatás indítása' }).click();
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'hu');
  await Promise.all([lunchSaved(page, 'lunch.plan.'), planLunchDay(page)]);
  await page.waitForTimeout(900);
  await page.getByRole('button', { name: 'Tálválogató bezárása' }).click();
  await page.waitForURL(APP + '/');
  await tile.getByText('1 of 7 days').waitFor();
  assert.deepEqual(await look(), before);
});

test('the Lunch widget shows the next lunch ordered, and opens the lunches, or a dish of it', async (t) => {
  const page = await openApp(t);
  page.setDefaultTimeout(5000);
  await page.context().route('https://www.teletal.hu/**', (route) => route.fulfill({ status: 204 }));
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Add Lunch' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByText('Home saved').waitFor();
  const widget = page.locator('.home [data-widget="food.lunch"]');
  await widget.getByText(/^(Today|Tomorrow)/).waitFor();
  assert.equal(await widget.locator('.r').count(), 2);
  await widget.locator('.rows a.r').first().click();
  await page.waitForURL((url) => url.pathname === '/food/lunches' && /^\d{4}-\d\d-\d\d\/Z1[01]$/.test(url.searchParams.get('lunch')));
  await page.getByRole('dialog').getByText('Ingredients').first().waitFor();
  await page.goto(APP);
  await widget.click({ position: { x: 4, y: 4 } });
  await page.waitForURL(APP + '/food/lunches');
});

test('Tálválogató says when it cannot run', async (t) => {
  const page = await openApp(t, { path: '/lunch', missing: ['foodTeletalWeeks'] });
  await page.getByText('Most nem érhető el', { exact: false }).waitFor();
});

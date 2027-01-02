// The plan of a shared trip for its guests: what the owner sees, without a login and with nothing to change. In the mock it is 6 May 2027,
// so the browser's clock says so, too.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { APP, openApp, openGuest, PHONE, WIDE } from './app.mjs';

const NOW = new Date('2027-05-06T08:10:00+02:00');
const form = (page) => page.getByRole('dialog', { name: 'Share the trip' });
const heading = (page, name) => page.getByRole('heading', { name, level: 1 });
const rows = (page) => page.locator('.plan-days a');
const isPressed = (button) => button.getAttribute('aria-pressed');

/** The owner on the trip, and its address for guests. */
async function share(t, id, query = '') {
  const owner = await openApp(t, { path: '/apps' });
  await owner.clock.setFixedTime(NOW);
  await owner.goto(`${APP}/trips/${id}${query}`);
  await owner.getByRole('button', { name: 'Share', exact: true }).click();
  await form(owner).getByRole('button', { name: 'Make the link' }).click();
  return { owner, url: await form(owner).getByRole('textbox', { name: 'The link' }).inputValue() };
}
async function visit(t, url, options) {
  const guest = await openGuest(t, url, options);
  await guest.page.clock.setFixedTime(NOW);
  await guest.page.goto(url);
  return guest;
}
async function download(page, button) {
  const [file] = await Promise.all([page.waitForEvent('download'), button.click()]);
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
}

for (const [name, viewport] of [['a phone', PHONE], ['a wide screen', WIDE]]) {
  test(`a guest on ${name} sees the plan and its days as the owner does, with nothing to change`, async (t) => {
    const { url } = await share(t, 'kettle-hill');
    const { page, asked } = await visit(t, url, { viewport });
    await heading(page, 'Over Kettle Hill').waitFor();
    assert.equal(await page.title(), 'Over Kettle Hill');
    await page.getByText('Two days on foot over the highest place of the trail. With Robin, in two cars. Stages 4 and 5 of The Lantern Way.').waitFor();
    assert.equal(await page.getByRole('link', { name: 'The Lantern Way' }).count(), 0, 'the trail is a page of the hub');
    assert.equal(await page.getByRole('button', { name: /^(Edit|Share|Shared|On my site)/ }).count(), 0);
    assert.equal(await page.getByRole('link', { name: /^(Adventures|Photos|Today)/ }).count(), 0);
    await page.locator('canvas.maplibregl-canvas').waitFor();
    assert.equal(await rows(page).count(), 2);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), viewport.width);

    await rows(page).first().click();
    await page.waitForURL(`${url}/day/1`);
    await heading(page, 'Quince to Kettle Hill').waitFor();
    assert.equal(await page.getByRole('list', { name: 'Warnings' }).getByRole('listitem').count(), 3);
    assert.equal(await page.getByRole('list', { name: 'Times' }).getByRole('listitem').count(), 7);
    assert.match(await page.getByRole('link', { name: /Google Maps/ }).getAttribute('href'), /^https:\/\/www\.google\.com\/maps\/dir\//);
    const file = await download(page, page.getByRole('button', { name: 'GPX file for the watch' }));
    assert.deepEqual([file.name, file.bytes.toString()], ['kettle-1.gpx', 'A made-up file body.\n']);
    const picture = page.getByRole('img', { name: 'The Sea of Fog' });
    await picture.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => document.querySelector('.plan-points img[alt="The Sea of Fog"]').naturalWidth > 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), viewport.width);

    await page.getByRole('link', { name: 'The next day' }).click();
    await heading(page, 'Kettle Hill to Copperton').waitFor();
    await page.goBack();
    await heading(page, 'Quince to Kettle Hill').waitFor();
    // a day has an address of its own, which can be sent on
    await page.reload();
    await heading(page, 'Quince to Kettle Hill').waitFor();
    await page.getByRole('link', { name: 'Over Kettle Hill' }).click();
    await heading(page, 'Over Kettle Hill').waitFor();
    const own = new URL(url).pathname;
    assert.deepEqual(asked.filter((path) => !path.startsWith(own) && !/^\/(src|packages|node_modules|@)/.test(path)), [], 'only what belongs to the address is asked for');
  });
}

test('a guest reads the to-dos and gets the GPX files, and nothing that is only the owner’s', async (t) => {
  const { url } = await share(t, 'lantern-coast');
  const { page } = await visit(t, url);
  await page.getByRole('heading', { name: 'To do' }).waitFor();
  assert.equal(await page.getByRole('checkbox').count(), 0);
  assert.ok((await page.getByRole('img', { name: 'Still to do' }).count()) > 0);
  await page.locator('summary').filter({ hasText: /^Done/ }).click();
  await page.getByRole('img', { name: 'Done', exact: true }).first().waitFor();
  assert.equal(await page.getByText(/Days off|Not taken over|Tell Claude/).count(), 0);
  const files = page.getByRole('list', { name: 'Files' }).getByRole('listitem');
  assert.equal(await files.getByText(/\.pdf/).count(), 0, 'a file that is no GPX stays with the owner');
  assert.equal((await download(page, files.last().getByRole('button'))).name, 'The coast, all six days.gpx');
});

test('a guest looks at the other version of a day, and the plan stays what it is', async (t) => {
  const { url } = await share(t, 'lantern-coast');
  const { page, asked } = await visit(t, `${url}/day/2`);
  const versions = page.getByRole('group', { name: 'Which plan' }).getByRole('button');
  await versions.first().waitFor();
  const [plan, other] = [versions.and(page.locator('[aria-pressed="true"]')), versions.and(page.locator('[aria-pressed="false"]'))];
  const [chosen, title] = [await plan.textContent(), await page.locator('h1').textContent()];
  assert.equal(await page.getByText(/^The plan is “/).count(), 0);
  const before = asked.length;
  await other.click();
  await page.getByText(`The plan is “${chosen}”. This is the other way it could go.`).waitFor();
  assert.equal(await plan.textContent() === chosen, false);
  assert.deepEqual(asked.slice(before).filter((path) => path.startsWith('/trip/')), [], 'nothing is sent');
  await page.getByRole('link', { name: 'The next day' }).click();
  await page.waitForURL(/\/day\/3$/);
  await page.getByRole('link', { name: 'The day before' }).click();
  await page.waitForURL(/\/day\/2$/);
  assert.deepEqual([await plan.textContent(), await page.locator('h1').textContent()], [chosen, title]);
  assert.equal(await isPressed(versions.filter({ hasText: chosen })), 'true');
});

test('a guest who comes back to an open page sees the plan as it is now, and nothing once sharing ended', async (t) => {
  const { owner, url } = await share(t, 'quince');
  const { page } = await visit(t, url);
  const comeBack = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  const todo = page.locator('.plan-todos li').filter({ hasText: 'Ask for a desk in Fernhollow' });
  await todo.getByRole('img', { name: 'Still to do' }).waitFor();
  await owner.goBack();
  await form(owner).waitFor({ state: 'detached' });
  await owner.getByRole('checkbox', { name: 'Ask for a desk in Fernhollow' }).click();
  await owner.locator('summary').filter({ hasText: /^Done/ }).waitFor();
  await comeBack();
  await page.locator('summary').filter({ hasText: /^Done/ }).click();
  await todo.getByRole('img', { name: 'Done', exact: true }).waitFor();

  await owner.getByRole('button', { name: 'Shared', exact: true }).click();
  await form(owner).getByRole('button', { name: 'Stop sharing…' }).click();
  await form(owner).getByRole('button', { name: 'Stop sharing', exact: true }).click();
  await form(owner).waitFor({ state: 'detached' });
  await comeBack();
  await page.getByRole('heading', { name: 'There is no trip here' }).waitFor();
});

test('once the trip is over the same link shows what was done, also at the address of a day', async (t) => {
  const { owner, url } = await share(t, 'geese');
  await form(owner).getByText(/^Everyone with this link sees the trip\./).waitFor();
  const { page } = await visit(t, `${url}/day/2`);
  await page.getByRole('region', { name: 'Day 2', exact: true }).getByText('Wind from behind all day.').waitFor();
  assert.equal(await page.locator('.plan').count(), 0);
});

test('a guest is told when a file or the pictures could not be loaded', async (t) => {
  const { url } = await share(t, 'kettle-hill');
  const { page } = await openGuest(t, url);
  await page.route(/\/(files\/\w+|sights)$/, (route) => route.fulfill({ status: 503 }));
  await page.goto(`${url}/day/1`);
  await page.getByRole('alert').getByText('The pictures of the sights could not be loaded.').waitFor();
  await page.getByRole('button', { name: 'GPX file for the watch' }).click();
  await page.getByRole('alert').getByText('The file could not be loaded.').waitFor();
});

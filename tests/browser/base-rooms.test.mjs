// Base's rooms: which ones the tower has, in which order, and that it works with any of them.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { APP, openApp, PHONE, WIDE } from './app.mjs';
import { openAndReplayAll } from './base.mjs';

/** The rooms between the control room and the basement, from the top down. */
const ROOMS = ['brain', 'activities', 'mail', 'morning', 'library', 'cinema', 'anime', 'gaming', 'bills', 'inventory'];
const towerRooms = (page) =>
  page.locator('#svg .room').evaluateAll((all, known) => all.map((room) => room.dataset.key).filter((key) => known.includes(key)), ROOMS);
const editedRooms = (page) => page.locator('[data-room]').evaluateAll((all) => all.map((tile) => tile.dataset.room));
async function editRooms(page) {
  await page.getByRole('button', { name: 'Edit rooms' }).click();
  await page.getByRole('button', { name: 'Save' }).waitFor();
}

for (const [size, viewport] of [['phone', PHONE], ['desktop', WIDE]]) {
  test(`Base: rooms are removed, dragged, added and saved for all devices, on the ${size}`, async (t) => {
    const session = randomUUID();
    const page = await openApp(t, { session, path: '/base', viewport });
    page.setDefaultTimeout(5000);
    assert.deepEqual(await towerRooms(page), ROOMS);
    await editRooms(page);
    await page.getByRole('button', { name: 'Remove Library' }).click();
    await page.getByRole('button', { name: 'Remove Activities' }).click();
    await page.getByText('Empty', { exact: true }).waitFor();
    // Drag Cinema above the Brain lab.
    const grip = await page.getByRole('button', { name: 'Drag Cinema' }).boundingBox();
    const top = await page.locator('[data-room="brain"]').boundingBox();
    await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
    await page.mouse.down();
    await page.mouse.move(top.x + top.width / 2, top.y + top.height / 2, { steps: 12 });
    await page.mouse.up();
    await page.getByRole('button', { name: 'Add Library' }).click();
    const expected = ['cinema', 'brain', 'mail', 'morning', 'anime', 'gaming', 'bills', 'inventory', 'library'];
    assert.deepEqual(await editedRooms(page), expected);

    await page.getByRole('button', { name: 'Save' }).click();
    await page.getByText('Rooms saved').waitFor();
    assert.deepEqual(await towerRooms(page), expected);
    assert.equal(await page.locator('.empty-room').count(), 2, 'beside the Cinema and the Library');

    const other = await openApp(t, { session, path: '/base' });
    await other.locator('#svg').waitFor();
    assert.deepEqual(await towerRooms(other), expected);
  });
}

test('Base: a half room held over a whole one stays where it went', async (t) => {
  const page = await openApp(t, { path: '/base' });
  page.setDefaultTimeout(5000);
  await editRooms(page);
  const middle = async (locator) => {
    const { x, y, width, height } = await locator.boundingBox();
    return [x + width / 2, y + height / 2];
  };
  const [x, y] = await middle(page.locator('[data-room="brain"]'));
  await page.mouse.move(...(await middle(page.getByRole('button', { name: 'Drag Mailroom' }))));
  await page.mouse.down();
  await page.mouse.move(x, y, { steps: 10 });
  const seen = [];
  for (let i = 0; i < 6; i++) {
    await page.mouse.move(x + (i % 2), y);
    seen.push((await editedRooms(page)).slice(0, 3).join());
  }
  assert.deepEqual([...new Set(seen)], ['mail,brain,activities']);
  // Back over its own old place and up again: the same tile can be passed again.
  await page.mouse.move(...(await middle(page.locator('[data-room="activities"]'))), { steps: 10 });
  assert.notEqual((await editedRooms(page))[0], 'mail');
  await page.mouse.move(x, y, { steps: 10 });
  assert.equal((await editedRooms(page))[0], 'mail');
  await page.mouse.up();
});

test('Base: a whole room dragged up past half ones moves floor by floor, and nothing else wobbles', async (t) => {
  const page = await openApp(t, { path: '/base' });
  page.setDefaultTimeout(5000);
  await editRooms(page);
  const middle = async (locator) => {
    const { x, y, width, height } = await locator.boundingBox();
    return [x + width / 2, y + height / 2];
  };
  const [x, start] = await middle(page.getByRole('button', { name: 'Drag Activities' }));
  const [, bottom] = await middle(page.locator('[data-room="inventory"]'));
  const [, top] = await middle(page.locator('[data-room="brain"]'));
  await page.mouse.move(x, start);
  await page.mouse.down();
  await page.mouse.move(x, bottom, { steps: 20 });
  assert.equal((await editedRooms(page)).at(-1), 'activities');
  const orders = [];
  for (let y = bottom; y >= top; y -= 6) {
    await page.mouse.move(x, y);
    const order = (await editedRooms(page)).join();
    if (order !== orders.at(-1)) orders.push(order);
  }
  await page.mouse.move(x, top);
  await page.mouse.up();
  assert.equal(new Set(orders).size, orders.length, 'no order comes back');
  assert.ok(orders.length <= 6, `${orders.length - 1} moves for five floors`);
  assert.deepEqual(await editedRooms(page), ['activities', ...ROOMS.filter((room) => room !== 'activities')]);
});

test('Base: Cancel drops the changes, and the default tower comes back', async (t) => {
  const page = await openApp(t, { path: '/base' });
  page.setDefaultTimeout(5000);
  await editRooms(page);
  await page.getByRole('button', { name: 'Remove Cinema' }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.locator('#svg').waitFor();
  assert.deepEqual(await towerRooms(page), ROOMS);
  await editRooms(page);
  await page.getByRole('button', { name: 'Remove Cinema' }).click();
  await page.getByRole('button', { name: 'Back to the default tower' }).click();
  assert.deepEqual(await editedRooms(page), ROOMS);
  await page.getByText('Every room is in the tower.').waitFor();
});

test('Base: what cannot be saved is said, and nothing saved is overwritten unread', async (t) => {
  const failing = await openApp(t, { path: '/base', fail: ['SaveBaseRooms'] });
  failing.setDefaultTimeout(5000);
  await editRooms(failing);
  await failing.getByRole('button', { name: 'Remove Cinema' }).click();
  await failing.getByRole('button', { name: 'Save' }).click();
  await failing.getByRole('alert').getByText(/Could not save/).waitFor();
  assert.ok(!(await editedRooms(failing)).includes('cinema'), 'the changes are still there');

  const unread = await openApp(t, { path: '/base', fail: ['BaseRooms'] });
  await editRooms(unread);
  await unread.getByRole('alert').getByText(/Could not read which rooms/).waitFor();
  assert.ok(await unread.getByRole('button', { name: 'Save' }).isDisabled());

  const without = await openApp(t, { path: '/base', missing: ['preferences'] });
  await editRooms(without);
  await without.getByRole('alert').getByText(/preferences app is not running/).waitFor();
  assert.ok(await without.getByRole('button', { name: 'Save' }).isDisabled());
});

for (const [name, rooms] of [
  ['no rooms', []],
  ['one half room', ['mail']],
  ['all rooms from the bottom up', [...ROOMS].reverse()],
  ['only rooms that others send to', ['bills', 'inventory', 'cinema']],
]) {
  test(`Base with ${name}: a minute of events, every room and every replay`, async (t) => {
    // Without the preferences app the arrangement on the device counts.
    const page = await openApp(t, { missing: ['preferences'] });
    page.setDefaultTimeout(5000);
    await page.evaluate((keys) => localStorage.setItem('base.rooms', JSON.stringify({ rooms: keys })), rooms);
    await page.clock.install();
    await page.goto(APP + '/base');
    await page.locator('#svg').waitFor();
    assert.deepEqual(await towerRooms(page), rooms);
    const said = new Set();
    for (let second = 0; second < 60; second += 4) {
      await page.clock.runFor(4000);
      said.add(await page.locator('#event').textContent());
    }
    assert.ok(said.size > 4, `the tower goes on: ${said.size} events`);
    assert.ok((await page.locator('#packets > g').count()) <= 6, 'the lights arrive');

    // What needs attention opens, also when the rooms that use it are not there.
    await page.getByRole('button', { name: /issues$/ }).click();
    await page.locator('.issue', { hasText: 'Garmin' }).click();
    await page.locator('#dialog-body').getByText('Used by: Activities, Health').waitFor();
    await page.locator('#close').click();
    const { silent } = await openAndReplayAll(page);
    assert.deepEqual(silent, []);
  });
}

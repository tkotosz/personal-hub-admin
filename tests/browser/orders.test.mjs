// Orders: the Home widget, the lists, an order from the locker to the inventory, and what the owner says about one.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { APP, homeWidgets, noScreenError, openApp, PHONE, recordMutations, WIDE } from './app.mjs';

const dialog = (page) => page.getByRole('dialog');
const thing = (page, name) => dialog(page).getByRole('group', { name });
const button = (page, name) => page.getByRole('button', { name, exact: true });
/** The shops of a list, once it is there: the address changes before the orders are read. */
const rows = async (page, list) => {
  const region = page.getByRole('region', { name: list });
  await region.waitFor();
  return region.locator('.r b').allTextContents();
};

test('Home: the Orders widget is added, says what waits, and a row opens its order', async (t) => {
  const page = await openApp(t);
  await button(page, 'Edit').click();
  await button(page, 'Add Orders').click();
  await button(page, 'Save').click();
  await page.getByText('Home saved').waitFor();
  assert.ok((await homeWidgets(page)).includes('inventory.orders'));
  const widget = page.locator('[data-widget="inventory.orders"]');
  await widget.getByText('4 on the way · 1 to put away · 1 mail to read').waitFor();
  assert.deepEqual(await widget.locator('.r b').allTextContents(), ['Lantern & Kettle', 'Paper Boat Books', 'Nut & Bolt', 'Example Bikes', 'Example Bikes Ltd.']);
  await widget.getByText('code 482913 · Locker at the Old Mill').waitFor();
  await widget.getByText('Paper Boat Books').click();
  await page.waitForURL(/\/orders\/books$/);
  await page.getByRole('region', { name: 'Parcel' }).getByText('482913').waitFor();
  assert.equal(await page.getByRole('link', { name: /Open at the courier/ }).getAttribute('href'), 'https://foxpost.hu/csomagkovetes/?code=CLFOX0000000001');
});

test('orders: to put away and on the way, the earlier ones, and none', async (t) => {
  const page = await openApp(t, { path: '/apps' });
  await page.getByRole('link', { name: 'Orders' }).click();
  await page.waitForURL(/\/orders$/);
  assert.deepEqual(await rows(page, 'To put away'), ['Lantern & Kettle']);
  assert.deepEqual(await rows(page, 'On the way'), ['Paper Boat Books', 'Nut & Bolt', 'Example Bikes', 'Example Bikes Ltd.']);
  await page.getByText('1 mail is still to be read').waitFor();
  await button(page, 'Earlier').click();
  await page.waitForURL(/\/orders\?show=earlier$/);
  await page.getByText('never came').waitFor();
  await page.getByText('Enamel mug').click();
  await page.waitForURL(/\/orders\/mug$/);
  assert.equal(await button(page, 'Open it again').count(), 0, 'one with a purchase stays closed');
  await page.getByRole('link', { name: 'Open it in the inventory' }).click();
  await page.waitForURL(/\/inventory\?purchase=p1$/);

  const without = await openApp(t, { path: '/orders', session: 'orders-none' });
  await without.getByText('Nothing is on its way.').waitFor();
  await without.goto(`${APP}/orders/gone`);
  await without.getByText('There is no such order.').waitFor();
});

test('an order that arrived is put away from the ticked list', async (t) => {
  const page = await openApp(t, { path: '/orders/books' });
  const sent = recordMutations(page);
  await button(page, 'Arrived').click();
  await dialog(page).getByRole('button', { name: 'Put away 1 thing' }).waitFor();
  await button(page, 'Close').click();
  await page.getByText('to put away', { exact: true }).waitFor();
  assert.deepEqual(sent, [{ name: 'MarkOrderArrived', variables: { id: 'books' } }]);

  await page.goto(`${APP}/orders/kettle`);
  await button(page, 'Put away').click();
  assert.equal(await thing(page, 'Descaler, 6 tablets').getByRole('checkbox').isChecked(), false, 'what gets used up is not ticked');
  await thing(page, 'Wool socks').getByRole('checkbox').uncheck();
  await thing(page, 'Copper kettle, 2 l').getByText(/^Kitchen · 24\s990 HUF$/).waitFor();
  await button(page, 'Change Copper kettle, 2 l').click();
  await thing(page, 'Copper kettle, 2 l').getByLabel('Warranty, months').fill('24');
  await thing(page, 'Copper kettle, 2 l').getByLabel('Name').fill('Kettle');
  await button(page, 'Add a thing').click();
  await thing(page, 'New thing').getByLabel('Name').fill('Tray');
  sent.length = 0;
  await dialog(page).getByRole('button', { name: 'Put away 2 things' }).click();
  await page.getByRole('status').getByText('Put away.').waitFor();
  await page.getByRole('link', { name: 'Open it in the inventory' }).waitFor();
  assert.deepEqual(sent, [
    {
      name: 'PutAwayOrder',
      variables: {
        input: {
          orderId: 'kettle',
          restToCome: false,
          items: [
            { line: 0, item: { name: 'Kettle', quantity: 1, category: 'Kitchen', price: { amount: '24990', currency: 'HUF' }, warrantyMonths: 24 } },
            { line: null, item: { name: 'Tray', quantity: 1, category: null, price: null } },
          ],
        },
      },
    },
  ]);
  await page.goto(`${APP}/orders`);
  await page.getByRole('region', { name: 'On the way' }).waitFor();
  assert.deepEqual(await rows(page, 'To put away'), ['Paper Boat Books']);
});

test('a part of an order is put away, and the rest is waited for', async (t) => {
  const page = await openApp(t, { path: '/orders/kettle' });
  await button(page, 'Put away').click();
  await thing(page, 'Wool socks').getByRole('checkbox').uncheck();
  await dialog(page).getByLabel('More of this order is still to come').check();
  await dialog(page).getByRole('button', { name: 'Put away 1 thing' }).click();
  await page.getByRole('status').getByText('The rest is waited for.').waitFor();
  await page.getByText('in the inventory', { exact: true }).waitFor();
  await button(page, 'Arrived').click();
  // it opens once the order is saved as arrived
  await dialog(page).waitFor();
  assert.deepEqual(await dialog(page).getByRole('group').evaluateAll((all) => all.map((g) => g.ariaLabel)), ['Descaler, 6 tablets', 'Wool socks']);
});

test("a courier's parcel is given to its order, whose address takes the place of its own", async (t) => {
  const page = await openApp(t, { path: '/orders' });
  await page.getByText('Example Bikes Ltd.').click();
  await page.getByText(/^first heard of /).waitFor();
  assert.equal(await page.locator('.card').evaluateAll((all) => all.filter((card) => card.textContent === '').length), 0, 'no empty box');
  await page.getByRole('region', { name: 'Which order is it?' }).getByRole('button', { name: /Rear rack \+1/ }).click();
  await page.waitForURL(/\/orders\/rack$/);
  await page.getByRole('heading', { name: 'Example Bikes', exact: true }).waitFor();
  assert.equal(await page.getByRole('region', { name: 'Parcel' }).count(), 2);
  await page.getByRole('link', { name: 'Orders' }).first().click();
  await page.waitForURL(/\/orders$/);
  assert.deepEqual(await rows(page, 'On the way'), ['Paper Boat Books', 'Nut & Bolt', 'Example Bikes']);
});

test('an order is added by hand, corrected, closed and opened again', async (t) => {
  const page = await openApp(t);
  await button(page, 'Quick add').click();
  await dialog(page).getByRole('button', { name: /^Order/ }).click();
  await page.waitForURL(/\/orders\?new$/);
  await dialog(page).getByLabel('Shop').fill('Example Market');
  await dialog(page).getByLabel('What you ordered, one a line').fill('Garden chair\nCushion');
  await dialog(page).getByLabel('Total').fill('a lot');
  await button(page, 'Add').last().click();
  await dialog(page).getByText('An amount is a number with at most two decimals.').waitFor();
  await dialog(page).getByLabel('Total').fill('');
  await button(page, 'Add').last().click();
  await page.waitForURL(/\/orders\/[\w-]{36}$/);
  await page.getByText('Cushion').waitFor();
  await page.getByText('Added by hand, no mail told of it.').waitFor();

  await button(page, 'Change').click();
  await dialog(page).getByLabel('Total').fill('12 000');
  await button(page, 'Save').click();
  await page.getByRole('status').getByText('Saved.').waitFor();
  await page.getByText(/^12\s000 HUF$/).waitFor();

  await button(page, 'Never came').click();
  await button(page, 'Keep waiting').click();
  await button(page, 'Never came').click();
  await button(page, 'Close it').click();
  await page.getByText('never came', { exact: true }).waitFor();
  await button(page, 'Open it again').click();
  await button(page, 'Arrived').waitFor();
});

test('orders: a failing service says so, and a hub without orders offers none', async (t) => {
  const failing = await openApp(t, { path: '/orders', fail: ['PendingOrders'] });
  await failing.getByRole('alert').getByRole('button', { name: 'Retry' }).waitFor();

  const before = await openApp(t, { path: '/apps', missing: ['pendingOrders'] });
  await button(before, 'Quick add').click();
  await dialog(before).getByRole('button', { name: /^Inventory item/ }).waitFor();
  assert.equal(await dialog(before).getByRole('button', { name: /^Order/ }).count(), 0);
});

test('orders fit a phone and a wide screen', async (t) => {
  for (const viewport of [PHONE, WIDE]) {
    const page = await openApp(t, { viewport, path: '/orders' });
    for (const path of ['/orders', '/orders/books', '/orders/kettle', '/orders/stray']) {
      await page.goto(APP + path);
      await page.locator('.card').first().waitFor();
      await noScreenError(page, path);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${path} is not wider than ${viewport.width}px`);
    }
  }
});

// Kits: the list with what each weighs, a kit by kind, by bag and by variant, its things changed, its frame edited, and the scale.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { APP, noScreenError, openApp, PHONE, recordMutations, WIDE } from './app.mjs';

const dialog = (page) => page.getByRole('dialog');
const button = (page, name) => page.getByRole('button', { name, exact: true });
const region = (page, name) => page.getByRole('region', { name, exact: true });
/** The things of a group or a bag, once it is there: after Save the form stays until the kit is saved. */
const names = async (page, name) => {
  await region(page, name).waitFor();
  return region(page, name).locator('.r b').allTextContents();
};
/** Changes the kit as someone else would, such as Claude: the page knows nothing of it. */
const changeElsewhere = (page, id, change) =>
  page.evaluate(
    async ([id, change]) => {
      const ask = async (query, variables) => (await (await fetch('/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) })).json()).data;
      const { inventoryKit: kit } = await ask('query ($id: ID!) { inventoryKit(id: $id) { version name text variants facts { name value } bags { name liters item { id } } groups { name lines { item { id } name brand model weight { grams from } quantity bag part variant isWorn isPrivate note } } } }', { id });
      const lineOf = ({ item, name, brand, model, weight, part, ...more }) => (item === null ? { name, brand, model, weight, ...more } : { itemId: item.id, part, ...(part === null ? {} : { weight }), ...more });
      const groups = kit.groups.map(({ name, lines }) => ({ name, lines: lines.map(lineOf) }));
      if (change === 'a thing before the others') groups.unshift({ name: 'Papers', lines: [{ name: 'Map' }] });
      if (change === 'another number of mugs') groups.flatMap(({ lines }) => lines).find(({ itemId }) => itemId === 'mug').quantity = 5;
      const input = { name: kit.name, text: kit.text, variants: kit.variants, facts: kit.facts, bags: kit.bags.map(({ name, liters, item }) => ({ name, liters, itemId: item?.id ?? null })), groups };
      const { saveKit } = await ask('mutation ($id: ID!, $version: Int!, $input: InventoryKitInput!) { saveKit(id: $id, version: $version, input: $input) { userErrors { message } } }', { id, version: kit.version, input });
      if (saveKit.userErrors.length > 0) throw new Error(saveKit.userErrors[0].message);
    },
    [id, change],
  );
const chip = (page, group, name) => page.getByRole('group', { name: group }).getByRole('button', { name, exact: true });

test('kits: a tab of the inventory, with what each weighs', async (t) => {
  const page = await openApp(t, { path: '/inventory' });
  await chip(page, 'Part', 'Kits').click();
  await page.waitForURL(/\/inventory\/kits$/);
  const camp = page.getByRole('link', { name: /Camping by bike/ });
  await camp.getByText('Summer 2.57 kg + · Winter 2.69 kg +').waitFor();
  await page.getByRole('link', { name: /The gravel bike/ }).getByText('9.80 kg').waitFor();
  await page.getByRole('link', { name: /Hiking/ }).getByText('nothing in it yet').waitFor();
  await camp.click();
  await page.waitForURL(/\/inventory\/kits\/camp$/);
  await page.getByText('10 things · 210 g worn · 3 not weighed').waitFor();
});

test('a kit: by kind and by bag, for summer and winter, and a thing leads back to the same look', async (t) => {
  const page = await openApp(t, { path: '/inventory/kits' });
  await page.getByRole('link', { name: /Camping by bike/ }).click();
  await region(page, 'Sleeping').waitFor();
  assert.deepEqual(await names(page, 'Clothes'), ['Rain jacket']);
  await chip(page, 'For', 'Winter').click();
  assert.deepEqual(await names(page, 'Clothes'), ['Rain jacket', 'Warm gloves', 'Spare socks ×2']);
  await chip(page, 'Sorted', 'By bag').click();
  assert.deepEqual(await names(page, 'Left side'), ['Tent (poles)', 'Sleeping mat', 'Stove', 'Enamel mug ×2']);
  assert.deepEqual(await names(page, 'In no bag'), ['Coffee and sugar', 'Rain jacket', 'Warm gloves']);
  await page.waitForURL(/\?by=bag&for=Winter$/);
  await region(page, 'Left side').getByText('Stove').click();
  await dialog(page).getByRole('link', { name: 'Open in the inventory' }).click();
  await page.waitForURL(/\/inventory\?item=stove$/);
  await page.getByText('295 g, from the maker').waitFor();
  assert.equal(await page.evaluate(() => history.state.isOver ?? false), false);
  await page.getByText('295 g, from the maker').waitFor();
  await page.getByRole('link', { name: 'Camping by bike' }).waitFor();
  await page.goBack();
  await region(page, 'In no bag').getByText('Warm gloves').waitFor();
  await page.goBack();
  await page.waitForURL((url) => !url.pathname.startsWith('/inventory/kits/camp'));
});

test('a kit: one thing after the other is added, from the inventory and in words', async (t) => {
  const page = await openApp(t, { path: '/inventory/kits/empty' });
  await page.getByText('Nothing is in it yet.').waitFor();
  await button(page, 'Add a thing').click();
  await dialog(page).getByLabel('Find a thing').fill('drizzle');
  await dialog(page).getByRole('button', { name: /^Rain jacket/ }).click();
  await dialog(page).getByLabel('Group').fill('Clothes');
  await dialog(page).getByLabel(/^Worn/).check();
  await button(dialog(page), 'Add').click();
  await dialog(page).getByText('Rain jacket is in it. What else?').waitFor();
  await dialog(page).getByLabel('Find a thing').fill('Sandwich');
  await dialog(page).getByText('Nothing of that name is in the inventory.').waitFor();
  await dialog(page).getByRole('button', { name: '“Sandwich” in words only' }).click();
  await dialog(page).getByLabel('Quantity').fill('2');
  await dialog(page).getByLabel('Weight of one, in grams').fill('0,2 kg');
  await button(dialog(page), 'Add').click();
  await dialog(page).getByText('Sandwich is in it. What else?').waitFor();
  await button(dialog(page), 'Close').click();
  assert.deepEqual(await names(page, 'Clothes'), ['Rain jacket', 'Sandwich ×2']);
  await page.getByText('2 things · 210 g worn').waitFor();
  assert.equal(await page.locator('.kit-total .number').textContent(), '400 g');
});

test('a kit: an item twice is refused, one that is gone is replaced, a thing changes its group, another goes', async (t) => {
  const page = await openApp(t, { path: '/inventory/kits/camp' });
  await button(page, 'Add a thing').click();
  await dialog(page).getByLabel('Find a thing').fill('stove');
  await dialog(page).getByRole('button', { name: /^Stove.*in it already/ }).click();
  await button(dialog(page), 'Add').click();
  await dialog(page).getByRole('alert').getByText(/in the kit already/).waitFor();
  await button(dialog(page), 'Close').click();

  await region(page, 'Tools').getByText('no longer have it').click();
  await dialog(page).getByText(/You no longer have it/).waitFor();
  await button(dialog(page), 'Another thing instead').click();
  await dialog(page).getByLabel('Find a thing').fill('N2');
  await dialog(page).getByRole('button', { name: /^Head lamp/ }).click();
  await button(dialog(page), 'Save').click();
  await dialog(page).waitFor({ state: 'detached' });
  assert.equal(await page.getByText('no longer have it').count(), 0);
  await region(page, 'Tools').getByText('64 g').waitFor();

  await region(page, 'Kitchen').getByText('Coffee and sugar').click();
  await dialog(page).getByLabel('Group').fill('Food');
  await button(dialog(page), 'Save').click();
  await region(page, 'Food').getByText('Coffee and sugar').waitFor();
  await region(page, 'Food').getByText('Coffee and sugar').click();
  await button(dialog(page), 'Take it out').click();
  await region(page, 'Food').getByText('Nothing in it.').waitFor();
});

test('a kit: a bag gets another name, a thing is dragged to another group, and a new variant is there', async (t) => {
  const page = await openApp(t, { viewport: WIDE, path: '/inventory/kits/camp' });
  await button(page, 'Edit').click();
  await page.getByLabel('Name of bag 2').fill('Right side');
  await button(page, 'Add a variant').click();
  await page.getByLabel('Name of variant 3').fill('Rain');
  await button(page, 'Move Tools up').click();
  const grip = page.getByRole('button', { name: 'Drag Stove' });
  await grip.scrollIntoViewIfNeeded();
  const [from, to] = [await grip.boundingBox(), await page.getByText('Sleeping bag', { exact: true }).boundingBox()];
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, to.y + to.height / 2, { steps: 12 });
  await page.mouse.up();
  await button(page, 'Save').click();
  await page.waitForURL(/\/inventory\/kits\/camp$/);
  assert.ok((await names(page, 'Sleeping')).includes('Stove'));
  assert.deepEqual(await page.locator('.kit-section h2').allTextContents(), ['Sleeping', 'Kitchen', 'Tools', 'Clothes']);
  await chip(page, 'For', 'Rain').waitFor();
  await chip(page, 'Sorted', 'By bag').click();
  assert.deepEqual(await names(page, 'Right side'), ['Tent (poles)', 'Stove', 'Sleeping mat', 'Enamel mug ×2']);
});

test('a kit changed elsewhere: one thing is changed in the kit as it is now, or not when that thing is another now', async (t) => {
  const page = await openApp(t, { path: '/inventory/kits/camp' });
  await region(page, 'Kitchen').getByText('Coffee and sugar').click();
  await changeElsewhere(page, 'camp', 'a thing before the others');
  await dialog(page).getByLabel('Quantity').fill('3');
  await button(dialog(page), 'Save').click();
  await dialog(page).waitFor({ state: 'detached' });
  assert.deepEqual(await names(page, 'Papers'), ['Map']);
  assert.deepEqual(await names(page, 'Kitchen'), ['Stove', 'Enamel mug ×2', 'Coffee and sugar ×3']);

  await region(page, 'Kitchen').getByText('Enamel mug').click();
  await changeElsewhere(page, 'camp', 'another number of mugs');
  await dialog(page).getByLabel('Note').fill('the blue ones');
  await button(dialog(page), 'Save').click();
  await dialog(page).getByRole('alert').getByText(/changed or taken out elsewhere/).waitFor();
  assert.equal(await dialog(page).getByLabel('Note').inputValue(), 'the blue ones');
  await page.goBack();
  await region(page, 'Kitchen').getByText('Enamel mug ×5').waitFor();
  assert.equal(await page.getByRole('alert').count(), 0);

  await region(page, 'Kitchen').getByText('Stove').click();
  let answer;
  await page.route('**/graphql', async (route) => {
    if (route.request().postDataJSON().query.includes('SaveKit')) await new Promise((resolve) => (answer = resolve));
    await route.continue();
  });
  await button(dialog(page), 'Take it out').click();
  await page.goBack();
  await region(page, 'Kitchen').getByText('Coffee and sugar').click();
  await dialog(page).getByLabel('Note').fill('typed meanwhile');
  answer();
  await region(page, 'Kitchen').getByText('Stove').waitFor({ state: 'detached' });
  assert.equal(await dialog(page).getByLabel('Note').inputValue(), 'typed meanwhile');
});

test('a kit changed elsewhere while its frame is edited: nothing is saved over it', async (t) => {
  const page = await openApp(t, { path: '/inventory/kits/camp' });
  await button(page, 'Edit').click();
  await page.getByLabel('About it').fill('Three nights');
  await changeElsewhere(page, 'camp', 'a thing before the others');
  await button(page, 'Save').click();
  await page.getByText(/The kit was changed elsewhere/).waitFor();
  assert.equal(await page.getByLabel('About it').inputValue(), 'Three nights');
  assert.ok(await button(page, 'Save').isDisabled());
  await button(page, 'Start again from how it is now').click();
  assert.equal(await page.getByLabel('About it').inputValue(), 'Two nights in a tent, with coffee in the morning.');
  await page.getByLabel('About it').fill('Four nights');
  await button(page, 'Save').click();
  await page.getByText('Four nights').waitFor();
  assert.deepEqual(await names(page, 'Papers'), ['Map']);
});

test('a kit: Back closes what lies over it, what is typed is not lost by accident, and nothing half typed is saved', async (t) => {
  const page = await openApp(t, { path: '/inventory/kits/camp' });
  await region(page, 'Kitchen').getByText('Stove').click();
  await dialog(page).waitFor();
  await page.goBack();
  await dialog(page).waitFor({ state: 'detached' });
  await page.waitForURL(/\/inventory\/kits\/camp$/);

  const sent = recordMutations(page);
  await region(page, 'Kitchen').getByText('Coffee and sugar').click();
  await dialog(page).getByLabel('Weight of one, in grams').fill('1.200');
  await button(dialog(page), 'Save').click();
  assert.match(await dialog(page).getByLabel('Weight of one, in grams').evaluate((input) => input.validationMessage), /^From 1 g to 1000 kg/);
  await button(dialog(page), 'Close').click();

  await button(page, 'Edit').click();
  await button(page, 'Which one?').first().click();
  await dialog(page).waitFor();
  await page.goBack();
  await dialog(page).waitFor({ state: 'detached' });
  await page.getByLabel('Value of Nights').fill('');
  await button(page, 'Save').click();
  assert.ok(await page.getByLabel('Value of Nights').evaluate((input) => input.validity.valueMissing));
  assert.deepEqual(sent, []);

  await page.goBack();
  await region(page, 'Kitchen').waitFor();
  await button(page, 'Edit').click();
  await page.getByText(/your changes from before/).waitFor();
  assert.equal(await page.getByLabel('Value of Nights').inputValue(), '');
  const asked = [];
  page.on('dialog', (question) => {
    asked.push(question.type());
    void (asked.length === 1 ? question.dismiss() : question.accept());
  });
  await button(page, 'Cancel').click();
  assert.match(page.url(), /\?edit$/);
  await button(page, 'Cancel').click();
  await page.waitForURL(/\/inventory\/kits\/camp$/);
  assert.deepEqual(asked, ['confirm', 'confirm']);
  await button(page, 'Edit').click();
  assert.equal(await page.getByLabel('Value of Nights').inputValue(), '2');
});

test('the scale: one thing after the other, for the item or for the line', async (t) => {
  const page = await openApp(t, { path: '/inventory/kits' });
  const sent = recordMutations(page);
  await page.getByRole('link', { name: 'Put 4 things on the scale' }).click();
  await page.getByRole('heading', { name: 'Sleeping mat' }).waitFor();
  await page.getByLabel('Grams').fill('420');
  await page.keyboard.press('Enter');
  await page.getByText('Sleeping mat: 420 g').waitFor();
  await page.getByRole('heading', { name: 'Coffee and sugar' }).waitFor();
  await page.getByLabel('Grams').fill('150');
  await button(page, 'Save').click();
  await page.getByText('Coffee and sugar: 150 g').waitFor();
  await page.getByRole('heading', { name: 'Warm gloves' }).waitFor();
  await button(page, 'Skip').click();
  await page.getByRole('heading', { name: 'Cash' }).waitFor();
  await page.getByText('the last one').waitFor();
  assert.deepEqual(sent.map(({ name }) => name), ['UpdateItem', 'SaveKit']);
  assert.deepEqual(sent[0].variables, { id: 'mat', input: { weight: { grams: 420, from: 'SCALE' } } });
  await button(page, "The maker's (8)").click();
  await page.getByText('Its maker says 290 g.').waitFor();
  await page.getByRole('link', { name: '‹ Kits' }).click();
  await page.getByText('Summer 3.14 kg +').waitFor();
});

test('an item: its weight, its official page and a sentence are saved', async (t) => {
  const page = await openApp(t, { path: '/inventory?item=stove' });
  const sent = recordMutations(page);
  assert.equal(await page.getByRole('link', { name: 'example.com ↗' }).getAttribute('href'), 'https://www.example.com/pocket-stove');
  await button(page, 'Change').click();
  assert.equal(await dialog(page).getByLabel('Weight of one, in grams').inputValue(), '295');
  await dialog(page).getByLabel('Weight of one, in grams').fill('305');
  await dialog(page).getByLabel('The weight is').selectOption('weighed at home');
  await button(dialog(page), 'Save').click();
  await page.getByText('305 g, weighed').waitFor();
  assert.deepEqual(sent[0].variables, { id: 'stove', input: { weight: { grams: 305, from: 'SCALE' } } });
});

test('kits: a new one, deleted again; none; a failing service; and a hub without them', async (t) => {
  const page = await openApp(t, { path: '/inventory/kits', session: 'kits-none' });
  await page.getByText(/^No kits yet/).waitFor();
  await button(page, 'Add').click();
  await dialog(page).getByLabel('Name').fill('Day trip');
  await button(dialog(page), 'Add').click();
  await page.getByRole('heading', { name: 'Day trip' }).waitFor();
  await button(page, 'Delete the kit').click();
  await button(page, 'Delete').click();
  await page.getByText(/^No kits yet/).waitFor();

  const failing = await openApp(t, { path: '/inventory/kits/camp', fail: ['InventoryKit'] });
  await failing.getByRole('alert').getByRole('button', { name: 'Retry' }).waitFor();

  const before = await openApp(t, { path: '/inventory', missing: ['inventoryKits'] });
  await chip(before, 'Part', 'Purchases').waitFor();
  assert.equal(await chip(before, 'Part', 'Kits').count(), 0);
});

test('kits fit a phone and a wide screen', async (t) => {
  for (const viewport of [PHONE, WIDE]) {
    const page = await openApp(t, { viewport, path: '/inventory/kits' });
    for (const path of ['/inventory/kits', '/inventory/kits/camp', '/inventory/kits/camp?by=bag', '/inventory/kits/gravel', '/inventory/kits/camp?edit', '/inventory/kits?weigh']) {
      await page.goto(APP + path);
      await page.locator('.kit-card, .kit-total, .kit-edit, .on-scale').first().waitFor();
      await noScreenError(page, path);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${path} is not wider than ${viewport.width}px`);
    }
  }
});

// The Food page: a day with its meals, telling and changing one, and the owner's table of foods.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { noScreenError, openApp, recordMutations } from './app.mjs';

const region = (page, name) => page.getByRole('region', { name, exact: true });

test('a breakfast is told with the usual meal, changed and forgotten', async (t) => {
  const page = await openApp(t, { path: '/food' });
  const sent = recordMutations(page);
  await region(page, 'Eaten').getByText(/^Breakfast, lunch and dinner not entered yet$/).waitFor();
  await region(page, 'Lunch').getByText('Ordered, not eaten yet.').waitFor();

  await page.getByRole('button', { name: 'Add breakfast' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('button', { name: /^Usual breakfast/ }).click();
  await sheet.getByRole('searchbox', { name: 'Find a food' }).fill('tojas');
  await sheet.getByRole('button', { name: /^Egg/ }).click();
  await sheet.getByLabel('Amount of Egg').fill('2');
  await sheet.getByRole('button', { name: 'Save 474 kcal' }).click();
  await region(page, 'Breakfast').getByText('474 kcal').waitFor();
  await region(page, 'Eaten').getByText('Lunch and dinner not entered yet').waitFor();
  assert.deepEqual(sent[0].variables.input.lines, [{ usualMealId: 'usual', amount: 1 }, { foodId: 'egg', amount: 2 }]);

  await page.getByRole('button', { name: 'Change breakfast' }).click();
  await sheet.getByRole('button', { name: /^Usual breakfast/ }).click();
  assert.equal(await sheet.getByLabel('Amount of Usual breakfast').inputValue(), '2');
  await sheet.getByRole('button', { name: 'Remove Egg' }).click();
  await sheet.getByLabel('What it was').fill('Pancake');
  await sheet.getByLabel('Calories', { exact: true }).fill('310');
  await sheet.getByRole('button', { name: 'Add', exact: true }).click();
  await sheet.getByRole('button', { name: 'Save 938 kcal' }).click();
  await region(page, 'Breakfast').getByText('Pancake').waitFor();
  await region(page, 'Breakfast').getByText('2 × Usual breakfast', { exact: true }).waitFor();

  await page.getByRole('button', { name: 'Change breakfast' }).click();
  await sheet.getByRole('button', { name: 'Not entered' }).click();
  await region(page, 'Breakfast').getByText('Not entered yet.').waitFor();
  await noScreenError(page, 'food');
});

test('the ordered lunch counts once it was eaten, and can be taken back', async (t) => {
  const page = await openApp(t, { path: '/food' });
  const sent = recordMutations(page);
  await region(page, 'Eaten').getByText('0 kcal', { exact: true }).waitFor();
  await region(page, 'Lunch').getByRole('button', { name: 'Ate it' }).click();
  await region(page, 'Eaten').getByText('Breakfast and dinner not entered yet').waitFor();
  assert.equal(await region(page, 'Lunch').getByText('Ordered, not eaten yet.').count(), 0);
  assert.equal(await region(page, 'Eaten').getByText('0 kcal', { exact: true }).count(), 0);
  const { lines } = sent[0].variables.input;
  assert.ok(lines.length > 0 && lines.every(({ dishCode, amount }) => dishCode && amount === 1), JSON.stringify(lines));

  await page.getByRole('button', { name: 'Change lunch' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Not eaten yet' }).click();
  await region(page, 'Lunch').getByRole('button', { name: 'Ate it' }).waitFor();
  await noScreenError(page, 'food');
});

test('half of the ordered lunch, then not eaten yet; a dinner skipped', async (t) => {
  const page = await openApp(t, { path: '/food' });
  await page.getByRole('button', { name: 'Change lunch' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByLabel(/^Amount of/).first().fill('0,5');
  await sheet.getByRole('button', { name: /^Save/ }).click();
  await region(page, 'Lunch').getByText('half a portion').waitFor();
  await page.getByRole('button', { name: 'Change lunch' }).click();
  await sheet.getByRole('button', { name: 'Not eaten yet' }).click();
  await region(page, 'Lunch').getByText('Ordered, not eaten yet.').waitFor();

  await region(page, 'Dinner').getByRole('button', { name: 'Nothing eaten' }).click();
  await region(page, 'Dinner').getByText('Nothing eaten', { exact: true }).waitFor();
  await region(page, 'Eaten').getByText('Breakfast and lunch not entered yet').waitFor();
});

test('the days before and after: a day to come has only its order', async (t) => {
  const page = await openApp(t, { path: '/food' });
  await page.getByRole('button', { name: 'The day after' }).click();
  await page.waitForURL(/\/food\?day=\d{4}-\d\d-\d\d$/);
  await region(page, 'Ordered').getByText('2 portions').waitFor();
  assert.equal(await region(page, 'Breakfast').count(), 0);
  await page.getByRole('button', { name: 'The day before' }).click();
  await page.waitForURL(/\/food$/);
  await page.getByRole('button', { name: 'The day before' }).click();
  await region(page, 'Dinner').getByText('3 pieces').waitFor();
  await region(page, 'Lunch').getByText('As ordered').waitFor();
  assert.equal(await region(page, 'Eaten').getByText(/not entered/).count(), 0);
});

test('the goal moves the target, on its page and on the day', async (t) => {
  const page = await openApp(t, { path: '/food/goal' });
  await region(page, 'Target').getByText('2,350 kcal', { exact: true }).waitFor();
  await region(page, 'Weight').getByText(/kg in 4 weeks$/).waitFor();
  await page.getByLabel(/^Goal/).fill('-300');
  await region(page, 'Target').getByText('2,050 kcal', { exact: true }).waitFor();
  await region(page, 'Target').getByText('300 fewer than you burn: about 0.3 kg a week less').waitFor();
  await page.getByRole('button', { name: 'Save the goal' }).click();
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent === 'Save the goal' && b.disabled));

  await page.getByRole('button', { name: 'Day', exact: true }).click();
  await region(page, 'Eaten').getByText('2,050 kcal', { exact: true }).waitFor();
  await region(page, 'Eaten').getByText(/^eaten, [\d,]+ kcal (left|over)$/).waitFor();
  await region(page, 'Eaten').getByText('burned so far').waitFor();
  await page.getByRole('button', { name: 'The day before' }).click();
  await region(page, 'Dinner').getByText('3 pieces').waitFor();
  assert.equal(await region(page, 'Eaten').getByText(/burned/).count(), 0, 'the watch was off');
  await noScreenError(page, 'goal');
});

test('a week: its days, what lunch cost, and the way to a day', async (t) => {
  const page = await openApp(t, { path: '/food/weeks' });
  await region(page, 'Week').getByText(/lunch(es)? ordered$/).waitFor();
  assert.equal(await region(page, 'Days').getByRole('button').count(), 7);
  await region(page, 'Weeks before').getByText(/Ft in all$/).waitFor();
  await page.getByRole('button', { name: 'Calories a day' }).click();
  await region(page, 'Weeks before').getByText('Of the days with every meal entered').waitFor();
  await page.getByRole('button', { name: 'The week before' }).click();
  await page.waitForURL(/\/food\/weeks\?week=\d{4}-\d\d-\d\d$/);
  await region(page, 'Days').getByRole('button').last().click();
  await page.waitForURL(/\/food\?day=\d{4}-\d\d-\d\d$/);
  await region(page, 'Eaten').waitFor();
  await noScreenError(page, 'weeks');
});

test('a food is added, corrected and removed, and made part of a usual meal', async (t) => {
  const page = await openApp(t, { path: '/food/table' });
  await page.getByRole('button', { name: 'New food' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByLabel('Name', { exact: true }).fill('Egg');
  await sheet.getByLabel('Values are for').selectOption('PIECE');
  await sheet.getByLabel('Calories').fill('95');
  await sheet.getByLabel('Where the values come from').fill('the label');
  await sheet.getByRole('button', { name: 'Save' }).click();
  await sheet.getByText('Egg is in the table already.').waitFor();
  await sheet.getByLabel('Name', { exact: true }).fill('Banana');
  await sheet.getByRole('button', { name: 'Save' }).click();
  await region(page, 'Foods').getByText('95 kcal / a piece').waitFor();

  await page.getByRole('button', { name: 'New usual meal' }).click();
  await sheet.getByLabel('Name').fill('Snack at the desk');
  await sheet.getByLabel('Add a food').selectOption({ label: 'Banana' });
  await sheet.getByRole('button', { name: 'Save 95 kcal' }).click();
  await region(page, 'Usual meals').getByText('Banana 1 piece').waitFor();

  await region(page, 'Foods').getByRole('button', { name: /^Banana/ }).click();
  await sheet.getByRole('button', { name: 'Remove' }).click();
  await sheet.getByRole('button', { name: 'Remove it' }).click();
  await sheet.getByText('It is part of a usual meal.').waitFor();
  await sheet.getByRole('button', { name: 'Close' }).click();
  await noScreenError(page, 'foods');
});

test('a lunch is found by a course, opened, and leads to its day', async (t) => {
  const page = await openApp(t, { path: '/food/lunches' });
  const list = region(page, 'Lunches');
  const rows = list.locator('.rows .r');
  await rows.first().waitFor();
  assert.equal(await rows.count(), 30);
  await list.getByRole('button', { name: 'Show more' }).click();
  await rows.nth(30).waitFor();
  assert.equal(await rows.count(), 60);

  await list.getByRole('searchbox').fill('no such thing');
  await list.getByText('No lunch has these words.').waitFor();
  await list.getByRole('searchbox').fill('LAZAC zoldseg');
  await rows.first().waitFor();
  // the mock knows nothing of some dishes
  const known = rows.filter({ hasText: 'kcal' }).first();
  for (const text of await rows.allTextContents()) assert.match(text, /lazac/i);
  await known.click();
  await page.waitForURL(/\/food\/lunches\?lunch=\d{4}-\d\d-\d\d\/Z1[01]$/);
  const sheet = page.getByRole('dialog');
  await sheet.getByText('21.5 g protein, 40 g carbohydrate, 12 g fat').first().waitFor();
  await sheet.getByText('Ingredients').first().waitFor();
  await sheet.getByRole('button', { name: 'Close' }).click();
  await sheet.waitFor({ state: 'detached' });
  assert.equal(await list.getByRole('searchbox').inputValue(), 'LAZAC zoldseg', 'the words stay');
  await known.click();
  await sheet.getByRole('button', { name: 'Open the day' }).click();
  await page.waitForURL(/\/food\?day=/);
  await noScreenError(page, 'food');
});

test("a dish of the day opens its details; one that was never ordered says so", async (t) => {
  const page = await openApp(t, { path: '/food' });
  await region(page, 'Lunch').locator('.rows .r').first().click();
  const sheet = page.getByRole('dialog');
  await sheet.getByText('Allergens').first().waitFor();
  await sheet.getByRole('button', { name: 'Close' }).click();
  await region(page, 'Lunch').getByRole('button', { name: 'Ate it' }).click();
  await region(page, 'Lunch').getByText('1 portion').first().click();
  await sheet.getByText('Allergens').first().waitFor();
  await page.goto(new URL('/food/lunches?lunch=2027-01-05/X9', page.url()).href);
  await sheet.getByText('Nothing with the code X9 was ordered for').waitFor();
});

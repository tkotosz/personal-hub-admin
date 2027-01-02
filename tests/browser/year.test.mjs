// The year of Adventures: its sum and days off, the calendar, the trips to come, what is next to do, and trips made of ideas.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { APP, noScreenError, ON_THE_COAST, openApp, PHONE, recordMutations, WIDE } from './app.mjs';

const part = (page, name) => page.getByRole('region', { name, exact: true });
const sum = (page) => page.locator('.year-sum').textContent();
const open = (t, more) => openApp(t, { path: '/adventures', now: ON_THE_COAST, ...more });
/** The days of a month with this mark, as their numbers. */
const marked = (page, month, mark) => page.getByRole('group', { name: month, exact: true }).locator(`.year-day.${mark}`).allTextContents();
const todo = (page, what) => part(page, 'Next to do').getByRole('checkbox', { name: what });
const daysOff = (page, trip) => part(page, 'Next to do').getByRole('checkbox', { name: trip });

test('the year: its sum, the trip that is on, and the trips to come', async (t) => {
  const page = await open(t, { viewport: WIDE });
  assert.match(await sum(page), /^7 trips, about 340 km, 13 of 25 days off\.12 days left for the rest of the year\. Christmas \(20 to 31 December\) would take 6 more\.$/);
  await page.getByRole('link', { name: /^Under way, day 3 of 6\s*The Lantern Coast\s*4 to 9 May · / }).waitFor();
  const planned = part(page, 'Planned');
  assert.deepEqual(await planned.locator('.year-about > b').allTextContents(), ['Down the Quince River', 'Over Kettle Hill', 'Marmalade Hills', 'To Tin Bridge and back', 'New Year in the Fog']);
  await planned.getByText('the first one in 12 weeks').waitFor();
  await planned.getByRole('link', { name: /^31 Jul\s*to 8 Aug\s*Down the Quince River.*By the middle of May: Ask for 2 to 4 August off.*Huts · 3 days off$/ }).waitFor();
  await planned.getByRole('link', { name: /^21 – 22\s*August.*Over Kettle Hill.*Stages 4 and 5 · Hut · no day off$/ }).waitFor();
  await planned.getByRole('link', { name: /^8 – 11\s*October, perhaps/ }).waitFor();
  await planned.getByRole('link', { name: /Tin Bridge/ }).click();
  await page.waitForURL(/\/trips\/tin-bridge$/);
});

test('the year: trips, days off, free weekends and public holidays in the calendar', async (t) => {
  const page = await open(t, { viewport: WIDE });
  assert.deepEqual([await marked(page, 'May', 'on'), await marked(page, 'May', 'off'), await marked(page, 'May', 'now')], [['4', '5', '6', '7', '8', '9'], ['4', '5', '6', '7'], ['6']]);
  assert.deepEqual(await marked(page, 'May', 'free'), ['15', '16', '22', '23', '29', '30'], 'not before today, and not where a trip is');
  assert.deepEqual([await marked(page, 'March', 'holiday'), await marked(page, 'May', 'holiday')], [['15', '26', '29'], ['1', '17']], 'Good Friday, Easter Monday and Whit Monday, too');
  assert.deepEqual([await marked(page, 'August', 'off'), await marked(page, 'August', 'work')], [['2', '3', '4'], ['5', '6']]);
  assert.deepEqual(await marked(page, 'October', 'perhaps'), ['8', '9', '10', '11', '22', '23', '24', '25'], 'the other dates as well');
  // a day stands out with its trip, here and in the list
  const may = page.getByRole('group', { name: 'August', exact: true });
  await may.getByText('7', { exact: true }).hover();
  await page.locator('.year-trip.lit').getByText('Down the Quince River').waitFor();
  assert.equal(await may.getByText('7', { exact: true }).getAttribute('href'), '/trips/quince/day/8');
  assert.equal(await page.getByRole('group', { name: 'April', exact: true }).getByText('3', { exact: true }).getAttribute('href'), '/trips/geese', 'one that is over is read as a whole');
});

test('the year on a phone: four months at a time, from this one on', async (t) => {
  const page = await open(t);
  const months = page.getByRole('group', { name: 'Months' });
  assert.deepEqual(await months.getByRole('button').allTextContents(), ['May – Aug', 'Sep – Dec']);
  const december = page.getByRole('group', { name: 'December', exact: true });
  const isInView = () => december.evaluate((one) => one.getBoundingClientRect().right <= innerWidth);
  assert.equal(await isInView(), false);
  await months.getByRole('button', { name: 'Sep – Dec' }).click();
  await months.locator('[aria-pressed="true"]', { hasText: 'Sep – Dec' }).waitFor();
  await page.waitForTimeout(500);
  assert.equal(await isInView(), true);
  assert.equal(await page.getByRole('group', { name: 'January', exact: true }).count(), 0, 'what is over is left out');
  await page.getByRole('button', { name: 'New trail' }).click();
  await page.getByRole('dialog', { name: 'New trail' }).waitFor();
});

test('another year: how many days off it has is asked for once, and can be changed', async (t) => {
  const page = await open(t);
  await page.getByRole('group', { name: 'Year' }).getByRole('link', { name: '2028' }).click();
  await page.waitForURL(/\/adventures\?year=2028$/);
  await page.getByText('1 trip, 0 days off.').waitFor();
  assert.equal(await page.locator('.year-next').count(), 0, 'the next trip stands on the page of this year');
  const sent = recordMutations(page);
  await page.getByLabel('How many days off do you have in 2028?').fill('27');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByText('27 days left for the rest of the year.').waitFor();
  assert.equal(await page.getByLabel('How many days off').count(), 0);
  await page.getByRole('button', { name: '27 days off in 2028, change it' }).click();
  await page.getByLabel('How many days off').fill('28');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByText('28 days left for the rest of the year.').waitFor();
  assert.deepEqual(sent.map(({ name, variables }) => [name, Object.values(variables)]), [['SetDaysOffAllowance', [2028, 27]], ['SetDaysOffAllowance', [2028, 28]]]);
  await page.goBack();
  await page.waitForURL(/\/adventures$/);
  await page.getByText('7 trips').waitFor();
  // nobody asks about one that is over
  await page.getByRole('group', { name: 'Year' }).getByRole('link', { name: '2026' }).click();
  await page.getByText('4 trips').waitFor();
  assert.equal(await page.getByLabel('How many days off').count(), 0);
});

test('next to do: one is ticked, and taken back when the hub does not keep it', async (t) => {
  const page = await open(t);
  const sent = recordMutations(page);
  assert.equal(await part(page, 'Next to do').getByRole('listitem').count(), 4);
  await part(page, 'Next to do').getByRole('button', { name: 'All 7, by date' }).click();
  assert.equal(await part(page, 'Next to do').getByRole('listitem').count(), 7);
  await todo(page, 'Buy a gas canister').check();
  await page.waitForLoadState('networkidle');
  assert.ok(await todo(page, 'Buy a gas canister').isChecked(), 'it stays, so that a slip can be taken back');
  assert.deepEqual(sent.map(({ name, variables }) => [name, Object.values(variables)]), [['TickTripTodo', ['lantern-coast', 'stove', true]]]);
  await page.reload();
  await todo(page, 'Ask whether the 11:30 boat goes').waitFor();
  assert.equal(await todo(page, 'Buy a gas canister').count(), 0);

  const failing = await open(t, { fail: ['TickTripTodo'] });
  await todo(failing, 'Buy a gas canister').click();
  await failing.getByRole('alert').waitFor();
  assert.equal(await todo(failing, 'Buy a gas canister').isChecked(), false);
});

test('next to do: the days off are ticked trip by trip', async (t) => {
  const page = await open(t, { viewport: WIDE });
  const sent = recordMutations(page);
  await part(page, 'Next to do').getByText('Ask for your days off: 4 of 12 approved').waitFor();
  assert.ok(await daysOff(page, /^4 to 7 May\s*The Lantern Coast/).isChecked());
  for (const trip of [/^2 to 4 August\s*Down the Quince River/, /^8 and 11 October\s*Marmalade Hills/, /^29 to 31 December\s*New Year in the Fog/]) await daysOff(page, trip).check();
  await page.getByText('Ask for your days off: 12 of 12 approved').waitFor();
  await page.waitForLoadState('networkidle');
  assert.deepEqual(sent.map(({ variables }) => JSON.stringify(variables).includes('"areDaysOffApproved":true')), [true, true, true]);
  await page.reload();
  await todo(page, 'Buy a gas canister').waitFor();
  assert.equal(await page.getByText('Ask for your days off').count(), 0, 'nothing is left to ask for');
});

test('a trip is moved to its other dates, and could be moved back', async (t) => {
  const page = await open(t);
  const hills = part(page, 'Planned').locator('.year-trip', { hasText: 'Marmalade Hills' });
  await hills.getByText('Or 22 to 25 October: Two weeks later, when it rains.').waitFor();
  await hills.getByRole('button', { name: 'Move it there' }).click();
  await hills.getByText('22 – 25').waitFor();
  await hills.getByText('Or 8 to 11 October').waitFor();
  await hills.getByRole('button', { name: 'Move it there' }).click();
  await hills.getByText('8 – 11', { exact: true }).waitFor();
  await hills.getByText('Or 22 to 25 October').waitFor();
});

test('other dates that have begun are not offered any more, in the year or on the trip', async (t) => {
  const page = await open(t, { viewport: WIDE });
  await part(page, 'Planned').locator('.year-trip', { hasText: 'Marmalade Hills' }).getByRole('button', { name: 'Move it there' }).click();
  await page.getByText('Or 8 to 11 October').waitFor();
  await page.clock.setFixedTime(new Date('2027-10-13T08:10:00'));
  await page.reload();
  await part(page, 'Planned').getByText('the first one in 9 days').waitFor();
  assert.equal(await page.getByRole('button', { name: 'Move it there' }).count(), 0);
  assert.deepEqual(await marked(page, 'October', 'perhaps'), ['22', '23', '24', '25']);
  await page.goto(`${APP}/trips/marmalade`);
  await page.getByText('22 to 25 October 2027').waitFor();
  assert.equal(await page.getByRole('button', { name: 'Move it there' }).count(), 0);
});

test('days off that were approved are asked for again once the trip has other dates', async (t) => {
  const page = await open(t, { viewport: WIDE });
  await daysOff(page, /^8 and 11 October\s*Marmalade Hills/).check();
  await page.getByText('Ask for your days off: 6 of 12 approved').waitFor();
  const sent = recordMutations(page);
  await part(page, 'Planned').locator('.year-trip', { hasText: 'Marmalade Hills' }).getByRole('button', { name: 'Move it there' }).click();
  await page.getByText('Ask for your days off: 4 of 12 approved').waitFor();
  assert.equal(await daysOff(page, /^22 and 25 October\s*Marmalade Hills/).isChecked(), false);

  // the same when the dates are changed in the form of the trip
  await page.goto(`${APP}/trips/lantern-coast`);
  const approved = (days) => page.getByRole('checkbox', { name: `Days off approved: ${days}`, includeHidden: true });
  assert.ok(await approved('4 to 7 May').isChecked());
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('First day').fill('2027-05-05');
  await page.getByLabel('Last day').fill('2027-05-10');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  assert.equal(await approved('5 to 8 May').isChecked(), false);
  assert.ok(!JSON.stringify(sent).includes('areDaysOffApproved'), 'the service does it');
});

test('a trip that is part of its trail has no card of its own; when the trails can not tell, it has', async (t) => {
  const cards = (page) => part(page, 'Under way and finished');
  const page = await open(t);
  await cards(page).getByRole('link', { name: /^Three Geese Weekend/ }).waitFor();
  await cards(page).getByRole('link', { name: /^The Lantern Way/ }).waitFor();
  assert.equal(await cards(page).getByText('Past Owl Rock').count(), 0);
  const failing = await open(t, { fail: ['TrailOutings'] });
  await cards(failing).getByRole('link', { name: /^Past Owl Rock/ }).waitFor();
});

test('Someday: an idea becomes a trip, with dates that are only a possibility', async (t) => {
  const page = await open(t);
  const sent = recordMutations(page);
  const someday = part(page, 'Someday');
  await someday.getByRole('link', { name: 'The other 10 ideas you saved' }).waitFor();
  await someday.getByRole('button', { name: 'Plan it: The Copper Kettle Road' }).click();
  const form = page.getByRole('dialog', { name: 'Plan The Copper Kettle Road' });
  assert.equal(await form.getByRole('textbox', { name: 'Name' }).inputValue(), 'The Copper Kettle Road');
  await form.getByLabel('First day').fill('2027-09-10');
  await form.getByLabel('Last day').fill('2027-09-14');
  await form.getByLabel('Time zone of the trip').selectOption('Europe/Paris');
  assert.equal(await form.getByLabel('The dates are settled').isChecked(), false);
  await form.getByRole('button', { name: 'Make the trip' }).click();
  await page.waitForURL(/\/trips\/[\w-]{36}$/);
  assert.deepEqual(sent, [{ name: 'CreateTrip', variables: { input: { name: 'The Copper Kettle Road', from: '2027-09-10', to: '2027-09-14', timeZone: 'Europe/Paris', ideaIds: ['copper'], areDatesSettled: false } } }]);
  await page.goto(`${APP}/adventures`);
  await part(page, 'Planned').getByRole('link', { name: /^10 – 14\s*September, perhaps\s*The Copper Kettle Road/ }).waitFor();
});

test('the year without trips, without ideas, and without its service', async (t) => {
  const page = await open(t, { session: 'trips-none' });
  assert.match(await sum(page), /^No trips yet, 0 of 25 days off\./);
  assert.equal(await part(page, 'Planned').count() + (await part(page, 'Next to do').count()), 0);
  const without = await open(t, { missing: ['spots'] });
  await part(without, 'Planned').waitFor();
  assert.equal(await part(without, 'Someday').count(), 0);
  const noIdeas = await open(t, { fail: ['Spots'] });
  await part(noIdeas, 'Planned').waitFor();
  await noIdeas.context().clearCookies({ name: 'mock-fail' });
  await noIdeas.getByRole('alert').filter({ hasText: 'The ideas are missing' }).getByRole('button', { name: 'Retry' }).click();
  await part(noIdeas, 'Someday').getByRole('link', { name: 'The other 10 ideas you saved' }).waitFor();
  assert.equal(await noIdeas.getByRole('alert').count(), 0);
  const failing = await open(t, { fail: ['TripYear'] });
  await failing.getByRole('alert').getByRole('button', { name: 'Retry' }).waitFor();
  await part(failing, 'Under way and finished').getByRole('link', { name: /^The Duck Round/ }).waitFor();
});

test('the year fits the screen, on the phone and wide', async (t) => {
  for (const viewport of [PHONE, WIDE]) {
    const page = await open(t, { viewport });
    await noScreenError(page, `the year at ${viewport.width}px`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `nothing wider than ${viewport.width}px`);
    assert.equal(await page.getByRole('button', { name: 'New trail' }).count(), 1, 'the button is there once');
  }
});

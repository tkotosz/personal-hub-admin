// Reminders, notifications and the journal.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { APP, noScreenError, openApp, recordMutations } from './app.mjs';

test('reminder page: its facts, Done, the reminder\'s own snooze, another time, and Cancel', async (t) => {
  const page = await openApp(t);
  const sent = recordMutations(page);
  await page.goto(APP + '/automations/reminders/r1');
  await page.getByRole('heading', { name: 'Lunch' }).waitFor();
  await page.getByText('The day before, 18:00').waitFor();
  await page.getByText('1 hour before').waitFor();
  await page.getByText('Yes: asks again until answered').waitFor();
  await page.getByRole('button', { name: 'Snooze 1 hour' }).click();
  await page.getByText(/^Snoozed until /).waitFor();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].name, 'SnoozeAutomationReminder');
  assert.match(sent[0].variables.occurrence, /@3$/);
  const until = Date.parse(sent[0].variables.until);
  assert.ok(Math.abs(until - Date.now() - 3600000) < 60000, 'one hour from now');
  await page.getByRole('button', { name: 'Pick a time' }).click();
  await page.getByLabel('Time', { exact: true }).fill('2031-01-02T09:30');
  await page.getByRole('dialog').getByRole('button', { name: 'Snooze' }).click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  assert.equal(sent[1].name, 'SnoozeAutomationReminder');
  assert.match(sent[1].variables.occurrence, /@4$/, 'acts on the occurrence the last answer gave');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.getByText('This reminder is done: nothing more to do.').waitFor();
  assert.equal(sent[2].name, 'DoneAutomationReminder');
  await page.goto(APP + '/automations/reminders/r1');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('button', { name: 'Cancel the reminder' }).click();
  await page.getByText('Canceled.').waitFor();
  assert.equal(sent.at(-1).name, 'CancelAutomationReminder');
});

test('reminders: the next day of each, by when it is; further ahead on asking', async (t) => {
  const page = await openApp(t, { path: '/reminders' });
  const names = (group) => page.getByLabel(group, { exact: true }).locator('.t > b').allInnerTexts();
  await page.getByLabel('Overdue').getByText('2 days over').waitFor();
  assert.deepEqual(await names('Overdue'), ['Send the meter readings']);
  assert.deepEqual(await names('Today'), ['Water the plants']);
  assert.deepEqual(await names('Next 7 days'), ['Stretch', "Robin's birthday"], 'a daily one once, on its next open day');
  assert.match(await page.getByLabel('Next 7 days').innerText(), /every day[^]*every year · turns 40/);
  assert.equal(await page.getByText('Car inspection').count(), 1);
  assert.equal(await page.getByText('Renew the passport').count(), 0);
  await page.getByRole('button', { name: 'Look further ahead' }).click();
  await page.getByText('Renew the passport').waitFor();
  assert.equal(await page.getByText('Stretch').count(), 1);
  await page.getByText('Water the plants').click();
  await page.waitForURL(/\/automations\/reminders\/plants$/);
  await page.getByRole('link', { name: 'Reminders' }).click();
  await page.waitForURL(/\/reminders$/);
});

test('an old link to a matter leads to the reminders', async (t) => {
  const page = await openApp(t, { path: '/matters/m1' });
  await page.getByRole('heading', { name: 'Reminders' }).waitFor();
  await page.getByText('Water the plants').waitFor();
});

test('Quick add: a new reminder, then on the list', async (t) => {
  const page = await openApp(t);
  const sent = recordMutations(page);
  await page.getByRole('button', { name: 'Quick add' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Reminder/ }).click();
  await page.waitForURL(/\/reminders\?new$/);
  const form = page.getByRole('dialog', { name: 'New reminder' });
  await form.getByLabel('Title').fill('Dentist');
  await form.getByLabel('Day', { exact: true }).fill('2031-03-15');
  await form.getByLabel('Time (empty: all day)').fill('10:30');
  await form.getByLabel('Alerts').selectOption('event');
  await form.getByText('The day before, 18:00 · 1 hour before').waitFor();
  await form.getByLabel('Repeats').selectOption('yearly');
  await form.getByRole('button', { name: 'Add' }).click();
  await page.waitForURL(/\/automations\/reminders\/made-/);
  await page.getByRole('heading', { name: 'Dentist' }).waitFor();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].name, 'CreateAutomationReminder');
  assert.match(sent[0].variables.key, /^[0-9a-f-]{36}$/);
  assert.deepEqual(sent[0].variables.definition, { title: 'Dentist', date: '2031-03-15', repeat: '15 3 *', time: '10:30', type: 'event' });
});

test('reminder page: Edit changes what was touched and keeps the rest', async (t) => {
  const page = await openApp(t, { path: '/automations/reminders/birthday' });
  const sent = recordMutations(page);
  await page.getByText('By itself, when the day is over').waitFor();
  await page.getByText('turns 40').waitFor();
  await page.getByRole('button', { name: 'Edit' }).click();
  const form = page.getByRole('dialog', { name: 'Edit reminder' });
  assert.equal(await form.getByLabel('Repeats').inputValue(), 'yearly');
  assert.equal(await form.getByLabel('Alerts').inputValue(), 'event');
  await form.getByLabel('Title').fill("Robin's party");
  await form.getByLabel('Ask again every hour until answered').check();
  await form.getByRole('button', { name: 'Save' }).click();
  await page.getByText('Saved.').waitFor();
  await page.getByRole('heading', { name: "Robin's party" }).waitFor();
  assert.equal(sent.length, 1);
  assert.match(sent[0].variables.occurrence, /@3$/);
  const { definition } = sent[0].variables;
  assert.equal(definition.title, "Robin's party");
  assert.equal(definition.sticky, true);
  assert.equal(definition.closesItself, true);
  assert.equal(definition.context, 'brain:owner/robin');
  assert.match(definition.repeat, /^\d+ \d+ \*$/);
});

test('reminder done link: marks it done once on opening, says so, links to the reminder', async (t) => {
  const page = await openApp(t);
  const sent = recordMutations(page);
  await page.goto(APP + '/automations/reminders/r1/done?occurrence=2026-12-22%403');
  await page.getByText('Marked done: Lunch.').waitFor();
  await page.waitForLoadState('networkidle');
  assert.deepEqual(sent, [{ name: 'DoneAutomationReminder', variables: { id: 'r1', occurrence: '2026-12-22@3', fromNotification: true } }], 'one mutation, with the decoded occurrence, from a notification');
  await page.getByRole('link', { name: 'Open the reminder' }).click();
  await page.waitForURL(/\/automations\/reminders\/r1$/);
});

test('reminder done link: a stale occurrence is refused in words', async (t) => {
  const page = await openApp(t);
  await page.goto(APP + '/automations/reminders/r1/done?occurrence=2026-12-22%40stale');
  await page.getByText(/Nothing was changed\. Missing, closed or stale occurrence\./).waitFor();
  assert.equal(await page.getByText('Marked done').count(), 0);
  await page.getByRole('link', { name: 'Open the reminder' }).waitFor();
});

test('reminder snooze link: snoozes for the duration once, says until when; a bad duration only says so', async (t) => {
  const page = await openApp(t);
  const sent = recordMutations(page);
  await page.goto(APP + '/automations/reminders/r1/snooze?occurrence=2026-12-22%403&for=15m');
  await page.getByText(/Snoozed: Lunch, until /).waitFor();
  await page.waitForLoadState('networkidle');
  assert.equal(sent.length, 1);
  assert.ok(Math.abs(Date.parse(sent[0].variables.until) - Date.now() - 900000) < 60000, 'fifteen minutes from now');
  await page.getByRole('link', { name: 'Snooze for another time' }).waitFor();

  for (const bad of ['1w', 'soon', '']) {
    await page.goto(APP + `/automations/reminders/r1/snooze?occurrence=2026-12-22%403&for=${bad}`);
    await page.getByText('is not a length of time').waitFor();
  }
  await page.waitForLoadState('networkidle');
  assert.equal(sent.length, 1, 'no mutation for a bad duration');

  await page.goto(APP + '/automations/reminders/r1/snooze?occurrence=2026-12-22%40stale&for=1h');
  await page.getByText(/Nothing was changed\. Missing, closed or stale occurrence\./).waitFor();
});

test('notifications: one that has gone is deleted from its sheet, then the history is cleared', async (t) => {
  const page = await openApp(t, { path: '/notifications' });
  const rows = page.locator('.card.list > button.r');
  await rows.first().waitFor();
  const before = await rows.count();
  let deleted = false;
  for (let i = 0; i < before && !deleted; i++) {
    await rows.nth(i).click();
    const sheet = page.getByRole('dialog');
    const remove = sheet.getByRole('button', { name: 'Delete', exact: true });
    if ((await remove.count()) === 0) {
      // still waiting to go: not offered
      await sheet.getByText('it can be deleted once it has gone').waitFor();
      await page.keyboard.press('Escape');
      continue;
    }
    await remove.click();
    const asked = page.waitForResponse((response) => response.request().postData()?.includes('DeleteNotification') ?? false);
    await sheet.getByRole('button', { name: 'Really delete' }).click();
    await asked;
    await sheet.waitFor({ state: 'detached' });
    assert.equal(await rows.count(), before - 1);
    deleted = true;
  }
  assert.ok(deleted, 'a notification that has gone was deleted');

  await page.getByRole('button', { name: 'Clear history' }).click();
  await page.getByRole('button', { name: 'Delete them' }).click();
  await page.getByRole('status').getByText(/^Deleted \d+ notifications?\.$/).waitFor();
  await noScreenError(page, 'notifications');
});

test('journal: bookkeeping is hidden, failures alone, one service, and an event with its chain', async (t) => {
  const page = await openApp(t, { path: '/journal' });
  const rows = page.locator('.content > .card.list > .r');
  assert.equal(await rows.count(), 7, 'the two chains, without the rules that ran and the search updates');
  assert.match(await rows.first().innerText(), /Notification failed[\s\S]*notifier[\s\S]*Failed/);

  await page.getByRole('button', { name: 'Failures' }).click();
  await page.getByText('Run finished').waitFor();
  assert.equal(await rows.count(), 2, 'a rule that failed is among the failures');
  assert.equal(new URL(page.url()).search, '?show=failures');

  await page.getByRole('button', { name: 'Everything' }).click();
  await rows.nth(49).waitFor();
  await page.getByRole('button', { name: 'Load more' }).click();
  await rows.nth(59).waitFor();
  assert.equal(await rows.count(), 60);

  await page.getByRole('combobox', { name: 'Service' }).selectOption('wornways');
  await page.getByText('Video rendered').waitFor();
  assert.equal(await rows.count(), 2);
  await page.goBack();
  await page.getByText('Search document updated').first().waitFor();

  await page.goto(`${APP}/journal`);
  await page.getByRole('combobox', { name: 'Done by' }).selectOption({ label: 'You' });
  await page.waitForURL(/\?by=owner$/);
  await page.waitForLoadState('networkidle');
  assert.equal(await rows.count(), 1);
  assert.match(await rows.first().innerText(), /Bill imported[\s\S]*You · bills/);

  await page.goto(`${APP}/journal?service=bills`);
  await page.getByRole('button', { name: /Bill imported/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Bill imported' });
  const chain = sheet.getByRole('list', { name: 'The chain' }).getByRole('button');
  await chain.first().waitFor();
  assert.deepEqual(await chain.locator('b').allTextContents(), ['Bill imported', 'Notification requested', 'Notification failed']);
  await chain.last().click();
  const failed = page.getByRole('dialog', { name: 'Notification failed' });
  await failed.getByText('notifier.notification.failed').waitFor();
  await failed.getByText('The system').waitFor();
});

test('journal: which services have a problem, since when, and what is over', async (t) => {
  const page = await openApp(t, { path: '/journal' });
  await page.getByRole('button', { name: /mail does not work · activities needs you/ }).click();
  const sheet = page.getByRole('dialog', { name: 'The services' });
  const now = sheet.getByRole('list', { name: 'Problems now' }).getByRole('listitem');
  assert.equal(await now.count(), 2);
  assert.match(await now.filter({ hasText: 'mail' }).innerText(), /mail · Service gone[\s\S]*since [\s\S]*has not been running[\s\S]*Fails/);
  assert.match(await now.filter({ hasText: 'strava' }).innerText(), /activities · Connection failing[\s\S]*Needs you/);
  await sheet.getByText(/^All right: automations, bills, /).waitFor();
  const past = sheet.getByRole('list', { name: 'Past problems' }).getByRole('listitem');
  await past.first().waitFor();
  assert.match(await past.first().innerText(), /sync · Something broke[\s\S]*for 30 min/);
  await noScreenError(page, 'the services');
});

test('journal: services that cannot be asked are not known, and the events still show', async (t) => {
  const page = await openApp(t, { path: '/journal', fail: ['ServiceStates'] });
  await page.getByRole('button', { name: /Not known how the services are/ }).waitFor();
  await page.getByText('Notification failed').waitFor();
});

test('journal: an event list that fails says so, and can be tried again', async (t) => {
  const page = await openApp(t, { path: '/journal', fail: ['JournalEvents'] });
  await page.locator('.error[role="alert"]').getByRole('button', { name: 'Retry' }).waitFor();
});

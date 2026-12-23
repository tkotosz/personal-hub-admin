// Home, Edit Home and Quick add.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { homeWidgets, noScreenError, openApp, WIDE } from './app.mjs';

// The default layouts, as src/home/layout.ts gives them (widget ids in order).
const PHONE_DEFAULT = [
  'sync.daybreak',
  'automations.due',
  'activities.totals',
  'automations.failed',
  'activities.latest',
  'automations.upcoming',
  'files.inbox',
  'notifications.failed',
  'notifications.latest',
  'activities.recent',
];
const WIDE_DEFAULT = [
  'sync.daybreak',
  'automations.due',
  'activities.latest',
  'activities.totals',
  'activities.totals',
  'automations.failed',
  'files.inbox',
  'automations.upcoming',
  'activities.weeks',
  'notifications.latest',
  'files.recent',
  'activities.sync',
  'notifications.failed',
];

/** The widget ids in Edit Home's layout, in order. */
const editWidgets = (page) => page.locator('.egrid [data-widget]').evaluateAll((all) => all.map((w) => w.dataset.widget));

test('Home shows the default phone layout, every widget drawn', async (t) => {
  const page = await openApp(t);
  assert.deepEqual(await homeWidgets(page), PHONE_DEFAULT);
  await page.locator('.home [aria-busy="true"]').first().waitFor({ state: 'detached' });
  assert.equal(await page.getByText(/Could not load|Not available/).count(), 0);
  assert.ok(await page.getByRole('navigation', { name: 'Main' }).isVisible(), 'the tab bar');
});

test('Home shows the default wide layout on a wide screen', async (t) => {
  const page = await openApp(t, { viewport: WIDE });
  assert.deepEqual(await homeWidgets(page), WIDE_DEFAULT);
});

test('Edit Home: add, remove, drag, change an option, save; the hub keeps it', async (t) => {
  const session = randomUUID();
  const page = await openApp(t, { session });
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  assert.deepEqual(await editWidgets(page), PHONE_DEFAULT);

  // Remove Coming up.
  await page.getByRole('button', { name: 'Remove Coming up' }).click();
  // Add Recent runs: it goes to the end.
  await page.getByRole('button', { name: 'Add Recent runs' }).click();
  // Change Due from Today to Next 7 days.
  await page.locator('.egrid [data-widget="automations.due"]').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Next 7 days' }).click();
  assert.equal(await page.getByRole('button', { name: 'Remove Due (Next 7 days)' }).count(), 1);
  // Drag Latest activity (fifth) above Due (second).
  const handle = await page.getByRole('button', { name: 'Drag Latest activity' }).boundingBox();
  const first = await page.locator('.egrid [data-widget="automations.due"]').boundingBox();
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(first.x + first.width / 2, first.y + 10, { steps: 12 });
  await page.mouse.up();

  const expected = [
    'sync.daybreak',
    'activities.latest',
    'automations.due',
    'activities.totals',
    'automations.failed',
    'files.inbox',
    'notifications.failed',
    'notifications.latest',
    'activities.recent',
    'automations.runs',
  ];
  assert.deepEqual(await editWidgets(page), expected);

  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByText('Home saved').waitFor();
  assert.deepEqual(await homeWidgets(page), expected);
  assert.match(await page.locator('.home [data-widget="automations.due"] .title').innerText(), /Next 7 days/);

  // Another device (a fresh browser context, nothing cached) of the same owner gets it from the hub.
  const other = await openApp(t, { session });
  await other.locator('.home [data-widget="automations.runs"]').waitFor();
  assert.deepEqual(await homeWidgets(other), expected);
});

test('Edit Home: cancel leaves Home as it was', async (t) => {
  const page = await openApp(t);
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Remove Coming up' }).click();
  await page.getByRole('button', { name: 'Add Recent files' }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  assert.deepEqual(await homeWidgets(page), PHONE_DEFAULT);
  // Reset brings the default back after changes.
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Remove Coming up' }).click();
  await page.getByRole('button', { name: 'Reset to the default layout' }).click();
  assert.deepEqual(await editWidgets(page), PHONE_DEFAULT);
});

test('a widget leads to its page', async (t) => {
  const page = await openApp(t);
  await page.locator('.home [data-widget="files.inbox"]').click();
  await page.waitForURL(/\/browse\?path=inbox$/);
  await page.getByRole('heading', { name: 'inbox' }).waitFor();

  await page.getByRole('link', { name: 'Home' }).click();
  await page.locator('.home [data-widget="activities.latest"]').click();
  await page.waitForURL(/\/activities\?activity=/);
  await page.getByRole('link', { name: 'Garmin Connect' }).waitFor();

  await page.getByRole('link', { name: 'Home' }).click();
  await page.locator('.home [data-widget="automations.failed"]').click();
  await page.waitForURL(/\/automations\?tab=runs&status=FAILED$/);
  await noScreenError(page, 'automations');
});

test("a list widget's row opens its item; its header and the space around the rows open the page", async (t) => {
  const page = await openApp(t);
  const upcoming = page.locator('.home [data-widget="automations.upcoming"]');
  const row = upcoming.locator('.rows a.r').first();
  const href = await row.getAttribute('href');
  assert.match(href, /^\/automations\/reminders\/[^/]+$/);
  await row.click();
  await page.waitForURL((url) => url.pathname === href);
  await noScreenError(page, 'the reminder');

  await page.getByRole('link', { name: 'Home' }).click();
  await upcoming.getByRole('link', { name: /Coming up/ }).click();
  await page.waitForURL(/\/reminders$/);

  await page.getByRole('link', { name: 'Home' }).click();
  await upcoming.click({ position: { x: 4, y: 4 } });
  await page.waitForURL(/\/reminders$/);
});

test('a failing widget shows Retry while the others still draw', async (t) => {
  const page = await openApp(t, { fail: ['FilesInbox'] });
  const inbox = page.locator('.home [data-widget="files.inbox"]');
  await inbox.getByText('Could not load').waitFor();
  // Retry tries again without leaving Home.
  const retried = page.waitForResponse((response) => response.request().postData()?.includes('FilesInbox') ?? false);
  await inbox.getByRole('button', { name: 'Retry' }).click();
  await retried;
  await page.locator('.home [aria-busy="true"]').first().waitFor({ state: 'detached' });
  await inbox.getByText('Could not load').waitFor();
  assert.equal(new URL(page.url()).pathname, '/');
  assert.equal(await page.getByText('Could not load').count(), 1, 'only the failing widget');
  assert.ok((await page.locator('.home [data-widget="automations.due"]').innerText()).includes('Water the plants'));
});

test('a service that is not running: its widgets say so, Apps marks it, Edit Home does not offer it', async (t) => {
  const page = await openApp(t, { missing: ['activities', 'activity', 'activityTotals', 'garminStatus', 'track'] });
  await page.locator('.home [data-widget="activities.totals"]').getByText('Not available: Activities is not running.').waitFor();
  assert.ok((await page.locator('.home [data-widget="automations.due"]').innerText()).includes('Water the plants'));
  await page.getByRole('link', { name: 'Apps' }).click();
  await page.getByText('not running').first().waitFor();
  // Edit Home does not offer its widgets.
  await page.getByRole('link', { name: 'Home' }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  assert.equal(await page.getByRole('button', { name: 'Add Streak' }).count(), 0);
});

test('without the preferences app Home shows the default and Edit cannot save', async (t) => {
  const page = await openApp(t, { missing: ['preferences', 'savePreferences'] });
  assert.deepEqual(await homeWidgets(page), PHONE_DEFAULT);
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByText(/Home cannot be saved/).waitFor();
  assert.ok(await page.getByRole('button', { name: 'Save' }).isDisabled());
});

test('Quick add: an upload to the inbox', async (t) => {
  const page = await openApp(t);
  await page.getByRole('button', { name: 'Quick add' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Upload a file/ }).click();
  await page.waitForURL(/\/browse\?path=inbox&upload$/);
  await page.getByRole('heading', { name: 'inbox' }).waitFor();
});

test('Quick add: a media entry, an inventory item and a bill by hand are saved', async (t) => {
  const page = await openApp(t);
  const quickAdd = async (name) => {
    await page.getByRole('button', { name: 'Quick add' }).click();
    await page.getByRole('dialog').getByRole('button', { name: new RegExp(`^${name}`) }).click();
  };

  await quickAdd('Media entry');
  await page.waitForURL(/\/media\?new$/);
  await page.getByLabel('Original title').fill('A made-up film');
  await page.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('status').filter({ hasText: /^Added / }).waitFor();

  await quickAdd('Inventory item');
  await page.waitForURL(/\/inventory\?new$/);
  await page.getByLabel('Name').fill('A made-up kettle');
  await page.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click();
  await page.waitForURL(/\/inventory\?item=/);
  await page.getByRole('button', { name: 'No longer have it' }).waitFor();

  await quickAdd('Bill by hand');
  await page.waitForURL(/\/bills\?new$/);
  await page.getByLabel('Amount').fill('12000');
  await page.getByRole('button', { name: 'Add the bill' }).click();
  await page.waitForURL(/\/bills\?tab=bills&bill=/);
  await page.getByRole('dialog').getByText('To pay').waitFor();
});

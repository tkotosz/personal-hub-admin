// Browser tests against the mock API (npm run mock): the app logs in through the mock identity
// provider, every screen loads its data without an error message, and the main actions on the
// greetings screen go through. Every GraphQL operation the screens send runs against the snapshot
// of the composed admin API, so a query the real API would refuse fails here.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from 'playwright-core';

const APP = process.env.APP_URL ?? 'http://localhost:5173';

/** Waits for the mock server (started next to the tests) to answer. */
async function serverUp() {
  for (let tries = 0; tries < 120; tries++) {
    try {
      if ((await fetch(`${APP}/config.json`)).ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`${APP} did not answer`);
}

async function openApp(t) {
  await serverUp();
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const problems = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  page.on('pageerror', (error) => problems.push(error.message));
  t.after(async () => {
    await browser.close();
    assert.deepEqual(problems, [], 'no errors in the browser console');
  });
  await page.goto(APP);
  await page.getByRole('button', { name: 'Log out' }).waitFor();
  return page;
}

const SCREENS = ['Greetings', 'Matters', 'Activities', 'Videos', 'Media', 'Files', 'Shares', 'Search', 'Notifications', 'Connections'];

test('every screen loads its data from the API without an error', async (t) => {
  const page = await openApp(t);
  for (const name of SCREENS) {
    await page.getByRole('navigation').getByRole('link', { name }).click();
    await page.waitForLoadState('networkidle');
    // The screen's own error (role="alert"); a made-up failed job or sync shown as data is fine.
    const failures = page.locator('.error[role="alert"]');
    assert.equal(await failures.count(), 0, `${name}: ${await failures.allTextContents()}`);
  }
});

test('greetings: add one (the mutation is accepted by the API)', async (t) => {
  const page = await openApp(t);
  await page.getByLabel('New greeting').fill('Hello from the browser test');
  await page.getByRole('button', { name: 'Add' }).click();
  await page.waitForLoadState('networkidle');
  assert.equal(await page.locator('.error').count(), 0, (await page.locator('.error').allTextContents()).join('; '));
});

test('activities: start a Garmin export import (the mutation is accepted by the API)', async (t) => {
  const page = await openApp(t);
  await page.getByRole('navigation').getByRole('link', { name: 'Activities' }).click();
  const card = page.getByRole('region', { name: 'Import a Garmin export' });
  await card.getByLabel('Garmin export path in files').fill('activities/imports/garmin.zip');
  await card.getByRole('button', { name: 'Import' }).click();
  await page.getByText('Import started').waitFor();
  assert.equal(await page.locator('.error').count(), 0, (await page.locator('.error').allTextContents()).join('; '));
});

test('activities: an opened activity links to Garmin Connect, Strava and Ride with GPS', async (t) => {
  const page = await openApp(t);
  await page.getByRole('navigation').getByRole('link', { name: 'Activities' }).click();
  await page.locator('ul.list li .message a').first().click();
  const opened = page.getByRole('region', { name: 'Opened activity' });
  for (const name of ['Garmin Connect', 'Strava', 'Ride with GPS']) {
    const link = opened.getByRole('link', { name, exact: true });
    await link.waitFor();
    assert.equal(await link.getAttribute('target'), '_blank');
  }
});

test('files: browse into a folder and a directory, make a new folder (the API accepts each query)', async (t) => {
  const page = await openApp(t);
  await page.getByRole('navigation').getByRole('link', { name: 'Files' }).click();
  const folders = page.getByRole('list', { name: 'Folders' });
  await folders.getByRole('button').first().click();
  // Inside the folder: the breadcrumbs lead back, and its subdirectories can be opened in turn.
  await page.getByRole('navigation', { name: 'Where' }).getByRole('button', { name: 'All folders' }).waitFor();
  await page.waitForLoadState('networkidle');
  const inside = page.locator('ul.list button.link.folder');
  assert.ok((await inside.count()) > 0, 'the mock directory has subdirectories');
  await inside.first().click();
  await page.waitForLoadState('networkidle');
  assert.match(page.url(), /\/browse\?path=/);
  await page.getByRole('button', { name: 'New folder' }).click();
  await page.getByLabel('New folder name').fill('2026');
  await page.getByRole('button', { name: 'Make folder' }).click();
  await page.getByText(/^Made the folder /).waitFor();
  assert.equal(await page.locator('.error').count(), 0, (await page.locator('.error').allTextContents()).join('; '));
  // Back to the top through the breadcrumbs.
  await page.getByRole('navigation', { name: 'Where' }).getByRole('button', { name: 'All folders' }).click();
  await folders.waitFor();
});

test('files: a file is moved to a new path (the API accepts moveFile)', async (t) => {
  const page = await openApp(t);
  await page.getByRole('navigation').getByRole('link', { name: 'Files' }).click();
  await page.getByRole('list', { name: 'Folders' }).getByRole('button').first().click();
  await page.waitForLoadState('networkidle');
  const move = page.getByRole('button', { name: 'Move', exact: true }).first();
  await move.waitFor();
  await move.click();
  const field = page.getByLabel(/^New path for /);
  await field.fill('documents/2026/moved.pdf');
  await page.getByRole('button', { name: 'Move here' }).click();
  await page.getByText('to documents/2026/moved.pdf.').waitFor();
  assert.equal(await page.locator('.error').count(), 0, (await page.locator('.error').allTextContents()).join('; '));
});

test('matters: Now, Search and Closed load; a new matter is started and its page opens', async (t) => {
  const page = await openApp(t);
  await page.getByRole('navigation').getByRole('link', { name: 'Matters' }).click();
  await page.getByRole('region', { name: 'Radar' }).waitFor();
  for (const name of ['Search', 'Closed', 'Now']) {
    await page.getByRole('navigation', { name: 'Matters' }).getByRole('link', { name }).click();
    await page.waitForLoadState('networkidle');
    assert.equal(await page.locator('.m-error[role="alert"]').count(), 0, name);
  }
  await page.getByRole('button', { name: 'New matter' }).click();
  const sheet = page.getByRole('dialog', { name: 'New matter' });
  await sheet.getByLabel('Title').fill('Book the bank appointment');
  await sheet.getByRole('button', { name: 'By a deadline' }).click();
  await sheet.getByRole('button', { name: 'Start the matter' }).click();
  await page.waitForURL(/\/matters\/[0-9a-f-]{36}$/);
  await page.getByRole('heading', { level: 2, name: /Timeline|Occurrences/ }).waitFor();
  assert.equal(await page.locator('.m-error[role="alert"]').count(), 0, (await page.locator('.m-error').allTextContents()).join('; '));
  // A note through its sheet (the mutation is accepted by the API).
  await page.getByRole('button', { name: 'Note', exact: true }).click();
  await page.getByRole('dialog', { name: 'Add a note' }).getByLabel('Note').fill('Bring the income certificate');
  await page.getByRole('button', { name: 'Add the note' }).click();
  await page.getByRole('dialog', { name: 'Add a note' }).waitFor({ state: 'detached' });
  assert.equal(await page.locator('.m-error[role="alert"]').count(), 0, (await page.locator('.m-error').allTextContents()).join('; '));
  // Tags through their sheet: typed and added with Enter, then saved.
  await page.getByRole('button', { name: 'Tags', exact: true }).click();
  const tags = page.getByRole('dialog', { name: 'Tags' });
  await tags.getByLabel('Tags').fill('contract');
  await tags.getByLabel('Tags').press('Enter');
  await tags.getByRole('button', { name: 'Take off the tag contract' }).waitFor();
  await tags.getByRole('button', { name: 'Save the tags' }).click();
  await tags.waitFor({ state: 'detached' });
  // Search by a tag: the matters with it, the tag shown to clear.
  await page.goto(`${APP}/matters/search?tag=contract`);
  await page.getByRole('button', { name: /Show matters with any tag/ }).waitFor();
  await page.waitForLoadState('networkidle');
  assert.equal(await page.locator('.m-error[role="alert"]').count(), 0, (await page.locator('.m-error').allTextContents()).join('; '));
});

test('share: what Android shared is added to a new matter', async (t) => {
  const page = await openApp(t);
  // What the service worker keeps for a share (public/sw.js), put in place as it would be.
  await page.evaluate(async () => {
    const cache = await caches.open('shared');
    const shared = { title: 'Mátra hills: four quiet gravel days', text: 'https://ride-notes.example/matra-gravel', url: '', files: [], at: Date.now() };
    await cache.put('/shared/test-share', new Response(JSON.stringify(shared), { headers: { 'content-type': 'application/json' } }));
  });
  await page.goto(`${APP}/share/test-share`);
  await page.getByRole('heading', { name: 'Add to a matter' }).waitFor();
  await page.getByText('ride-notes.example/matra-gravel').waitFor();
  await page.getByRole('button', { name: /New matter from this/ }).click();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.waitForURL(/\/matters\/[0-9a-f-]{36}$/);
  assert.equal(await page.locator('.m-error[role="alert"]').count(), 0, (await page.locator('.m-error').allTextContents()).join('; '));
  // Forgotten once added: opening it again says nothing is there.
  await page.goto(`${APP}/share/test-share`);
  await page.getByRole('heading', { name: 'Nothing shared' }).waitFor();
});

test('logging out goes through the identity provider and back', async (t) => {
  const page = await openApp(t);
  await page.getByRole('button', { name: 'Log out' }).click();
  // Back in the app: logged in again at once (a silent login, as with Dex's session) or offering
  // "Log in" (the app tries a silent login at most once a minute).
  await page.getByRole('button', { name: /^Log (in|out)$/ }).waitFor();
});

test('search: words from the top bar find things, shown with a link to open them', async (t) => {
  const page = await openApp(t);
  await page.getByLabel('Search everything').fill('ride');
  await page.getByLabel('Search everything').press('Enter');
  await page.waitForLoadState('networkidle');
  assert.equal(new URL(page.url()).pathname, '/search');
  assert.equal(await page.getByLabel('Search words').inputValue(), 'ride');
  assert.equal(await page.locator('.error').count(), 0, (await page.locator('.error').allTextContents()).join('; '));
  assert.ok((await page.locator('.hits li').count()) > 0, 'the made-up hits are listed');
});

test('notifications: the app is installable, and quiet hours and a test notification go through the API', async (t) => {
  const page = await openApp(t);
  const manifest = await page.evaluate(async () => (await fetch('/manifest.webmanifest')).json());
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.icons.some((icon) => icon.sizes === '512x512'));
  assert.ok((await page.evaluate(async () => (await fetch('/sw.js')).text())).includes("addEventListener('push'"));

  await page.getByRole('navigation').getByRole('link', { name: 'Notifications' }).click();
  // headless Chromium has no push service or refuses the permission: the screen then says so
  // instead of offering to allow
  const here = page.getByRole('region', { name: 'This device' });
  await here.getByRole('heading', { name: 'This device' }).waitFor();
  await page.waitForLoadState('networkidle');
  const said = await here.textContent();
  assert.match(said ?? '', /Allow notifications on this device|can't get push notifications|blocked for this site/, said ?? '');
  const quiet = page.getByRole('region', { name: 'Quiet hours' });
  await quiet.getByRole('button', { name: 'Save' }).click();
  await page.getByText('Quiet hours saved.').waitFor();
  const first = page.getByRole('region', { name: 'Devices' }).getByRole('button', { name: 'Test' }).first();
  if (await first.count()) {
    await first.click();
    await page.getByText('Test notification sent').waitFor();
  }
  assert.equal(await page.locator('.error').count(), 0, (await page.locator('.error').allTextContents()).join('; '));
});

test('media: filter, open an entry, change its status and rating, edit, delete, add, import', async (t) => {
  const page = await openApp(t);
  const noErrors = async (step) => {
    await page.waitForLoadState('networkidle');
    assert.equal(await page.locator('.error').count(), 0, `${step}: ${(await page.locator('.error').allTextContents()).join('; ')}`);
  };
  await page.getByRole('navigation').getByRole('link', { name: 'Media' }).click();
  await page.getByRole('navigation', { name: 'Kinds' }).getByRole('button', { name: 'Movies' }).click();
  await page.getByLabel('Order').selectOption('RATING');
  await page.getByLabel('Title or creator').fill('orchards');
  await page.getByRole('button', { name: 'Find' }).click();
  await noErrors('filter');

  await page.locator('.list li a').first().click();
  const opened = page.getByRole('region', { name: 'Opened entry' });
  await opened.waitFor();
  await opened.getByRole('button', { name: 'Dropped' }).click();
  await noErrors('status');
  await opened.getByLabel('Rating').selectOption('8');
  await noErrors('rating');
  await opened.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Hungarian title').fill('Üveg gyümölcsösök');
  await page.getByRole('button', { name: 'Save' }).click();
  await noErrors('edit');

  await page.getByRole('region', { name: 'Opened entry' }).getByRole('button', { name: 'Delete' }).click();
  await noErrors('delete');
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
  await noErrors('undo');

  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByLabel('Original title').fill('Salt and Signals');
  await page.getByLabel('Rating out of 10').fill('7');
  await page.getByRole('region', { name: 'Add an entry' }).getByRole('button', { name: 'Add' }).click();
  await noErrors('add');

  await page.getByText('Import an export').click();
  await page.getByLabel('Export path in files').fill('media/imports/ratings.csv');
  await page.getByRole('button', { name: 'Import' }).click();
  await noErrors('import');
});

test('connections: the needs, connections and providers load; a connection is made and a client entered', async (t) => {
  const page = await openApp(t);
  await page.getByRole('navigation').getByRole('link', { name: 'Connections' }).click();
  await page.getByRole('region', { name: 'Providers' }).waitFor();
  const providers = page.getByRole('region', { name: 'Providers' });
  const enter = providers.getByRole('button', { name: /the client/ }).first();
  if (await enter.count()) {
    await enter.click();
    await providers.getByLabel('Client id').first().fill('client-1');
    await providers.getByLabel('Client secret').first().fill('secret-1');
    await providers.getByRole('button', { name: 'Save' }).first().click();
    await page.getByRole('status').waitFor();
  }
  const make = page.getByRole('form', { name: 'New connection' });
  if (await make.count()) {
    await make.getByLabel('Provider').selectOption({ index: 1 });
    await make.getByLabel('Connection name').fill('Browser test');
    await make.getByRole('button', { name: 'Make' }).click();
    await page.getByRole('status').waitFor();
  }
  assert.equal(await page.locator('.error[role="alert"]').count(), 0, (await page.locator('.error').allTextContents()).join('; '));
});

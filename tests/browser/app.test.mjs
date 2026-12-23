// Browser tests against the mock API (npm run mock): the app logs in through the mock identity
// provider, Home draws its widgets, Edit Home changes and saves the layout, and every page loads
// its data. Every GraphQL operation runs against the snapshot of the composed admin API, so a
// query the real API would refuse fails here.
//
// Each test gets its own `mock-session` cookie, so what one test saves does not reach another.
// Two more cookies shape the mock: `mock-fail=<operation>,…` makes those operations fail, and
// `mock-missing=<field>,…` leaves those root fields out, as if their service were not running.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { chromium } from 'playwright-core';

const APP = process.env.APP_URL ?? 'http://localhost:5180';
const PHONE = { width: 390, height: 844 };
const WIDE = { width: 1440, height: 900 };
/** The pages outside the shell: they have a close button instead of the account's. */
const FULL_SCREEN = { '/morning': 'Close Daybreak', '/mail/sort': 'Close nilmail', '/lunch': 'Tálválogató bezárása', '/base': 'Close Base' };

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

let browser;
async function theBrowser(t) {
  await serverUp();
  browser ??= await chromium.launch();
  t.after(async () => {
    await browser?.close();
    browser = undefined;
  });
  return browser;
}

/**
 * Opens the app logged in, in a new browser context with the given cookies. Fails the test on
 * any error in the browser console, except the made-up failures a test asks for and the pictures the
 * frame of an email refuses.
 */
async function openApp(t, { viewport = PHONE, session = randomUUID(), fail = [], missing = [], path = '/' } = {}) {
  const context = await (await theBrowser(t)).newContext({ viewport, hasTouch: viewport === PHONE });
  const cookies = [{ name: 'mock-session', value: session }];
  if (fail.length > 0) cookies.push({ name: 'mock-fail', value: fail.join(',') });
  if (missing.length > 0) cookies.push({ name: 'mock-missing', value: missing.join(',') });
  await context.addCookies(cookies.map((c) => ({ ...c, url: APP })));
  const page = await context.newPage();
  const problems = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && !/made-up failure|status of 4\d\d|"img-src data:"/.test(message.text())) problems.push(message.text());
  });
  page.on('pageerror', (error) => problems.push(error.message));
  t.after(async () => {
    await context.close();
    assert.deepEqual(problems, [], 'no errors in the browser console');
  });
  await page.goto(APP + path);
  await page.getByRole('button', { name: FULL_SCREEN[path] ?? 'Account' }).waitFor();
  await page.waitForLoadState('networkidle');
  return page;
}

/** The widget ids on Home, in order. */
const homeWidgets = (page) => page.locator('.home [data-widget]').evaluateAll((all) => all.map((w) => w.dataset.widget));
/** The widget ids in Edit Home's layout, in order. */
const editWidgets = (page) => page.locator('.egrid [data-widget]').evaluateAll((all) => all.map((w) => w.dataset.widget));

async function noScreenError(page, where) {
  const failures = page.locator('.error[role="alert"]');
  assert.equal(await failures.count(), 0, `${where}: ${await failures.allTextContents()}`);
}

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

// The map's tiles come from OpenFreeMap; the tests never reach it.
const TILES = 'https://tiles.openfreemap.org/**';
const EMPTY_STYLE = JSON.stringify({ version: 8, sources: {}, layers: [{ id: 'ground', type: 'background', paint: { 'background-color': '#111' } }] });

async function openActivity(page) {
  await page.getByRole('link', { name: 'Home' }).click();
  await page.locator('.home [data-widget="activities.latest"]').click();
  await page.waitForURL(/\/activities\?activity=/);
}

test('an opened activity shows its track on a map, with start and finish', async (t) => {
  const page = await openApp(t);
  await page.context().route(TILES, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: EMPTY_STYLE }));
  await openActivity(page);
  const map = page.getByRole('region', { name: 'Map of the track' });
  await map.locator('canvas.maplibregl-canvas').waitFor();
  await map.locator('.track-marker.start').waitFor();
  await map.locator('.track-marker.finish').waitFor();
});

test("without the map's tiles an opened activity shows the plain track line", async (t) => {
  const page = await openApp(t);
  await page.context().route(TILES, (route) => route.fulfill({ status: 404 }));
  await openActivity(page);
  await page.getByRole('img', { name: 'The track' }).waitFor();
  assert.equal(await page.getByRole('region', { name: 'Map of the track' }).count(), 0);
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

test('bills: a draft statement is marked sent', async (t) => {
  const page = await openApp(t, { path: '/bills?statement=s1' });
  await page.getByRole('button', { name: 'Mark sent' }).click();
  await page.locator('.confirm').getByRole('button', { name: 'Mark sent' }).click();
  await page.getByText('Marked sent.').waitFor();
});

test('a link to one file opens it', async (t) => {
  const page = await openApp(t, { path: '/browse?path=inbox&file=f1' });
  await page.getByRole('dialog').getByRole('button', { name: 'Download' }).waitFor();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await page.waitForURL(/\/browse\?path=inbox$/);
});

test('a link to a file that was moved since shows the folder it is in now', async (t) => {
  const page = await openApp(t, { path: '/browse?path=old%2Fplace&file=moved' });
  const asked = [];
  page.on('request', (request) => {
    if (request.url().endsWith('/graphql') && /directory\(/.test(request.postData() ?? '')) asked.push(request.postDataJSON().variables.path);
  });
  await page.reload();
  await page.getByRole('dialog').getByText('brain/note/new/notes.txt').waitFor();
  await page.getByRole('heading', { name: 'new', exact: true, includeHidden: true }).waitFor();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await page.waitForURL(/\/browse\?path=brain%2Fnote%2Fnew$/);
  assert.ok(asked.length > 0);
  assert.ok(asked.every((path) => path === 'brain/note/new'), `only the folder it is in was asked for, not ${asked}`);
});

test('a link to a file that is gone says so and shows its folder', async (t) => {
  const page = await openApp(t, { path: '/browse?path=inbox&file=gone' });
  await page.getByText('That file is no longer in the hub.').waitFor();
  await page.getByRole('heading', { name: 'inbox', exact: true }).waitFor();
  assert.equal(await page.getByRole('dialog').count(), 0);
});

const PAGES = [
  '/apps',
  '/search',
  '/search?q=test',
  '/notifications',
  '/activities',
  '/activities?from=2026-12-01',
  '/browse',
  '/browse?path=inbox',
  '/weight',
  '/weight?range=all',
  '/sleep',
  '/sleep?range=1y',
  '/heart',
  '/photos',
  '/photos?month=2025-12',
  '/media',
  '/media?status=IN_PROGRESS',
  '/media?entry=m1',
  '/inventory',
  '/inventory?tab=purchases',
  '/inventory?tab=deadlines',
  '/inventory?tab=spending',
  '/inventory?item=i1',
  '/inventory?purchase=p1',
  '/bills',
  '/bills?status=DRAFT',
  '/bills?statement=s1',
  '/bills?tab=bills',
  '/bills?tab=bills&bill=b1',
  '/bills?tab=costs',
  '/bills?tab=recurring',
  '/bills?tab=properties',
  '/videos',
  '/videos?tab=deleted',
  '/videos?video=v1',
  '/videos?new',
  '/mail',
  '/mail?message=m1',
  '/agents',
  '/agents?memory=owner%2Fg2',
  '/agents?of=chatgpt',
  '/agents?core=owner%2Fboat',
  '/mind?memory=owner%2Fg2',
  '/brain/memories',
  '/brain/memories?kind=PERSON',
  '/brain/memories?mind=claude',
  '/brain/memories?mind=gemini',
  '/brain/memories?q=tea',
  '/brain/memories?new',
  '/brain/memories/owner/internet',
  '/brain/memories/owner/missing',
  '/coupons',
  '/coupons/c1',
  '/coupons/missing',
  '/shares',
  '/shares?all',
  '/automations',
  '/automations?tab=runs',
  '/automations?tab=runs&status=FAILED',
  '/automations?rule=r1',
  '/automations?rule=new',
  '/automations?run=x1',
  '/reminders',
  '/reminders?new',
  '/decisions',
  '/decisions?show=decided',
  '/decisions/d1',
  '/decisions/d0',
  '/decisions/missing',
  '/automations/reminders/r1',
  '/automations/reminders/r1/done?occurrence=2026-12-22%403',
  '/automations/reminders/r1/snooze?occurrence=2026-12-22%403&for=1h',
  '/connections',
  '/journal',
  '/connections?connection=c1',
  '/connections?new',
  '/sources',
  '/sources?new',
  '/sources?source=s1',
  '/sources?source=01a28000-0000-7000-8000-000000000008',
  '/sources?youtube=1',
  '/notifications?settings',
  '/nowhere',
];

test('every page loads its data from the API without an error', async (t) => {
  for (const viewport of [PHONE, WIDE]) {
    const page = await openApp(t, { viewport });
    for (const path of PAGES) {
      await page.goto(APP + path);
      await page.getByRole('button', { name: 'Account' }).waitFor();
      await page.waitForLoadState('networkidle');
      await noScreenError(page, `${path} at ${viewport.width}px`);
    }
  }
});

/** The mutations (by operation name) the page sends, with their variables. */
function recordMutations(page) {
  const sent = [];
  page.on('request', (request) => {
    const body = request.url().endsWith('/graphql') ? request.postDataJSON() : null;
    const name = /mutation\s+(\w+)/.exec(body?.query ?? '')?.[1];
    if (name !== undefined) sent.push({ name, variables: body.variables });
  });
  return sent;
}

test("Apps opens the pages beside a service's main one", async (t) => {
  const page = await openApp(t);
  for (const [name, address, shown] of [
    ['To decide', /\/decisions$/, page.getByRole('heading', { name: 'To decide' })],
    ['Reminders', /\/reminders$/, page.getByRole('heading', { name: 'Reminders' })],
    ['Brain', /\/brain\/memories$/, page.getByRole('heading', { name: 'Brain' })],
    ['Coupons', /\/coupons$/, page.getByRole('heading', { name: 'Coupons' })],
    ['YouTube', /\/sources\?youtube=1$/, page.getByRole('heading', { name: 'YouTube' })],
    ['Movie discoveries', /\/sources\?movies=1$/, page.getByRole('heading', { name: 'Movie discoveries' })],
    ['Upcoming releases', /\/sources\?releases=HU$/, page.getByRole('heading', { name: 'Upcoming releases' })],
    ['Upcoming anime', /\/sources\?anime=all$/, page.getByRole('heading', { name: 'Upcoming anime' })],
    ['Daybreak', /\/morning$/, page.getByRole('button', { name: 'Close Daybreak' })],
    ['nilmail', /\/mail\/sort$/, page.getByRole('button', { name: 'Close nilmail' })],
    ['Tálválogató', /\/lunch$/, page.getByRole('button', { name: 'Tálválogató bezárása' })],
    ['Base', /\/base$/, page.getByRole('button', { name: 'Close Base' })],
  ]) {
    await page.goto(APP + '/apps');
    await page.locator('.apps').getByRole('link', { name, exact: true }).click();
    await page.waitForURL(address);
    await shown.waitFor();
  }
});

test('weight: the latest, the line over time with a point read from it, and all weigh-ins', async (t) => {
  const page = await openApp(t, { path: '/weight' });
  await page.getByRole('heading', { name: 'Every weigh-in (267)' }).waitFor();
  await page.getByRole('region', { name: 'Latest' }).getByText('kg in 4 weeks').waitFor();
  const chart = page.getByRole('region', { name: 'Over time' });
  await chart.getByRole('img', { name: /^Weight from .* kg$/ }).waitFor();
  await chart.locator('svg').hover();
  await chart.getByRole('status').getByText(/^\d+\.\d kg$/).waitFor();

  await page.getByRole('button', { name: '1 year' }).click();
  await page.waitForURL(/\?range=1y$/);
  await chart.getByRole('heading', { name: 'Weight, kg, average of each week' }).waitFor();
  await page.getByRole('button', { name: 'Body fat' }).click();
  await chart.locator('svg').press('ArrowLeft');
  await chart.getByRole('status').getByText(/^Week of /).waitFor();

  const rows = page.getByRole('region', { name: 'Every weigh-in' }).locator('.r');
  assert.equal(await rows.count(), 20);
  await page.getByRole('button', { name: 'Load more' }).click();
  await rows.nth(69).waitFor();
});

test('health: from weight to sleep and to the heart, each with its latest, its line and its records', async (t) => {
  const page = await openApp(t, { path: '/weight' });
  const latest = page.getByRole('region', { name: 'Latest' });
  const chart = page.getByRole('region', { name: 'Over time' });

  await page.getByRole('button', { name: 'Sleep' }).click();
  await page.waitForURL(/\/sleep$/);
  await latest.getByText(/, 22:50 to 06:35 · \dh \d\dm on average in 4 weeks$/).waitFor();
  await chart.getByRole('img', { name: /^Asleep from .* \dh \d\dm$/ }).waitFor();
  await page.getByRole('button', { name: '1 year' }).click();
  await page.waitForURL(/\/sleep\?range=1y$/);
  await chart.getByRole('heading', { name: /average of each week$/ }).waitFor();
  await chart.locator('svg').press('ArrowLeft');
  await chart.getByRole('status').getByText(/ nights$/).waitFor();
  await page.getByRole('heading', { name: 'Every night (120)' }).waitFor();
  await page.getByRole('button', { name: 'Load more' }).click();
  await page.getByRole('region', { name: 'Every night' }).locator('.r').nth(69).waitFor();

  await page.getByRole('button', { name: 'Heart' }).click();
  await page.waitForURL(/\/heart$/);
  await latest.getByText(/^\d+ bpm$/).waitFor();
  await latest.getByText('over the week, balanced').waitFor();
  await page.getByRole('button', { name: 'Variability (HRV)' }).click();
  await chart.getByRole('heading', { name: 'Variability (HRV), ms, by day' }).waitFor();
  await page.getByRole('region', { name: 'Every day' }).getByText(/variability \d+ ms$/).first().waitFor();
});

test('health: the line keeps its heading until the next one is here, and a late answer does not replace a newer one', async (t) => {
  const page = await openApp(t, { path: '/sleep' });
  const chart = page.getByRole('region', { name: 'Over time' });
  const heading = (name) => chart.getByRole('heading', { name });
  await heading(/by day$/).waitFor();
  let answerYear;
  const yearMayCome = new Promise((resolve) => (answerYear = resolve));
  await page.route('**/graphql**', async (route) => {
    const body = route.request().postDataJSON();
    if (body?.variables?.by === 'WEEK') await yearMayCome;
    await route.continue();
  });

  const yearAsked = page.waitForRequest((request) => request.postDataJSON()?.variables?.by === 'WEEK');
  await page.getByRole('button', { name: '1 year' }).click();
  await yearAsked;
  assert.ok(await heading(/by day$/).isVisible(), 'the old line still has its own heading');

  await page.getByRole('button', { name: 'All', exact: true }).click();
  await heading(/average of each month$/).waitFor();
  const yearCame = page.waitForResponse((response) => response.request().postDataJSON()?.variables?.by === 'WEEK');
  answerYear();
  await (await yearCame).finished();
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.ok(await heading(/average of each month$/).isVisible(), 'the late answer is left out');
});

test('weight: a sync asked for is sent once', async (t) => {
  const page = await openApp(t, { path: '/weight' });
  const sent = recordMutations(page);
  await Promise.all([
    page.waitForRequest((request) => request.postData()?.includes('mutation SyncHealth') ?? false),
    page.getByRole('button', { name: 'Sync now' }).click(),
  ]);
  assert.deepEqual(sent, [{ name: 'SyncHealth', variables: { wholeHistory: false } }]);
});

test('photos: by month, more of them, found by words, and an import started', async (t) => {
  const page = await openApp(t, { path: '/photos' });
  const sent = recordMutations(page);
  await page.getByRole('status').getByText('41 of 103 parts read').waitFor();
  const photos = page.locator('.photos a');
  await photos.nth(59).waitFor();
  assert.equal(await photos.count(), 60);
  assert.equal(await photos.first().getAttribute('href'), 'https://photos.google.com/photo/example-0');
  assert.ok(await photos.first().locator('img').evaluate((img) => img.decode().then(() => img.naturalWidth > 0)), 'the thumbnail is drawn');
  await page.getByRole('button', { name: 'Load more' }).click();
  await photos.nth(69).waitFor();

  await page.getByRole('button', { name: '2025', exact: true }).click();
  await page.waitForURL(/\?month=2025-12$/);
  await page.getByRole('button', { name: 'Videos' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.photos a').length === 10);

  await page.getByRole('button', { name: 'All', exact: true }).click();
  await page.getByLabel('Find photos').fill('lake');
  await page.getByLabel('Find photos').press('Enter');
  await page.getByRole('heading', { name: '1 found' }).waitFor();
  assert.equal(await photos.count(), 1);

  await page.getByRole('button', { name: 'Imports' }).click();
  await page.getByText('1 part failed').waitFor();
  await page.getByLabel("Folder in the hub's files").fill('photos/imports/2027-01-20');
  await Promise.all([
    page.waitForRequest((request) => request.postData()?.includes('mutation ImportPhotos') ?? false),
    page.getByRole('button', { name: 'Import', exact: true }).click(),
  ]);
  assert.deepEqual(sent, [{ name: 'ImportPhotos', variables: { directory: 'photos/imports/2027-01-20' } }]);
});

test('an activity shows the photos taken during it, and none when photos is not running', async (t) => {
  const page = await openApp(t, { path: '/activities?activity=a1' });
  await page.getByRole('region', { name: 'Photos' }).locator('.photos a').first().waitFor();

  const without = await openApp(t, { path: '/activities?activity=a1', missing: ['photos'] });
  assert.equal(await without.getByRole('region', { name: 'Photos' }).count(), 0);
});

test('brain: found by words, narrowed to a kind, then the page of a memory', async (t) => {
  const page = await openApp(t, { path: '/brain/memories' });
  await page.getByLabel('Memories', { exact: true }).getByText('The color of the living room').waitFor();
  await page.getByRole('button', { name: 'Contracts' }).click();
  await page.waitForURL(/\?kind=CONTRACT$/);
  await page.getByLabel('Memories', { exact: true }).getByText('EX-1234').waitFor();
  await page.getByLabel('Search memories').fill('tea');
  await page.getByRole('search').getByRole('button', { name: 'Search' }).click();
  await page.waitForURL(/\?q=tea$/);
  assert.match(await page.getByLabel('Found').innerText(), /Robin Field\s+person · in a note/);
  await page.getByRole('button', { name: 'Contracts' }).click();
  await page.getByText('Nothing found.').waitFor();

  await page.goto(APP + '/brain/memories/owner/internet');
  await page.getByText('Two years, then month by month.').waitFor();
  assert.equal(await page.getByRole('link', { name: /contract\.pdf/ }).getAttribute('href'), '/browse?path=brain%2Fcontract%2Finternet&file=f1');
  assert.equal(await page.getByRole('link', { name: /The plans/ }).getAttribute('target'), '_blank');
  await page.getByLabel('Linked').getByText('Example Net').click();
  await page.waitForURL(/\/brain\/memories\/owner\/example-net$/);
  await page.getByLabel('Linked').getByText('with it · contract').waitFor();
});

test('brain: four minds, each with its own memories, the highest score first', async (t) => {
  const page = await openApp(t, { path: '/brain/memories' });
  const list = page.getByLabel('Memories', { exact: true });
  const whose = page.getByLabel('Whose memories');
  await list.getByRole('link').first().waitFor();
  assert.match(await list.getByRole('link').first().innerText(), /The model boat\s+topic · 2 links\s+Alex\s+2\.5/);
  await whose.getByRole('button', { name: 'Claude' }).click();
  await page.waitForURL(/\?mind=claude$/);
  await list.getByText('Which varnish dries clear').waitFor();
  assert.equal(await list.getByRole('link').count(), 1);
  assert.equal(await page.getByRole('button', { name: 'New note' }).count(), 0);
  await page.getByLabel('Search memories').fill('the');
  await page.getByRole('search').getByRole('button', { name: 'Search' }).click();
  await page.waitForURL(/\?mind=claude&q=the$/);
  await page.getByText('Nothing found.').waitFor();
  await whose.getByRole('button', { name: 'ChatGPT' }).click();
  await page.waitForURL(/\?mind=chatgpt&q=the$/);
  await page.getByLabel('Found').getByRole('link', { name: /How the knots are drawn\s*note · in title\s*ChatGPT/ }).waitFor();
  await page.goto(APP + '/brain/memories?mind=gemini');
  await page.getByText('None yet.').waitFor();
});

test('agents: a core memory says whose it is, and what it is linked to from either end', async (t) => {
  const page = await openApp(t, { path: '/mind?core=owner%2Fboat&of=chatgpt' });
  const linked = page.getByLabel('Linked');
  await linked.getByRole('link', { name: /Which varnish dries clear/ }).waitFor();
  assert.equal(await page.locator('.page-head .mind').innerText(), 'Alex');
  assert.match(await linked.innerText(), /Which varnish dries clear\s+about it · note\s+Claude\s+The color of the living room\s+related · note\s+Alex/);
  await linked.getByRole('link', { name: /Which varnish dries clear/ }).click();
  await page.waitForURL(/\/brain\/memories\/claude\/varnish$/);
  assert.equal(await page.locator('.page-head .mind').innerText(), 'Claude');
  await linked.getByText('about · topic').waitFor();
});

test('agents: links that could not be read cost only their part of the page', async (t) => {
  const page = await openApp(t, { fail: ['MemoryLinks'], path: '/agents?core=owner%2Fboat' });
  await page.getByRole('button', { name: 'Retry' }).waitFor();
  await page.getByLabel('Votes').waitFor();
  await page.context().clearCookies({ name: 'mock-fail' });
  await page.getByRole('button', { name: 'Retry' }).click();
  await page.getByLabel('Linked').getByText('Which varnish dries clear').waitFor();
});

test('a memory: a note added, changed and removed, a file attached, deleted and restored', async (t) => {
  const page = await openApp(t, { path: '/brain/memories/owner/robin' });
  const sent = recordMutations(page);
  const notes = page.getByLabel('Notes', { exact: true });
  await notes.getByText('Allergic to nuts.').waitFor();
  await page.getByLabel('Reminders', { exact: true }).getByText("Robin's birthday").waitFor();

  await page.getByRole('button', { name: 'Add a note' }).click();
  await page.getByRole('dialog').getByLabel('Text').fill('Moved to the coast.');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await notes.getByText('Moved to the coast.').waitFor();
  await notes.getByRole('button', { name: 'Edit' }).nth(1).click();
  await page.getByRole('dialog').getByLabel('Text').fill('Moved to the lake.');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await notes.getByText('Moved to the lake.').waitFor();
  await notes.getByRole('button', { name: 'Remove' }).nth(1).click();
  await page.getByText('Note removed.').waitFor();
  assert.equal(await page.getByText('Moved to the lake.').count(), 0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await notes.getByText('Moved to the lake.').waitFor();

  await page.getByLabel('File to attach').setInputFiles({ name: 'card.txt', mimeType: 'text/plain', buffer: Buffer.from('Hello') });
  await page.getByText('Attached card.txt.').waitFor();
  assert.equal(sent.at(-1).variables.input.path, 'brain/person/robin/card.txt');
  await page.getByLabel('Files and records').getByText('card.txt').waitFor();
  await page.getByLabel('File to attach').setInputFiles({ name: 'taken.txt', mimeType: 'text/plain', buffer: Buffer.from('Hello') });
  await page.getByLabel('Files and records').getByText('taken (2).txt').waitFor();

  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByText('Its reminder stays.').waitFor();
  await page.getByRole('button', { name: 'Delete the memory' }).click();
  await page.getByText('Deleted.').waitFor();
  assert.equal(await page.getByRole('button', { name: 'Add a note' }).count(), 0);
  await page.getByRole('button', { name: 'Restore' }).click();
  await page.getByRole('button', { name: 'Add a note' }).waitFor();
  assert.deepEqual(sent.map((s) => s.name), ['AddMemoryNote', 'ChangeMemoryNote', 'RemoveMemoryNote', 'UndoMemoryChange', 'AttachMemoryFile', 'AttachMemoryFile', 'DeleteMemory', 'RestoreMemory']);
});

test('Quick add: a note is kept with its text, then a reminder about it', async (t) => {
  const page = await openApp(t);
  const sent = recordMutations(page);
  await page.getByRole('button', { name: 'Quick add' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Note/ }).click();
  await page.getByRole('dialog').getByLabel('Title').fill('Spare key');
  await page.getByRole('dialog').getByLabel('Text').fill('With the neighbor.');
  await page.getByRole('dialog').getByRole('button', { name: 'Keep' }).click();
  await page.waitForURL(/\/brain\/memories\/owner\/made-/);
  await page.getByLabel('Notes', { exact: true }).getByText('With the neighbor.').waitFor();
  const id = new URL(page.url()).pathname.slice('/brain/memories/'.length);

  await page.getByRole('button', { name: 'Remind me about it' }).click();
  await page.getByRole('dialog').getByLabel('Title').fill('Get the key back');
  await page.getByRole('dialog').getByRole('button', { name: 'Add' }).click();
  await page.waitForURL(/\/automations\/reminders\/made-/);
  assert.deepEqual(sent.map((s) => s.name), ['CreateNote', 'AddMemoryNote', 'CreateAutomationReminder']);
  assert.equal(sent[2].variables.definition.context, `brain:${id}`);
  await page.getByRole('link', { name: 'Open what it is about' }).click();
  await page.getByLabel('Reminders', { exact: true }).getByText('Get the key back').waitFor();
});

test('a new note whose text could not be kept: trying again does not make a second one', async (t) => {
  const page = await openApp(t, { fail: ['AddMemoryNote'], path: '/brain/memories?new' });
  const sent = recordMutations(page);
  await page.getByRole('dialog').getByLabel('Title').fill('Spare key');
  await page.getByRole('dialog').getByLabel('Text').fill('With the neighbor.');
  await page.getByRole('dialog').getByRole('button', { name: 'Keep' }).click();
  await page.getByText(/The note is kept, but not its text/).waitFor();
  await page.context().clearCookies({ name: 'mock-fail' });
  await page.getByRole('dialog').getByRole('button', { name: 'Keep' }).click();
  await page.getByLabel('Notes', { exact: true }).getByText('With the neighbor.').waitFor();
  assert.deepEqual(sent.map((s) => s.name), ['CreateNote', 'AddMemoryNote', 'AddMemoryNote']);
});

/** Opens the share page with what the service worker would have kept. */
async function openShared(page, shared, files = []) {
  await page.evaluate(
    async ({ shared, files }) => {
      const cache = await caches.open('shared');
      const kept = files.map(({ name, type, body }, i) => ({ key: `/shared/s1/file/${i}`, name, type, size: body.length }));
      for (const [i, file] of files.entries()) await cache.put(kept[i].key, new Response(file.body, { headers: { 'content-type': file.type } }));
      await cache.put('/shared/s1', new Response(JSON.stringify({ title: '', text: '', url: '', at: Date.now(), ...shared, files: kept })));
    },
    { shared, files },
  );
  await page.goto(APP + '/share/s1');
  await page.getByRole('heading', { name: 'Keep in the brain' }).waitFor();
}

test('share: a link becomes a bookmark with one tap', async (t) => {
  const page = await openApp(t);
  const sent = recordMutations(page);
  await openShared(page, { title: 'A good read', text: 'https://www.example.com/read?utm_source=phone' });
  assert.equal(await page.getByRole('button', { name: /New bookmark/ }).getAttribute('aria-pressed'), 'true');
  await page.getByRole('button', { name: 'Keep' }).click();
  await page.waitForURL(/\/brain\/memories\/owner\/made-/);
  await page.getByRole('heading', { name: 'A good read' }).waitFor();
  const open = page.getByRole('link', { name: 'Open the page' });
  assert.equal(await open.getAttribute('href'), 'https://www.example.com/read');
  assert.equal(await open.getAttribute('target'), '_blank');
  assert.deepEqual(sent.map((s) => s.name), ['CreateBookmark', 'AddMemoryAddress']);
  await page.goto(APP + '/share/s1');
  await page.getByRole('heading', { name: 'Nothing shared' }).waitFor();
  await page.goto(APP + '/brain/memories?kind=BOOKMARK');
  await page.getByLabel('Memories').getByRole('link', { name: /A good read\s*example\.com/ }).waitFor();
});

test('share: a link can still be a note, with the address in it', async (t) => {
  const page = await openApp(t);
  const sent = recordMutations(page);
  await openShared(page, { title: 'A good read', text: 'https://example.com/read' });
  await page.getByRole('button', { name: /New note/ }).click();
  await page.getByLabel('Text', { exact: true }).fill('For the train');
  await page.getByRole('button', { name: 'Keep' }).click();
  await page.waitForURL(/\/brain\/memories\/owner\/made-/);
  await page.getByRole('link', { name: 'https://example.com/read' }).waitFor();
  assert.deepEqual(sent.map((s) => s.name), ['CreateNote', 'AddMemoryNote']);
  assert.equal(sent[1].variables.input.text, 'For the train\nhttps://example.com/read');
});

test('share: a page kept already is not kept twice, and one deleted comes back', async (t) => {
  const page = await openApp(t);
  const sent = recordMutations(page);
  const link = { title: 'Maps', text: 'https://example.com/maps?utm_source=phone' };
  await openShared(page, link);
  await page.getByRole('button', { name: /Maps for cyclists.*has this page already/s }).waitFor();
  assert.equal(await page.getByRole('button', { name: /New bookmark/ }).count(), 0);
  await page.getByLabel('Note (optional)').fill('The best for gravel.');
  await page.getByRole('button', { name: 'Keep' }).click();
  await page.waitForURL(/\/brain\/memories\/owner\/maps$/);
  await page.getByLabel('Notes', { exact: true }).getByText('The best for gravel.', { exact: true }).waitFor();
  assert.deepEqual(sent.map((s) => s.name), ['AddMemoryNote']);

  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Delete the memory' }).click();
  await page.getByText('deleted', { exact: true }).waitFor();
  await openShared(page, link);
  await page.getByRole('button', { name: /has this page, deleted/ }).waitFor();
  await page.getByRole('button', { name: 'Keep', exact: true }).click();
  await page.waitForURL(/\/brain\/memories\/owner\/maps$/);
  await page.getByRole('link', { name: 'Open the page' }).waitFor();
  assert.deepEqual(sent.map((s) => s.name), ['AddMemoryNote', 'DeleteMemory', 'RestoreMemory']);
});

test('share: when it could not look for the page, Keep looks first', async (t) => {
  const page = await openApp(t, { fail: ['MemoryAt'] });
  const sent = recordMutations(page);
  await openShared(page, { title: 'Maps', text: 'https://example.com/maps' });
  await page.getByRole('alert').waitFor();
  await page.context().clearCookies({ name: 'mock-fail' });
  await page.getByRole('button', { name: 'Keep' }).click();
  await page.getByRole('button', { name: /has this page already/ }).waitFor();
  assert.deepEqual(sent, []);
});

test('share: a bookmark whose address failed is tried again, and not made twice', async (t) => {
  const page = await openApp(t, { fail: ['AddMemoryAddress'] });
  const sent = recordMutations(page);
  await openShared(page, { title: 'A good read', text: 'https://example.com/read' });
  await page.getByRole('button', { name: 'Keep' }).click();
  await page.getByText(/Not everything is kept yet/).waitFor();
  await page.context().clearCookies({ name: 'mock-fail' });
  await page.getByRole('button', { name: 'Keep' }).click();
  await page.getByRole('link', { name: 'Open the page' }).waitFor();
  assert.deepEqual(sent.map((s) => s.name), ['CreateBookmark', 'AddMemoryAddress', 'AddMemoryAddress']);
});

test('share: files go to a memory found by typing; a failed step is tried again, and nothing twice', async (t) => {
  const page = await openApp(t, { fail: ['AttachMemoryFile'] });
  const sent = recordMutations(page);
  await openShared(page, { title: 'Scans' }, [{ name: 'one.txt', type: 'text/plain', body: 'One' }, { name: 'two.txt', type: 'text/plain', body: 'Two' }]);
  await page.getByLabel('Find a memory').fill('internet');
  await page.getByRole('group', { name: 'Where to' }).getByRole('button', { name: /Home internet/ }).click();
  assert.equal(await page.getByLabel('Title').count(), 0);
  await page.getByRole('button', { name: 'Keep' }).click();
  await page.getByText(/Not everything is kept yet/).waitFor();
  await page.context().clearCookies({ name: 'mock-fail' });
  await page.getByRole('button', { name: 'Keep' }).click();
  await page.waitForURL(/\/brain\/memories\/owner\/internet$/);
  const files = page.getByLabel('Files and records');
  await files.getByText('one.txt').waitFor();
  await files.getByText('two.txt').waitFor();
  await page.getByLabel('Notes', { exact: true }).getByText('Scans').waitFor();
  assert.deepEqual(sent.map((s) => s.name), ['AddMemoryNote', 'AttachMemoryFile', 'AttachMemoryFile', 'AttachMemoryFile']);
  assert.equal(sent.at(-1).variables.input.path, 'brain/contract/internet/two.txt');
});

test('coupons: from the list to the barcode for the till, then used', async (t) => {
  const page = await openApp(t);
  const sent = recordMutations(page);
  await page.goto(APP + '/coupons');
  const valid = page.getByLabel('Valid now').getByRole('link');
  assert.match(await valid.nth(0).innerText(), /free coffee[^]*last day/);
  await page.getByLabel('Later').getByText('starts in 3 days').waitFor();
  await valid.nth(1).click();
  await page.waitForURL(/\/coupons\/c1$/);
  await page.getByText('Take the paper: copies are not accepted.').waitFor();
  await page.getByText('Once only. Not with other coupons.').waitFor();

  await page.getByRole('button', { name: 'Show the barcode full screen' }).click();
  const full = page.getByRole('dialog', { name: 'Barcode' });
  await full.getByText('1234567890128').waitFor();
  assert.deepEqual(await full.boundingBox(), { x: 0, y: 0, ...PHONE });
  await full.click();
  await full.waitFor({ state: 'detached' });

  await page.getByRole('button', { name: 'Used', exact: true }).click();
  assert.equal(sent.length, 0);
  await page.getByRole('dialog').getByRole('button', { name: 'Yes, used' }).click();
  await page.getByText(/^used on /).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Used', exact: true }).count(), 0);
  assert.deepEqual(sent.map((s) => s.name), ['UseCoupon', 'StopCouponAlerts']);
  assert.deepEqual(sent[1].variables, { key: 'coupon:owner/c1' });
  await page.getByText('‹ Coupons').click();
  await page.getByLabel('Valid now').getByText('free coffee').waitFor();
  assert.equal(await page.getByText('500 Ft off').count(), 0);
});

test('coupons: a failed stop of the alerts is said, and can be tried again', async (t) => {
  const page = await openApp(t, { fail: ['StopCouponAlerts'], path: '/coupons/c1' });
  await page.getByRole('button', { name: 'Used', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Yes, used' }).click();
  await page.getByRole('alert').getByText(/marked used, but its alerts could not be stopped/).waitFor();
  await page.getByRole('button', { name: 'Used', exact: true }).waitFor();
});

test('agents: a changed skill shows what changes, and is approved with the text that was shown', async (t) => {
  const page = await openApp(t);
  const sent = recordMutations(page);
  await page.goto(APP + '/agents');
  await page.getByLabel('Waiting for you').getByRole('link', { name: /tea/ }).click();
  await page.waitForURL(/memory=owner%2Fg2$/);
  const changes = page.getByLabel('What changes');
  await changes.getByText('- Wait three minutes.').waitFor();
  await changes.getByText('+ Wait five minutes.').waitFor();
  await page.getByLabel('In force now').getByText('Wait three minutes.').waitFor();
  await page.getByRole('button', { name: 'Approve' }).click();
  await page.getByText(/^Approved: your agents follow it/).waitFor();
  assert.deepEqual(sent, [{ name: 'ApproveBrainGuidance', variables: { input: { memoryId: 'owner/g2', digest: 'd3' } } }]);
  await page.getByLabel('In force now').getByText('Wait five minutes.').waitFor();
  assert.equal(await page.getByRole('button', { name: 'Approve' }).count(), 0);
});

test('agents: a text that changed since it was shown is not approved, and is read again', async (t) => {
  const page = await openApp(t);
  await page.route('**/graphql', async (route) => {
    const body = route.request().postDataJSON();
    if (!/ApproveBrainGuidance/.test(body.query)) return route.fallback();
    body.variables.input.digest = 'older';
    await route.continue({ postData: JSON.stringify(body) });
  });
  await page.goto(APP + '/agents?memory=owner%2Fg3');
  await page.getByRole('button', { name: 'Approve' }).click();
  await page.getByRole('alert').getByText(/says something else by now/).waitFor();
  assert.equal(await page.getByText(/^Approved:/).count(), 0);
  await page.getByRole('button', { name: 'Retry' }).click();
  await page.getByRole('alert').waitFor({ state: 'detached' });
  await page.getByLabel('The text to approve').waitFor();
});

test('agents: a new skill is refused only after asking', async (t) => {
  const page = await openApp(t);
  const sent = recordMutations(page);
  await page.goto(APP + '/agents?memory=owner%2Fg3');
  await page.getByRole('button', { name: 'Refuse' }).click();
  assert.equal(sent.length, 0);
  await page.getByRole('dialog').getByRole('button', { name: 'Refuse it' }).click();
  await page.waitForURL(/\/agents$/);
  await page.getByLabel('Waiting for you').getByText('tea').waitFor();
  assert.equal(await page.getByText('packing').count(), 0);
  assert.deepEqual(sent, [{ name: 'RemoveBrainGuidance', variables: { input: { memoryId: 'owner/g3' } } }]);
});

test('agents: the core shows scores and votes, and the owner votes with a reason', async (t) => {
  const page = await openApp(t);
  const sent = recordMutations(page);
  await page.goto(APP + '/agents');
  await page.getByLabel('Rules', { exact: true }).getByText('Short answers').waitFor();
  await page.getByText(/1.240 of 10.000 characters used/).waitFor();
  assert.deepEqual(await page.getByLabel('Core memories').locator('.end').allTextContents(), ['Alex2.5', 'Alex0.9']);
  await page.getByLabel('Next in line').getByRole('link', { name: /The red kite/ }).click();
  await page.waitForURL(/core=owner%2Fkite&of=claude$/);
  await page.getByText("Next in line for Claude's core").waitFor();
  await page.getByLabel('Votes').getByText('Claude: opened it').waitFor();
  await page.getByLabel('Why (optional)').fill('Asked about it every week');
  await page.getByRole('button', { name: 'Vote up' }).click();
  await page.getByText('Your vote counts. Its score is 3.2 now: a core memory.').waitFor();
  await page.getByLabel('Votes').getByText('Asked about it every week').waitFor();
  await page.getByText('Core memory: Claude knows it at the start of every conversation').waitFor();
  assert.deepEqual(sent, [{ name: 'VoteOnBrainMemories', variables: { input: { votes: [{ memoryId: 'owner/kite', up: true, reason: 'Asked about it every week' }] } } }]);
  await page.getByRole('link', { name: 'Open the memory' }).click();
  await page.waitForURL(/\/brain\/memories\/owner(\/|%2F)kite$/);
});

test('agents: a vote down takes a memory out of the core, and says so', async (t) => {
  const page = await openApp(t);
  const sent = recordMutations(page);
  await page.goto(APP + '/agents');
  await page.getByLabel('Core memories').getByRole('link', { name: /Prefers green tea/ }).click();
  await page.getByRole('button', { name: 'Vote down' }).click();
  await page.getByText(/Its score is .2\.1 now: not in the core\./).waitFor();
  await page.getByText("This memory is neither in Claude's core nor next in line.").waitFor();
  assert.deepEqual(sent, [{ name: 'VoteOnBrainMemories', variables: { input: { votes: [{ memoryId: 'owner/tea', up: false }] } } }]);
  await page.getByRole('link', { name: 'Agents' }).first().click();
  await page.getByLabel('Core memories').getByRole('link', { name: /The model boat/ }).waitFor();
  assert.equal(await page.getByText('Prefers green tea').count(), 0);
});

test('agents: each agent has a core of its own', async (t) => {
  const page = await openApp(t, { path: '/agents' });
  const core = page.getByLabel('Core memories');
  await core.getByRole('link', { name: /The model boat/ }).waitFor();
  assert.equal(await core.getByText('How the knots are drawn').count(), 0);
  await page.getByLabel('Whose core').getByRole('button', { name: 'ChatGPT' }).click();
  await page.waitForURL(/\/agents\?of=chatgpt$/);
  await core.getByRole('link', { name: /How the knots are drawn/ }).click();
  await page.waitForURL(/core=chatgpt%2Fknots&of=chatgpt$/);
  await page.getByText('Core memory: ChatGPT knows it at the start of every conversation').waitFor();
  await page.getByLabel('Votes').getByText('ChatGPT: up').waitFor();
  await page.getByRole('link', { name: 'Agents' }).first().click();
  await page.waitForURL(/\/agents\?of=chatgpt$/);
  await page.getByLabel('Whose core').getByRole('button', { name: 'Gemini' }).click();
  await core.getByRole('link', { name: /The model boat/ }).waitFor();
  assert.equal(await core.getByText('How the knots are drawn').count(), 0);
});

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

/** The card on top of the deck, by its title. */
const topCard = (page, name) => page.locator('.deck-top').and(page.getByRole('article', { name }));
/** The buttons under the card. */
const deckBar = (page) => page.getByRole('group', { name: 'Decide' });
/** The deck with one card on top, by its key. */
const openDeck = (t, card, options = {}) => openApp(t, { path: '/decisions?card=' + encodeURIComponent(card), ...options });
/** Swipes the top card sideways as a finger would, away from its buttons and links. */
async function swipeTop(page, dx, dy = 0) {
  const box = await page.locator('.deck-top').boundingBox();
  const [x, y] = [box.x + box.width / 2, box.y + 12];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 12 });
  await page.mouse.up();
}

for (const viewport of [PHONE, WIDE]) {
  test('to decide: a question shows what each choice does, and the answer is sent once at ' + viewport.width, async (t) => {
    const page = await openApp(t, { viewport, path: '/decisions' });
    const sent = recordMutations(page);
    const bill = topCard(page, 'The water bill is not the usual amount. What now?');
    await bill.getByText('Runs mail_update').waitFor();
    assert.equal(await page.locator('.deck-top').count(), 1, 'one card at a time');
    assert.match(await bill.innerText(), /inbox: false\s+read: true/);
    await bill.getByText('Does nothing: only your answer is kept.').waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'nothing wider than the screen');
    await bill.getByRole('button', { name: 'Add a comment' }).click();
    await bill.getByLabel('Comment').fill('Paid by hand');
    await bill.getByRole('button', { name: 'Archive the mail' }).click();
    await page.getByRole('status').getByText('Archive the mail').waitFor();
    await topCard(page, /Two bookmarks/).waitFor();
    assert.equal(sent.length, 0, 'it can still be undone');
    await page.getByRole('button', { name: 'Decided' }).click();
    await page.getByLabel('Decided').getByRole('link', { name: /The water bill/ }).click();
    assert.deepEqual(sent, [{ name: 'AnswerAutomationDecision', variables: { input: { id: 'd1', choice: 0, comment: 'Paid by hand' } } }]);
    await page.getByText('Paid by hand').waitFor();
    await page.getByRole('link', { name: 'Open its run' }).waitFor();
  });

  test('to decide: swiping approves or refuses a rule or skill, whose whole text is on the card at ' + viewport.width, async (t) => {
    const page = await openDeck(t, 'guidance:owner/g3', { viewport });
    const sent = recordMutations(page);
    const packing = topCard(page, 'New skill: packing');
    await packing.getByLabel('The text to approve').getByText('List the days first.').waitFor();
    await swipeTop(page, 40);
    await packing.waitFor();
    await swipeTop(page, 200);
    await page.getByRole('status').getByText('Approve').waitFor();
    await page.getByRole('button', { name: 'Undo' }).click();
    await packing.getByLabel('The text to approve').waitFor();
    assert.deepEqual(sent, [], 'an undone answer is never sent');
    await swipeTop(page, -200);
    await page.getByRole('status').getByText('Refuse').waitFor();
    await page.waitForRequest((r) => r.postData()?.includes('RemoveBrainGuidance') === true);
    assert.deepEqual(sent, [{ name: 'RemoveBrainGuidance', variables: { input: { memoryId: 'owner/g3' } } }]);
  });
}

test('to decide: a changed skill shows what changes; keeping the old one leaves it in force', async (t) => {
  const page = await openDeck(t, 'guidance:owner/g2');
  const sent = recordMutations(page);
  const tea = topCard(page, 'Changed skill: tea');
  assert.match(await tea.getByLabel('What changes').innerText(), /- Wait three minutes\.\s+\+ Wait five minutes\./);
  await deckBar(page).getByRole('button', { name: 'Keep the old one' }).click();
  await page.getByRole('status').getByText('Keep the old one').waitFor();
  // Looking at what is decided sends it first.
  await page.getByRole('button', { name: 'Decided' }).click();
  await page.getByLabel('Decided').waitFor();
  await page.goto(APP + '/agents');
  // Nothing of it waits, and it still guides.
  await page.getByLabel('Skills').getByRole('link', { name: /tea/ }).waitFor();
  assert.equal(await page.getByLabel('Waiting for you').getByText('tea').count(), 0);
  assert.deepEqual(sent, [{ name: 'SaveBrainGuidance', variables: { input: { memoryId: 'owner/g2', role: 'SKILL', name: 'tea', appliesWhen: 'making tea', text: 'Warm the pot.\nWait three minutes.' } } }]);
});

test('to decide: approving gives back the text that was read; the arrow keys swipe', async (t) => {
  const page = await openDeck(t, 'guidance:owner/g2', { viewport: WIDE });
  const sent = recordMutations(page);
  await topCard(page, 'Changed skill: tea').getByLabel('What changes').waitFor();
  await page.keyboard.press('ArrowRight');
  await page.getByRole('status').getByText('Approve').waitFor();
  await page.waitForRequest((r) => r.postData()?.includes('ApproveBrainGuidance') === true);
  assert.deepEqual(sent, [{ name: 'ApproveBrainGuidance', variables: { input: { memoryId: 'owner/g2', digest: 'd3' } } }]);
});

test('to decide: an answer that is refused brings its card back and says why', async (t) => {
  const page = await openDeck(t, 'guidance:owner/g3', { fail: ['ApproveBrainGuidance'] });
  await topCard(page, 'New skill: packing').getByLabel('The text to approve').waitFor();
  await deckBar(page).getByRole('button', { name: 'Approve' }).click();
  await page.getByText(/^Not done: New skill: packing\./).waitFor();
  await topCard(page, 'New skill: packing').waitFor();
});

test('to decide: one open again says why, is not swiped, and what may not be undone is asked once more', async (t) => {
  const page = await openDeck(t, 'd2');
  const sent = recordMutations(page);
  const older = topCard(page, /Two bookmarks/);
  await older.getByText('Your last answer did not work: The brain did not answer.').waitFor();
  await swipeTop(page, 200);
  await page.keyboard.press('ArrowRight');
  await older.getByRole('button', { name: 'Delete it', exact: true }).click();
  await older.getByRole('button', { name: 'Not now' }).click();
  await older.getByRole('button', { name: 'Delete it', exact: true }).click();
  assert.equal(await page.locator('.deck-held').count(), 0, 'nothing answered before the second yes');
  await older.getByRole('button', { name: 'Do it: Delete it' }).click();
  await page.getByRole('status').getByText('Delete it').waitFor();
  await page.waitForRequest((r) => r.postData()?.includes('AnswerAutomationDecision') === true);
  assert.equal(sent.length, 1);
});

test('to decide: a mail the brain held is answered on its card', async (t) => {
  const page = await openDeck(t, 'p1');
  const sent = recordMutations(page);
  const held = topCard(page, 'Your library card');
  assert.equal(await held.getByRole('link', { name: 'See what it is about' }).getAttribute('href'), '/mail?message=m7');
  await deckBar(page).getByRole('button', { name: 'Leave it out' }).click();
  await page.waitForRequest((r) => r.postData()?.includes('AnswerBrainProposal') === true);
  assert.deepEqual(sent, [{ name: 'AnswerBrainProposal', variables: { input: { proposalId: 'p1', choice: 1 } } }]);
});

test('to decide: later puts a card at the back, and what is decided elsewhere opens there', async (t) => {
  const page = await openDeck(t, 'provider:calendar');
  const calendar = topCard(page, /Changed connection: Calendar/);
  await calendar.waitFor();
  const waits = await page.locator('.deck-count').innerText();
  await deckBar(page).getByRole('button', { name: 'Later' }).click();
  await topCard(page, /water bill/).waitFor();
  assert.equal(await page.locator('.deck-count').innerText(), waits, 'it still waits');
  await page.goto(APP + '/decisions?card=anime');
  await topCard(page, /An anime not found on nyaa/).waitFor();
  await deckBar(page).getByRole('button', { name: 'Open' }).click();
  await page.waitForURL(/\/sources\?anime=all$/);
});

test('to decide: a card longer than the screen scrolls, with its buttons in reach', async (t) => {
  const page = await openDeck(t, 'd1');
  await topCard(page, /water bill/).waitFor();
  assert.match(await page.locator('.deck-top').evaluate((e) => getComputedStyle(e).touchAction), /^(auto|manipulation)$/, 'a card that is not swiped leaves touches alone');
  await page.goto(APP + '/decisions?card=guidance%3Aowner%2Fg3');
  await topCard(page, 'New skill: packing').getByLabel('The text to approve').waitFor();
  assert.equal(await page.locator('.deck-top').evaluate((e) => getComputedStyle(e).touchAction), 'pan-y', 'up and down scrolls the page');
  await page.locator('.deck-top').evaluate((e) => (e.style.minHeight = '3000px'));
  const bar = await deckBar(page).boundingBox();
  const tabs = await page.locator('.tabs').boundingBox();
  assert.ok(bar.y > 0 && bar.y + bar.height <= tabs.y, 'the buttons stay above the tab bar');
});

test('to decide: a service that cannot be asked is named, and the others still show', async (t) => {
  const page = await openApp(t, { path: '/decisions', fail: ['WaitingBills'] });
  await page.getByText('Could not ask Bills: something may wait there too.').waitFor();
  await topCard(page, /water bill/).waitFor();
});

test('to decide: nothing waits', async (t) => {
  const page = await openApp(t, { path: '/decisions', missing: ['automationDecisions', 'automationRuns', 'brainReviewPile', 'brainGuidance', 'bills', 'statements', 'syncUnmatchedAnime', 'syncManga', 'connectionsStatus'] });
  await page.getByText('Nothing waits for you.').waitFor();
});

test('a notification button answers once on opening, and says what was chosen', async (t) => {
  const page = await openApp(t);
  const sent = recordMutations(page);
  await page.goto(APP + '/decisions/d1/answer?choice=2&key=k1');
  await page.getByText('Answered: Leave it.').waitFor();
  await page.waitForLoadState('networkidle');
  assert.deepEqual(sent, [{ name: 'AnswerAutomationDecision', variables: { input: { id: 'd1', choice: 2, buttonKey: 'k1' } } }]);
  // pressed again on another device
  await page.reload();
  await page.getByText('Nothing was changed. It was decided already.').waitFor();
  await page.getByRole('link', { name: 'Open the question' }).click();
  await page.waitForURL(/\/decisions\/d1$/);
});

test('a link to an answer without the notification\'s key answers nothing', async (t) => {
  const page = await openApp(t);
  const sent = recordMutations(page);
  await page.goto(APP + '/decisions/d1/answer?choice=0');
  await page.getByText(/This link is not whole, so nothing was answered/).waitFor();
  await page.goto(APP + '/decisions/d1/answer?choice=0&key=other');
  await page.getByText(/Nothing was changed\./).waitFor();
  assert.equal(sent.length, 1, 'only the one with a key was sent, and refused');
});

test('to decide on Home: the count and the first questions, each leading to its page', async (t) => {
  const session = randomUUID();
  const page = await openApp(t, { session });
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Add To decide' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  const widget = page.locator('.home [data-widget="automations.decisions"]');
  await widget.getByText('wait for you').waitFor();
  await widget.getByRole('link', { name: /The water bill/ }).click();
  await page.waitForURL(/\/decisions\?card=d1$/);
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

test('an alert opens the exact release and handles an expired item', async (t) => {
  const page = await openApp(t, { path: '/sources?item=i2', viewport: PHONE });
  await page.getByText('Paper.Kites.2026.1080p').waitFor();
  await page.getByText('Film (HUN HD)').waitFor();
  const link = page.getByRole('link', { name: 'Open on ncore.pro' });
  assert.equal(await link.getAttribute('href'), 'https://ncore.pro/torrents.php?action=details&id=42');
  await page.goto(APP + '/sources?item=expired');
  await page.getByText('This item is no longer in Sources.').waitFor();
});

test('nCore creates a one-time movie rule with the words in order', async (t) => {
  const page = await openApp(t, { path: '/sources?source=s1', viewport: PHONE });
  await page.getByRole('button', { name: 'Add movie alert' }).click();
  await page.getByLabel('Movie title and optional release details').fill('Paper Kites 2026 1080p');
  const sent = page.waitForRequest((req) => req.url().endsWith('/graphql') && req.postData()?.includes('mutation CreateAutomationRule'));
  await page.getByRole('button', { name: 'Create alert' }).click();
  const { document } = (await sent).postDataJSON().variables.input;
  assert.equal(document.trigger.event, 'sync.item.received');
  assert.equal(document.steps[0].check[2].matches, '*Paper*Kites*2026*1080p*');
  assert.equal(document.steps[1].notify.once, true);
  await page.waitForURL(/\/automations\?rule=/);
});

for (const viewport of [PHONE, WIDE]) {
  test('IMDb discovery and independent decisions at ' + viewport.width, async t => {
    const page = await openApp(t, { viewport, path: '/sources?source=discovery' });
    const button = name => page.getByRole('button', { name, exact: true });
    const mutation = name => page.waitForRequest(req => req.url().endsWith('/graphql') && req.postData()?.includes('mutation ' + name));
    await button('Add discovery alert').click();
    const sent = mutation('CreateAutomationRule');
    await button('Save discovery alert').click();
    const rule = (await sent).postDataJSON().variables.input.document;
    assert.equal(rule.steps[0].check[1].contains, 'Sci-Fi');
    assert.equal(rule.steps[1].notify.oncePer, '{{ trigger.data.fields.imdbId.0 }}');
    await page.waitForURL(/\/automations\?rule=/);
    await page.goto(APP + '/notifications');
    await page.locator('.card.list > button.r').first().click();
    await button('Open').click();
    await page.waitForURL(/discovery=tt123/);
    await button('Alert me on nCore').click();
    await page.getByText('Paper.Kites.2026.UHD', { exact: true }).waitFor();
    const alert = mutation('CreateAutomationRule');
    await button('Create alert').click();
    const release = (await alert).postDataJSON().variables.input.document;
    assert.equal(release.steps[1].notify.once, true);
    assert.equal(release.ruleKey, 'release_tt123');
    await page.waitForURL(/\/automations\?rule=/);
    await page.goto(APP + '/sources?discovery=tt123');
    const plan = mutation('CreateMediaEntry');
    await button('Add to planning').click();
    assert.equal((await plan).postDataJSON().variables.input.status, 'WANT_TO');
    await page.waitForURL(/\/media\?entry=/);
  });
}

test('IMDb stays accessible with unavailable actions or a missing discovery', async t => {
  const page = await openApp(t, { path: '/sources?discovery=tt123', missing: ['createMediaEntry', 'createAutomationRule'] });
  const external = page.getByRole('link', { name: 'View on IMDb' });
  assert.equal(await external.getAttribute('target'), '_blank');
  assert.equal(await external.getAttribute('href'), 'https://www.imdb.com/title/tt123/');
  await page.getByText('Media is unavailable for planning').waitFor();
  await page.goto(APP + '/sources?discovery=tt0');
  await page.getByText('This discovery is unavailable.').waitFor();
  assert.equal(await external.getAttribute('href'), 'https://www.imdb.com/title/tt0/');
  await page.goto(APP + '/sources?discovery=tt1%2F..');
  await page.getByText('This discovery is unavailable.').waitFor();
  assert.equal(await external.count(), 0);
});

for (const viewport of [PHONE, WIDE]) {
  test('Movie discoveries widget and filters at ' + viewport.width, async t => {
    const page = await openApp(t, { viewport });
    page.setDefaultTimeout(5000);
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.getByRole('button', { name: /Add Movie discoveries/ }).click();
    await page.getByRole('button', { name: 'Save' }).click();
    const card = page.locator('.home [data-widget="sync.movies"]');
    await card.getByText('Paper Kites').waitFor();
    assert.equal(await card.locator('.r').count(), 5);
    assert.equal(await card.getByText('The Glass Observatory').count(), 0);
    const imdb = card.getByRole('link', { name: 'View Paper Kites on IMDb' });
    assert.equal(await imdb.getAttribute('href'), 'https://www.imdb.com/title/tt123/');
    assert.equal(await imdb.getAttribute('target'), '_blank');
    await card.locator('.wh').click();
    await page.getByText('Midnight Trains').waitFor();
    assert.equal(await page.getByText('The Winter Ferry').count(), 0);
    await page.getByLabel('Include unknown release years').check();
    await page.getByText('The Glass Observatory').waitFor();
    await page.getByLabel('Genre', { exact: true }).selectOption('Sci-Fi');
    await page.getByLabel('Release year', { exact: true }).selectOption(String(new Date().getFullYear()));
    assert.equal(await page.locator('.rows .r').count(), 1);
    await page.getByLabel('Search discoveries').fill('other');
    await page.getByText('No recent discoveries match these filters.').waitFor();
    await page.getByLabel('Search discoveries').fill('kites');
    await page.getByText('Paper Kites', { exact: true }).click();
    await page.getByText('Add to planning').waitFor();
    await page.getByText('Alert me on nCore').waitFor();
    await page.locator('a.back').click();
    await page.getByText('Paper Kites', { exact: true }).waitFor();
    assert.equal(await page.getByLabel('Search discoveries').inputValue(), 'kites');
    assert.equal(await page.getByLabel('Genre', { exact: true }).inputValue(), 'Sci-Fi');
  });
}

for (const viewport of [PHONE, WIDE]) {
  test('Regional cinema calendars at ' + viewport.width, async t => {
    const page = await openApp(t, { viewport });
    page.setDefaultTimeout(5000);
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    const add = page.getByRole('button', { name: 'Add Upcoming releases' });
    await add.click();
    await add.click();
    await page.getByRole('button', { name: 'Save' }).click();
    const cards = page.locator('.home [data-widget="sync.upcomingReleases"]');
    const hu = cards.first();
    await hu.getByText('River Song', { exact: true }).waitFor();
    assert.equal(await hu.locator('.r').count(), 5);
    assert.deepEqual(await hu.locator('.r b').allTextContents(), ['River Song', 'The Day Train', 'Wind Rose', 'Blue Sky', 'Last Call']);
    const link = hu.getByRole('link', { name: 'View River Song on IMDb' });
    assert.equal(await link.getAttribute('href'), 'https://www.imdb.com/title/tt900/');
    await page.context().route('https://www.imdb.com/**', route => route.fulfill({ body: 'IMDb' }));
    const popup = page.waitForEvent('popup');
    await link.click();
    await (await popup).close();
    assert.equal(new URL(page.url()).pathname, '/');
    // a film of the Hungarian schedule without an IMDb link has no page to open
    assert.equal(await hu.getByRole('link', { name: /The Day Train/ }).count(), 0);
    await cards.last().locator('.wh').click();
    await page.getByText('Field Notes US', { exact: true }).waitFor();
    assert.equal(await page.getByLabel('Cinema country').inputValue(), 'US');
    assert.equal(await page.getByRole('link', { name: 'View The Day Train US on TMDB' }).getAttribute('href'), 'https://www.themoviedb.org/movie/21');
    await page.getByText('This product uses the TMDB API but is not endorsed or certified by TMDB.').waitFor();
    await page.getByLabel('Cinema country').selectOption('HU');
    await page.getByText('Late Light', { exact: true }).waitFor();
    await page.getByLabel('Genre', { exact: true }).selectOption('Drama');
    await page.getByLabel('Search releases').fill('train');
    await page.getByText('No films match these filters.').waitFor();
    await page.getByLabel('Search releases').fill('river');
    await page.reload();
    await page.getByText('River Song', { exact: true }).waitFor();
    assert.equal(await page.getByLabel('Genre', { exact: true }).inputValue(), 'Drama');
    assert.equal(await page.getByLabel('Search releases').inputValue(), 'river');
    await page.getByText("Hungarian film distributors' association").waitFor();
    await page.goto(APP + '/sources?source=tmdb');
    await page.getByText('US calendar').click();
    await page.getByText('River Song US', { exact: true }).waitFor();
  });
}

for (const viewport of [PHONE, WIDE]) {
  test('Anime: the widgets, the page and a name chosen at ' + viewport.width, async t => {
    const page = await openApp(t, { viewport });
    page.setDefaultTimeout(5000);
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.getByRole('button', { name: 'Add Planned anime' }).click();
    await page.getByRole('button', { name: 'Add New anime' }).click();
    await page.getByRole('button', { name: 'Save' }).click();
    const planned = page.locator('.home [data-widget="sync.plannedAnime"]');
    const fresh = page.locator('.home [data-widget="sync.newAnime"]');
    await planned.getByText('Harbor Stars', { exact: true }).waitFor();
    // one known to the month only is on the page, not in the widget
    assert.deepEqual(await planned.locator('.r b').allTextContents(), ['Harbor Stars', 'Night Ferry']);
    await fresh.getByText('Harbor Stars', { exact: true }).waitFor();
    assert.deepEqual(await fresh.locator('.r b').allTextContents(),
      ['Harbor Stars', 'Kumo no Fune', 'Glass Comet Season 2', 'Snow Town', 'Tea and Lanterns']);
    await fresh.getByText(/· Planned · TV · Hoshi no Minato$/).waitFor();
    assert.equal(await fresh.getByRole('link', { name: /Kumo no Fune/ }).getAttribute('href'), 'https://myanimelist.net/anime/901');

    await planned.locator('.wh').click();
    await page.getByRole('heading', { name: 'Upcoming anime' }).waitFor();
    await page.getByRole('region', { name: /^Some time in/ }).getByText('Lost Lighthouse').waitFor();
    assert.equal(await page.getByText('Snow Town', { exact: true }).count(), 0);
    await page.getByLabel('Which anime').selectOption('all');
    await page.getByText('Snow Town', { exact: true }).waitFor();
    assert.equal(new URL(page.url()).search, '?anime=all');

    const lost = page.getByRole('region', { name: 'Not found on nyaa' });
    await lost.getByLabel(/^Starport/).selectOption('Hoshi Eki');
    const sent = page.waitForRequest(r => r.postDataJSON()?.query?.includes('mutation ChooseSyncReleaseName'));
    await lost.getByRole('button', { name: 'Save the name of Starport' }).click();
    assert.deepEqual((await sent).postDataJSON().variables.input, { malId: '990', releaseName: 'Hoshi Eki' });
    await page.getByText('Starport is “Hoshi Eki” on nyaa from now on.').waitFor();
    await lost.waitFor({ state: 'detached' }); // the list loads again after the message

    await page.goto(APP + '/sources?source=anime');
    await page.getByText('Your anime on nyaa').waitFor();
    await page.getByRole('button', { name: 'Fetch now', exact: true }).click();
    await page.getByText('Look-up queued.').waitFor();
  });
}

for (const viewport of [PHONE, WIDE]) {
  test('Movies waited for: when each opens and whether it is on nCore at ' + viewport.width, async t => {
    const page = await openApp(t, { viewport, path: '/sources?source=movies' });
    page.setDefaultTimeout(5000);
    await page.getByText('Your movies: cinemas, nCore, trailers').waitFor();
    const movies = page.getByRole('region', { name: 'Movies you wait for' });
    await movies.getByText('Papírsárkányok', { exact: true }).waitFor();
    assert.deepEqual(await movies.locator('.r b').allTextContents(), ['A folyó dala', 'Blue Sky', 'Papírsárkányok']);
    assert.equal(await movies.getByRole('link', { name: 'Paper.Kites.2026.1080p.WEB-DL.H.264.HuN-GROUP' }).getAttribute('href'), 'https://ncore.example/2');
    await movies.getByText('Not in the cinema calendar').waitFor();
    await movies.getByText('Looked for as Blue Sky (with the year)').waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.getByRole('button', { name: 'Fetch now', exact: true }).click();
    await page.getByText('Look-up queued.').waitFor();
  });
}

for (const viewport of [PHONE, WIDE]) {
  test('Manga being read: the latest chapter of each, and one to choose at ' + viewport.width, async t => {
    const page = await openApp(t, { viewport, path: '/sources?source=manga' });
    page.setDefaultTimeout(5000);
    await page.getByText('New chapters of your manga').waitFor();
    const reading = page.getByRole('region', { name: 'Manga you are reading' });
    await reading.getByText('Latest: chapter 51 by Example Scans, 22 Dec 2026').waitFor();
    assert.equal(await reading.getByRole('link', { name: 'Iron Garden' }).getAttribute('href'), 'https://myanimelist.net/manga/1');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const unsure = page.getByRole('region', { name: 'Which manga is it?' });
    await unsure.getByRole('combobox').selectOption('Hoshi to Umi (Manga, 2021)');
    await unsure.getByRole('button', { name: 'Save the choice for Star Sea' }).click();
    await page.getByText('Star Sea is chosen. Its next new chapter is told.').waitFor();
    await unsure.waitFor({ state: 'detached' }); // the list loads again after the message
    await page.getByRole('button', { name: 'Fetch now', exact: true }).click();
    await page.getByText('Look-up queued.').waitFor();
  });
}

for (const viewport of [PHONE, WIDE]) {
  test('A trailer of a movie waited for plays in the app at ' + viewport.width, async t => {
    const page = await openApp(t, { viewport, path: '/sources?source=movies' });
    page.setDefaultTimeout(5000);
    // a stand-in for YouTube's player; it is told which site shows it, as YouTube demands
    const asked = [];
    await page.route('https://www.youtube-nocookie.com/**', async route => {
      asked.push([new URL(route.request().url()).pathname, (await route.request().allHeaders()).referer]);
      await route.fulfill({ contentType: 'text/html', body: '<p>Playing</p>' });
    });
    await page.getByRole('group', { name: 'Trailers of A folyó dala' }).getByRole('link', { name: 'Előzetes' }).click();
    await page.getByRole('heading', { name: 'A folyó dala' }).waitFor();
    await page.getByText('Előzetes · Hungarian · 20 Nov 2026').waitFor();
    await page.frameLocator('iframe.player').getByText('Playing').waitFor();
    assert.equal(await page.getByRole('link', { name: 'Open on YouTube' }).getAttribute('href'), 'https://www.youtube.com/watch?v=made-up-002');
    await page.getByRole('region', { name: 'More trailers' }).getByRole('link', { name: 'Official Trailer' }).click();
    await page.getByText('Official Trailer · 5 Nov 2026').waitFor();
    await page.frameLocator('iframe.player').getByText('Playing').waitFor();
    assert.deepEqual(asked, [['/embed/made-up-002', APP + '/'], ['/embed/made-up-001', APP + '/']]);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.goto(APP + '/sources?trailer=none');
    await page.getByText('There is no such trailer.').waitFor();
  });
}

for (const viewport of [PHONE, WIDE]) {
  test('Hungarian cinema: its changes, its calendar and the alerts at ' + viewport.width, async t => {
    const page = await openApp(t, { viewport, path: '/sources?source=hucinema' });
    page.setDefaultTimeout(5000);
    const button = name => page.getByRole('button', { name, exact: true });
    await page.getByText('New, opens 2027-03-04', { exact: false }).waitFor();
    await page.getByText('Moved from 2027-01-28 to 2027-02-11', { exact: false }).waitFor();
    await button('Fetch now').click();
    await page.getByText('Calendar refresh queued.').waitFor();
    const saved = async () => {
      const sent = page.waitForRequest(r => r.postDataJSON()?.query?.includes('mutation CreateAutomationRule'));
      await button('Save cinema alert').click();
      return (await sent).postDataJSON().variables.input.document.steps[0].check;
    };
    await button('Add cinema alert').click();
    await button('Horror').click();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual((await saved()).slice(1).map(c => c.contains ?? c.hasAny), ['NEW', ['Horror']]);
    await page.waitForURL(/\/automations\?rule=/);
    await page.goto(APP + '/sources?source=hucinema');
    await button('Add cinema alert').click();
    await button('One film').click();
    assert.equal(await button('Save cinema alert').isDisabled(), true);
    await page.getByRole('combobox', { name: 'Film' }).selectOption('tt902');
    assert.equal((await saved())[1].contains, 'tt902');
    await page.goto(APP + '/sources?item=cinema1');
    await page.getByText('Moved from 2027-01-28 to 2027-02-11').waitFor();
    await page.goto(APP + '/sources?source=hucinema');
    await button('HU calendar').click();
    await page.getByText('River Song', { exact: true }).waitFor();
  });
}

for (const viewport of [PHONE, WIDE]) {
  test('Goodreads monthly source and export history at ' + viewport.width, async t => {
    const page = await openApp(t, { viewport, path: '/sources?source=goodreads' });
    await page.getByText('Calendar month (Europe/Budapest)').waitFor();
    await page.getByText(/Cookie request header/).waitFor();
    await page.getByText(/example-library.csv/).waitFor();
    await page.getByRole('button', { name: 'Fetch now' }).click();
    await page.getByText(/Library export queued/).waitFor();
    await page.getByRole('button', { name: 'Switch on' }).waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  });
}

for (const viewport of [PHONE, WIDE]) {
  test('YouTube uploads and channel pages at ' + viewport.width, async t => {
    const page = await openApp(t, { viewport, fail: ['YouTubeUploads'] });
    page.setDefaultTimeout(5000);
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.getByRole('button', { name: 'Add YouTube' }).click();
    await page.getByRole('button', { name: 'Save' }).click();
    const card = page.locator('.home [data-widget="sync.youtube"]');
    await card.getByText('Could not load', { exact: false }).waitFor();
    await page.context().clearCookies({ name: 'mock-fail' });
    await card.getByRole('button', { name: 'Retry' }).click();
    await card.getByText('Along the river').waitFor();
    assert.equal(await card.locator('.r').count(), 5);
    const video = card.getByRole('link', { name: /A quick sketch/ });
    assert.equal(await video.getAttribute('target'), '_blank');
    assert.equal(await video.getAttribute('href'), 'https://www.youtube.com/watch?v=example0001');
    assert.equal(await page.evaluate(() => Object.keys(localStorage).some(k => k.startsWith('widget:sync.youtube'))), false);
    await card.locator('.wh').click();
    await page.getByRole('button', { name: 'Load more' }).click();
    await page.getByText('Field notes 24').waitFor();
    await page.getByLabel('Channel', { exact: true }).selectOption('a');
    await page.getByText('Field notes 23').waitFor();
    assert.equal(await page.locator('.rows .r').count(), 12);
    assert.equal(await page.getByText('A quick sketch').count(), 0);
    await page.context().addCookies([{ name: 'mock-missing', value: 'syncYouTubeUploads', url: APP }]);
    await page.goto(APP);
    await card.getByText(/Not available/).waitFor();
  });
}

test('Daybreak mixes sources, saves a swipe, resumes, and keeps mornings separate', async t => {
  const page = await openApp(t);
  await page.locator('.home [data-widget="sync.daybreak"]').click();
  const top = page.locator('.db-story');
  await top.getByText('City Journal').waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const rect = await top.boundingBox();
  await page.mouse.move(rect.x + 70, rect.y + 110);
  await page.mouse.down();
  await page.mouse.move(rect.x + 270, rect.y + 110, {steps: 12});
  await page.mouse.up();
  await top.getByText('YouTube', { exact:true }).waitFor();
  assert.equal(await top.getByRole('link').getAttribute('href'), 'https://www.youtube.com/watch?v=example0000');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await top.getByText('City Journal').waitFor();
  await page.keyboard.press('ArrowRight');
  await top.getByText('YouTube', {exact:true}).waitFor();
  await page.getByRole('button', {name:'Pass', exact:true}).click();
  await top.getByText('Science Weekly').waitFor();
  await page.reload();
  await top.getByText('Science Weekly').waitFor();
  await page.getByRole('button', {name:'Saved 1'}).click();
  await page.getByRole('dialog').getByText(/night train/).waitFor();
  await page.getByRole('button', {name:'Mark as read'}).click();
  await page.getByText('Swipe right to save a story here.').waitFor();
  await page.reload();
  await top.getByText('Science Weekly').waitFor();
  await page.getByRole('button', {name:'Saved 0'}).waitFor();
  await page.getByRole('button', {name:/Edition [0-9]/}).click();
  await page.getByRole('dialog').getByText(/City Journal · Read/).waitFor();
  await page.getByRole('button', {name:'Save again'}).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', {name:'Saved 1'}).waitFor();
  await page.getByRole('button', {name:'Previous morning'}).click();
  await top.getByText('City Journal').waitFor();
  await page.getByRole('button', {name:'Next morning'}).click();
  await top.getByText('Science Weekly').waitFor();
  await page.keyboard.press('ArrowUp');
  await page.getByRole('dialog').getByText(/tiny telescope/).waitFor();
  await page.keyboard.press('Escape');
  await page.keyboard.press('ArrowLeft');
  await top.getByText('Cinema', {exact:true}).waitFor();
  assert.doesNotMatch(await page.evaluate(() => localStorage.getItem('daybreak.v1')), /youtube|night train|example0000/i);
});

test('Daybreak on Home is a widget: it counts what is left, and can be removed and added', async (t) => {
  const page = await openApp(t);
  const tile = page.locator('.home [data-widget="sync.daybreak"]');
  const left = async () => Number(/(\d+) to flip/.exec(await tile.innerText())?.[1]);
  await tile.getByText(/to flip/).waitFor();
  const before = await left();
  await tile.click();
  await page.locator('.db-story').waitFor();
  await page.getByRole('button', { name: 'Pass', exact: true }).click();
  await page.getByText(/^1 \/ /).waitFor();
  await page.getByRole('button', { name: 'Close Daybreak' }).click();
  await tile.getByText(`${before - 1} to flip`).waitFor();
  assert.doesNotMatch(await page.evaluate(() => localStorage.getItem('widget:sync.daybreak:')), /night train|https?:/i);

  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Remove Daybreak' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByText('Home saved').waitFor();
  assert.equal(await page.locator('.home').getByText('Daybreak').count(), 0);
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Add Daybreak' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await tile.getByText(`${before - 1} to flip`).waitFor();
  assert.equal((await homeWidgets(page)).at(-1), 'sync.daybreak');
});

test('Daybreak keeps the news when video loading fails', async t => {
  const page = await openApp(t, {path:'/morning', viewport:WIDE, fail:['MorningVideos']});
  await page.getByText(/YouTube unavailable/).waitFor();
  await page.locator('.db-story').getByText('City Journal').waitFor();
  await page.context().clearCookies({name:'mock-fail'});
  await page.getByRole('button',{name:'Retry'}).click();
  await page.locator('.db-next').getByText(/Along the river/).waitFor();
});

test('Daybreak rolls over at 08:00 in Budapest on a short phone', async (t) => {
  const page = await openApp(t, { path: '/apps', viewport: { width: 375, height: 667 } });
  await page.clock.install({ time: new Date('2026-03-29T05:59:49.000Z') });
  await page.getByRole('link', { name: 'Home', exact: true }).click();
  await page.locator('.home [data-widget="sync.daybreak"]').click();
  await page.locator('.db-story').waitFor();
  assert.equal(await page.locator('.db-date time').getAttribute('datetime'), '2026-03-28');
  await page.clock.fastForward(14000);
  await page.locator('.db-date time[datetime="2026-03-29"]').waitFor();
  await page.locator('.db-story').waitFor();
  const controls = await page.locator('.db-controls').boundingBox();
  assert.equal(await page.locator('.tabs, .top').count(), 0);
  assert.ok(controls.y + controls.height <= 667);
  assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight));
  await page.getByRole('button', {name:'Close Daybreak'}).click();
  await page.locator('.home [data-widget="sync.daybreak"]').waitFor();
  await page.locator('.tabs').waitFor();
});

test('Daybreak article links tolerate finger movement without starting a swipe', async t => {
  const page = await openApp(t, {path:'/morning'});
  const link = page.locator('.db-story').getByRole('link', {name:'Read article'});
  await link.evaluate(a => {
    a.addEventListener('click', event => {
      event.preventDefault();
      a.dataset.clicks = String(Number(a.dataset.clicks || 0) + 1);
    });
  });
  await link.tap();
  const {x, y} = await link.boundingBox();
  await page.mouse.move(x + 25, y + 15);
  await page.mouse.down();
  await page.mouse.move(x + 33, y + 16, {steps: 5});
  await page.mouse.up();
  assert.equal(await link.getAttribute('data-clicks'), '2');
  await page.getByRole('button', {name:'Close Daybreak'}).click();
  await page.waitForURL(APP + '/');
});

/**
 * Opens nilmail past its swipe guide, which each new device shows once. Records the mutations it sends, and the pictures
 * its emails ask for, which it answers.
 */
async function openNilmail(t, options = {}) {
  const page = await openApp(t, { ...options, path: '/mail/sort' });
  page.setDefaultTimeout(5000);
  const sent = recordMutations(page);
  const pictures = [];
  await page.route('https://pictures.example/**', (route) => {
    pictures.push(route.request().url());
    return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="200"><rect width="600" height="200" fill="#c96"/></svg>' });
  });
  await page.getByRole('button', { name: 'Got it' }).click();
  await page.locator('dialog').waitFor({ state: 'detached' });
  return { page, sent, pictures };
}

const cardShown = (page, subject) => page.locator('.swipe-card .mail-card-subject').getByText(subject, { exact: true }).waitFor();
const pileShown = (page, label) => page.getByRole('navigation', { name: 'Piles' }).getByRole('button', { name: label, exact: true }).waitFor();
const messageShown = (page, text) => page.getByRole('status').filter({ hasText: text }).waitFor();
/** The changes of conversations sent so far, one after the other. */
const mailChanges = (sent) =>
  sent
    .filter((m) => m.name === 'ChangeMailConversations')
    .flatMap((m) => m.variables.input.changes)
    .map((c) => ({ ...c, addLabelIds: c.addLabelIds.toSorted(), removeLabelIds: c.removeLabelIds.toSorted() }));

/** Drags the top card as a finger would. */
async function dragCard(page, dx, dy) {
  const box = await page.locator('.swipe-card').boundingBox();
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 12 });
  await page.mouse.up();
}

test('nilmail: a swipe sorts the newest mail, undo puts it back, and the page fits the phone', async (t) => {
  const { page, sent } = await openNilmail(t);
  await cardShown(page, 'Saturday walk by the lake');
  await pileShown(page, 'Unread · 20');
  await pileShown(page, 'Read · 3');
  assert.equal(await page.locator('.tabs, .top').count(), 0, 'no tab bar and no header');

  await dragCard(page, 320, 10);
  await messageShown(page, 'Archived');
  await cardShown(page, 'New prints this month');
  await pileShown(page, 'Unread · 19');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await cardShown(page, 'Saturday walk by the lake');
  await pileShown(page, 'Unread · 20');
  assert.deepEqual(mailChanges(sent), [
    { conversationId: 'walk', addLabelIds: [], removeLabelIds: ['INBOX', 'UNREAD'], trash: null },
    { conversationId: 'walk', addLabelIds: ['INBOX', 'UNREAD'], removeLabelIds: [], trash: null },
  ]);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight));
});

test('nilmail: the keys sort too, and a pile loads more than one batch', async (t) => {
  const { page, sent } = await openNilmail(t, { viewport: WIDE });
  await cardShown(page, 'Saturday walk by the lake');
  await page.keyboard.press('ArrowLeft');
  await messageShown(page, 'Moved to trash');
  await cardShown(page, 'New prints this month');
  await page.keyboard.press('Control+z');
  await cardShown(page, 'Saturday walk by the lake');
  await pileShown(page, 'Unread · 20');
  assert.deepEqual(mailChanges(sent).map(({ trash }) => trash), [true, false]);

  await page.getByRole('button', { name: /^Read · / }).click();
  await cardShown(page, 'The soup recipe');
  await page.getByRole('button', { name: /^Unread · / }).click();
  await cardShown(page, 'Saturday walk by the lake');
  // Down marks read, one after the other, past the first batch of fifteen. Gmail refuses the last one: it comes back.
  for (let left = 20; left > 0; left--) {
    const card = await page.locator('.swipe-card .mail-card-subject').textContent();
    await pileShown(page, `Unread · ${left}`);
    await page.keyboard.press('ArrowDown');
    if (left > 1) await page.waitForFunction((before) => document.querySelector('.swipe-card .mail-card-subject')?.textContent !== before, card);
  }
  await messageShown(page, 'Gmail refused the change');
  await cardShown(page, 'Your statement is ready');
  await pileShown(page, 'Unread · 1');
});

test('nilmail: the whole pile can be emptied', async (t) => {
  const { page } = await openNilmail(t);
  await page.getByRole('button', { name: /^Read · / }).click();
  for (const subject of ['The soup recipe', 'Your new library card', 'Map of the route']) {
    await cardShown(page, subject);
    await page.keyboard.press('ArrowRight');
  }
  await page.getByText('You emptied Read. Nice work.').waitFor();
});

test('nilmail: reading shows the mail with its pictures and runs nothing in it', async (t) => {
  const { page, sent, pictures } = await openNilmail(t);
  await cardShown(page, 'Saturday walk by the lake');
  const title = await page.title();
  const view = page.locator('dialog.read-view');
  await dragCard(page, 0, -340);
  await view.getByRole('heading', { name: 'Saturday walk by the lake' }).waitFor();
  await view.getByRole('button', { name: 'to me' }).waitFor();
  await view.getByText('map.pdf').waitFor();
  await view.getByRole('button', { name: 'Show all 3 messages' }).waitFor();
  await page.goBack();
  await view.waitFor({ state: 'detached' });
  await cardShown(page, 'Saturday walk by the lake');
  assert.equal(new URL(page.url()).pathname, '/mail/sort', "the phone's Back closes the mail, not nilmail");
  assert.deepEqual(mailChanges(sent), [{ conversationId: 'walk', addLabelIds: [], removeLabelIds: ['UNREAD'], trash: null }]);

  await page.keyboard.press('ArrowRight');
  await cardShown(page, 'New prints this month');
  await page.keyboard.press('ArrowUp');
  const frame = page.frameLocator('.message-frame');
  await frame.getByText('The letterpress workshop opens').waitFor();
  await page.waitForFunction(() => document.querySelector('.message-frame').contentDocument.querySelector('img').naturalWidth === 600);
  assert.deepEqual(pictures, ['https://pictures.example/header.png']);
  const inside = await page.locator('.message-frame').evaluate((element) => {
    const doc = element.contentDocument;
    return {
      scripts: doc.querySelectorAll('script').length,
      handlers: doc.querySelectorAll('[onload], [onerror]').length,
      links: [...doc.querySelectorAll('a')].map((a) => [a.textContent, a.getAttribute('href'), a.target]),
      fits: doc.body.getBoundingClientRect().width <= element.clientWidth + 2,
      background: doc.body.getAttribute('bgcolor'),
      button: doc.defaultView.getComputedStyle(doc.querySelector('.button')).backgroundColor,
    };
  });
  assert.deepEqual(inside, {
    scripts: 0,
    handlers: 0,
    links: [
      ['View online', 'https://fieldstudio.example/online', '_blank'],
      ['Book a place', 'https://fieldstudio.example/book', '_blank'],
      ['Broken link', null, '_blank'],
    ],
    fits: true,
    background: '#f4f4f4',
    button: 'rgb(14, 107, 92)',
  });
  assert.equal(await page.title(), title, 'nothing in the mail ran');
  await view.getByRole('button', { name: 'Archive', exact: true }).click();
  await view.waitFor({ state: 'detached' });
  await cardShown(page, 'Two books are due on Friday');
  await page.keyboard.press('ArrowUp');
  assert.equal(await view.getByRole('link', { name: 'https://library.example/renew' }).getAttribute('target'), '_blank');
});

test('nilmail: settings are kept in the hub; with pictures off none is asked for until shown', async (t) => {
  const session = randomUUID();
  const { page, sent } = await openNilmail(t, { session });
  await cardShown(page, 'Saturday walk by the lake');
  const settings = page.locator('dialog.settings-dialog');
  await page.getByRole('button', { name: 'Settings' }).click();
  await settings.getByRole('switch', { name: /Load images/ }).click();
  await settings.getByRole('button', { name: /^Edit Unread/ }).click();
  await settings.getByRole('button', { name: /^Left swipe:/ }).click();
  await settings.getByRole('button', { name: 'Add an action' }).click();
  await settings.getByRole('button', { name: /^Skip/ }).click();
  await settings.getByRole('button', { name: 'Add an action' }).waitFor();
  const saved = page.waitForResponse((r) => r.request().postData()?.includes('mutation SaveMailSortingSettings') ?? false);
  await saved;
  const [{ variables }] = sent.filter((m) => m.name === 'SaveMailSortingSettings').slice(-1);
  assert.equal(variables.key, 'mail.sorting');
  assert.equal(variables.document.loadImages, false);

  const { page: other, sent: later, pictures } = await openNilmail(t, { session, viewport: WIDE });
  await other.keyboard.press('ArrowLeft');
  await messageShown(other, 'Skipped');
  assert.deepEqual(mailChanges(later), []);
  await cardShown(other, 'New prints this month');
  await other.keyboard.press('ArrowUp');
  await other.frameLocator('.message-frame').getByText('The letterpress workshop opens').waitFor();
  assert.deepEqual(pictures, []);
  await other.getByRole('button', { name: 'Show images' }).click();
  await other.waitForFunction(() => document.querySelector('.message-frame').contentDocument?.querySelector('img')?.naturalWidth > 0);
  assert.deepEqual(pictures, ['https://pictures.example/header.png']);
});

test('nilmail: settings that cannot be read are never saved over', async (t) => {
  const { page, sent } = await openNilmail(t, { fail: ['MailSortingSettings'] });
  await cardShown(page, 'Saturday walk by the lake');
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('switch', { name: /Load images/ }).click();
  await page.getByText('The hub could not give your saved settings', { exact: false }).waitFor();
  await page.waitForTimeout(900);
  assert.deepEqual(sent.map((m) => m.name), []);
});

test('nilmail: unsubscribing asks the sender from the hub and archives, or opens their page', async (t) => {
  const { page, sent } = await openNilmail(t);
  await page.context().route('https://nighttrain.example/**', (route) => route.fulfill({ contentType: 'text/html', body: 'Leave the club' }));
  /** Marks read what is above the card, then unsubscribes from it in the read view. */
  const unsubscribe = async (subject, above) => {
    for (const each of above) {
      await cardShown(page, each);
      await page.keyboard.press('ArrowDown');
    }
    await cardShown(page, subject);
    await page.keyboard.press('ArrowUp');
    await page.locator('dialog.read-view').getByRole('button', { name: 'Unsubscribe and archive' }).click();
  };
  await unsubscribe('New prints this month', ['Saturday walk by the lake']);
  await messageShown(page, 'Unsubscribed and archived');
  assert.ok(mailChanges(sent).some((c) => c.conversationId === 'prints' && c.removeLabelIds.includes('INBOX')));

  const opened = page.context().waitForEvent('page');
  await unsubscribe('Seats are open for spring', ['Two books are due on Friday']);
  assert.equal((await opened).url(), 'https://nighttrain.example/leave');
  await messageShown(page, 'Finish unsubscribing in the new tab');

  await unsubscribe('Last chance, again', ['Meet the people behind the press']);
  await messageShown(page, 'the sender did not accept the unsubscribe request');
  assert.deepEqual(sent.filter((m) => m.name === 'UnsubscribeMail').map((m) => m.variables.input.conversationId), ['prints', 'stubborn']);
});

/** How Home is styled: the same before and after a page with styles of its own. */
const homeLook = (page) =>
  page.evaluate(() => {
    const of = (selector) => {
      const { font, color, backgroundColor, padding, display } = getComputedStyle(document.querySelector(selector));
      return { font, color, backgroundColor, padding, display };
    };
    return [of('body'), of('.tabs a'), of('.home [data-widget]'), document.querySelector('meta[name="theme-color"]')?.content];
  });

test('nilmail: the Home widget counts what is left and opens it; closing leads back to Home as it was', async (t) => {
  const page = await openApp(t);
  page.setDefaultTimeout(5000);
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Add nilmail' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByText('Home saved').waitFor();
  const tile = page.locator('.home [data-widget="mail.sort"]');
  await tile.getByText('20 to sort').waitFor();
  const before = await homeLook(page);

  await tile.click();
  await page.getByRole('button', { name: 'Got it' }).click();
  await cardShown(page, 'Saturday walk by the lake');
  await page.keyboard.press('ArrowRight');
  await pileShown(page, 'Unread · 19');
  await page.getByRole('button', { name: 'Close nilmail' }).click();
  await page.waitForURL(APP + '/');
  await tile.getByText('19 to sort').waitFor();
  assert.deepEqual(await homeLook(page), before);
});

test('nilmail says when mail is not running', async (t) => {
  const page = await openApp(t, { path: '/mail/sort', missing: ['mailConversations'] });
  await page.getByText('Not available: Mail is not running.').waitFor();
});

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

test('Tálválogató says when it cannot run', async (t) => {
  const page = await openApp(t, { path: '/lunch', missing: ['syncTeletalWeeks'] });
  await page.getByText('Most nem érhető el', { exact: false }).waitFor();
});

/**
 * Opens every part of the tower and starts everything that can be replayed in it. Clicked in the page: the rooms are under each
 * other, and some of what is on them moves.
 */
const openAndReplayAll = (page) =>
  page.evaluate(async () => {
    const dialog = document.querySelector('#dialog');
    const open = (part) => part.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const parts = [...document.querySelectorAll('#svg .room, #svg .tank')];
    const silent = [];
    let replays = 0;
    for (const part of parts) {
      open(part);
      if (!dialog.open || !dialog.querySelector('h2')?.textContent) silent.push(part.id);
      const buttons = dialog.querySelectorAll('[data-play]').length;
      for (let i = 0; i < buttons; i++) {
        if (!dialog.open) open(part);
        dialog.querySelectorAll('[data-play]')[i].click();
        replays++;
        await new Promise((resolve) => setTimeout(resolve, 30));
      }
      dialog.close();
    }
    return { opened: parts.length, silent, replays };
  });

for (const [size, viewport] of [['phone', PHONE], ['desktop', WIDE]]) {
  test(`Base: every room opens and every replay starts, on the ${size}`, async (t) => {
    const page = await openApp(t, { path: '/base', viewport });
    await page.locator('#event').getByText('·').waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the page fits the width');
    assert.ok(await page.getByRole('button', { name: 'Close Base' }).evaluate((button) => button.getBoundingClientRect().right <= innerWidth));

    const { opened, silent, replays } = await openAndReplayAll(page);
    assert.deepEqual(silent, []);
    assert.ok(opened > 30, `${opened} parts`);
    assert.ok(replays > 10, `${replays} replays`);
  });
}

test('Base: the Home widget opens it, a room leads to its page, and nothing of it stays behind', async (t) => {
  const page = await openApp(t);
  page.setDefaultTimeout(5000);
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Add Base' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByText('Home saved').waitFor();
  const tile = page.locator('.home [data-widget="journal.base"]');
  await tile.getByRole('img', { name: /glowing core/ }).waitFor();
  const before = await homeLook(page);
  await page.evaluate(() => {
    window.framesAsked = 0;
    const ask = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) => (window.framesAsked++, ask(callback));
  });
  const framesIn = async (ms) => {
    const start = await page.evaluate(() => window.framesAsked);
    await page.waitForTimeout(ms);
    return (await page.evaluate(() => window.framesAsked)) - start;
  };

  await tile.click();
  await page.waitForURL(APP + '/base');
  await page.locator('#event').getByText('·').waitFor();
  assert.ok((await framesIn(500)) > 2, 'the tower moves');
  await page.getByRole('button', { name: 'Close Base' }).click();
  await page.waitForURL(APP + '/');
  await tile.waitFor();
  assert.deepEqual(await homeLook(page), before);
  assert.equal(await framesIn(500), 0, 'the tower has stopped');

  await tile.click();
  await page.locator('#room-activities').dispatchEvent('click');
  await page.getByRole('button', { name: 'Open Activities' }).click();
  await page.waitForURL(/\/activities$/);
  await page.getByRole('heading', { name: 'Activities', exact: true }).waitFor();
});

test('Base: with less motion asked for, styles animate nothing and what happens still arrives', async (t) => {
  const page = await openApp(t);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(APP + '/base');
  await page.locator('#event').getByText('·').waitFor();
  assert.equal(await page.evaluate(() => document.getAnimations().filter((a) => a instanceof CSSAnimation).length), 0);
  await page.getByRole('button', { name: 'Log' }).click();
  await page.locator('#dialog .entry').first().waitFor();
});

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
    assert.ok(said.size > 10, `the tower goes on: ${said.size} events`);
    assert.ok((await page.locator('#packets > g').count()) < 6, 'the lights arrive');

    // Everything that needs attention opens, also when its room is not there.
    await page.getByRole('button', { name: /issues$/ }).click();
    await page.locator('.issue', { hasText: 'Activities' }).click();
    await page.getByRole('button', { name: 'Open Activities' }).waitFor();
    assert.equal(await page.getByText('This room is not in the tower.').count(), rooms.includes('activities') ? 0 : 1);
    await page.locator('#close').click();
    const { silent } = await openAndReplayAll(page);
    assert.deepEqual(silent, []);
  });
}

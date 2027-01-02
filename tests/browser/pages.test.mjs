// Every page loads, and the pages without a test file of their own (bills, files).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { APP, noScreenError, openApp, PHONE, WIDE } from './app.mjs';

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

test('an HTML file is shared as a page only when that is chosen for the link', async (t) => {
  const page = await openApp(t, { path: '/browse?path=inbox&file=page' });
  const asked = [];
  page.on('request', (request) => {
    if (request.url().endsWith('/graphql') && /mutation CreateShare/.test(request.postData() ?? '')) asked.push(request.postDataJSON().variables);
  });
  const file = page.getByRole('dialog', { name: 'picnic.html' });
  const asPage = file.getByLabel('Show as a page');
  assert.equal(await asPage.isChecked(), false, 'a download unless chosen');
  await file.getByText('Anyone with the link downloads the file.').waitFor();
  await asPage.check();
  await file.getByText('Anyone with the link sees the page, and its scripts run.').waitFor();
  await file.getByRole('button', { name: 'A link for 7 days' }).click();
  await file.getByLabel('The public link').waitFor();

  await page.goto(`${APP}/browse?path=inbox&file=page`);
  await file.getByRole('button', { name: 'A link for 30 days' }).click();
  await file.getByLabel('The public link').waitFor();
  assert.deepEqual(asked, [{ fileId: 'page', expiresInDays: 7, asPage: true }, { fileId: 'page', expiresInDays: 30, asPage: false }]);
});

test('another file is never offered as a page', async (t) => {
  const page = await openApp(t, { path: '/browse?path=inbox&file=f1' });
  await page.getByRole('dialog').getByRole('button', { name: 'A link for 7 days' }).waitFor();
  assert.equal(await page.getByLabel('Show as a page').count(), 0);
});

test('the Shares page says which links open as a page', async (t) => {
  const page = await openApp(t, { path: '/shares' });
  await page.locator('button.r', { hasText: 'notes.txt' }).getByText(/^3 views/).waitFor();
  const row = page.locator('button.r', { hasText: 'picnic.html' });
  await row.getByText(/^page · 3 views/).waitFor();
  await row.click();
  await page.getByRole('dialog', { name: 'picnic.html' }).getByText('a page', { exact: true }).waitFor();
});

const PAGES = [
  '/apps',
  '/search',
  '/search?q=test',
  '/notifications',
  '/activities',
  '/adventures',
  '/adventures?year=2028',
  '/adventures/ideas?show=all&country=FR&kind=waterfall',
  '/activities?from=2026-12-01',
  '/map',
  '/map/nowhere',
  '/activities/map',
  '/activities/map?sport=hiking',
  '/summits',
  '/summits?order=highest',
  '/summits?country=HU&height=500',
  '/summits?summit=node%2F2',
  '/towns',
  '/towns?town=relation%2F1101',
  '/explore',
  '/explore?source=photos&period=last-year',
  '/explore/FR',
  '/explore/CL',
  '/explore/FR/101',
  '/explore/FR/102',
  '/explore/FR/103',
  '/explore/IS/IS',
  '/explore/towns',
  '/explore/towns?order=name',
  '/explore/towns?source=photos&period=last-year',
  '/explore/towns/103',
  '/explore/towns/1101',
  '/explore/towns/1104',
  '/explore/towns/1106',
  '/adventures/ideas',
  '/adventures/ideas?place=lanterns',
  '/adventures/ideas?place=missing',
  '/browse',
  '/browse?path=inbox',
  '/weight',
  '/weight?range=all',
  '/sleep',
  '/sleep?range=1y',
  '/heart',
  '/weather',
  '/food',
  '/food?day=2027-01-04',
  '/food/weeks',
  '/food/weeks?week=2027-01-04',
  '/food/lunches',
  '/food/lunches?lunch=2027-01-05/Z10',
  '/food/table',
  '/food/goal',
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
  '/inventory/kits',
  '/inventory/kits?new',
  '/inventory/kits?weigh',
  '/inventory/kits/camp',
  '/inventory/kits/camp?edit',
  '/inventory/kits/missing',
  '/orders',
  '/orders?show=earlier',
  '/orders?new',
  '/orders/kettle',
  '/orders/stray',
  '/orders/missing',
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
  '/brain/memories?mind=muse',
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
  '/anime',
  '/anime?season=this',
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
  // Both sizes side by side: most of the time goes into waiting for each page's network to be quiet.
  await Promise.all(
    [PHONE, WIDE].map(async (viewport) => {
      const page = await openApp(t, { viewport });
      for (const path of PAGES) {
        await page.goto(APP + path);
        await page.getByRole('button', { name: 'Account' }).waitFor();
        await page.waitForLoadState('networkidle');
        await noScreenError(page, `${path} at ${viewport.width}px`);
      }
    }),
  );
});

test("Apps opens the pages beside a service's main one", async (t) => {
  const page = await openApp(t);
  for (const [name, address, shown] of [
    ['Map', /\/map$/, page.getByRole('heading', { name: 'Map' })],
    ['Lakes', /\/lakes$/, page.getByRole('heading', { name: 'Eight lakes worth riding around' })],
    ['To decide', /\/decisions$/, page.getByRole('heading', { name: 'To decide' })],
    ['Reminders', /\/reminders$/, page.getByRole('heading', { name: 'Reminders' })],
    ['Brain', /\/brain\/memories$/, page.getByRole('heading', { name: 'Brain' })],
    ['Coupons', /\/coupons$/, page.getByRole('heading', { name: 'Coupons' })],
    ['YouTube', /\/sources\?youtube=1$/, page.getByRole('heading', { name: 'YouTube' })],
    ['Movie discoveries', /\/sources\?movies=1$/, page.getByRole('heading', { name: 'Movie discoveries' })],
    ['Upcoming releases', /\/sources\?releases=HU$/, page.getByRole('heading', { name: 'Upcoming releases' })],
    ['Upcoming anime', /\/sources\?anime=all$/, page.getByRole('heading', { name: 'Upcoming anime' })],
    ['Anime season', /\/anime$/, page.getByRole('heading', { name: 'Anime season' })],
    ['Daybreak', /\/morning$/, page.getByRole('button', { name: 'Close Daybreak' })],
    ['nilmail', /\/mail\/sort$/, page.getByRole('button', { name: 'Close nilmail' })],
    ['Tálválogató', /\/lunch$/, page.getByRole('button', { name: 'Tálválogató bezárása' })],
    ['Wornways', /\/wornways$/, page.frameLocator('iframe').getByRole('button', { name: 'Close and go back to Personal Hub' })],
    ['Base', /\/base$/, page.getByRole('button', { name: 'Close Base' })],
  ]) {
    await page.goto(APP + '/apps');
    await page.locator('.apps').getByRole('link', { name, exact: true }).click();
    await page.waitForURL(address);
    await shown.waitFor();
  }
});

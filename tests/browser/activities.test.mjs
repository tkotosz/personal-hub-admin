// Activities, weight, health and photos.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openApp, recordMutations, TILES } from './app.mjs';

async function openActivity(page) {
  await page.getByRole('link', { name: 'Home' }).click();
  await page.locator('.home [data-widget="activities.latest"]').click();
  await page.waitForURL(/\/activities\?activity=/);
}

test('an opened activity shows its track on a map, with start and finish', async (t) => {
  const page = await openApp(t);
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

test('an opened activity says the weather it had', async (t) => {
  const page = await openApp(t);
  await page.context().route(TILES, (route) => route.fulfill({ status: 404 }));
  await openActivity(page);
  await page.getByText('4 to 11°').waitFor();
  await page.getByRole('img', { name: 'showers' }).waitFor();
  await page.getByText('showers, felt like 4°').waitFor();
  await page.getByText('13 km/h NW').waitFor();
  await page.getByText('wind, gusts 30').waitFor();
  await page.getByRole('link', { name: 'Weather data by Open-Meteo.com' }).waitFor();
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

test("an activity's name is sent again to Strava and Ride with GPS, and the page says how it went", async (t) => {
  const page = await openApp(t, { path: '/activities?activity=a1' });
  const sent = recordMutations(page);
  await page.getByRole('button', { name: 'Send name again' }).click();
  await page.getByRole('button', { name: 'Sending…' }).waitFor();
  await page.getByRole('status').getByText('Name sent to Strava and Ride with GPS.').waitFor();
  assert.deepEqual(sent, [{ name: 'ResendActivityName', variables: { id: 'a1' } }]);
  assert.equal(await page.getByText('Name still to send').count(), 0);
  assert.equal(await page.getByRole('button', { name: 'Send name again' }).isEnabled(), true);
});

test('when the name cannot be sent again the page says so', async (t) => {
  const page = await openApp(t, { path: '/activities?activity=a1', fail: ['ResendActivityName'] });
  await page.getByRole('button', { name: 'Send name again' }).click();
  await page.getByRole('alert').waitFor();
  assert.equal(await page.getByRole('button', { name: 'Send name again' }).isEnabled(), true);
});

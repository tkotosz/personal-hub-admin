// Wornways, the video editor in a frame of the app, working on the hub's activities.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { APP, openApp, recordMutations, TILES } from './app.mjs';

const CLOSE = 'Close and go back to Personal Hub';

/** The app with a map of open sea: the editor reads its tiles itself. */
async function openHub(t, options) {
  const page = await openApp(t, options);
  await page.context().route(TILES, (route) =>
    route.request().url().endsWith('/planet') ? route.fulfill({ json: { tiles: ['https://tiles.openfreemap.org/test/{z}/{x}/{y}.pbf'] } }) : route.fulfill({ status: 204 }),
  );
  return page;
}

const editor = (page) => page.frameLocator('iframe');
const sections = (page) => editor(page).getByRole('navigation', { name: 'Sections' });
const render = (page) => editor(page).getByRole('button', { name: 'Render', exact: true }).click();
const inBackground = (page) => editor(page).getByRole('button', { name: /^Render in the background/ });

test("Wornways works on the hub's activities, and the hub makes the video", async (t) => {
  const page = await openHub(t, { path: '/videos' });
  const sent = recordMutations(page);
  await page.getByRole('button', { name: 'New video' }).click();
  await page.waitForURL(APP + '/wornways');
  const app = editor(page);
  await app.getByRole('button', { name: 'All time' }).click();
  // the one without a route is not offered
  await app.getByText('3 of 3 activities selected').waitFor();
  await app.getByRole('button', { name: /^Use 3 activit/ }).click();
  await sections(page).waitFor();

  await render(page);
  await app.getByText('The hub makes it and notifies you when it is ready.').waitFor();
  await inBackground(page).click();
  await app.getByText('You get a notification when it is ready.').waitFor();
  assert.deepEqual(sent.map((m) => m.name), ['RenderVideo']);
  const { input } = sent[0].variables;
  assert.deepEqual([...input.activityIds].sort(), ['a1', 'a2', 'a3']);
  assert.equal(input.notify, true);
  assert.equal(typeof input.timeZone, 'string');
  assert.equal(input.title, undefined);

  await app.getByRole('button', { name: CLOSE }).click();
  await page.waitForURL(APP + '/videos');
  await page.getByRole('heading', { name: 'Videos', exact: true }).waitFor();
});

test('an opened activity leads to its video, drawn from its file', async (t) => {
  const page = await openHub(t, { path: '/activities?activity=a1' });
  const files = [];
  page.context().on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith('/files/')) files.push([pathname, request.headers().authorization]);
  });
  await page.getByRole('button', { name: 'Make a video' }).click();
  await page.waitForURL(/\/wornways\?activity=a1$/);
  await sections(page).waitFor();
  await editor(page).getByRole('button', { name: 'Activities: 1' }).waitFor();
  // the newest few are fetched ahead
  assert.ok(files.some(([path]) => path === '/files/activities/a1/recorded.gpx'), `not among ${files}`);
  assert.ok(files.every(([, authorization]) => authorization === 'Bearer mock-access-token'));

  await editor(page).getByRole('button', { name: CLOSE }).click();
  await page.waitForURL(/\/activities\?activity=a1$/);
  await page.getByRole('button', { name: 'Make a video' }).waitFor();
});

test('opened by its address, Wornways closes to Videos', async (t) => {
  const page = await openHub(t, { path: '/wornways' });
  // nothing chosen yet: closing the list closes the editor
  await editor(page).getByRole('dialog', { name: 'Choose your activities' }).getByRole('button', { name: 'Close' }).click();
  await page.waitForURL(APP + '/videos');
});

test('without the renderer the video is made on the device only; without activities there is nothing to open', async (t) => {
  const page = await openHub(t, { path: '/wornways?activity=a1', missing: ['videos', 'renderVideo', 'library'] });
  await sections(page).waitFor();
  await render(page);
  await editor(page).getByRole('dialog', { name: 'Your video' }).waitFor();
  assert.equal(await inBackground(page).count(), 0);

  const without = await openApp(t, { missing: ['activities'] });
  await without.goto(APP + '/wornways');
  await without.getByText("Not available: the hub's activities are not running.").waitFor();
  await without.getByRole('button', { name: 'Close' }).click();
  await without.waitForURL(APP + '/videos');
});

// The one map: its views, Everything with what is found by name, the layers, the list over it, and the addresses from before it.
// What each view shows is in the tests of that view.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { APP, openApp, openMap, tapMap, TILES, WIDE } from './app.mjs';

const views = (page) => page.getByRole('navigation', { name: 'Views of the map' });
const height = async (page) => (await page.locator('.map-panel').boundingBox()).height;
/** Marks the map's canvas, to see later whether it is still the same one. */
const mark = (page) => page.locator('.map-live canvas').evaluate((canvas) => void (canvas.dataset.marked = 'yes'));
const isMarked = (page) => page.locator('.map-live canvas').evaluate((canvas) => canvas.dataset.marked === 'yes');

test('map: how much there is of each, what is new, and all of it by name', async (t) => {
  const page = await openApp(t, { path: '/map' });
  await page.getByRole('link', { name: '5 countries' }).waitFor();
  for (const number of ['7 towns', '5 summits', '51 routes', '12 ideas']) await page.getByRole('link', { name: number }).waitFor();
  assert.match(await page.getByRole('region', { name: 'Newest summits' }).locator('.r').first().textContent(), /^Lantern Rock/);

  await page.getByRole('searchbox', { name: 'Find on the map' }).fill('kettle');
  await page.getByRole('region', { name: 'Summits' }).getByText('Kettle Hill').waitFor();
  await page.getByRole('region', { name: 'Ideas' }).getByText('Kettle Gorge').waitFor();
  await page.getByRole('searchbox', { name: 'Find on the map' }).fill('nowhere at all');
  await page.getByText('Nothing on the map has this in its name.').waitFor();
});

test('map: it stays while the views change, and the list comes back as it was left', async (t) => {
  const page = await openApp(t, { path: '/map' });
  await openMap(page);
  await mark(page);
  const half = await height(page);
  await page.getByRole('button', { name: 'How high the list is' }).click();
  await page.waitForTimeout(400);
  const full = await height(page);
  assert.ok(full > half + 100, `${full} is much more than ${half}`);
  await page.locator('.map-list').evaluate((list) => (list.scrollTop = 60));
  await page.getByRole('region', { name: 'Newest towns' }).getByText('Moulin-Bleu').click();
  await page.waitForURL(/\/map\/places\/towns\/\d+$/);
  await page.getByRole('heading', { name: 'Moulin-Bleu' }).waitFor();
  assert.equal(await page.locator('.map-list').evaluate((list) => list.scrollTop), 0);
  await page.goBack();
  await page.getByRole('region', { name: 'Newest towns' }).waitFor();
  await page.waitForTimeout(400);
  assert.equal(await page.locator('.map-list').evaluate((list) => list.scrollTop), 60);
  assert.equal(await height(page), full);

  await views(page).getByRole('link', { name: 'Summits' }).click();
  await page.waitForURL(/\/map\/summits$/);
  await page.getByText('5 reached, 8 visits').waitFor();
  assert.equal(await views(page).getByRole('link', { name: 'Summits' }).getAttribute('aria-current'), 'page');
  assert.ok(await isMarked(page), 'the same map');
});

test('map: the list is pulled by its grip, and rests at the nearest height', async (t) => {
  const page = await openApp(t, { path: '/map' });
  const grip = await page.getByRole('button', { name: 'How high the list is' }).boundingBox();
  await page.mouse.move(grip.x + 200, grip.y + 10);
  await page.mouse.down();
  await page.mouse.move(grip.x + 200, grip.y + 120, { steps: 4 });
  await page.mouse.move(grip.x + 200, grip.y + 230, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  assert.equal(await height(page), 86);
});

test('map: a layer is switched off, for this view and until it is switched on again', async (t) => {
  const page = await openApp(t, { path: '/map', viewport: WIDE });
  const layer = (name) => page.getByRole('checkbox', { name });
  await page.getByRole('button', { name: 'Layers' }).click();
  assert.ok(await layer('Routes').isChecked());
  await layer('Routes').click();
  await page.keyboard.press('Escape');
  assert.equal(await layer('Routes').count(), 0);
  await page.reload();
  await page.getByRole('button', { name: 'Layers' }).click();
  assert.equal(await layer('Routes').isChecked(), false);
  assert.ok(await layer('Summits').isChecked());
  await views(page).getByRole('link', { name: 'Summits' }).click();
  await page.getByRole('button', { name: 'Layers' }).click();
  assert.ok(await layer('Routes').isChecked(), 'each view has its own');
  assert.equal(await layer('Summits').count(), 0, 'what the view is about is always there');
});

test('map: a tap on a place opens it', async (t) => {
  const page = await openApp(t, { path: '/map', viewport: WIDE });
  await page.getByRole('link', { name: '5 countries' }).waitFor();
  await tapMap(page, [0.4, 0.3], /\/map\/places\/FR\/101$/);
});

test('map: addresses from before it lead to their view, with what they say', async (t) => {
  const page = await openApp(t, { path: '/explore/FR/101?source=photos' });
  await page.waitForURL(/\/map\/places\/FR\/101\?source=photos$/);
  for (const [before, now] of [
    ['/places?place=lanterns', /\/adventures\/ideas\?place=lanterns$/],
    ['/map/visit?country=FR&place=copper', /\/adventures\/ideas\?country=FR&place=copper$/],
    ['/summits?summit=node%2F2', /\/map\/summits\?summit=node%2F2$/],
    ['/activities/map?sport=hiking', /\/map\/routes\?sport=hiking$/],
    ['/towns?town=relation%2F1101', /\/map\/places\/towns\/1101$/],
  ]) {
    await page.goto(APP + before);
    await page.waitForURL(now);
  }
});

test('map: without the services or the map there is what is left', async (t) => {
  const page = await openApp(t, { missing: ['spots', 'exploreSummits'] });
  await page.context().route(TILES, (route) => route.fulfill({ status: 404 }));
  await page.goto(`${APP}/map`);
  await page.getByText("The map can't be shown now.").waitFor();
  await page.getByRole('link', { name: '7 towns' }).waitFor();
  assert.deepEqual(await views(page).getByRole('link').allTextContents(), ['Everything', 'Places', 'Routes']);
});

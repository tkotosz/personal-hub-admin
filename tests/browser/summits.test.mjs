// Summits: the map and the list, an opened summit, and the summits of an activity.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openApp, TILES } from './app.mjs';

test('summits: by the first visit, the height and the visits, and the new ones of a year', async (t) => {
  const page = await openApp(t, { path: '/summits' });
  await page.getByText('4 reached, 7 visits').waitFor();
  const names = page.getByRole('region', { name: 'Every summit' }).locator('.r .t > b');
  assert.equal(await names.first().textContent(), 'Lantern Rock');

  await page.getByRole('button', { name: 'Highest' }).click();
  await page.waitForURL(/\?order=highest$/);
  assert.deepEqual(await names.allTextContents(), ['Copper Top', 'Millstone Saddle', 'Kettle Hill', 'Lantern Rock']);
  await page.getByText('612 m · pass · 2 visits').waitFor();

  await page.getByRole('button', { name: 'Most visited' }).click();
  await page.waitForURL(/\?order=visits$/);
  assert.equal(await names.first().textContent(), 'Kettle Hill');

  await page.getByRole('button', { name: /· 3 new$/ }).click();
  await page.waitForURL(/\?order=visits&year=\d{4}$/);
  assert.deepEqual(await names.allTextContents(), ['Kettle Hill', 'Millstone Saddle', 'Copper Top']);
  await page.getByRole('link', { name: 'OpenStreetMap contributors' }).waitFor();
});

test('summits: a summit shows its visits, and a visit opens its activity', async (t) => {
  const page = await openApp(t, { path: '/summits' });
  await page.getByRole('link', { name: /^Millstone Saddle/ }).click();
  await page.waitForURL(/\/summits\?summit=node%2F3$/);
  await page.getByRole('heading', { name: 'Millstone Saddle' }).waitFor();
  const visits = page.getByRole('region', { name: 'Visits' }).locator('.r');
  assert.equal(await visits.count(), 2);
  await visits.last().getByText('first time').waitFor();
  await visits.first().click();
  await page.waitForURL(/\/activities\?activity=a1$/);
});

test('summits: a tap on the map opens the summit, and without the map the list still works', async (t) => {
  const page = await openApp(t);
  // the one summit new this year, in the middle of its map
  await page.goto(new URL('/summits?year=' + new Date().getUTCFullYear(), page.url()).href);
  const map = page.getByRole('region', { name: 'Map of the summits' });
  await map.locator('canvas.maplibregl-canvas').waitFor();
  const { x, y, width, height } = await map.boundingBox();
  // the dot is there a moment after the canvas
  for (let tries = 0; tries < 40 && !page.url().includes('summit='); tries++) {
    await page.mouse.click(x + width / 2, y + height / 2);
    await page.waitForTimeout(250);
  }
  await page.waitForURL(/\?summit=node%2F2$/);

  const without = await openApp(t);
  await without.context().route(TILES, (route) => route.fulfill({ status: 404 }));
  await without.goto(new URL('/summits', without.url()).href);
  await without.getByText("The map can't be shown now.").waitFor();
  assert.equal(await without.getByRole('region', { name: 'Every summit' }).locator('.r').count(), 4);
});

test('an opened activity shows the summits it reached, on its map too', async (t) => {
  const page = await openApp(t);
  await page.goto(new URL('/activities?activity=a1', page.url()).href);
  const summits = page.getByRole('region', { name: 'Summits' });
  await summits.getByRole('heading', { name: '2 summits' }).waitFor();
  await page.getByRole('region', { name: 'Map of the track' }).locator('.track-marker.summit').nth(1).waitFor();
  await summits.getByRole('link', { name: /Kettle Hill/ }).click();
  await page.waitForURL(/\/summits\?summit=node%2F1$/);
});

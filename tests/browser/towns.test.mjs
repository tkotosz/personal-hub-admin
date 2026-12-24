// Towns: the map and the list, an opened town, and the towns of an activity.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openApp, TILES } from './app.mjs';

test('towns: by the first visit, the visits and the name, and the new ones of a year', async (t) => {
  const page = await openApp(t, { path: '/towns' });
  await page.getByText('4 towns and villages: 3 in Hungary, 1 in Finland').waitFor();
  const names = page.getByRole('region', { name: 'Every town' }).locator('.r .t > b');
  assert.equal(await names.first().textContent(), 'Lanternham');

  await page.getByRole('button', { name: 'By name' }).click();
  await page.waitForURL(/\?order=name$/);
  assert.deepEqual(await names.allTextContents(), ['Copperau', 'Kettleford', 'Lanternham', 'Millbrook']);
  await page.getByText('Finland · 1 visit').waitFor();

  await page.getByRole('button', { name: 'Most visited' }).click();
  await page.waitForURL(/\?order=visits$/);
  assert.equal(await names.first().textContent(), 'Kettleford');

  await page.getByRole('button', { name: /· 3 new$/ }).click();
  await page.waitForURL(/\?order=visits&year=\d{4}$/);
  assert.deepEqual(await names.allTextContents(), ['Kettleford', 'Millbrook', 'Copperau']);
  await page.getByRole('link', { name: 'OpenStreetMap contributors' }).waitFor();
});

test('towns: a town shows its visits, and a visit opens its activity', async (t) => {
  const page = await openApp(t, { path: '/towns' });
  await page.getByRole('link', { name: /^Millbrook/ }).click();
  await page.waitForURL(/\/towns\?town=relation%2F3$/);
  await page.getByRole('heading', { name: 'Millbrook' }).waitFor();
  const visits = page.getByRole('region', { name: 'Visits' }).locator('.r');
  assert.equal(await visits.count(), 2);
  await visits.last().getByText('first time').waitFor();
  await visits.first().click();
  await page.waitForURL(/\/activities\?activity=a1$/);
});

test('towns: a tap on the map opens the town, and without the map the list still works', async (t) => {
  const page = await openApp(t);
  // the one town new this year, in the middle of its map
  await page.goto(new URL('/towns?year=' + new Date().getUTCFullYear(), page.url()).href);
  const map = page.getByRole('region', { name: 'Map of the towns' });
  await map.locator('canvas.maplibregl-canvas').waitFor();
  const { x, y, width, height } = await map.boundingBox();
  // the color is there a moment after the canvas
  for (let tries = 0; tries < 40 && !page.url().includes('town='); tries++) {
    await page.mouse.click(x + width / 2, y + height / 2);
    await page.waitForTimeout(250);
  }
  await page.waitForURL(/\?town=relation%2F2$/);

  const without = await openApp(t);
  await without.context().route(TILES, (route) => route.fulfill({ status: 404 }));
  await without.goto(new URL('/towns', without.url()).href);
  await without.getByText("The map can't be shown now.").waitFor();
  assert.equal(await without.getByRole('region', { name: 'Every town' }).locator('.r').count(), 4);
});

test('towns: the lines of the counties are switched off and on, and stay so', async (t) => {
  const page = await openApp(t, { path: '/towns' });
  const counties = page.getByRole('region', { name: 'Map of the towns' }).getByRole('button', { name: 'Counties' });
  const is = async (pressed) => {
    await page.locator(`.map-switch button[aria-pressed="${pressed}"]`).waitFor();
  };
  await is(true);
  await counties.click();
  await is(false);
  await page.reload();
  await is(false);
  await counties.click();
  await is(true);
  assert.match(page.url(), /\/towns$/, 'the button opens no town under it');
});

test('an opened activity shows the towns it went through, the new ones marked', async (t) => {
  const page = await openApp(t);
  await page.goto(new URL('/activities?activity=a1', page.url()).href);
  const towns = page.getByRole('region', { name: 'Towns' });
  await towns.getByRole('heading', { name: '3 towns, 1 new' }).waitFor();
  assert.deepEqual(await towns.getByRole('link').allTextContents(), ['Kettleford', 'Lanternham · new', 'Millbrook']);
  await towns.getByRole('link', { name: 'Kettleford' }).click();
  await page.waitForURL(/\/towns\?town=relation%2F1$/);
});

// Places to visit: the list and its filters, the card of a place from the list, the map and its address, and what is changed there.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { APP, openApp, PHONE, recordMutations, TILES, WIDE } from './app.mjs';

const list = (page) => page.getByRole('region', { name: 'Places', exact: true });
const names = (page) => list(page).locator('.r .t > b').allTextContents();
const card = (page, name) => page.getByRole('dialog', { name, exact: true });
const LONG = "The Old Lighthouse Keeper's Footpath above the Bay of a Thousand Lanterns";

test('places: those still to visit, the filters, and Back undoes one', async (t) => {
  const page = await openApp(t, { path: '/places' });
  await page.getByText('7 still to visit · 1 been').waitFor();
  assert.deepEqual(await names(page), ['Silverthread Falls', LONG, 'Kettle Gorge', 'Sunken Bell Reef', 'Moss Cathedral', 'The Soup Stairs', 'Château du Brouillard']);
  assert.match(await list(page).locator('.r').first().textContent(), /^Silverthread FallsWaterfall · France\s*2 links$/);
  await page.getByRole('region', { name: 'Map of the places' }).locator('canvas.maplibregl-canvas').waitFor();
  await page.getByRole('link', { name: 'OpenStreetMap contributors' }).waitFor();

  const country = page.getByLabel('Country');
  assert.deepEqual(await country.locator('option').allTextContents(), ['Every country', 'France (3)', 'Japan (2)', 'New Zealand (1)', 'No country (1)']);
  await country.selectOption('FR');
  await page.waitForURL(/\/places\?country=FR$/);
  assert.deepEqual(await names(page), ['Silverthread Falls', 'Kettle Gorge', 'Château du Brouillard']);
  await page.getByLabel('Kind').selectOption({ label: 'Gorge (1)' });
  await page.waitForURL(/\/places\?country=FR&kind=gorge$/);
  assert.deepEqual(await names(page), ['Kettle Gorge']);
  await page.goBack();
  await page.waitForURL(/\/places\?country=FR$/);
  assert.equal((await names(page)).length, 3);

  await page.goto(`${APP}/places?show=been`);
  await list(page).locator('.r').first().waitFor();
  assert.deepEqual(await names(page), ['Gufudalur Hot River']);
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await page.waitForURL(/\/places\?show=all$/);
  assert.equal((await names(page)).length, 8);
  await list(page).getByRole('link', { name: /^Gufudalur/ }).getByText('been', { exact: true }).waitFor();
  await page.goto(`${APP}/places?country=IS`);
  await page.getByText('No places with these filters.').waitFor();
});

test('places: a place opens from the list and by its address, with its links; Back and Close lead to the list', async (t) => {
  const page = await openApp(t, { path: '/places?country=FR' });
  await list(page).getByRole('link', { name: /^Silverthread Falls/ }).click();
  await page.waitForURL(/\/places\?country=FR&place=silverthread$/);
  const falls = card(page, 'Silverthread Falls');
  await falls.getByText('The path goes behind the water.').waitFor();
  const links = falls.getByRole('region', { name: 'Links' }).getByRole('link');
  assert.equal(await links.count(), 2);
  await links.first().getByText(/^YouTube · added /).waitFor();
  for (const link of [links.first(), falls.getByRole('link', { name: /Google Maps/ })]) {
    assert.equal(await link.getAttribute('target'), '_blank');
    assert.equal(await link.getAttribute('rel'), 'noopener noreferrer');
  }
  assert.equal(await falls.getByRole('link', { name: /Google Maps/ }).getAttribute('href'), 'https://www.google.com/maps/search/?api=1&query=45.1,5.9');
  await page.goBack();
  await page.waitForURL(/\/places\?country=FR$/);
  assert.equal(await page.getByRole('dialog').count(), 0);
  await list(page).getByRole('link', { name: /^Kettle Gorge/ }).click();
  await card(page, 'Kettle Gorge').getByRole('button', { name: 'Close' }).click();
  await page.waitForURL(/\/places\?country=FR$/);

  // one that was visited opens too, though the list leaves it out
  await page.goto(`${APP}/places?place=steam`);
  await card(page, 'Gufudalur Hot River').getByText('been', { exact: true }).waitFor();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await page.waitForURL(/\/places$/);
  await page.goto(`${APP}/places?place=missing`);
  await page.getByText('This place is not in the hub.').waitFor();
});

test('places: a tap on a pin opens its place, and without the map the list still works', async (t) => {
  // one place alone is in the middle of the map, above the credit
  const page = await openApp(t, { path: '/places?country=NZ' });
  const map = page.getByRole('region', { name: 'Map of the places' });
  await map.locator('canvas.maplibregl-canvas').waitFor();
  const { x, y, width, height } = await map.boundingBox();
  for (let tries = 0; tries < 40 && !/place=/.test(page.url()); tries++) {
    await page.mouse.click(x + width / 2, y + (28 + height - 104) / 2);
    await page.waitForTimeout(250);
  }
  await card(page, 'Moss Cathedral').waitFor();

  const without = await openApp(t);
  await without.context().route(TILES, (route) => route.fulfill({ status: 404 }));
  await without.goto(`${APP}/places`);
  await without.getByText("The map can't be shown now.").waitFor();
  assert.equal((await names(without)).length, 7);
});

test('places: one is marked as been, and as still to visit again', async (t) => {
  const page = await openApp(t, { path: '/places?place=kettle' });
  const sent = recordMutations(page);
  const kettle = card(page, 'Kettle Gorge');
  await kettle.getByRole('button', { name: "I've been here" }).click();
  await kettle.getByRole('button', { name: 'Still to visit' }).waitFor();
  await page.getByText('6 still to visit · 2 been').waitFor();
  assert.ok(!(await names(page)).includes('Kettle Gorge'));
  await kettle.getByRole('button', { name: 'Still to visit' }).click();
  await kettle.getByRole('button', { name: "I've been here" }).waitFor();
  assert.ok((await names(page)).includes('Kettle Gorge'));
  assert.deepEqual(sent.map((m) => m.variables.input), [{ id: 'kettle', been: true }, { id: 'kettle', been: false }]);
});

test('places: a place is edited, and a link taken away; only what changed is sent', async (t) => {
  const page = await openApp(t, { path: '/places?place=silverthread' });
  const sent = recordMutations(page);
  await card(page, 'Silverthread Falls').getByRole('button', { name: 'Edit' }).click();
  const form = card(page, 'Edit Silverthread Falls');
  await form.getByLabel('Name').fill('Goldthread Falls');
  await form.getByLabel('Kind').selectOption('NATURE');
  await form.getByLabel('Note').fill('');
  await form.getByRole('button', { name: 'Take away: POV: you found it' }).click();
  await form.getByRole('button', { name: 'Keep: POV: you found it' }).waitFor();
  await form.getByRole('button', { name: 'Save' }).click();
  const falls = card(page, 'Goldthread Falls');
  await falls.getByText('Nature · France').waitFor();
  assert.equal(await falls.getByRole('region', { name: 'Links' }).getByRole('link').count(), 1);
  assert.equal(await falls.getByText('The path goes behind the water.').count(), 0);
  assert.deepEqual(sent[0].variables.input, { id: 'silverthread', name: 'Goldthread Falls', kind: 'NATURE', note: '', removeReferences: ['r1'] });

  // what the service refuses is said, and the form stays
  await falls.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Name').fill('  ');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('alert').getByText('Give the place a name.').waitFor();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await falls.waitFor();
});

test('places: a place is removed once that is confirmed', async (t) => {
  const page = await openApp(t, { path: '/places' });
  await list(page).getByRole('link', { name: /^The Soup Stairs/ }).click();
  const soup = card(page, 'The Soup Stairs');
  await soup.getByRole('button', { name: 'Remove' }).click();
  await soup.getByRole('button', { name: 'Keep' }).click();
  await soup.getByRole('button', { name: 'Remove' }).click();
  await soup.getByRole('button', { name: 'Really remove' }).click();
  await page.getByText('The Soup Stairs is removed.').waitFor();
  await page.waitForURL(/\/places$/);
  await page.getByText('6 still to visit · 1 been').waitFor();
  assert.ok(!(await names(page)).includes('The Soup Stairs'));
});

test('places: without any the page says how they get here, and a failure can be tried again', async (t) => {
  const page = await openApp(t, { path: '/places', session: 'spots-none' });
  await page.getByText(/send its link to Claude and ask to save the place/).waitFor();
  const failing = await openApp(t, { path: '/places', fail: ['Spots'] });
  await failing.getByRole('alert').getByRole('button', { name: 'Retry' }).waitFor();
  const refused = await openApp(t, { path: '/places?place=moss', fail: ['ChangeSpot'] });
  await refused.getByRole('button', { name: "I've been here" }).click();
  await refused.getByRole('dialog').getByRole('alert').waitFor();
});

test('places: the page fits the screen, on the phone and wide', async (t) => {
  for (const viewport of [PHONE, WIDE]) {
    const page = await openApp(t, { viewport, path: '/places?place=lanterns' });
    await card(page, LONG).waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `nothing wider than ${viewport.width}px`);
  }
});

test('places: the Home widget counts them, and a row opens its place', async (t) => {
  const page = await openApp(t);
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Add Places to visit' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  const widget = page.locator('.home [data-widget="explore.spots"]');
  await widget.getByText('7 still to visit').waitFor();
  assert.equal(await widget.locator('.r').count(), 3);
  await widget.getByRole('link', { name: /^Kettle Gorge/ }).click();
  await page.waitForURL(/\/places\?place=kettle$/);
  await card(page, 'Kettle Gorge').getByRole('button', { name: 'Close' }).click();
  await page.waitForURL(/\/places$/);
});

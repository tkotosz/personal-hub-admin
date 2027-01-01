// Ideas, the places to visit: the list and its filters, the card of a place from the list, the map and its address, and what is changed there.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { APP, openApp, openMap, PHONE, recordMutations, tapMap, TILES, WIDE } from './app.mjs';

const list = (page) => page.getByRole('region', { name: 'Ideas', exact: true });
const names = (page) => list(page).locator('.r .t > b').allTextContents();
const card = (page, name) => page.getByRole('dialog', { name, exact: true });
const LONG = "The Old Lighthouse Keeper's Footpath above the Bay of a Thousand Lanterns";
/** Those in France with a line and no star, still to visit. */
const ROUTES = ['Seven Mills Ride', 'Goose Feather Trail', 'Sleepy Canal Path'];
const COPPER = 'The Copper Kettle Road';
/** Those in France that have no star, in the order they were saved. */
const FRANCE = ['Silverthread Falls', 'Kettle Gorge', 'Château du Brouillard', ...ROUTES];
const near = (page, name) => card(page, name).getByRole('region', { name: 'Near this' });
const gpx = (content) => ({ name: 'ride.gpx', mimeType: 'application/octet-stream', buffer: Buffer.from(`<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1">${content}</gpx>`) });
const track = (...points) => `<trk><trkseg>${points.map(([lat, lon]) => `<trkpt lat="${lat}" lon="${lon}"><ele>1</ele></trkpt>`).join('')}</trkseg></trk>`;

test('ideas: those still to visit, the filters, and Back undoes one', async (t) => {
  const page = await openApp(t, { path: '/adventures/ideas' });
  await page.getByText('12 still to visit · 2 been').waitFor();
  assert.deepEqual(await names(page), [LONG, COPPER, ...FRANCE, 'The Soup Stairs', 'Paper Boat Coast Path', 'Moss Cathedral', 'Sunken Bell Reef']);
  assert.deepEqual(await list(page).getByRole('heading').allTextContents(), ['Someday', 'France', 'Japan', 'New Zealand', 'No country']);
  assert.match(await list(page).getByRole('region', { name: 'France' }).locator('.r').first().textContent(), /^Silverthread FallsWaterfall · France\s*2 links$/);
  await openMap(page);
  await page.getByRole('link', { name: 'OpenStreetMap contributors' }).waitFor();

  const country = page.getByRole('combobox', { name: 'Country' });
  assert.deepEqual(await country.locator('option').allTextContents(), ['Every country', 'France (7)', 'Japan (3)', 'New Zealand (1)', 'No country (1)']);
  await country.selectOption('FR');
  await page.waitForURL(/\/adventures\/ideas\?country=FR$/);
  assert.deepEqual(await names(page), [COPPER, ...FRANCE]);
  await page.getByLabel('Kind').selectOption({ label: 'Gorge (1)' });
  await page.waitForURL(/\/adventures\/ideas\?country=FR&kind=gorge$/);
  assert.deepEqual(await names(page), ['Kettle Gorge']);
  await page.goBack();
  await page.waitForURL(/\/adventures\/ideas\?country=FR$/);
  assert.equal((await names(page)).length, 7);

  await page.goto(`${APP}/adventures/ideas?show=been`);
  await list(page).locator('.r').first().waitFor();
  assert.deepEqual(await names(page), ['Whistling Ridge', 'Gufudalur Hot River']);
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await page.waitForURL(/\/adventures\/ideas\?show=all$/);
  assert.equal((await names(page)).length, 14);
  await list(page).getByRole('link', { name: /^Gufudalur/ }).getByText('been', { exact: true }).waitFor();
  await page.goto(`${APP}/adventures/ideas?country=IS`);
  await page.getByText('No ideas with these filters.').waitFor();
});

test('ideas: a place opens from the list and by its address, with its links; Back and Close lead to the list', async (t) => {
  const page = await openApp(t, { path: '/adventures/ideas?country=FR' });
  await list(page).getByRole('link', { name: /^Silverthread Falls/ }).click();
  await page.waitForURL(/\/adventures\/ideas\?country=FR&place=silverthread$/);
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
  await page.waitForURL(/\/adventures\/ideas\?country=FR$/);
  assert.equal(await page.getByRole('dialog').count(), 0);
  await list(page).getByRole('link', { name: /^Kettle Gorge/ }).click();
  await card(page, 'Kettle Gorge').getByRole('button', { name: 'Close' }).click();
  await page.waitForURL(/\/adventures\/ideas\?country=FR$/);

  // one that was visited opens too, though the list leaves it out
  await page.goto(`${APP}/adventures/ideas?place=steam`);
  await card(page, 'Gufudalur Hot River').getByText('been', { exact: true }).waitFor();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await page.waitForURL(/\/adventures\/ideas$/);
  await page.goto(`${APP}/adventures/ideas?place=missing`);
  await page.getByText('This place is not in the hub.').waitFor();
});

test('ideas: a tap on a pin opens its place, and without the map the list still works', async (t) => {
  // one place alone is in the middle of the map
  const page = await openApp(t, { path: '/adventures/ideas?country=NZ' });
  await tapMap(page, [0.5, 0.5], /\/adventures\/ideas\?country=NZ&place=moss$/);
  await card(page, 'Moss Cathedral').waitFor();

  const without = await openApp(t);
  await without.context().route(TILES, (route) => route.fulfill({ status: 404 }));
  await without.goto(`${APP}/adventures/ideas`);
  await without.getByText("The map can't be shown now.").waitFor();
  assert.equal((await names(without)).length, 12);
});

test('ideas: the map is there also when the ideas come after its engine, and after a failure', async (t) => {
  const page = await openApp(t, { path: '/adventures/ideas', fail: ['Spots'] });
  await page.context().clearCookies({ name: 'mock-fail' });
  await page.getByRole('alert').getByRole('button', { name: 'Retry' }).click();
  await openMap(page);

  const late = await openApp(t);
  let answer;
  const isAsked = new Promise((resolve) => (answer = resolve));
  await late.route('**/graphql', async (route) => {
    if (/query Spots\b/.test(route.request().postDataJSON()?.query ?? '')) await isAsked;
    await route.fallback();
  });
  const engine = late.waitForResponse(/engine/);
  await late.goto(`${APP}/adventures/ideas`);
  await engine;
  await late.waitForTimeout(1500);
  answer();
  await openMap(late);
});

/** Points at a part of the map, under a card as well, until the name of what is there shows. */
async function pointAt(page, [across, down], name) {
  await page.addStyleTag({ content: '.sheet { visibility: hidden; }' });
  const shown = page.locator('.hub-map-name').getByText(name, { exact: true });
  for (let tries = 0; tries < 40 && (await shown.count()) === 0; tries++) {
    const { x, y, width, height } = await openMap(page);
    await page.mouse.move(x + width * across + (tries % 2), y + height * down);
    await page.waitForTimeout(250);
  }
  await shown.waitFor();
}

test('ideas: the map shows where an opened place is, and is as it was once that is closed', async (t) => {
  // the one furthest to the south and the east is in the corner
  const [corner, middle] = [[0.93, 0.93], [0.5, 0.5]];
  const page = await openApp(t, { viewport: WIDE, path: '/adventures/ideas?country=FR' });
  await pointAt(page, corner, 'Kettle Gorge');
  await list(page).getByRole('link', { name: /^Kettle Gorge/ }).click();
  await page.waitForURL(/country=FR&place=kettle$/);
  await pointAt(page, middle, 'Kettle Gorge');
  await page.goBack();
  await page.waitForURL(/country=FR$/);
  await pointAt(page, corner, 'Kettle Gorge');

  // one the filters leave out is there as long as it is open
  await page.goto(`${APP}/adventures/ideas?country=FR&place=steam`);
  await pointAt(page, middle, 'Gufudalur Hot River');
});

test('ideas: a card opened from the map closes to it', async (t) => {
  const page = await openApp(t, { path: '/map' });
  const openCopper = async () => {
    await page.getByRole('searchbox', { name: 'Find on the map' }).fill('copper');
    await page.getByRole('region', { name: 'Ideas' }).getByText('The Copper Kettle Road').click();
    await page.waitForURL(/\/adventures\/ideas\?place=copper$/);
  };
  await openCopper();
  await card(page, 'The Copper Kettle Road').getByRole('button', { name: 'Close' }).click();
  await page.waitForURL(/\/map$/);

  // also from a card opened there, while Back leads to the first
  await openCopper();
  await near(page, 'The Copper Kettle Road').getByRole('link', { name: /^Sleepy Canal Path/ }).click();
  await card(page, 'Sleepy Canal Path').waitFor();
  await page.goBack();
  await near(page, 'The Copper Kettle Road').getByRole('link', { name: /^Sleepy Canal Path/ }).click();
  await card(page, 'Sleepy Canal Path').getByRole('button', { name: 'Close' }).click();
  await page.waitForURL(/\/map$/);
  await page.getByRole('searchbox', { name: 'Find on the map' }).waitFor();
});

test('ideas: one is marked as been, and as still to visit again', async (t) => {
  const page = await openApp(t, { path: '/adventures/ideas?place=kettle' });
  const sent = recordMutations(page);
  const kettle = card(page, 'Kettle Gorge');
  await kettle.getByRole('button', { name: "I've been here" }).click();
  await kettle.getByRole('button', { name: 'Still to visit' }).waitFor();
  await page.getByText('11 still to visit · 3 been').waitFor();
  assert.ok(!(await names(page)).includes('Kettle Gorge'));
  await kettle.getByRole('button', { name: 'Still to visit' }).click();
  await kettle.getByRole('button', { name: "I've been here" }).waitFor();
  assert.ok((await names(page)).includes('Kettle Gorge'));
  assert.deepEqual(sent.map((m) => m.variables.input), [{ id: 'kettle', been: true }, { id: 'kettle', been: false }]);
});

test('ideas: a place is edited, and a link taken away; only what changed is sent', async (t) => {
  const page = await openApp(t, { path: '/adventures/ideas?place=silverthread' });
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

test('ideas: a place is removed once that is confirmed', async (t) => {
  const page = await openApp(t, { path: '/adventures/ideas' });
  await list(page).getByRole('link', { name: /^The Soup Stairs/ }).click();
  const soup = card(page, 'The Soup Stairs');
  await soup.getByRole('button', { name: 'Remove' }).click();
  await soup.getByRole('button', { name: 'Keep' }).click();
  await soup.getByRole('button', { name: 'Remove' }).click();
  await soup.getByRole('button', { name: 'Really remove' }).click();
  await page.getByText('The Soup Stairs is removed.').waitFor();
  await page.waitForURL(/\/adventures\/ideas$/);
  await page.getByText('11 still to visit · 2 been').waitFor();
  assert.ok(!(await names(page)).includes('The Soup Stairs'));
});

test('ideas: without any the page says how they get here, and a failure can be tried again', async (t) => {
  const page = await openApp(t, { path: '/adventures/ideas', session: 'spots-none' });
  await page.getByText(/send its link to Claude and ask to save the place/).waitFor();
  const failing = await openApp(t, { path: '/adventures/ideas', fail: ['Spots'] });
  await failing.getByRole('alert').getByRole('button', { name: 'Retry' }).waitFor();
  const refused = await openApp(t, { path: '/adventures/ideas?place=moss', fail: ['ChangeSpot'] });
  await refused.getByRole('button', { name: "I've been here" }).click();
  await refused.getByRole('dialog').getByRole('alert').waitFor();
});

test('ideas: the page fits the screen, on the phone and wide', async (t) => {
  for (const viewport of [PHONE, WIDE]) {
    const page = await openApp(t, { viewport, path: '/adventures/ideas?place=lanterns' });
    await card(page, LONG).waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `nothing wider than ${viewport.width}px`);
  }
});

test('ideas: the Home widget counts them, and a row opens its place', async (t) => {
  const page = await openApp(t);
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Add Ideas' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  const widget = page.locator('.home [data-widget="explore.spots"]');
  await widget.getByText('12 still to visit').waitFor();
  assert.equal(await widget.locator('.r').count(), 3);
  await widget.getByRole('link', { name: /^Kettle Gorge/ }).click();
  await page.waitForURL(/\/adventures\/ideas\?place=kettle$/);
  await card(page, 'Kettle Gorge').getByRole('button', { name: 'Close' }).click();
  await page.waitForURL(/\/adventures\/ideas$/);
});

test('ideas: routes are a kind like the others, with their length, and a rough one says so', async (t) => {
  const page = await openApp(t, { path: '/adventures/ideas' });
  await page.getByLabel('Kind').selectOption({ label: 'Route (5)' });
  await page.waitForURL(/\/adventures\/ideas\?kind=route$/);
  assert.deepEqual(await names(page), [COPPER, ...ROUTES, 'Paper Boat Coast Path']);
  await list(page).getByText('Route · France · 34 km').waitFor();
  await list(page).getByRole('link', { name: /^Seven Mills Ride/ }).click();
  await card(page, 'Seven Mills Ride').getByText('Route · France · over 369 km').waitFor();
  await card(page, 'Seven Mills Ride').getByText(/The line is only rough/).waitFor();
});

test('ideas: the web addresses in a note are links', async (t) => {
  const page = await openApp(t, { path: '/adventures/ideas?place=copper' });
  const note = card(page, 'The Copper Kettle Road').locator('.spot-note');
  const links = note.getByRole('link');
  assert.deepEqual(await links.evaluateAll((all) => all.map((a) => [a.href, a.target, a.rel])), [
    ['https://rides.example.com/copper-kettle', '_blank', 'noopener noreferrer'],
    ['https://huts.example.com/map?road=copper', '_blank', 'noopener noreferrer'],
  ]);
  assert.match(await note.textContent(), /^Five days, or three long ones\.\nThe file is from https:\/\/rides\.example\.com\/copper-kettle, the huts/);
});

test('ideas: a card lists what is near, which opens; Back leads to the card before, Close to the list', async (t) => {
  const page = await openApp(t, { path: '/adventures/ideas?country=FR' });
  await list(page).getByRole('link', { name: /^The Copper Kettle Road/ }).click();
  const around = near(page, 'The Copper Kettle Road');
  await around.getByRole('link', { name: /Seven Mills Ride\s*Crosses it at about km \d+$/ }).waitFor();
  assert.equal(await around.getByRole('link').count(), 3);
  await around.getByRole('button', { name: 'Show all 5' }).click();
  assert.equal(await around.getByRole('link').count(), 5);
  await around.getByRole('link', { name: /^Whistling Ridge.*been$/ }).waitFor();
  await around.getByRole('link', { name: /Sleepy Canal Path\s*Its start is 3\.2 km away, near the end of this route/ }).click();
  await page.waitForURL(/\/adventures\/ideas\?country=FR&place=canal$/);
  await near(page, 'Sleepy Canal Path').getByRole('link', { name: /^The Copper Kettle Road/ }).waitFor();
  await page.goBack();
  await near(page, 'The Copper Kettle Road').getByRole('link', { name: /^Sleepy Canal Path/ }).click();
  await near(page, 'Sleepy Canal Path').getByRole('link', { name: /^Silverthread Falls/ }).click();
  await card(page, 'Silverthread Falls').getByRole('button', { name: 'Close' }).click();
  await page.waitForURL(/\/adventures\/ideas\?country=FR$/);
  assert.equal(await page.getByRole('dialog').count(), 0);

  // a place with nothing near says nothing of it, and one with a line only that
  await page.goto(`${APP}/adventures/ideas?place=moss`);
  await card(page, 'Moss Cathedral').waitFor();
  await page.waitForLoadState('networkidle');
  assert.equal(await near(page, 'Moss Cathedral').count(), 0);

  // without the answer the rest of the card is there
  const failing = await openApp(t, { path: '/adventures/ideas?place=copper', fail: ['SpotsNear'] });
  await near(failing, 'The Copper Kettle Road').getByRole('alert').getByRole('button', { name: 'Retry' }).waitFor();
  await card(failing, 'The Copper Kettle Road').getByRole('button', { name: "I've been here" }).click();
  await card(failing, 'The Copper Kettle Road').getByRole('button', { name: 'Still to visit' }).waitFor();
});

test('ideas: only what is near a place, on the map and in the list, with the other filters and a way out', async (t) => {
  const page = await openApp(t, { path: '/adventures/ideas' });
  await list(page).getByRole('link', { name: /^The Copper Kettle Road/ }).click();
  await near(page, 'The Copper Kettle Road').getByRole('button', { name: 'Show on map' }).click();
  await page.waitForURL(/\/adventures\/ideas\?near=copper$/);
  assert.equal(await page.getByRole('dialog').count(), 0);
  await list(page).getByText(/^Crosses it at about km/).waitFor();
  const those = await names(page);
  assert.equal(those[0], 'The Copper Kettle Road');
  assert.deepEqual(those.toSorted(), ['Goose Feather Trail', 'Seven Mills Ride', 'Silverthread Falls', 'Sleepy Canal Path', 'The Copper Kettle Road']);

  await page.getByRole('button', { name: '100 km' }).click();
  await page.waitForURL(/\/adventures\/ideas\?near=copper&within=100$/);
  await list(page).getByText('Château du Brouillard').waitFor();
  await page.getByRole('button', { name: 'Been', exact: true }).click();
  await page.waitForURL(/\/adventures\/ideas\?show=been&near=copper&within=100$/);
  assert.deepEqual(await names(page), ['The Copper Kettle Road', 'Whistling Ridge']);
  await page.goBack();
  await page.goBack();
  await page.waitForURL(/\/adventures\/ideas\?near=copper$/);

  // a card opened here closes to here
  await list(page).getByRole('link', { name: /^Sleepy Canal Path/ }).click();
  await card(page, 'Sleepy Canal Path').getByRole('button', { name: 'Close' }).click();
  await page.waitForURL(/\/adventures\/ideas\?near=copper$/);
  await page.getByRole('button', { name: 'Leave: near The Copper Kettle Road' }).click();
  await page.waitForURL(/\/adventures\/ideas$/);
  assert.equal((await names(page)).length, 12);

  await page.goto(`${APP}/adventures/ideas?near=lanterns&within=25`);
  await page.getByText('Nothing else within 25 km.').waitFor();
  await page.goto(`${APP}/adventures/ideas?near=missing`);
  await page.getByRole('button', { name: 'Leave: near a place that is not in the hub' }).waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing wider than the screen');
  const failing = await openApp(t, { path: '/adventures/ideas?near=copper', fail: ['SpotsNear'] });
  await failing.getByRole('alert').getByRole('button', { name: 'Retry' }).waitFor();
  assert.deepEqual(await names(failing), ['The Copper Kettle Road']);
});

test('ideas: the map shows a whole route, and a tap on its line opens it', async (t) => {
  // only this route is let through: its pin is at the left, its other end at the right
  const page = await openApp(t, { path: '/adventures/ideas?near=copper&kind=cave' });
  const { x, y, width, height } = await openMap(page);
  for (let tries = 0; tries < 6 && !/place=/.test(page.url()); tries++) {
    for (let down = height - 20; down > 60 && !/place=/.test(page.url()); down -= 12) {
      await page.mouse.click(x + width - 75, y + down);
      await page.waitForTimeout(30);
    }
  }
  await page.waitForURL(/near=copper&place=copper$/);
  await card(page, 'The Copper Kettle Road').waitFor();
});

test('ideas: a GPX file gives a place its line, another one replaces it, and it is taken away', async (t) => {
  const page = await openApp(t, { path: '/adventures/ideas?place=paper' });
  const sent = recordMutations(page);
  const paper = card(page, 'Paper Boat Coast Path');
  await paper.getByLabel('GPX file').setInputFiles(gpx('<wpt lat="34" lon="136"/>'));
  await paper.getByRole('alert').getByText(/No line was found in this file/).waitFor();
  assert.deepEqual(sent, []);
  await paper.getByLabel('GPX file').setInputFiles(gpx(track([34.6, 136.4], [34.7, 136.4], [34.8, 136.5])));
  await paper.getByText('Route · Japan · 26 km').waitFor();
  assert.equal(await paper.getByRole('alert').count(), 0);
  assert.deepEqual(sent, [{ name: 'SetSpotRoute', variables: { input: { id: 'paper', lines: ['_ydrE_so_Y_pR?_pR_pR'] } } }]);
  assert.equal(await paper.getByRole('button', { name: 'Add a GPX file' }).count(), 0);
  await near(page, 'Paper Boat Coast Path').getByRole('button', { name: 'Show on map' }).waitFor();

  await paper.getByRole('button', { name: 'Edit' }).click();
  const form = card(page, 'Edit Paper Boat Coast Path');
  await form.getByLabel('Name').fill('Paper Boat Path');
  await form.getByLabel('GPX file').setInputFiles(gpx(track([34.6, 136.4], [34.7, 136.4]).replaceAll('trkpt', 'rtept').replaceAll('trkseg', 'rte')));
  await form.getByRole('status').getByText('The line is replaced.').waitFor();
  assert.equal(await form.getByLabel('Name').inputValue(), 'Paper Boat Path');
  await form.getByRole('button', { name: 'Take the line away' }).click();
  await form.getByRole('button', { name: 'Keep', exact: true }).click();
  await form.getByRole('button', { name: 'Take the line away' }).click();
  await form.getByRole('button', { name: 'Really take away' }).click();
  await form.getByRole('button', { name: 'Take the line away' }).waitFor({ state: 'detached' });
  await form.getByRole('button', { name: 'Save' }).click();
  await card(page, 'Paper Boat Path').getByText('Route · Japan', { exact: true }).waitFor();
  assert.deepEqual(sent.slice(1).map((m) => m.name), ['SetSpotRoute', 'RemoveSpotRoute', 'ChangeSpot']);
});

test('ideas: an exact line is downloaded as a GPX file, a rough one waits for a better one', async (t) => {
  const page = await openApp(t, { path: '/adventures/ideas?place=canal' });
  const waiting = page.waitForEvent('download');
  await card(page, 'Sleepy Canal Path').getByRole('button', { name: 'Download GPX' }).click();
  const download = await waiting;
  assert.equal(download.suggestedFilename(), 'Sleepy Canal Path.gpx');
  const text = await readFile(await download.path(), 'utf8');
  assert.match(text, /<trk><name>Sleepy Canal Path<\/name>\n<trkseg>\n<trkpt lat="45\.04500" lon="5\.80000"\/>/);
  // as any program reads it
  const root = await page.evaluate((xml) => {
    const { documentElement } = new DOMParser().parseFromString(xml, 'application/xml');
    return [documentElement.namespaceURI, documentElement.nodeName, documentElement.querySelectorAll('trkpt').length];
  }, text);
  assert.deepEqual(root, ['http://www.topografix.com/GPX/1/1', 'gpx', 91]);

  await page.goto(`${APP}/adventures/ideas?place=mills`);
  await card(page, 'Seven Mills Ride').getByRole('button', { name: 'Add a GPX file' }).waitFor();
  assert.equal(await card(page, 'Seven Mills Ride').getByRole('button', { name: 'Download GPX' }).count(), 0);
});

test('ideas: a star puts one on top as Someday, and is taken away', async (t) => {
  const page = await openApp(t, { path: '/adventures/ideas?place=moss' });
  const sent = recordMutations(page);
  const star = card(page, 'Moss Cathedral').getByRole('button', { name: 'Someday', pressed: false });
  await star.click();
  await card(page, 'Moss Cathedral').getByRole('button', { name: 'Someday', pressed: true }).waitFor();
  const someday = list(page).getByRole('region', { name: 'Someday', includeHidden: true }).locator('.r .t > b');
  assert.deepEqual(await someday.allTextContents(), [LONG, 'Moss Cathedral', COPPER]);
  await card(page, 'Moss Cathedral').getByRole('button', { name: 'Someday' }).click();
  await star.waitFor();
  assert.deepEqual(await someday.allTextContents(), [LONG, COPPER]);
  assert.deepEqual(sent.map((m) => m.variables.input), [{ id: 'moss', isStarred: true }, { id: 'moss', isStarred: false }]);
});

test('ideas: any of them is planned from its card', async (t) => {
  const page = await openApp(t, { path: '/adventures/ideas?place=mills' });
  const sent = recordMutations(page);
  await card(page, 'Seven Mills Ride').getByRole('button', { name: 'Plan it' }).click();
  const form = card(page, 'Plan Seven Mills Ride');
  await form.getByLabel('First day').fill('2031-06-07');
  await form.getByLabel('The dates are settled').check();
  await form.getByRole('button', { name: 'Make the trip' }).click();
  await page.waitForURL(/\/trips\/[\w-]{36}$/);
  const { from, to, ideaIds, areDatesSettled } = sent[0].variables.input;
  assert.deepEqual([from, to, ideaIds, areDatesSettled], ['2031-06-07', '2031-06-07', ['mills'], true]);
});

test('ideas: Back, Escape and Close leave the form of a trip, and not its card', async (t) => {
  const page = await openApp(t, { path: '/adventures/ideas' });
  await list(page).getByRole('link', { name: /^Seven Mills Ride/ }).click();
  const [mills, form] = [card(page, 'Seven Mills Ride'), card(page, 'Plan Seven Mills Ride')];
  for (const leave of [() => page.goBack(), () => page.keyboard.press('Escape'), () => form.getByRole('button', { name: 'Close' }).click()]) {
    await mills.getByRole('button', { name: 'Plan it' }).click();
    await form.waitFor();
    assert.equal(await page.getByRole('dialog').count(), 1);
    await leave();
    await form.waitFor({ state: 'detached' });
    await mills.waitFor();
    assert.match(page.url(), /\/adventures\/ideas\?place=mills$/);
  }
  await page.goBack();
  await page.waitForURL(/\/adventures\/ideas$/);
  assert.equal(await page.getByRole('dialog').count(), 0);
});

test('ideas: the page of the year leads to one, and back', async (t) => {
  const page = await openApp(t, { path: '/adventures' });
  await page.getByRole('region', { name: 'Someday' }).getByRole('link', { name: /^The Copper Kettle Road/ }).click();
  await page.waitForURL(/\/adventures\/ideas\?place=copper$/);
  await card(page, COPPER).getByRole('button', { name: 'Close' }).click();
  await page.waitForURL(/\/adventures$/);
});

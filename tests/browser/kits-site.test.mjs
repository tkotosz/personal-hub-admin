// A kit's photos with the outlines of its bags, and a kit on the owner's site: put there, changed, not seen by visitors, taken off.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { APP, noScreenError, openApp, PHONE, recordMutations, WIDE } from './app.mjs';

const SCREENS = [['a phone', PHONE], ['a wide screen', WIDE]];
const dialog = (page) => page.getByRole('dialog');
const button = (page, name) => page.getByRole('button', { name, exact: true });
const photos = (page) => page.getByRole('region', { name: 'Photos', exact: true });
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
/** Whether the nth photo is there, and not only its place. */
const isLoaded = (page, n = 0) => page.waitForFunction((n) => document.querySelectorAll('.kit-photo img')[n]?.naturalWidth > 0, n);
/** From now on these operations fail; none: all work again. */
const fail = (page, ...operations) => page.context().addCookies([{ name: 'mock-fail', value: operations.join(','), url: APP }]);
const ask = (page, query, variables) =>
  page.evaluate(async (body) => (await (await fetch('/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json()).data, { query, variables });
/** A picture of this size, as a file to choose. */
async function pngOf(page, name, width, height) {
  const base64 = await page.evaluate(([width, height]) => {
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    canvas.getContext('2d').fillRect(0, 0, width, height / 2);
    return canvas.toDataURL('image/png').split(',')[1];
  }, [width, height]);
  return { name, mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') };
}

for (const [name, viewport] of SCREENS) {
  test(`a photo of a kit shows its bags, each with a number and its name below, on ${name}`, async (t) => {
    const page = await openApp(t, { path: '/inventory/kits/camp', viewport });
    await photos(page).getByText('From the left').scrollIntoViewIfNeeded();
    await isLoaded(page);
    const bags = photos(page).getByRole('list', { name: 'Bags on the photo' }).getByRole('listitem');
    assert.deepEqual(await bags.allInnerTexts().then((all) => all.map((text) => text.replace(/^\d\s*/, ''))), ['Handlebar', 'Left side', 'Top tube bag']);
    assert.equal(await photos(page).locator('svg path').count(), 3);
    // names would cover each other on bags that touch
    assert.equal(await bags.locator('i:visible').count(), 3);
    assert.deepEqual(await photos(page).locator('.names > span:visible').allInnerTexts().then((all) => all.map((text) => text.replace(/\s+/g, ' '))), ['1 Handlebar', '2 Left side', '3 Top tube bag']);
    const places = await bags.evaluateAll((all) => all.map((one) => one.getBoundingClientRect().toJSON()));
    const isOver = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    assert.ok(!places.some((a, i) => places.slice(0, i).some((b) => isOver(a, b))), 'no number covers another');
    const [photo, label] = [await photos(page).locator('.kit-photo').boundingBox(), await bags.first().boundingBox()];
    const middle = [(1120 / 1500) * photo.width + photo.x, (350 / 1000) * photo.height + photo.y];
    assert.ok(label.x < middle[0] && label.x + label.width > middle[0] && label.y < middle[1] && label.y + label.height > middle[1], 'the number is on its bag');
    assert.ok(Math.abs(photo.width / photo.height - 1.5) < 0.02, 'the photo has its shape');
    assert.ok(await fits(page), 'nothing is wider than the screen');
    await noScreenError(page, 'a kit with a photo');
  });

  test(`photos are added to a kit, named and taken off, on ${name}`, async (t) => {
    const page = await openApp(t, { path: '/inventory/kits/gravel', viewport });
    const sent = recordMutations(page);
    const uploads = [];
    page.on('request', (request) => request.method() === 'PUT' && uploads.push(decodeURIComponent(new URL(request.url()).pathname)));
    await photos(page).getByText('One or two of it all packed.').waitFor();
    await button(page, 'Add a photo').click();
    await dialog(page).getByLabel('A photo of it all packed').setInputFiles(await pngOf(page, 'taken.png', 600, 800));
    await dialog(page).getByLabel('Title').fill(' From the left ');
    assert.ok(await fits(page), 'nothing is wider than the screen');
    await button(dialog(page), 'Add').click();
    await dialog(page).waitFor({ state: 'detached' });
    await isLoaded(page);
    // a name that is there already gets a number, and replaces nothing
    assert.deepEqual(uploads, ['/files/inventory/kits/gravel/taken.png', '/files/inventory/kits/gravel/taken (2).png']);
    const [{ variables }] = sent;
    assert.equal(sent[0].name, 'SetKitPhotos');
    const { fileId, size, ...photo } = variables.photos[0];
    assert.ok(fileId !== '' && size > 0);
    assert.deepEqual(photo, { path: 'inventory/kits/gravel/taken (2).png', name: 'taken (2).png', mediaType: 'image/png', title: 'From the left', width: 600, height: 800, outlines: [] });
    await photos(page).getByText('the kit has none yet').waitFor();

    await button(page, 'Add another photo').click();
    await dialog(page).getByLabel('A photo of it all packed').setInputFiles(await pngOf(page, 'right.png', 900, 600));
    await button(dialog(page), 'Add').click();
    await dialog(page).waitFor({ state: 'detached' });
    await isLoaded(page, 1);
    assert.equal(await page.getByRole('button', { name: /^Add a(nother)? photo$/ }).count(), 0, 'two are the most');
    assert.ok(await fits(page), 'nothing is wider than the screen');

    await button(page, 'Change the photo').click();
    await dialog(page).getByLabel('Title').fill('From the right');
    await button(dialog(page), 'Save').click();
    await dialog(page).waitFor({ state: 'detached' });
    await button(page, 'Change the photo “From the left”').click();
    await button(dialog(page), 'Take it off').click();
    await dialog(page).getByText('The file stays in the hub’s files.').waitFor();
    await button(dialog(page), 'Yes, take it off').click();
    await dialog(page).waitFor({ state: 'detached' });
    await photos(page).getByText('From the left').waitFor({ state: 'detached' });
    assert.deepEqual(sent.at(-1).variables.photos.map(({ title }) => title), ['From the right']);
    await page.reload();
    await photos(page).getByText('From the right').waitFor();
    await noScreenError(page, 'a kit with photos');
  });

  test(`a kit is put on the site, given another address and taken off, on ${name}`, async (t) => {
    const page = await openApp(t, { path: '/inventory/kits/camp', viewport });
    const sent = recordMutations(page);
    await button(page, 'Show on my site').click();
    for (const said of ['what it weighs and who says so', 'with the outlines of its bags', 'goes out by itself', 'What a thing cost', 'Notes:', 'Things that are only for you']) await dialog(page).getByText(said).waitFor();
    await dialog(page).getByText('https://example.org/gear/camping-by-bike', { exact: true }).waitFor();
    assert.ok(await fits(page), 'nothing is wider than the screen');
    await button(dialog(page), 'Show on my site').click();
    const link = dialog(page).getByRole('link', { name: 'https://example.org/gear/camping-by-bike' });
    await link.waitFor();
    assert.equal(await link.getAttribute('href'), 'https://example.org/gear/camping-by-bike');
    await dialog(page).getByText('it is gone at once').waitFor();

    await button(dialog(page), 'Change').click();
    const address = dialog(page).getByLabel('The end of its address');
    await address.fill('Two Nights');
    await button(dialog(page), 'Save').click();
    assert.equal(sent.length, 1, 'an address is not written like that');
    await address.fill('two-nights');
    await button(dialog(page), 'Save').click();
    await dialog(page).getByRole('link', { name: 'https://example.org/gear/two-nights' }).waitFor();
    await page.goBack();
    await dialog(page).waitFor({ state: 'detached' });

    await button(page, 'On my site').click();
    await button(dialog(page), 'Take it off').click();
    await button(dialog(page), 'Show on my site').waitFor();
    assert.equal(await address.inputValue(), 'two-nights', 'its address stays kept');
    await page.goBack();
    await button(page, 'Show on my site').waitFor();
    assert.deepEqual(sent, [
      { name: 'ShowKitOnSite', variables: { input: { kitId: 'camp', slug: 'camping-by-bike' } } },
      { name: 'ShowKitOnSite', variables: { input: { kitId: 'camp', slug: 'two-nights' } } },
      { name: 'TakeKitOffSite', variables: { id: 'camp' } },
    ]);
    await noScreenError(page, 'a kit');
  });
}

test('a kit in which everything is only for the owner says that visitors do not see it', async (t) => {
  const page = await openApp(t, { path: '/inventory/kits/gravel' });
  // the parts of a bike are shown with the bike, whatever is private in them
  await button(page, 'Show on my site').click();
  await button(dialog(page), 'Show on my site').click();
  await dialog(page).getByText('Everyone can see it on your site:').waitFor();
  await page.goto(`${APP}/inventory/kits/empty`);
  await button(page, 'Show on my site').click();
  await button(dialog(page), 'Show on my site').click();
  await dialog(page).getByText('There is nothing in it that visitors may see').waitFor();
  await page.goBack();
  await button(page, 'Add a thing').click();
  await dialog(page).getByLabel('Find a thing').fill('drizzle');
  await dialog(page).getByRole('button', { name: /^Rain jacket/ }).click();
  await dialog(page).getByLabel('Group').fill('Clothes');
  await button(dialog(page), 'Add').click();
  await dialog(page).getByText('Rain jacket is in it. What else?').waitFor();
  await button(dialog(page), 'Close').click();
  await button(page, 'Show on my site').click();
  await button(dialog(page), 'Show on my site').click();
  await dialog(page).getByText('Everyone can see it on your site:').waitFor();
  await page.goBack();
  await page.getByRole('region', { name: 'Clothes' }).getByText('Rain jacket').click();
  await dialog(page).getByLabel(/^Only for me/).check();
  await button(dialog(page), 'Save').click();
  await page.getByText(/^It is on your site\. Visitors don’t see it now: all that is in it is only for you/).waitFor();
  await button(page, 'On my site').click();
  await dialog(page).getByText('This is its address on your site:').waitFor();
  await dialog(page).getByText(/^Visitors don’t see it now/).waitFor();
});

test('why a kit can not be put on the site is said in words', async (t) => {
  const page = await openApp(t, { path: '/inventory/kits/camp' });
  await button(page, 'Show on my site').click();
  await dialog(page).getByLabel('The end of its address').fill('gear');
  await button(dialog(page), 'Show on my site').click();
  await dialog(page).getByRole('link', { name: 'https://example.org/gear/gear' }).waitFor();
  await page.goto(`${APP}/inventory/kits/gravel`);
  await button(page, 'Show on my site').click();
  await dialog(page).getByLabel('The end of its address').fill('gear');
  await button(dialog(page), 'Show on my site').click();
  await dialog(page).getByText('Another kit has this address, or had it before.').waitFor();
  assert.equal(await dialog(page).getByLabel('The end of its address').inputValue(), 'gear', 'what was written is still there');

  const none = await openApp(t, { path: '/inventory/kits/camp', session: 'site-none' });
  await button(none, 'Show on my site').click();
  await button(dialog(none), 'Show on my site').click();
  await dialog(none).getByText('The hub does not know your site').waitFor();
});

test('a photo that could not be saved is not uploaded again, and one of no kind is refused', async (t) => {
  const page = await openApp(t, { path: '/inventory/kits/gravel' });
  let uploads = 0;
  page.on('request', (request) => request.method() === 'PUT' && uploads++);
  await button(page, 'Add a photo').click();
  const field = dialog(page).getByLabel('A photo of it all packed');
  await field.setInputFiles({ name: 'note.png', mimeType: 'image/png', buffer: Buffer.from('no picture') });
  await button(dialog(page), 'Add').click();
  await dialog(page).getByText('This file can’t be shown as a photo.').waitFor();
  assert.equal(uploads, 0);
  await field.setInputFiles(await pngOf(page, 'left.png', 300, 200));
  await fail(page, 'SetKitPhotos');
  await button(dialog(page), 'Add').click();
  await dialog(page).getByText('SetKitPhotos: made-up failure').waitFor();
  await fail(page);
  await button(dialog(page), 'Add').click();
  await dialog(page).waitFor({ state: 'detached' });
  await isLoaded(page);
  assert.equal(uploads, 1);
});

test('a photo whose answer was lost is added again, and is in the kit once', async (t) => {
  const page = await openApp(t, { path: '/inventory/kits/gravel' });
  await button(page, 'Add a photo').click();
  await dialog(page).getByLabel('A photo of it all packed').setInputFiles(await pngOf(page, 'left.png', 300, 200));
  let lost = 0;
  await page.route('**/graphql', async (route) => {
    if (lost > 0 || !route.request().postDataJSON().query.includes('SetKitPhotos')) return route.fallback();
    lost++;
    await route.fetch();
    await route.abort('connectionaborted');
  });
  await button(dialog(page), 'Add').click();
  await dialog(page).getByRole('alert').waitFor();
  assert.equal(lost, 1);
  await dialog(page).getByLabel('Title').fill('From the left');
  await button(dialog(page), 'Add').click();
  await dialog(page).waitFor({ state: 'detached' });
  await photos(page).getByText('From the left').waitFor();
  assert.equal(await photos(page).getByRole('figure').count(), 1);
  await page.reload();
  await photos(page).getByText('From the left').waitFor();
  assert.equal(await photos(page).getByRole('figure').count(), 1);
});

test('a photo is changed in the kit as it is now: outlines traced meanwhile stay, and one that is gone is said to be', async (t) => {
  const page = await openApp(t, { path: '/inventory/kits/camp' });
  const sent = recordMutations(page);
  const query = 'query ($id: ID!) { inventoryKit(id: $id) { version photos { fileId path name mediaType size title width height outlines { bag path } } } }';
  const setPhotos = 'mutation ($id: ID!, $version: Int!, $photos: [InventoryKitPhotoInput!]!) { setKitPhotos(id: $id, version: $version, photos: $photos) { userErrors { message } } }';
  const open = () => button(page, 'Change the photo “From the left”').click();
  await open();
  const { inventoryKit: kit } = await ask(page, query, { id: 'camp' });
  const outlines = [...kit.photos[0].outlines, { bag: 'Pockets', path: 'M700 500L800 500L800 600Z' }];
  await ask(page, setPhotos, { id: 'camp', version: kit.version, photos: [{ ...kit.photos[0], outlines }] });
  await dialog(page).getByLabel('Title').fill('From the left side');
  await button(dialog(page), 'Save').click();
  await dialog(page).waitFor({ state: 'detached' });
  await photos(page).getByText('From the left side').waitFor();
  assert.equal(await photos(page).getByRole('listitem').count(), 4);
  assert.deepEqual(sent.filter(({ name }) => name === 'SetKitPhotos').map(({ variables }) => [variables.version, variables.photos[0].outlines.length]), [[1, 3], [2, 4]]);

  await button(page, 'Change the photo “From the left side”').click();
  await ask(page, setPhotos, { id: 'camp', version: 3, photos: [] });
  await button(dialog(page), 'Save').click();
  await dialog(page).getByText('The photo was taken off elsewhere in the meantime').waitFor();
});

test('a bag with an outline gets another name and is taken out, and its outline with it', async (t) => {
  const page = await openApp(t, { path: '/inventory/kits/camp?edit' });
  await page.getByText('The outline of a bag on a photo goes with the bag.').waitFor();
  await page.getByLabel('Name of bag 2').fill('Right side');
  await button(page, 'Remove bag Handlebar').click();
  await button(page, 'Save').click();
  await photos(page).getByText('From the left').waitFor();
  const bags = photos(page).getByRole('listitem');
  assert.equal(await bags.count(), 2);
  assert.match(await bags.first().textContent(), /Right side$/);
});

test('a photo that can not be loaded says so and is asked for again', async (t) => {
  const page = await openApp(t, { path: '/inventory/kits' });
  await page.route('**/ids/kit-photo-left', (route) => route.fulfill({ status: 404, contentType: 'application/json', body: '{"message":"There is no such file."}' }));
  await page.getByRole('link', { name: /Camping by bike/ }).click();
  await photos(page).getByText('The photo could not be loaded: There is no such file.').waitFor();
  await page.unroute('**/ids/kit-photo-left');
  await photos(page).getByRole('button', { name: 'Retry' }).click();
  await isLoaded(page);
  assert.equal(await photos(page).getByRole('alert').count(), 0);
});

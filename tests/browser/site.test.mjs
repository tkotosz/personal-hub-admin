// The owner's site: a trip and a trail put on it, changed and taken off, an activity kept off its map, and the switch for the map.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { APP, noScreenError, openApp, openGuest, PHONE, recordMutations, WIDE } from './app.mjs';

const SCREENS = [['a phone', PHONE], ['a wide screen', WIDE]];
const dialog = (page) => page.getByRole('dialog', { name: /^(Show on|On) my site$/ });
const open = (page, name = 'Show on my site') => page.getByRole('button', { name, exact: true }).click();
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
/** From now on these operations fail; none: all work again. */
const fail = (page, ...operations) => page.context().addCookies([{ name: 'mock-fail', value: operations.join(','), url: APP }]);
/** From now on the hub does this, but its answer is lost on the way. */
const loseAnswer = (page, operation) =>
  page.route('**/graphql', async (route) => {
    if (!new RegExp(`^\\s*mutation ${operation}\\b`).test(route.request().postDataJSON()?.query ?? '')) return route.fallback();
    await route.fetch();
    await route.fulfill({ status: 502, contentType: 'text/plain', body: 'Bad gateway' });
  });
const ask = (page, query) => page.evaluate(async (query) => (await (await fetch('/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query }) })).json()).data, query);
/** How often the page asked for an operation. */
function countOf(page, operation) {
  const asked = { times: 0 };
  page.on('request', (request) => {
    if (new RegExp(`^\\s*query ${operation}\\b`).test(request.postDataJSON()?.query ?? '')) asked.times++;
  });
  return asked;
}

for (const [name, viewport] of SCREENS) {
  test(`a trip is put on the site, changed and taken off, on ${name}`, async (t) => {
    const page = await openApp(t, { path: '/trips/kettle', viewport });
    const sent = recordMutations(page);
    const loaded = countOf(page, 'Trip');
    await open(page);
    for (const said of ['over for 24 hours', 'also of activities you keep off your site’s map', 'the titles of the days and the names of the activities', 'The photos this page shows now', 'goes out by itself']) await dialog(page).getByText(said).waitFor();
    await dialog(page).getByText('https://example.org/adventures/the-copper-kettle-way-2026', { exact: true }).waitFor();
    await dialog(page).getByLabel('The end of its address').fill('kettle-way');
    await dialog(page).getByText('https://example.org/adventures/kettle-way', { exact: true }).waitFor();
    assert.equal(await dialog(page).getByLabel('Who made the trail').count(), 0);
    assert.ok(await fits(page), 'nothing is wider than the screen');
    await dialog(page).getByRole('button', { name: 'Show on my site' }).click();
    const link = dialog(page).getByRole('link', { name: 'https://example.org/adventures/kettle-way' });
    await link.waitFor();
    assert.equal(await link.getAttribute('href'), 'https://example.org/adventures/kettle-way');
    await dialog(page).getByText('it is gone at once').waitFor();
    await dialog(page).getByRole('button', { name: 'Change' }).and(page.locator(':enabled')).waitFor();
    assert.equal(loaded.times, 1, 'the page is loaded again');

    await dialog(page).getByRole('button', { name: 'Change' }).click();
    await dialog(page).getByText('at once').waitFor();
    await dialog(page).getByRole('checkbox', { name: /^The text about the trip/ }).uncheck();
    await dialog(page).getByRole('button', { name: 'Save' }).click();
    await dialog(page).getByText('Without the text about the trip and your notes of the days. Its name, the titles of the days,').waitFor();
    await page.goBack();
    await dialog(page).waitFor({ state: 'detached' });
    // sharing is another thing
    await page.getByRole('button', { name: 'Share', exact: true }).waitFor();
    await page.getByRole('link', { name: 'Adventures' }).click();
    await page.getByText('5 days · on my site').waitFor();
    await page.getByRole('link', { name: /^The Copper Kettle Way/ }).click();

    await open(page, 'On my site');
    await dialog(page).getByRole('button', { name: 'Take it off' }).click();
    await dialog(page).getByRole('button', { name: 'Show on my site' }).waitFor();
    assert.equal(await dialog(page).getByLabel('The end of its address').inputValue(), 'kettle-way', 'its address stays kept');
    await page.goBack();
    await page.getByRole('button', { name: 'Show on my site', exact: true }).waitFor();
    const { trip } = await ask(page, 'query { trip(id: "kettle") { days { photos { id } } } }');
    const photos = trip.days.flatMap((day) => day.photos.map(({ id }) => id));
    assert.deepEqual(sent, [
      { name: 'ShowOnSite', variables: { input: { id: 'kettle', slug: 'kettle-way', withNotes: true, photos } } },
      { name: 'ShowOnSite', variables: { input: { id: 'kettle', slug: 'kettle-way', withNotes: false, photos } } },
      { name: 'TakeOffSite', variables: { id: 'kettle' } },
    ]);
    await noScreenError(page, 'a trip');
  });

  test(`a trail is put on the site with who made it, on ${name}`, async (t) => {
    const page = await openApp(t, { path: '/trails/lantern', viewport });
    const sent = recordMutations(page);
    const loaded = countOf(page, 'Trail');
    await open(page);
    await dialog(page).getByText('how far the trail is with them').waitFor();
    const show = dialog(page).getByRole('button', { name: 'Show on my site' });
    await show.click();
    assert.equal(sent.length, 0, 'not without who made it');
    await dialog(page).getByLabel('Who made the trail').fill('The Lantern Society');
    await dialog(page).getByLabel('Their website').fill('http://lanterns.example.org/');
    await show.click();
    assert.equal(sent.length, 0, 'only an https address');
    await dialog(page).getByLabel('Their website').fill('https://lanterns.example.org/');
    assert.ok(await fits(page), 'nothing is wider than the screen');
    await show.click();
    await dialog(page).getByText('Made by The Lantern Society, https://lanterns.example.org/.').waitFor();
    await dialog(page).getByRole('button', { name: 'Take it off' }).and(page.locator(':enabled')).click();
    await show.waitFor();
    assert.equal(loaded.times, 1, 'the page is loaded again');
    assert.equal(await dialog(page).getByLabel('Who made the trail').inputValue(), 'The Lantern Society', 'who made it is kept');
    const source = { name: 'The Lantern Society', url: 'https://lanterns.example.org/' };
    const { trail } = await ask(page, 'query { trail(id: "lantern") { outings { photos { photo { id } } arePhotosChosen } } }');
    const photos = trail.outings.flatMap((outing) => outing.photos.map(({ photo }) => photo.id));
    assert.ok(photos.length > 0 && trail.outings.every((outing) => outing.arePhotosChosen === outing.photos.length > 0), 'what was shown is chosen');
    assert.deepEqual(sent, [
      { name: 'ShowOnSite', variables: { input: { id: 'lantern', slug: 'the-lantern-way-2025', withNotes: true, source, photos } } },
      { name: 'TakeOffSite', variables: { id: 'lantern' } },
    ]);
  });

  test(`the photos sent are those the page shows at that moment, also once some were chosen on it, on ${name}`, async (t) => {
    const page = await openApp(t, { path: '/trips/kettle', viewport });
    const days = async () => (await ask(page, 'query { trip(id: "kettle") { days { photos { id } arePhotosChosen } } }')).trip.days;
    const before = await days();
    assert.ok(before.every((day) => !day.arePhotosChosen));
    await page.locator('[data-day="2"]').getByRole('button', { name: '4 of 120 photos shown' }).click();
    await page.locator('.trip-picks [aria-pressed="true"]').first().click();
    await page.goBack();
    await page.locator('[data-day="2"]').getByRole('button', { name: '3 of 120 photos shown' }).and(page.locator(':enabled')).waitFor();
    const now = await days();
    const shown = now.flatMap((day) => day.photos.map(({ id }) => id));
    assert.equal(shown.length, before.flatMap((day) => day.photos).length - 1);
    const sent = recordMutations(page);
    await open(page);
    await dialog(page).getByRole('button', { name: 'Show on my site' }).click();
    await dialog(page).getByRole('link', { name: /^https:/ }).waitFor();
    assert.deepEqual(sent[0].variables.input.photos, shown);
    assert.deepEqual((await days()).map((day) => day.arePhotosChosen), now.map((day) => day.photos.length > 0), 'a day without a photo on the page has none chosen');
  });

  test(`an activity is kept off the site's map and put back, on ${name}`, async (t) => {
    const page = await openApp(t, { path: '/activities?activity=m1', viewport });
    const sent = recordMutations(page);
    const box = page.getByRole('checkbox', { name: /^Not on my site’s map/ });
    await page.getByText('the photos taken during it are left out').waitFor();
    await page.getByText('that is on your site still draws it').waitFor();
    assert.equal(await box.isChecked(), false);
    await box.click();
    await page.waitForFunction(() => document.querySelector('.site-off input:enabled:checked'));
    await page.reload();
    await box.waitFor();
    assert.equal(await box.isChecked(), true, 'it is kept');
    await fail(page, 'KeepActivityOffSite');
    await box.click();
    await page.getByRole('alert').getByText('KeepActivityOffSite: made-up failure').waitFor();
    assert.equal(await box.isChecked(), true, 'what failed is not shown as done');
    await fail(page);
    await box.click();
    await page.waitForFunction(() => document.querySelector('.site-off input:enabled:not(:checked)'));
    assert.deepEqual(sent.map((s) => s.variables), [{ id: 'm1', isOff: true }, { id: 'm1', isOff: false }, { id: 'm1', isOff: false }]);
    await noScreenError(page, 'an activity');
  });

  test(`the map is put on the site and taken off with one switch, on ${name}`, async (t) => {
    const page = await openApp(t, { path: '/map', viewport });
    const sent = recordMutations(page);
    const sheet = page.getByRole('dialog', { name: 'Show my map' });
    const row = page.getByRole('region', { name: 'My site' });
    await row.getByText('Not shown').waitFor();
    await row.getByRole('button').click();
    for (const said of ['Every route, whole', 'the last 24 hours', 'deleted or cut in Garmin or Strava stays as the hub has it', 'made anew each night']) await sheet.getByText(said).waitFor();
    assert.equal(await sheet.locator('.facts').count(), 0);
    await sheet.getByRole('button', { name: 'Show my map' }).click();
    await sheet.getByRole('button', { name: 'Take it off' }).waitFor();
    assert.match((await sheet.locator('.facts').innerText()).replace(/\s+/g, ' '), /^Routes \d\d Countries 5 Towns 7 Summits 5 Routes last changed just now Places last made just now$/);
    assert.ok(await fits(page), 'nothing is wider than the screen');
    await sheet.getByRole('button', { name: 'Close' }).click();
    await row.getByText('Shown', { exact: true }).waitFor();
    await row.getByRole('button').click();
    await sheet.getByRole('button', { name: 'Take it off' }).click();
    await sheet.getByRole('button', { name: 'Show my map' }).waitFor();
    assert.deepEqual(sent.map((s) => `${s.name} ${s.variables.isShown}`).sort(), ['ShowSitePlaces false', 'ShowSitePlaces true', 'ShowSiteRoutes false', 'ShowSiteRoutes true']);
    await noScreenError(page, 'the map');
  });
}

test('when only a half of the map could be switched the page says so, and the rest can be done', async (t) => {
  const page = await openApp(t, { path: '/map', fail: ['ShowSitePlaces'] });
  const sheet = page.getByRole('dialog', { name: 'Show my map' });
  const row = page.getByRole('region', { name: 'My site' });
  await row.getByRole('button').click();
  await sheet.getByRole('button', { name: 'Show my map' }).click();
  await sheet.getByText('The places could not be put on your site: ShowSitePlaces: made-up failure').waitFor();
  await sheet.getByText('The routes are on your site, the places are not.').waitFor();
  // found like this later, too
  await page.reload();
  await row.getByText('Partly shown').waitFor();
  await row.getByRole('button').click();
  await fail(page);
  const sent = recordMutations(page);
  await sheet.getByRole('button', { name: 'Show the rest too' }).click();
  await sheet.getByRole('button', { name: 'Take it off' }).waitFor();
  assert.deepEqual(sent.map((s) => s.name), ['ShowSitePlaces'], 'only what was missing');

  await fail(page, 'ShowSiteRoutes', 'SiteRoutes');
  await sheet.getByRole('button', { name: 'Take it off' }).click();
  await sheet.getByText('The routes could not be taken off your site').waitFor();
  await sheet.getByText('Whether the routes are on your site is not known now').waitFor();
  await fail(page);
  await sheet.getByRole('button', { name: 'Take all of it off' }).click();
  await sheet.getByRole('button', { name: 'Show my map' }).waitFor();
  assert.equal(await sheet.getByRole('alert').count(), 0);
  assert.equal(sent.at(-1).name, 'ShowSiteRoutes');
});

test('without one of the two services the switch is for the other, and without both there is none', async (t) => {
  const page = await openApp(t, { path: '/map', missing: ['sitePlaces'] });
  await page.getByRole('region', { name: 'My site' }).getByRole('button').click();
  const sheet = page.getByRole('dialog', { name: 'Show my map' });
  const sent = recordMutations(page);
  await sheet.getByRole('button', { name: 'Show my map' }).click();
  await sheet.getByRole('button', { name: 'Take it off' }).waitFor();
  assert.deepEqual(sent.map((s) => s.name), ['ShowSiteRoutes']);
  const without = await openApp(t, { path: '/map', missing: ['siteRoutes', 'sitePlaces'] });
  await without.getByRole('region', { name: 'Newest summits' }).waitFor();
  assert.equal(await without.getByRole('region', { name: 'My site' }).count(), 0);
});

test('why a trip can not be put on the site is said in words', async (t) => {
  const page = await openApp(t, { path: '/trips/plain' });
  await open(page);
  await dialog(page).getByLabel('The end of its address').fill('Lighthouse Keepers');
  const sent = recordMutations(page);
  await dialog(page).getByRole('button', { name: 'Show on my site' }).click();
  assert.equal(sent.length, 0, 'an address is not written like that');
  await dialog(page).getByLabel('The end of its address').fill('lighthouse');
  await dialog(page).getByRole('button', { name: 'Show on my site' }).click();
  await dialog(page).getByRole('link', { name: 'https://example.org/adventures/lighthouse' }).waitFor();

  await page.goto(`${APP}/trips/kettle`);
  await open(page);
  await dialog(page).getByLabel('The end of its address').fill('lighthouse');
  await dialog(page).getByRole('button', { name: 'Show on my site' }).click();
  await dialog(page).getByText('Another trip or trail has this address, or had it before.').waitFor();
  assert.equal(await dialog(page).getByLabel('The end of its address').inputValue(), 'lighthouse', 'what was written is still there');

  const none = await openApp(t, { path: '/trips/kettle', session: 'site-none' });
  await open(none);
  await dialog(none).getByRole('button', { name: 'Show on my site' }).click();
  await dialog(none).getByText('The hub does not know your site').waitFor();
});

test('when the other services do not answer, what was changed is there and the rest is said to follow', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle', session: 'site-waiting' });
  const note = dialog(page).getByText(/^What you changed here is on your site\. The rest, .* follows by itself/);
  await open(page);
  await dialog(page).getByRole('button', { name: 'Show on my site' }).click();
  await dialog(page).getByRole('link', { name: /^https:/ }).waitFor();
  assert.equal(await note.count(), 0);
  await dialog(page).getByRole('button', { name: 'Change' }).and(page.locator(':enabled')).click();
  await dialog(page).getByRole('checkbox', { name: /^The text about the trip/ }).uncheck();
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  await note.waitFor();
  await dialog(page).getByText('Without the text about the trip').waitFor();
  assert.equal(await dialog(page).getByRole('alert').count(), 0, 'it is no failure');
  await dialog(page).getByRole('button', { name: 'Take it off' }).and(page.locator(':enabled')).click();
  await dialog(page).getByRole('button', { name: 'Show on my site' }).waitFor();
  assert.equal(await note.count(), 0);
});

test('a trip that is on the site but could not be loaded again says so', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle' });
  await open(page);
  await fail(page, 'Trip');
  await dialog(page).getByRole('button', { name: 'Show on my site' }).click();
  await dialog(page).getByRole('link', { name: /^https:/ }).waitFor();
  await page.getByText('It is on your site, but this page could not be loaded again').waitFor();
  await page.goBack();
  await fail(page);
  await page.getByRole('button', { name: 'Retry' }).click();
  await page.getByText('could not be loaded again').waitFor({ state: 'detached' });

  // changed, and not loaded again once more: once it is taken off, nothing says that it is there
  await open(page, 'On my site');
  await dialog(page).getByRole('button', { name: 'Change' }).click();
  await fail(page, 'Trip');
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  await dialog(page).getByText('It is on your site, but this page could not be loaded again').waitFor();
  await dialog(page).getByRole('button', { name: 'Take it off' }).and(page.locator(':enabled')).click();
  await dialog(page).getByRole('button', { name: 'Show on my site' }).and(page.locator(':enabled')).waitFor();
  await page.goBack();
  await dialog(page).waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Show on my site', exact: true }).waitFor();
  assert.equal(await page.getByText('It is on your site').count(), 0);
});

for (const [what, path] of [['trip', '/trips/kettle'], ['trail', '/trails/lantern']]) {
  test(`a ${what} whose answer is lost is shown as it is on the site`, async (t) => {
    const page = await openApp(t, { path });
    await loseAnswer(page, '(ShowOnSite|TakeOffSite)');
    await open(page);
    if (what === 'trail') {
      await dialog(page).getByLabel('Who made the trail').fill('The Lantern Society');
      await dialog(page).getByLabel('Their website').fill('https://lanterns.example.org/');
    }
    await dialog(page).getByRole('button', { name: 'Show on my site' }).click();
    await dialog(page).getByRole('link', { name: /^https:/ }).waitFor();
    await dialog(page).getByRole('alert').getByText(/^There was no clear answer: .* It is on your site\.$/).waitFor();
    await dialog(page).getByRole('button', { name: 'Take it off' }).and(page.locator(':enabled')).click();
    await dialog(page).getByText('It is not on your site any more.').waitFor();
    await dialog(page).getByRole('button', { name: 'Show on my site' }).waitFor();

    // nor can the page be loaded again
    await fail(page, what === 'trip' ? 'Trip' : 'Trail');
    await dialog(page).getByRole('button', { name: 'Show on my site' }).and(page.locator(':enabled')).click();
    await dialog(page).getByText('It is not known whether it is on your site').waitFor();
    assert.ok(await fits(page), 'nothing is wider than the screen');
    await page.goBack();
    await dialog(page).waitFor({ state: 'detached' });
    await page.getByText('It is not known whether it is on your site').waitFor();
    await fail(page);
    await page.getByRole('button', { name: 'Retry' }).click();
    await page.getByRole('button', { name: 'On my site', exact: true }).waitFor();
    assert.equal(await page.getByText('It is not known').count(), 0);
  });
}

test('a trip can be shared and on the site at once, and its guests learn nothing of the site', async (t) => {
  const owner = await openApp(t, { path: '/trips/kettle' });
  await open(owner);
  await dialog(owner).getByRole('button', { name: 'Show on my site' }).click();
  await dialog(owner).getByRole('link', { name: /^https:/ }).waitFor();
  await owner.goBack();
  await owner.getByRole('button', { name: 'Share', exact: true }).click();
  await owner.getByRole('button', { name: 'Make the link' }).click();
  const url = await owner.getByRole('textbox', { name: 'The link' }).inputValue();
  await owner.goBack();
  await owner.getByRole('button', { name: 'Shared', exact: true }).waitFor();
  await owner.setViewportSize({ width: 360, height: 740 });
  const heights = await owner.locator('.trip-bar .btn').evaluateAll((all) => all.map((one) => one.offsetHeight));
  assert.ok(heights.length === 3 && heights.every((height) => height < 40), `each button of the bar is one line: ${heights}`);
  assert.ok(await fits(owner), 'the bar with both on fits a small phone');
  const { page, asked } = await openGuest(t, url);
  await page.getByRole('heading', { name: 'The Copper Kettle Way' }).waitFor();
  assert.equal(await page.getByRole('button', { name: /my site/i }).count(), 0);
  assert.deepEqual(asked.filter((path) => path.startsWith('/src/site/')), []);
});

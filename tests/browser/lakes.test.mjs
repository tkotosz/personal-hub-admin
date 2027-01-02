// Lakes: their cards on the map, the list, a lake with its laps, and what the owner says, chooses and shows on the site. What the pages
// do for everyone is in kit-lakes.test.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { APP, ask, noScreenError, openApp, PHONE, recordMutations, WIDE } from './app.mjs';

const SCREENS = [['a phone', PHONE], ['a wide screen', WIDE]];
const collections = (page) => page.getByRole('region', { name: 'Collections' });
const laps = (page) => page.getByRole('group', { name: 'The laps' });
const lap = (page, name) => page.getByRole('article', { name });
const facts = async (page) => (await page.locator('.trail-facts').first().innerText()).replace(/\s+/g, ' ');
const dialog = (page) => page.getByRole('dialog', { name: /^(Show on|On) my site$/ });
const openSite = (page, name = 'Show on my site') => page.getByRole('navigation').getByRole('button', { name }).click();
const fits = async (page) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing is wider than the page');
/** From now on these operations fail; none: all work again. */
const fail = (page, ...operations) => page.context().addCookies([{ name: 'mock-fail', value: operations.join(','), url: APP }]);

for (const [where, viewport] of SCREENS) {
  test(`lakes: from their cards on the map to the list and to a lake, and back, on ${where}`, async (t) => {
    const page = await openApp(t, { path: '/map', viewport });
    await collections(page).getByText('9 times around, the fastest in 4h 43m').waitFor();
    assert.equal(await collections(page).getByRole('link').count(), 2, 'the list, and the one lake with a page of its own');
    await collections(page).getByRole('link', { name: /^Eight lakes worth riding around\s*4 of 8$/ }).click();
    await page.waitForURL(/\/lakes$/);
    await page.getByText('4 of 8').waitFor();
    await fits(page);
    // each leads to its own page, whether it was ridden around or not
    await page.getByRole('main').getByRole('link', { name: 'Kettle Pond' }).click();
    await page.waitForURL(/\/lakes\/kettle-pond$/);
    await page.getByRole('heading', { name: 'Around Kettle Pond' }).waitFor();
    await fits(page);
    await page.getByRole('link', { name: 'Lakes' }).click();
    await page.waitForURL(/\/lakes$/);
    await page.getByRole('link', { name: 'Map', exact: true }).click();
    await page.waitForURL(/\/map$/);
    await collections(page).getByRole('link', { name: /^Around Mirror Lake/ }).click();
    await page.waitForURL(/\/lakes\/mirror-lake$/);
    await page.getByText('The first time took five days.').waitFor();
    await noScreenError(page, 'a lake');
  });

  test(`lakes: one still to ride has the note and the links of its place to visit, on ${where}`, async (t) => {
    const page = await openApp(t, { path: '/lakes', viewport });
    const geese = page.getByRole('article', { name: 'Three Geese Reservoir' });
    await geese.getByText('Gravel on the north side.').waitFor();
    assert.equal(await geese.getByRole('heading').evaluate((name) => getComputedStyle(name).textTransform), 'none', 'not written as the small headings of the app');
    const link = geese.getByRole('link', { name: 'Around the reservoir with a stop at the dam' });
    assert.deepEqual([await link.getAttribute('target'), new URL(await link.getAttribute('href')).host], ['_blank', 'rides.example.com']);
    await geese.getByRole('link', { name: 'Three Geese Reservoir' }).click();
    await page.waitForURL(/\/lakes\/geese-reservoir$/);
    await page.getByText('24 km around. Still to ride.').waitFor();
    await page.getByText('Gravel on the north side.').waitFor();
    assert.equal(await page.getByRole('button', { name: 'Mark as been' }).count(), 0);
  });

  test(`a lap: that it was none, and that it was one after all, on ${where}`, async (t) => {
    const page = await openApp(t, { path: '/lakes/mirror-lake', viewport });
    const sent = recordMutations(page);
    assert.match(await facts(page), /^9 times around 4h 43m fastest/);
    await laps(page).getByRole('button', { name: /^Around Mirror Lake, 7 June 2025/ }).click();
    const none = lap(page, 'Around Mirror Lake').getByRole('button', { name: 'Not a lap' });
    assert.ok((await none.boundingBox()).height < 44, 'on one line');
    await none.click();
    await page.getByText('Left out: 2 rides that were no laps').waitFor();
    assert.match(await facts(page), /^8 times around 5h 03m fastest/, 'another one is the fastest now');
    assert.equal(await lap(page, 'Around Mirror Lake').count(), 0);
    await page.getByText('Left out: 2 rides that were no laps').click();
    await page.getByText('Almost around').waitFor();
    await page.getByRole('button', { name: 'Around Mirror Lake was a lap' }).click();
    await page.getByText('Left out: 1 ride that was no lap').waitFor();
    assert.match(await facts(page), /^9 times around 4h 43m fastest/);
    const of = { lakeId: 'mirror-lake', lapId: 'lap-mirror-7' };
    assert.deepEqual(sent, [{ name: 'ChangeLap', variables: { input: { ...of, isLap: false } } }, { name: 'ChangeLap', variables: { input: { ...of, isLap: true } } }]);
    await fits(page);
  });

  test(`photos are chosen for a lap, on ${where}`, async (t) => {
    const page = await openApp(t, { path: '/lakes/mirror-lake', viewport });
    const sent = recordMutations(page);
    await laps(page).getByRole('button', { name: /^The first time around/ }).click();
    await lap(page, 'The first time around').getByRole('button', { name: '3 of 64 photos shown' }).click();
    const picker = page.getByRole('dialog', { name: 'Photos of The first time around' });
    await picker.locator('.trip-picks button').nth(63).waitFor();
    assert.equal(await picker.locator('.trip-picks [aria-pressed="true"]').count(), 3);
    await picker.locator('.trip-picks button').nth(0).click();
    await page.goBack(); // the phone's Back saves the choice, too
    await lap(page, 'The first time around').getByRole('button', { name: '4 of 64 photos shown' }).waitFor();
    assert.equal(await page.getByRole('region', { name: 'Photos of The first time around' }).locator('.trip-shot').count(), 4);
    assert.deepEqual([sent.at(-1).name, sent.at(-1).variables.input.lapId, sent.at(-1).variables.input.photoIds.length], ['ChooseLapPhotos', 'lap-mirror-1a', 4]);
    // without photos there is nothing to choose
    await laps(page).getByRole('button', { name: /^Lap with a headwind/ }).click();
    await lap(page, 'Lap with a headwind').getByRole('button', { name: 'Not a lap' }).waitFor();
    assert.equal(await lap(page, 'Lap with a headwind').getByRole('button').count(), 1);
  });

  test(`the list gets another title, is put on the site and taken off, on ${where}`, async (t) => {
    const page = await openApp(t, { path: '/lakes', viewport });
    const sent = recordMutations(page);
    await openSite(page);
    await dialog(page).getByLabel('Title').fill('Lakes around Northtown');
    await dialog(page).getByLabel('Second line').fill('');
    await dialog(page).getByRole('button', { name: 'Save' }).click();
    await dialog(page).waitFor({ state: 'detached' });
    await page.getByRole('heading', { name: 'Lakes around Northtown' }).waitFor();
    assert.equal(await page.getByText('All of them less than a day from Northtown.').count(), 0);

    await openSite(page);
    await dialog(page).getByText('https://example.org/lakes').waitFor();
    assert.equal(await dialog(page).getByRole('link').count(), 0, 'nothing to open before it is on the site');
    await dialog(page).getByRole('checkbox', { name: 'Show the list on my site' }).check();
    for (const said of ['A lap that starts at your door shows where that is.', 'over for 24 hours', 'Never the notes and links']) await dialog(page).getByText(said).waitFor();
    await fits(page);
    await dialog(page).getByRole('button', { name: 'Save' }).click();
    await dialog(page).getByText('It is on your site within a minute:').waitFor();
    assert.equal(await dialog(page).getByRole('link', { name: 'https://example.org/lakes' }).getAttribute('href'), 'https://example.org/lakes');
    await page.goBack();
    await dialog(page).waitFor({ state: 'detached' });

    await openSite(page, 'On my site');
    await dialog(page).getByText('Everyone can see it on your site:').waitFor();
    await dialog(page).getByRole('checkbox').uncheck();
    await dialog(page).getByText('it is gone at once').waitFor();
    await dialog(page).getByRole('button', { name: 'Save' }).click();
    await dialog(page).waitFor({ state: 'detached' });
    await page.getByRole('button', { name: 'Show on my site' }).waitFor();
    const words = { title: 'Lakes around Northtown', text: '' };
    assert.deepEqual(sent.map(({ variables }) => variables.input), [{ ...words, isOnSite: false }, { ...words, isOnSite: true }, { ...words, isOnSite: false }]);
  });

  test(`the page of a lake is put on the site, gets another address and is taken off, on ${where}`, async (t) => {
    const page = await openApp(t, { path: '/lakes/mirror-lake', viewport });
    await openSite(page);
    await dialog(page).getByText('A lap that starts at your door shows where that is.').waitFor();
    await dialog(page).getByText('https://example.org/adventures/around-mirror-lake', { exact: true }).waitFor();
    assert.equal(await dialog(page).getByRole('checkbox').count(), 0, 'only its address is chosen');
    assert.equal(await dialog(page).getByText('sharing with a link').count(), 0);
    await fits(page);
    await dialog(page).getByRole('button', { name: 'Show on my site' }).click();
    await dialog(page).getByRole('link', { name: 'https://example.org/adventures/around-mirror-lake' }).waitFor();
    await dialog(page).getByRole('button', { name: 'Change' }).click();
    await dialog(page).getByLabel('The end of its address').fill('mirror-laps');
    await dialog(page).getByRole('button', { name: 'Save' }).click();
    await dialog(page).getByRole('link', { name: 'https://example.org/adventures/mirror-laps' }).waitFor();
    await dialog(page).getByRole('button', { name: 'Take it off' }).click();
    await dialog(page).getByRole('button', { name: 'Show on my site' }).waitFor();
    assert.equal(await dialog(page).getByLabel('The end of its address').inputValue(), 'mirror-laps', 'its address stays kept');
    await noScreenError(page, 'a lake');
  });
}

test('a lake without a page of its own has no switch for the site, and an unknown one says so', async (t) => {
  const page = await openApp(t, { path: '/lakes/kettle-pond' });
  await page.getByRole('heading', { name: 'Around Kettle Pond' }).waitFor();
  assert.equal(await page.getByRole('button', { name: /my site/ }).count(), 0);
  await page.goto(`${APP}/lakes/nowhere`);
  await page.getByText('There is no such lake.').waitFor();
  await page.goto(`${APP}/lakes`);
  await page.getByText('4 of 8').waitFor();
});

test('a lake that was ridden around is marked as been, once', async (t) => {
  const page = await openApp(t, { path: '/lakes/lantern-lake', viewport: WIDE });
  const sent = recordMutations(page);
  await page.getByRole('button', { name: 'Mark as been' }).click();
  await page.getByText('It is still among the places to visit.').waitFor({ state: 'detached' });
  assert.deepEqual(sent, [{ name: 'ChangeSpot', variables: { input: { id: 'lantern-lake', been: true } } }]);
  assert.equal((await ask(page, '{ spot(id: "lantern-lake") { been } }')).spot.been, true);
  await page.reload();
  await page.getByRole('heading', { name: 'Around Lantern Lake' }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Mark as been' }).count(), 0);
});

test('a lap with a ride that is kept off the site says so', async (t) => {
  const page = await openApp(t, { path: '/lakes/mirror-lake' });
  await ask(page, 'mutation { keepActivityOffSite(id: "ride-mirror-2", isOff: true) { userErrors { code } } }');
  await page.reload();
  await laps(page).getByRole('button', { name: /^Around it in a day/ }).click();
  await lap(page, 'Around it in a day').getByText('Not on your site').waitFor();
  await laps(page).getByRole('button', { name: /^Before the storm/ }).click();
  await lap(page, 'Before the storm').getByRole('button', { name: 'Not a lap' }).waitFor();
  assert.equal(await page.getByText('Not on your site').count(), 0);
});

test('a lake is taken off the list after it was asked once more', async (t) => {
  const page = await openApp(t, { path: '/lakes' });
  const sent = recordMutations(page);
  await page.getByText('Take a lake off the list').click();
  await page.getByRole('button', { name: 'Take Fog Mere off' }).click();
  await page.getByText('What was said about its laps goes too').waitFor();
  await page.getByRole('button', { name: 'Keep', exact: true }).click();
  assert.deepEqual(sent, []);
  await page.getByRole('button', { name: 'Take Fog Mere off' }).click();
  await page.getByRole('button', { name: 'Take it off' }).click();
  await page.getByText('3 of 7').waitFor();
  assert.equal(await page.getByText('Fog Mere').count(), 0);
  assert.deepEqual(sent, [{ name: 'RemoveLake', variables: { id: 'fog-mere' } }]);
});

test('the focus stays where a lake is taken off the list with the keyboard', async (t) => {
  const page = await openApp(t, { path: '/lakes' });
  const focused = () => page.evaluate(() => document.activeElement.ariaLabel ?? document.activeElement.textContent.trim());
  const press = async (key, then) => {
    await page.keyboard.press(key);
    await page.waitForFunction((text) => (document.activeElement.ariaLabel ?? document.activeElement.textContent.trim()) === text, then).catch(async () => assert.fail(`${await focused()} has the focus, not ${then}`));
  };
  await page.getByText('Take a lake off the list').click();
  await page.getByRole('button', { name: 'Take Fog Mere off' }).focus();
  await press('Enter', 'Keep');
  await press('Enter', 'Take Fog Mere off');
  await press('Enter', 'Keep');
  await fail(page, 'RemoveLake');
  await press('Shift+Tab', 'Take it off');
  await press('Enter', 'Keep');
  await page.locator('.error[role="alert"]').waitFor();
  await fail(page);
  await press('Shift+Tab', 'Take it off');
  await press('Enter', 'Take a lake off the list');
  await page.getByText('3 of 7').waitFor();
});

test('what can not be done with lakes is said, and what was typed or chosen stays', async (t) => {
  const page = await openApp(t, { path: '/lakes', session: 'site-none' });
  await openSite(page);
  await dialog(page).getByLabel('Title').fill('My lakes');
  await dialog(page).getByRole('checkbox').check();
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  await dialog(page).getByText('The hub does not know your site').waitFor();
  assert.equal(await dialog(page).getByLabel('Title').inputValue(), 'My lakes');
  // done, but its answer is lost: the list is loaded again, and says what is so
  const lost = await openApp(t, { path: '/lakes' });
  await lost.route('**/graphql', async (route) => {
    if (!/^\s*mutation SaveLakeList\b/.test(route.request().postDataJSON()?.query ?? '')) return route.fallback();
    await route.fetch();
    await route.fulfill({ status: 502, contentType: 'text/plain', body: 'Bad gateway' });
  });
  await openSite(lost);
  await dialog(lost).getByRole('checkbox').check();
  await dialog(lost).getByRole('button', { name: 'Save' }).click();
  await dialog(lost).getByText(/There was no clear answer: .+ It is on your site\./).waitFor();
  await dialog(lost).getByRole('link', { name: 'https://example.org/lakes' }).waitFor();

  await page.goto(`${APP}/lakes/mirror-lake`);
  await fail(page, 'ChangeLap');
  await laps(page).getByRole('button', { name: /^Around it in a day/ }).click();
  await page.getByRole('button', { name: 'Not a lap' }).click();
  await page.locator('.error[role="alert"]').waitFor();
  assert.match(await facts(page), /^9 times around/);
});

test('lakes that can not be loaded leave the map alone, and can be asked for again', async (t) => {
  const page = await openApp(t, { path: '/map', fail: ['LakeCards', 'Lakes', 'Lake'] });
  await page.getByRole('link', { name: '7 towns' }).waitFor();
  await page.getByRole('region', { name: 'My site' }).waitFor();
  await page.locator('.everything').getByRole('button', { name: 'Retry' }).waitFor();
  await page.goto(`${APP}/lakes`);
  await page.getByRole('button', { name: 'Retry' }).waitFor();
  await fail(page);
  await page.getByRole('button', { name: 'Retry' }).click();
  await page.getByText('4 of 8').waitFor();
});

test('without lakes in the API nothing of them is on the map, and a list without one says so', async (t) => {
  const page = await openApp(t, { path: '/map', missing: ['lakes'] });
  await page.getByRole('region', { name: 'My site' }).waitFor();
  assert.equal(await page.getByText('Collections').count(), 0);
  const empty = await openApp(t, { path: '/lakes', session: 'trips-none' });
  await empty.getByText('No lake is on the list yet.').waitFor();
  assert.equal(await empty.getByText('Take a lake off the list').count(), 0);
});

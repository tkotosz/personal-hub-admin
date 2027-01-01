// The outside sources: movies, cinema, anime, manga, YouTube, Goodreads.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { APP, openApp, PHONE, WIDE } from './app.mjs';

test('an alert opens the exact release and handles an expired item', async (t) => {
  const page = await openApp(t, { path: '/sources?item=i2', viewport: PHONE });
  await page.getByText('Paper.Kites.2026.1080p').waitFor();
  await page.getByText('Film (HUN HD)').waitFor();
  const link = page.getByRole('link', { name: 'Open on ncore.pro' });
  assert.equal(await link.getAttribute('href'), 'https://ncore.pro/torrents.php?action=details&id=42');
  await page.goto(APP + '/sources?item=expired');
  await page.getByText('This item is no longer in Sources.').waitFor();
});

test('nCore creates a one-time movie rule with the words in order', async (t) => {
  const page = await openApp(t, { path: '/sources?source=s1', viewport: PHONE });
  await page.getByRole('button', { name: 'Add movie alert' }).click();
  await page.getByLabel('Movie title and optional release details').fill('Paper Kites 2026 1080p');
  const sent = page.waitForRequest((req) => req.url().endsWith('/graphql') && req.postData()?.includes('mutation CreateAutomationRule'));
  await page.getByRole('button', { name: 'Create alert' }).click();
  const { document } = (await sent).postDataJSON().variables.input;
  assert.equal(document.trigger.event, 'sync.item.received');
  assert.equal(document.steps[0].check[2].matches, '*Paper*Kites*2026*1080p*');
  assert.equal(document.steps[1].notify.once, true);
  await page.waitForURL(/\/automations\?rule=/);
});

for (const viewport of [PHONE, WIDE]) {
  test('IMDb discovery and independent decisions at ' + viewport.width, async t => {
    const page = await openApp(t, { viewport, path: '/sources?source=discovery' });
    const button = name => page.getByRole('button', { name, exact: true });
    const mutation = name => page.waitForRequest(req => req.url().endsWith('/graphql') && req.postData()?.includes('mutation ' + name));
    await button('Add discovery alert').click();
    const sent = mutation('CreateAutomationRule');
    await button('Save discovery alert').click();
    const rule = (await sent).postDataJSON().variables.input.document;
    assert.equal(rule.steps[0].check[1].contains, 'Sci-Fi');
    assert.equal(rule.steps[1].notify.oncePer, '{{ trigger.data.fields.imdbId.0 }}');
    await page.waitForURL(/\/automations\?rule=/);
    await page.goto(APP + '/notifications');
    await page.locator('.card.list > button.r').first().click();
    await button('Open').click();
    await page.waitForURL(/discovery=tt123/);
    await button('Alert me on nCore').click();
    await page.getByText(`Paper.Kites.${new Date().getFullYear()}.UHD`, { exact: true }).waitFor();
    const alert = mutation('CreateAutomationRule');
    await button('Create alert').click();
    const release = (await alert).postDataJSON().variables.input.document;
    assert.equal(release.steps[1].notify.once, true);
    assert.equal(release.ruleKey, 'release_tt123');
    await page.waitForURL(/\/automations\?rule=/);
    await page.goto(APP + '/sources?discovery=tt123');
    const plan = mutation('CreateMediaEntry');
    await button('Add to planning').click();
    assert.equal((await plan).postDataJSON().variables.input.status, 'WANT_TO');
    await page.waitForURL(/\/media\?entry=/);
  });
}

test('IMDb stays accessible with unavailable actions or a missing discovery', async t => {
  const page = await openApp(t, { path: '/sources?discovery=tt123', missing: ['createMediaEntry', 'createAutomationRule'] });
  const external = page.getByRole('link', { name: 'View on IMDb' });
  assert.equal(await external.getAttribute('target'), '_blank');
  assert.equal(await external.getAttribute('href'), 'https://www.imdb.com/title/tt123/');
  await page.getByText('Media is unavailable for planning').waitFor();
  await page.goto(APP + '/sources?discovery=tt0');
  await page.getByText('This discovery is unavailable.').waitFor();
  assert.equal(await external.getAttribute('href'), 'https://www.imdb.com/title/tt0/');
  await page.goto(APP + '/sources?discovery=tt1%2F..');
  await page.getByText('This discovery is unavailable.').waitFor();
  assert.equal(await external.count(), 0);
});

for (const viewport of [PHONE, WIDE]) {
  test('Movie discoveries widget and filters at ' + viewport.width, async t => {
    const page = await openApp(t, { viewport });
    page.setDefaultTimeout(5000);
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.getByRole('button', { name: /Add Movie discoveries/ }).click();
    await page.getByRole('button', { name: 'Save' }).click();
    const card = page.locator('.home [data-widget="sync.movies"]');
    await card.getByText('Paper Kites').waitFor();
    assert.equal(await card.locator('.r').count(), 5);
    assert.equal(await card.getByText('The Glass Observatory').count(), 0);
    const imdb = card.getByRole('link', { name: 'View Paper Kites on IMDb' });
    assert.equal(await imdb.getAttribute('href'), 'https://www.imdb.com/title/tt123/');
    assert.equal(await imdb.getAttribute('target'), '_blank');
    await card.locator('.wh').click();
    await page.getByText('Midnight Trains').waitFor();
    assert.equal(await page.getByText('The Winter Ferry').count(), 0);
    await page.getByLabel('Include unknown release years').check();
    await page.getByText('The Glass Observatory').waitFor();
    await page.getByLabel('Genre', { exact: true }).selectOption('Sci-Fi');
    await page.getByLabel('Release year', { exact: true }).selectOption(String(new Date().getFullYear()));
    assert.equal(await page.locator('.rows .r').count(), 1);
    await page.getByLabel('Search discoveries').fill('other');
    await page.getByText('No recent discoveries match these filters.').waitFor();
    await page.getByLabel('Search discoveries').fill('kites');
    await page.getByText('Paper Kites', { exact: true }).click();
    await page.getByText('Add to planning').waitFor();
    await page.getByText('Alert me on nCore').waitFor();
    await page.locator('a.back').click();
    await page.getByText('Paper Kites', { exact: true }).waitFor();
    assert.equal(await page.getByLabel('Search discoveries').inputValue(), 'kites');
    assert.equal(await page.getByLabel('Genre', { exact: true }).inputValue(), 'Sci-Fi');
  });
}

for (const viewport of [PHONE, WIDE]) {
  test('Regional cinema calendars at ' + viewport.width, async t => {
    const page = await openApp(t, { viewport });
    page.setDefaultTimeout(5000);
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    const add = page.getByRole('button', { name: 'Add Upcoming releases' });
    await add.click();
    await add.click();
    await page.getByRole('button', { name: 'Save' }).click();
    const cards = page.locator('.home [data-widget="sync.upcomingReleases"]');
    const hu = cards.first();
    await hu.getByText('River Song', { exact: true }).waitFor();
    assert.equal(await hu.locator('.r').count(), 5);
    assert.deepEqual(await hu.locator('.r b').allTextContents(), ['River Song', 'The Day Train', 'Wind Rose', 'Blue Sky', 'Last Call']);
    const link = hu.getByRole('link', { name: 'View River Song on IMDb' });
    assert.equal(await link.getAttribute('href'), 'https://www.imdb.com/title/tt900/');
    await page.context().route('https://www.imdb.com/**', route => route.fulfill({ body: 'IMDb' }));
    const popup = page.waitForEvent('popup');
    await link.click();
    await (await popup).close();
    assert.equal(new URL(page.url()).pathname, '/');
    // a film of the Hungarian schedule without an IMDb link has no page to open
    assert.equal(await hu.getByRole('link', { name: /The Day Train/ }).count(), 0);
    await cards.last().locator('.wh').click();
    await page.getByText('Field Notes US', { exact: true }).waitFor();
    assert.equal(await page.getByLabel('Cinema country').inputValue(), 'US');
    assert.equal(await page.getByRole('link', { name: 'View The Day Train US on TMDB' }).getAttribute('href'), 'https://www.themoviedb.org/movie/21');
    await page.getByText('This product uses the TMDB API but is not endorsed or certified by TMDB.').waitFor();
    await page.getByLabel('Cinema country').selectOption('HU');
    await page.getByText('Late Light', { exact: true }).waitFor();
    await page.getByLabel('Genre', { exact: true }).selectOption('Drama');
    await page.getByLabel('Search releases').fill('train');
    await page.getByText('No films match these filters.').waitFor();
    await page.getByLabel('Search releases').fill('river');
    await page.reload();
    await page.getByText('River Song', { exact: true }).waitFor();
    assert.equal(await page.getByLabel('Genre', { exact: true }).inputValue(), 'Drama');
    assert.equal(await page.getByLabel('Search releases').inputValue(), 'river');
    await page.getByText("Hungarian film distributors' association").waitFor();
    await page.goto(APP + '/sources?source=tmdb');
    await page.getByText('US calendar').click();
    await page.getByText('River Song US', { exact: true }).waitFor();
  });
}

for (const viewport of [PHONE, WIDE]) {
  test('Anime: the widgets, the page and a name chosen at ' + viewport.width, async t => {
    const page = await openApp(t, { viewport });
    page.setDefaultTimeout(5000);
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.getByRole('button', { name: 'Add Planned anime' }).click();
    await page.getByRole('button', { name: 'Add New anime' }).click();
    await page.getByRole('button', { name: 'Save' }).click();
    const planned = page.locator('.home [data-widget="sync.plannedAnime"]');
    const fresh = page.locator('.home [data-widget="sync.newAnime"]');
    await planned.getByText('Harbor Stars', { exact: true }).waitFor();
    // one known to the month only is on the page, not in the widget
    assert.deepEqual(await planned.locator('.r b').allTextContents(), ['Harbor Stars', 'Night Ferry']);
    await fresh.getByText('Harbor Stars', { exact: true }).waitFor();
    assert.deepEqual(await fresh.locator('.r b').allTextContents(),
      ['Harbor Stars', 'Kumo no Fune', 'Glass Comet Season 2', 'Snow Town', 'Tea and Lanterns']);
    await fresh.getByText(/· Planned · TV · Hoshi no Minato$/).waitFor();
    assert.equal(await fresh.getByRole('link', { name: /Kumo no Fune/ }).getAttribute('href'), 'https://myanimelist.net/anime/901');

    await planned.locator('.wh').click();
    await page.getByRole('heading', { name: 'Upcoming anime' }).waitFor();
    await page.getByRole('region', { name: /^Some time in/ }).getByText('Lost Lighthouse').waitFor();
    assert.equal(await page.getByText('Snow Town', { exact: true }).count(), 0);
    await page.getByLabel('Which anime').selectOption('all');
    await page.getByText('Snow Town', { exact: true }).waitFor();
    assert.equal(new URL(page.url()).search, '?anime=all');

    // only one that is on neither list can be added
    assert.equal(await page.getByRole('button', { name: /to the watchlist$/ }).count(), 4);
    const sentPlan = page.waitForRequest(r => r.postDataJSON()?.query?.includes('mutation PlanAnime'));
    await page.getByRole('button', { name: 'Add Kumo no Fune to the watchlist' }).click();
    assert.deepEqual((await sentPlan).postDataJSON().variables, { malId: '901' });
    await page.getByText('Kumo no Fune is on your watchlist.').waitFor();
    await page.getByText('✓ planned').waitFor();
    await page.getByRole('button', { name: 'Add Snow Town to the watchlist' }).click();
    await page.getByText('Snow Town was on your list already: completed.').waitFor();
    await page.getByRole('button', { name: 'Add Tea and Lanterns to the watchlist' }).click();
    // told where it was pressed
    await page.locator('section', { hasText: 'Tea and Lanterns' }).last().getByText('MyAnimeList did not answer. Try again later.').waitFor();
    assert.equal(await page.getByRole('button', { name: /to the watchlist$/ }).count(), 2);

    const lost = page.getByRole('region', { name: 'Not found on nyaa' });
    await lost.getByLabel(/^Starport/).selectOption('Hoshi Eki');
    const sent = page.waitForRequest(r => r.postDataJSON()?.query?.includes('mutation ChooseSyncReleaseName'));
    await lost.getByRole('button', { name: 'Save the name of Starport' }).click();
    assert.deepEqual((await sent).postDataJSON().variables.input, { malId: '990', releaseName: 'Hoshi Eki' });
    await page.getByText('Starport is “Hoshi Eki” on nyaa from now on.').waitFor();
    await lost.waitFor({ state: 'detached' }); // the list loads again after the message

    await page.goto(APP + '/sources?source=anime');
    await page.getByText('Your anime on nyaa').waitFor();
    await page.getByRole('button', { name: 'Fetch now', exact: true }).click();
    await page.getByText('Look-up queued.').waitFor();
  });
}

for (const viewport of [PHONE, WIDE]) {
  test('Movies waited for: when each opens and whether it is on nCore at ' + viewport.width, async t => {
    const page = await openApp(t, { viewport, path: '/sources?source=movies' });
    page.setDefaultTimeout(5000);
    await page.getByText('Your movies: cinemas, nCore, trailers').waitFor();
    const movies = page.getByRole('region', { name: 'Movies you wait for' });
    await movies.getByText('Papírsárkányok', { exact: true }).waitFor();
    assert.deepEqual(await movies.locator('.r b').allTextContents(), ['A folyó dala', 'Blue Sky', 'Papírsárkányok']);
    assert.equal(await movies.getByRole('link', { name: 'Paper.Kites.2026.1080p.WEB-DL.H.264.HuN-GROUP' }).getAttribute('href'), 'https://ncore.example/2');
    await movies.getByText('Not in the cinema calendar').waitFor();
    await movies.getByText('Looked for as Blue Sky (with the year)').waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.getByRole('button', { name: 'Fetch now', exact: true }).click();
    await page.getByText('Look-up queued.').waitFor();
  });
}

for (const viewport of [PHONE, WIDE]) {
  test('Manga being read: the latest chapter of each, and one to choose at ' + viewport.width, async t => {
    const page = await openApp(t, { viewport, path: '/sources?source=manga' });
    page.setDefaultTimeout(5000);
    await page.getByText('New chapters of your manga').waitFor();
    const reading = page.getByRole('region', { name: 'Manga you are reading' });
    await reading.getByText('Latest: chapter 51 by Example Scans, 22 Dec 2026').waitFor();
    assert.equal(await reading.getByRole('link', { name: 'Iron Garden' }).getAttribute('href'), 'https://myanimelist.net/manga/1');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const unsure = page.getByRole('region', { name: 'Which manga is it?' });
    await unsure.getByRole('combobox').selectOption('Hoshi to Umi (Manga, 2021)');
    await unsure.getByRole('button', { name: 'Save the choice for Star Sea' }).click();
    await page.getByText('Star Sea is chosen. Its next new chapter is told.').waitFor();
    await unsure.waitFor({ state: 'detached' }); // the list loads again after the message
    await page.getByRole('button', { name: 'Fetch now', exact: true }).click();
    await page.getByText('Look-up queued.').waitFor();
  });
}

for (const viewport of [PHONE, WIDE]) {
  test('A trailer of a movie waited for plays in the app at ' + viewport.width, async t => {
    const page = await openApp(t, { viewport, path: '/sources?source=movies' });
    page.setDefaultTimeout(5000);
    // a stand-in for YouTube's player; it is told which site shows it, as YouTube demands
    const asked = [];
    await page.route('https://www.youtube-nocookie.com/**', async route => {
      asked.push([new URL(route.request().url()).pathname, (await route.request().allHeaders()).referer]);
      await route.fulfill({ contentType: 'text/html', body: '<p>Playing</p>' });
    });
    await page.getByRole('group', { name: 'Trailers of A folyó dala' }).getByRole('link', { name: 'Előzetes' }).click();
    await page.getByRole('heading', { name: 'A folyó dala' }).waitFor();
    await page.getByText('Előzetes · Hungarian · 20 Nov 2026').waitFor();
    await page.frameLocator('iframe.player').getByText('Playing').waitFor();
    assert.equal(await page.getByRole('link', { name: 'Open on YouTube' }).getAttribute('href'), 'https://www.youtube.com/watch?v=made-up-002');
    await page.getByRole('region', { name: 'More trailers' }).getByRole('link', { name: 'Official Trailer' }).click();
    await page.getByText('Official Trailer · 5 Nov 2026').waitFor();
    await page.frameLocator('iframe.player').getByText('Playing').waitFor();
    assert.deepEqual(asked, [['/embed/made-up-002', APP + '/'], ['/embed/made-up-001', APP + '/']]);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.goto(APP + '/sources?trailer=none');
    await page.getByText('There is no such trailer.').waitFor();
  });
}

for (const viewport of [PHONE, WIDE]) {
  test('Hungarian cinema: its changes, its calendar and the alerts at ' + viewport.width, async t => {
    const page = await openApp(t, { viewport, path: '/sources?source=hucinema' });
    page.setDefaultTimeout(5000);
    const button = name => page.getByRole('button', { name, exact: true });
    await page.getByText('New, opens 2027-03-04', { exact: false }).waitFor();
    await page.getByText('Moved from 2027-01-28 to 2027-02-11', { exact: false }).waitFor();
    await button('Fetch now').click();
    await page.getByText('Calendar refresh queued.').waitFor();
    const saved = async () => {
      const sent = page.waitForRequest(r => r.postDataJSON()?.query?.includes('mutation CreateAutomationRule'));
      await button('Save cinema alert').click();
      return (await sent).postDataJSON().variables.input.document.steps[0].check;
    };
    await button('Add cinema alert').click();
    await button('Horror').click();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual((await saved()).slice(1).map(c => c.contains ?? c.hasAny), ['NEW', ['Horror']]);
    await page.waitForURL(/\/automations\?rule=/);
    await page.goto(APP + '/sources?source=hucinema');
    await button('Add cinema alert').click();
    await button('One film').click();
    assert.equal(await button('Save cinema alert').isDisabled(), true);
    await page.getByRole('combobox', { name: 'Film' }).selectOption('tt902');
    assert.equal((await saved())[1].contains, 'tt902');
    await page.goto(APP + '/sources?item=cinema1');
    await page.getByText('Moved from 2027-01-28 to 2027-02-11').waitFor();
    await page.goto(APP + '/sources?source=hucinema');
    await button('HU calendar').click();
    await page.getByText('River Song', { exact: true }).waitFor();
  });
}

for (const viewport of [PHONE, WIDE]) {
  test('Goodreads monthly source and export history at ' + viewport.width, async t => {
    const page = await openApp(t, { viewport, path: '/sources?source=goodreads' });
    await page.getByText('Calendar month (Europe/Budapest)').waitFor();
    await page.getByText(/Cookie request header/).waitFor();
    await page.getByText(/example-library.csv/).waitFor();
    await page.getByRole('button', { name: 'Fetch now' }).click();
    await page.getByText(/Library export queued/).waitFor();
    await page.getByRole('button', { name: 'Switch on' }).waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  });
}

for (const viewport of [PHONE, WIDE]) {
  test('YouTube uploads and channel pages at ' + viewport.width, async t => {
    const page = await openApp(t, { viewport, fail: ['YouTubeUploads'] });
    page.setDefaultTimeout(5000);
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.getByRole('button', { name: 'Add YouTube' }).click();
    await page.getByRole('button', { name: 'Save' }).click();
    const card = page.locator('.home [data-widget="sync.youtube"]');
    await card.getByText('Could not load', { exact: false }).waitFor();
    await page.context().clearCookies({ name: 'mock-fail' });
    await card.getByRole('button', { name: 'Retry' }).click();
    await card.getByText('Along the river').waitFor();
    assert.equal(await card.locator('.r').count(), 5);
    const video = card.getByRole('link', { name: /A quick sketch/ });
    assert.equal(await video.getAttribute('target'), '_blank');
    assert.equal(await video.getAttribute('href'), 'https://www.youtube.com/watch?v=example0001');
    assert.equal(await page.evaluate(() => Object.keys(localStorage).some(k => k.startsWith('widget:sync.youtube'))), false);
    await card.locator('.wh').click();
    await page.getByRole('button', { name: 'Load more' }).click();
    await page.getByText('Field notes 24').waitFor();
    await page.getByLabel('Channel', { exact: true }).selectOption('a');
    await page.getByText('Field notes 23').waitFor();
    assert.equal(await page.locator('.rows .r').count(), 12);
    assert.equal(await page.getByText('A quick sketch').count(), 0);
    await page.context().addCookies([{ name: 'mock-missing', value: 'syncYouTubeUploads', url: APP }]);
    await page.goto(APP);
    await card.getByText(/Not available/).waitFor();
  });
}

test('a feed is given its section of the morning edition', async (t) => {
  const page = await openApp(t, { path: '/sources', viewport: PHONE });
  const mutation = (name) => page.waitForRequest((req) => req.url().endsWith('/graphql') && req.postData()?.includes('mutation ' + name));
  const topic = page.getByLabel('In the morning edition (Daybreak)');
  await page.getByRole('button', { name: 'Add a feed' }).click();
  await page.getByLabel('Name').fill('riverpost');
  await page.getByLabel('Feed URL').fill('https://example.com/river');
  assert.equal(await topic.inputValue(), 'NONE');
  await topic.selectOption('World');
  const added = mutation('AddSyncFeed');
  await page.locator('form').getByRole('button').last().click();
  assert.equal((await added).postDataJSON().variables.input.topic, 'WORLD');

  await page.goto(APP + '/sources?source=City%20Journal');
  await page.getByText('In Daybreak').waitFor();
  await page.getByRole('button', { name: 'Change settings' }).click();
  assert.equal(await topic.inputValue(), 'HUNGARY');
  await topic.selectOption('Tech');
  const changed = mutation('UpdateSyncSource');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  assert.equal((await changed).postDataJSON().variables.input.topic, 'TECH');
});

test('Anime: without the anime service nothing can be added', async t => {
  const page = await openApp(t, { path: '/sources?anime=all', missing: ['planAnime'] });
  await page.getByText('Snow Town', { exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: /to the watchlist$/ }).count(), 0);
});

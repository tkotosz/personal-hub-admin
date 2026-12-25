// Anime season: the deck of a season's anime.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { APP, openApp, PHONE, recordMutations, WIDE } from './app.mjs';

const topCard = (page, name) => page.locator('.deck-top').and(page.getByRole('article', { name }));
const bar = (page, name) => page.getByRole('group', { name: 'Decide' }).getByRole('button', { name });
const sentTo = (page, name) => page.waitForRequest((r) => r.postData()?.includes(`mutation ${name}`) === true);
async function swipeTop(page, dx, dy = 0) {
  const box = await page.locator('.deck-top').boundingBox();
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 12 });
  await page.mouse.up();
}

for (const viewport of [PHONE, WIDE]) {
  test('anime season: right plans, left passes on, and an undone swipe is never sent at ' + viewport.width, async (t) => {
    const session = randomUUID();
    const page = await openApp(t, { viewport, session, path: '/anime' });
    const sent = recordMutations(page);
    const harbor = topCard(page, 'Harbor Stars');
    await harbor.getByText('Hoshi no Minato').waitFor();
    await page.getByText('Winter 2027 · 3 to decide').waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'nothing wider than the screen');

    await swipeTop(page, 40);
    await harbor.waitFor();
    await swipeTop(page, 200);
    await page.getByRole('status').getByText('On your watchlist').waitFor();
    await topCard(page, 'Crystal Bloom').waitFor();
    await page.getByRole('button', { name: 'Undo' }).click();
    await harbor.waitFor();
    assert.deepEqual(sent, []);

    const planned = sentTo(page, 'PlanAnime');
    await swipeTop(page, 200);
    await topCard(page, 'Crystal Bloom').waitFor();
    // the next answer sends the one before
    await swipeTop(page, -200);
    await planned;
    await topCard(page, 'Night Tram').getByText('Start not known yet').waitFor();
    const passed = sentTo(page, 'PassAnime');
    await page.getByRole('button', { name: 'This season' }).click();
    await passed;
    await topCard(page, 'Autumn Kites').waitFor();
    assert.deepEqual(sent, [{ name: 'PlanAnime', variables: { malId: '911' } }, { name: 'PassAnime', variables: { malId: '912' } }]);

    // both are remembered
    await page.goto(APP + '/anime');
    await page.getByText('Winter 2027 · 1 to decide').waitFor();
    await page.getByText('Not for you (1)').click();
    await page.getByRole('button', { name: 'Bring back Crystal Bloom' }).click();
    await topCard(page, 'Crystal Bloom').waitFor();
    assert.deepEqual(sent.at(-1), { name: 'BringBackAnime', variables: { malId: '912' } });
  });

  test('anime season: up opens the details, and it can be decided there at ' + viewport.width, async (t) => {
    const page = await openApp(t, { viewport, path: '/anime' });
    await topCard(page, 'Harbor Stars').waitFor();
    const details = page.getByRole('dialog', { name: 'Harbor Stars' });
    await swipeTop(page, 10, -160);
    await details.getByText('But each lamp shows a night').waitFor();
    await details.getByText('Light novel').waitFor();
    assert.equal(await details.getByRole('link', { name: /MyAnimeList/ }).getAttribute('href'), 'https://myanimelist.net/anime/911');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Escape');
    await details.waitFor({ state: 'detached' });
    await topCard(page, 'Harbor Stars').waitFor();
    // down is no answer
    await swipeTop(page, 0, 160);
    await topCard(page, 'Harbor Stars').waitFor();
    await page.keyboard.press('ArrowUp');
    await details.getByRole('button', { name: 'Not for me' }).click();
    await page.getByRole('status').getByText('Not for you').waitFor();
    await topCard(page, 'Crystal Bloom').waitFor();
  });
}

test('anime season: a card is put off, and one that could not be planned comes back', async (t) => {
  const page = await openApp(t, { path: '/anime' });
  await topCard(page, 'Harbor Stars').waitFor();
  await bar(page, 'Later').click();
  await topCard(page, 'Crystal Bloom').waitFor();
  await page.keyboard.press('ArrowRight');
  await topCard(page, 'Night Tram').waitFor();
  await bar(page, /Not for me/).click();
  await page.getByText('Not done: Crystal Bloom. MyAnimeList did not answer. Try again later.').waitFor();
  await topCard(page, 'Crystal Bloom').waitFor();
});

test('anime season: the end of the deck, a failure and a missing service are told', async (t) => {
  const done = await openApp(t, { path: '/anime?season=this' });
  await topCard(done, 'Autumn Kites').waitFor();
  await bar(done, /Watchlist/).click();
  await done.getByText('Nothing left to decide in this season.').waitFor();

  const failing = await openApp(t, { path: '/anime', fail: ['AnimeSeason'] });
  await failing.getByRole('alert').getByRole('button', { name: 'Retry' }).waitFor();

  const missing = await openApp(t, { path: '/anime', missing: ['animeSeason'] });
  await missing.getByText('Not available: Anime is not running.').waitFor();
});

test('anime season: Upcoming anime leads to it', async (t) => {
  const page = await openApp(t, { path: '/sources?anime=all' });
  await page.getByRole('link', { name: 'Sort a season' }).click();
  await topCard(page, 'Harbor Stars').waitFor();
});

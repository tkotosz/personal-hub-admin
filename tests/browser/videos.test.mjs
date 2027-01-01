// Videos of a trip: played where they are looked at, by the owner, in the deck and by guests (mock/clips.ts says which have a clip).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openApp, openGuest, recordMutations, WIDE } from './app.mjs';

const day = (page, number) => page.getByRole('region', { name: `Day ${number}`, exact: true });
const viewer = (page) => page.getByRole('dialog', { name: 'Photos of the trip' });
const play = (page) => viewer(page).getByRole('button', { name: 'Play the video' }).and(page.locator('[tabindex="0"]'));
const openVideo = async (page, number) => {
  await day(page, number).getByRole('button', { name: 'Video', exact: true }).click();
  await viewer(page).waitFor();
};
/** It goes on by itself, in its place, and without sound. */
async function plays(page) {
  await page.waitForFunction(() => document.querySelector('dialog[open] video')?.currentTime > 0.2);
  const video = page.locator('dialog[open] video');
  assert.deepEqual(await video.evaluate(({ muted, paused, controls, playsInline }) => ({ muted, paused, controls, playsInline })), { muted: true, paused: false, controls: true, playsInline: true });
  const [box, around] = [await video.boundingBox(), await page.locator('dialog[open] .trip-film').boundingBox()];
  assert.deepEqual(box, around, 'all of it is to be seen, with its buttons');
  return video;
}
/** The paths a video is loaded from. */
function recordVideos(page) {
  const asked = [];
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (/\/ids\/(trip-clip|damaged|large-original)$|\/clip$/.test(pathname)) asked.push(pathname);
  });
  return asked;
}

test('a video plays after a tap, and stops when one goes on', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle', viewport: WIDE });
  const asked = recordVideos(page);
  await openVideo(page, 2);
  await page.waitForLoadState('networkidle');
  assert.deepEqual(asked, [], 'nothing of it is loaded before');
  assert.equal(await viewer(page).locator('video').count(), 0);
  await play(page).click();
  const video = await plays(page);
  assert.match(await video.evaluate((v) => v.src), /^blob:/);
  // in the video the arrows are its own
  await video.focus();
  await page.keyboard.press('ArrowRight');
  await viewer(page).getByText('1 of 4').waitFor();
  const held = await video.elementHandle();
  await viewer(page).getByRole('button', { name: 'Next' }).click();
  await viewer(page).getByText('2 of 4').waitFor();
  await page.waitForFunction(() => document.querySelector('dialog[open] video') === null);
  assert.deepEqual(await held.evaluate((v) => [v.paused, v.hasAttribute('src')]), [true, false]);
  await page.keyboard.press('ArrowLeft');
  await play(page).waitFor();
  assert.deepEqual(asked, ['/ids/trip-clip']);
});

test('a video on its way says how far it is, and is given up when one leaves', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle' });
  await page.route('**/ids/trip-clip', () => {}); // never answered
  await openVideo(page, 2);
  const begun = page.waitForRequest('**/ids/trip-clip');
  await play(page).click();
  await begun;
  await viewer(page).getByText('Loading the video…').waitFor();
  const given = page.waitForEvent('requestfailed', (request) => request.url().endsWith('/ids/trip-clip'));
  await page.goBack();
  assert.match((await given).failure().errorText, /ERR_ABORTED/);
  await viewer(page).waitFor({ state: 'detached' });

  // one that comes in parts
  await page.unroute('**/ids/trip-clip');
  await page.addInitScript(() => {
    window.said = [];
    const seen = new MutationObserver(() => {
      const now = document.querySelector('.trip-film [role="status"]')?.textContent;
      if (now !== undefined && window.said.at(-1) !== now) window.said.push(now);
    });
    seen.observe(document, { childList: true, subtree: true, characterData: true });
  });
  await page.reload();
  await openVideo(page, 2);
  await play(page).click();
  await plays(page);
  assert.ok((await page.evaluate(() => window.said)).every((text) => /^Loading the video(…|: \d+%)$/.test(text)));
});

test('a video without a clip that this browser can not play is asked for, and plays when it is made', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle' });
  const sent = recordMutations(page);
  const asked = recordVideos(page);
  await openVideo(page, 4);
  await play(page).click();
  await viewer(page).getByText('The video is being made ready to play.').waitFor();
  assert.deepEqual(asked, [], 'its file is not loaded in vain');
  await plays(page);
  assert.deepEqual(sent.map((s) => [s.name, s.variables.id]), [['MakeClip', '2026-05-04-80']]);
});

test('a look for the clip that fails is made again', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle' });
  await openVideo(page, 4);
  await play(page).click();
  await viewer(page).getByText('The video is being made ready to play.').waitFor();
  let looks = 0;
  await page.route('**/graphql', (route) => (route.request().postData().includes('VideoFiles') && looks++ === 0 ? route.abort('connectionaborted') : route.continue()));
  await plays(page);
  assert.ok(looks > 1);
});

test('a video that could not be loaded is tried again', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle', fail: ['VideoFiles'] });
  await openVideo(page, 2);
  await play(page).click();
  await viewer(page).getByText('The video could not be played.').waitFor();
  await page.context().clearCookies({ name: 'mock-fail' });
  await viewer(page).getByRole('button', { name: 'Try again' }).click();
  await plays(page);
});

test('videos in the deck: a tap on the sign, View or up plays one, and what there is when it has no clip', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle' });
  const sent = recordMutations(page);
  const asked = recordVideos(page);
  const deck = page.locator('.photo-deck');
  const says = (text) => deck.getByRole('status').filter({ hasText: text }).first().waitFor();
  const large = (at) => page.getByRole('dialog', { name: `Video at ${at}`, exact: true });
  await day(page, 2).getByRole('button', { name: '4 of 120 photos shown' }).click();
  const picker = page.getByRole('dialog', { name: 'Photos of day 2' });
  // that of 8:48 is there and has a clip; of these one has only its file, one is damaged and one is too long
  for (const at of ['09:42', '11:30', '12:24']) await picker.getByRole('button', { name: `Video at ${at}` }).click();
  await picker.getByText('7 of 120 shown.').waitFor();
  await picker.getByRole('button', { name: 'Review the chosen (7)' }).click();
  await says('1 of 7');
  const sign = deck.locator('.swipe-card .trip-play');
  await sign.click();
  await large('08:48').waitFor();
  await plays(page);
  await page.keyboard.press('Escape');
  await large('08:48').waitFor({ state: 'detached' });
  await says('1 of 7');

  // a swipe that starts on the sign is a swipe
  const { x, y, width, height } = await sign.boundingBox();
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width / 2 + 90, y + height / 2, { steps: 4 });
  await page.mouse.move(x + width / 2 + 170, y + height / 2, { steps: 4 });
  await page.mouse.up();
  await says('2 of 7');
  await page.waitForTimeout(400);
  assert.equal(await page.locator('dialog.photo-close-up').count(), 0);

  await deck.getByRole('button', { name: 'View', exact: true }).click();
  await large('09:42').waitFor();
  await plays(page);
  await large('09:42').getByRole('button', { name: 'Close the video' }).click();
  await large('09:42').waitFor({ state: 'detached' });
  await page.keyboard.press('ArrowRight');
  await says('3 of 7');
  // the one that has only its file plays here, and is asked for all the same: others can't have the file
  assert.deepEqual(sent.filter((s) => s.name === 'MakeClip').map((s) => s.variables.id), ['2026-05-02-17']);

  await page.evaluate(() => {
    window.letGo = 0;
    const revoke = URL.revokeObjectURL.bind(URL);
    URL.revokeObjectURL = (address) => {
      window.letGo++;
      revoke(address);
    };
  });
  await page.keyboard.press('ArrowUp');
  await large('11:30').getByText('The video is being made ready to play.').waitFor();
  assert.equal(await page.evaluate(() => window.letGo), 1, 'its file is not kept while the clip is waited for');
  await large('11:30').getByText('The hub could not make this video ready to play.').waitFor();
  assert.deepEqual(asked, ['/ids/trip-clip', '/ids/trip-clip', '/ids/damaged']);
  await page.goBack();
  await large('11:30').waitFor({ state: 'detached' });
  await page.keyboard.press('ArrowRight');
  await says('4 of 7'); // the photo of 12:00
  await page.keyboard.press('ArrowRight');
  await says('5 of 7');
  await page.keyboard.press('ArrowUp');
  await large('12:24').getByText('Videos longer than 15 minutes can not be played here.').waitFor();
  assert.deepEqual(sent.filter((s) => s.name === 'MakeClip').map((s) => s.variables.id), ['2026-05-02-17', '2026-05-02-35']);
  assert.deepEqual(asked, ['/ids/trip-clip', '/ids/trip-clip', '/ids/damaged'], 'nothing of one that is too long');
});

test('a large file is not loaded: its clip is waited for', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle' });
  const asked = recordVideos(page);
  await day(page, 3).getByRole('button', { name: '1 of 120 photos shown' }).click();
  const picker = page.getByRole('dialog', { name: 'Photos of day 3' });
  await picker.getByRole('button', { name: 'Video at 13:18' }).click();
  await picker.getByRole('button', { name: 'Review the chosen (2)' }).click();
  await page.keyboard.press('ArrowRight');
  await page.locator('.photo-deck').getByText('2 of 2').first().waitFor();
  await page.keyboard.press('ArrowUp');
  await page.getByText('The video is being made ready to play.').waitFor();
  await plays(page);
  assert.deepEqual(asked, ['/ids/trip-clip']);
});

test('a video that could not be loaded is tried again in the deck, too', async (t) => {
  const page = await openApp(t, { path: '/trips/kettle', fail: ['VideoFiles'] });
  await day(page, 2).getByRole('button', { name: '4 of 120 photos shown' }).click();
  await page.getByRole('dialog', { name: 'Photos of day 2' }).getByRole('button', { name: 'Review the chosen (4)' }).click();
  await page.locator('.photo-deck').getByRole('button', { name: 'View', exact: true }).click();
  const closeUp = page.locator('dialog.photo-close-up');
  await closeUp.getByText('The video could not be played.').waitFor();
  await page.context().clearCookies({ name: 'mock-fail' });
  await closeUp.getByRole('button', { name: 'Try again' }).click({ timeout: 5000 });
  await plays(page);
});

test('guests play a video from its address, and read when there is none yet', async (t) => {
  const owner = await openApp(t, { path: '/trips/kettle' });
  await owner.getByRole('button', { name: 'Share', exact: true }).click();
  await owner.getByRole('dialog', { name: 'Share the trip' }).getByRole('button', { name: 'Make the link' }).click();
  const url = await owner.getByRole('textbox', { name: 'The link' }).inputValue();
  const { page } = await openGuest(t, url);
  const asked = recordVideos(page);
  await openVideo(page, 2);
  await page.waitForLoadState('networkidle');
  assert.deepEqual(asked, []);
  const answer = page.waitForResponse((response) => response.url().endsWith('/clip'));
  await play(page).click();
  const video = await plays(page);
  assert.equal((await answer).status(), 206);
  assert.match(await video.evaluate((v) => new URL(v.src).pathname), /^\/trip\/[\w-]{22}\/photos\/[0-9a-f]{32}\/clip$/);
  await page.goBack();
  await viewer(page).waitFor({ state: 'detached' });
  await openVideo(page, 4);
  await viewer(page).getByText('The video is not ready to play yet.').waitFor();
  assert.equal(await play(page).count(), 0);
});

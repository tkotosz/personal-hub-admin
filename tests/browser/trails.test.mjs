// Trails: a trail on a phone and on a wide screen, the way around it by its heights, what the hub asks about, and what the owner writes and chooses.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { APP, ask, mapButtons, mapFills, noScreenError, ON_THE_COAST, openApp, PHONE, recordMutations, showOthersMeanwhile, WIDE, WIDTHS } from './app.mjs';

const strip = (page) => page.getByRole('group', { name: 'Stages' });
const stageMark = (page, number) => strip(page).getByRole('button', { name: new RegExp(`^Stage ${number}, `) });
const map = (page) => page.getByRole('region', { name: 'Map of the trail' });
const chapter = (page, name) => page.getByRole('region', { name, exact: true });
const outing = (page, name) => page.getByRole('article', { name });
/** The stages the page says are read, on the heights. */
const lit = (page) => strip(page).locator('[aria-pressed="true"]').allTextContents();
const waitForLit = (page, ...numbers) => page.waitForFunction((all) => [...document.querySelectorAll('.trail-marks [aria-pressed="true"]')].map((b) => b.textContent).join() === all, numbers.join());
const done = (page) => page.locator('.trail-done').textContent();
const waitForMap = (page) => map(page).locator('canvas.maplibregl-canvas').waitFor();

test('the list has trails beside the trips, and a new one is made from a GPX file', async (t) => {
  const page = await openApp(t, { path: '/adventures', now: ON_THE_COAST });
  // of the trips that are over, one is part of The Lantern Way; nothing of the other is part of its trail
  await page.locator('.trip-card').getByText('Three Geese Weekend').waitFor();
  assert.deepEqual(await page.locator('.trip-card b').allTextContents(), ['The Goose Round', 'The Lantern Coast', 'Three Geese Weekend', 'Up Kettle Hill in a Day', 'The Copper Kettle Way', 'The Lantern Way', 'A weekend with the Lighthouse Keepers of the Bay of a Thousand Lanterns', 'The Duck Round']);
  await page.getByText('52% of 125 km · 3 of 6 stages').waitFor();
  await page.getByText('0% of 134 km · 0 of 3 stages').waitFor();
  const sent = recordMutations(page);
  await page.getByRole('button', { name: 'New trail' }).click();
  const form = page.getByRole('dialog', { name: 'New trail' });
  await form.getByRole('textbox', { name: 'Name' }).fill('The Geese Again');
  await form.getByRole('button', { name: 'By bike' }).click();
  await form.getByLabel('Its way, a GPX file').setInputFiles({ name: 'geese.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from('<gpx/>') });
  await form.getByLabel('Time zone of the trail').selectOption('Atlantic/Reykjavik');
  const put = page.waitForRequest((r) => r.method() === 'PUT');
  await form.getByRole('button', { name: 'Make the trail' }).click();
  assert.match((await put).url(), /\/files\/trips\/trails\/geese\.gpx$/);
  await page.waitForURL(/\/trails\/[\w-]{36}$/);
  await page.getByRole('heading', { name: 'The Geese Again' }).waitFor();
  const [{ name, variables }] = sent;
  assert.equal(name, 'CreateTrail');
  assert.deepEqual({ ...variables.input, fileId: typeof variables.input.fileId }, { name: 'The Geese Again', kind: 'BY_BIKE', timeZone: 'Atlantic/Reykjavik', fileId: 'string' });
  // nothing was done of it: the stages, and where it begins
  assert.match(await done(page), /^0%0 of 134 km0 of 3 stages$/);
  await page.getByRole('heading', { name: 'The stages' }).waitFor();
  await page.getByRole('button', { name: /^Next, stage 3/ }).waitFor();
  assert.equal(await page.locator('.trail-chapter, .trail-pace, .trail-facts, .trail-so-far').count(), 0);
  await page.getByRole('link', { name: 'Adventures' }).click();
  await page.locator('.trip-card').nth(7).waitFor();
});

test('what is planned on a trail: the outing leads to its plan, its stages are marked, and an outing knows what was planned', async (t) => {
  for (const viewport of [PHONE, WIDE]) {
    const page = await openApp(t, { path: '/trails/lantern', viewport });
    const planned = chapter(page, 'Planned');
    await planned.getByRole('link', { name: /^Over Kettle Hill\s*21 to 22 August 2027 · Stages 4 and 5$/ }).waitFor();
    assert.deepEqual(await strip(page).getByRole('button', { name: /, planned$/ }).allTextContents(), ['4', '5']);
    assert.equal(await page.locator('.trail-stages .planned').count(), 2);
    assert.deepEqual(await page.locator('.trail-ahead button', { hasText: 'Planned' }).locator('> span:first-child').allTextContents(), ['4', '5']);
    await noScreenError(page, 'a trail with an outing planned');
    assert.equal(await page.getByRole('link', { name: 'What was planned' }).count(), 1);
    await outing(page, 'Two stages in a day').getByRole('link', { name: 'What was planned' }).click();
    await page.waitForURL(/\/trips\/owl-rock$/);
    await page.goBack();
    await planned.getByRole('link').click();
    await page.waitForURL(/\/trips\/kettle-hill$/);
    await page.getByRole('link', { name: 'The Lantern Way' }).click();
    await page.waitForURL(/\/trails\/lantern$/);
  }
  const page = await openApp(t, { path: '/trails/goose' });
  await page.getByText('0 of 3 stages').waitFor();
  assert.equal(await page.getByText('Planned').count(), 0, 'its only plan is over');
});

test('an unknown trail says so', async (t) => {
  const page = await openApp(t, { path: '/trails/gone' });
  await page.getByText('There is no such trail.').waitFor();
  await page.getByRole('link', { name: 'Adventures' }).click();
  await page.waitForURL(/\/adventures$/);
});

test('a trail on a phone: the map and the heights stay, follow the stage that is read and lead to one', async (t) => {
  const page = await openApp(t, { path: '/trails/lantern' });
  await page.getByRole('heading', { name: 'The Lantern Way' }).waitFor();
  await waitForMap(page);
  assert.equal(await done(page), '52%65 of 125 km (officially 128)3 of 6 stages');
  assert.deepEqual(await page.locator('.trail-facts > div').allTextContents(), ['6of 10 stamps', '1 875meters up', '1summit', '3new towns']);
  assert.deepEqual(await page.locator('.trail-chapter h2').allTextContents(), ['Old Mill – Three Geese', 'Three Geese – Fernhollow – Quince', 'Quince – Kettle Hill']);
  assert.deepEqual(await lit(page), [], 'the whole trail first');
  const pieces = await page.locator('.trail-stages > span').evaluateAll((all) => all.map((one) => {
    const done = [...one.children].reduce((sum, part) => sum + part.getBoundingClientRect().width, 0) / one.getBoundingClientRect().width;
    return done === 0 ? 'ahead' : done > 0.99 ? 'done' : 'begun';
  }));
  assert.deepEqual(pieces, ['done', 'done', 'done', 'begun', 'ahead', 'ahead']);
  await chapter(page, 'Stages 2 and 3').getByText('37 km, 890 m up. 8 March 2026').waitFor();
  await outing(page, 'Two stages in a day').getByText('New towns: Fernhollow and Quince').waitFor();
  await outing(page, 'Two stages in a day').getByText('Owl Rock (548 m)').waitFor();
  await outing(page, 'Into the fog').getByText('9.6 km of the trail').waitFor();
  assert.deepEqual(await chapter(page, 'Stage 1').getByRole('list', { name: 'Stamps' }).getByRole('listitem').allTextContents(), ['The old mill', 'Bakery', 'Three Geese']);

  await stageMark(page, 3).click();
  await waitForLit(page, 2, 3);
  await page.waitForFunction(() => {
    const [top, under] = [document.querySelector('.trail-chapter[data-chapter="1"]').getBoundingClientRect().top, document.querySelector('.trail-stuck').getBoundingClientRect()];
    return under.top === 0 && Math.abs(top - under.bottom) < 70;
  });
  // a stage ahead has only its row in the list
  await stageMark(page, 6).click();
  await waitForLit(page, 6);
  await page.locator('[data-ahead="6"]').waitFor();
  await page.waitForFunction(() => {
    const [row, under] = [document.querySelector('[data-ahead="6"]').getBoundingClientRect(), document.querySelector('.trail-stuck').getBoundingClientRect()];
    return row.top >= under.bottom && row.bottom <= innerHeight;
  });
  await page.waitForTimeout(400);
  assert.deepEqual(await lit(page), ['6'], 'reading the list keeps it');
  await page.getByText('3 stages, 60 km and 629 m up').waitFor();
  assert.deepEqual(await page.locator('.trail-ahead button > span:last-child').allTextContents(), ['14 km', '20 km', '26 km'], 'what is left of each');
  await page.getByRole('heading', { name: /^Harbor of Lanterns in \d{4}, at this pace$/ }).waitFor();
  await page.getByRole('button', { name: 'Whole trail' }).click();
  await waitForLit(page);
  await page.waitForFunction(() => scrollY === 0);
  assert.deepEqual(await lit(page), [], 'the stages passed on the way back are not read');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), PHONE.width, 'nothing is wider than the phone');
});

test('a trail on a wide screen: the map beside the story, the heights below both', async (t) => {
  const page = await openApp(t, { path: '/trails/lantern', viewport: WIDE });
  await waitForMap(page);
  const [story, onMap, below] = [await page.locator('.trail main').boundingBox(), await map(page).boundingBox(), await strip(page).boundingBox()];
  assert.ok(story.x + story.width <= onMap.x && onMap.y + onMap.height <= below.y && below.width === WIDE.width && below.y + below.height === WIDE.height);
  assert.deepEqual((await map(page).locator('.trail-number').allTextContents()).sort(), ['1', '2', '3', '5', '6'], 'the place where it goes on stands for stage 4');
  assert.equal(await map(page).locator('.trail-here').count(), 1);
  assert.equal(await map(page).locator('.trip-pin').count(), 0);

  // the place under the mouse, on the heights and on the map
  await strip(page).hover({ position: { x: WIDE.width * 0.5, y: 60 } });
  await strip(page).getByText(/^km 6[23], \d+ m\. Stage 4: Quince – Kettle Hill$/).waitFor();
  assert.equal(await map(page).locator('.trail-dot').count(), 1);
  await page.mouse.move(100, 100);
  await map(page).locator('.trail-dot').waitFor({ state: 'detached' });

  await map(page).getByRole('button', { name: 'Stage 2' }).click();
  await waitForLit(page, 2, 3);
  assert.equal(await map(page).locator('.trip-pin').count(), 0, 'the way can be seen at first');
  await page.getByRole('button', { name: 'Photos', exact: true }).click();
  await map(page).locator('.trip-pin').first().waitFor();
  await page.getByRole('button', { name: 'Photos', exact: true }).click();
  assert.equal(await map(page).locator('.trip-pin').count(), 0);
  await page.getByRole('button', { name: 'Photos', exact: true }).click();
  await map(page).locator('.trip-pin').first().click();
  await page.getByRole('dialog', { name: 'Photos of the trail' }).getByText(/^1 of \d+$/).waitFor();
  await page.goBack();
  await page.waitForTimeout(1100); // the page is no longer on its way to the stage
  await page.evaluate(() => scrollTo(0, 0));
  await waitForLit(page);
  await noScreenError(page, 'a trail');
});

test('the map of a trail in full screen: its buttons have room at every width, and a stage on it is the one the page is at', async (t) => {
  for (const viewport of WIDTHS) {
    const page = await openApp(t, { path: '/trails/lantern', viewport });
    await waitForMap(page);
    assert.deepEqual(await mapButtons(page), ['Photos', 'Full screen']);
    await page.getByRole('button', { name: 'Full screen' }).click();
    assert.equal(await mapFills(page), 'window');
    assert.deepEqual(await mapButtons(page), ['Photos', 'Leave full screen']);
    // moved by hand, it has a way back to all of it
    await page.waitForTimeout(500);
    const places = () => map(page).locator('.trail-number').evaluateAll((all) => all.map((one) => Math.round(one.getBoundingClientRect().left / 4)));
    const whole = await places();
    await page.mouse.move(viewport.width / 2, viewport.height / 2);
    await page.mouse.wheel(0, -200);
    await page.getByRole('button', { name: 'Whole trail' }).waitFor();
    await page.waitForTimeout(700);
    assert.notDeepEqual(await places(), whole);
    await page.getByRole('button', { name: 'Whole trail' }).click();
    await page.waitForTimeout(1300);
    assert.deepEqual(await places(), whole);
    assert.deepEqual(await mapButtons(page), ['Photos', 'Leave full screen']);
    await map(page).getByRole('button', { name: 'Stage 2' }).click();
    await waitForLit(page, 2, 3);
    await page.waitForTimeout(1300);
    assert.equal(await mapFills(page), 'window');
    assert.deepEqual(await mapButtons(page), ['Whole trail', 'Photos', 'Leave full screen']);
    await page.getByRole('button', { name: 'Photos', exact: true }).click();
    await map(page).locator('.trip-pin').first().click();
    await page.getByRole('dialog', { name: 'Photos of the trail' }).getByText(/^1 of \d+$/).waitFor();
    await page.goBack();
    await page.getByRole('dialog', { name: 'Photos of the trail' }).waitFor({ state: 'detached' });
    assert.equal(await mapFills(page), 'window');
    await page.goBack();
    await page.getByRole('button', { name: 'Full screen' }).waitFor();
    await page.waitForTimeout(300);
    assert.deepEqual(await mapButtons(page), ['Whole trail', 'Photos', 'Full screen']);
    assert.deepEqual(await lit(page), ['2', '3']);
    const { top, under } = await page.evaluate(() => ({ top: document.querySelector('.trail-chapter[data-chapter="1"]').getBoundingClientRect().top, under: document.querySelector('.trail-stuck')?.getBoundingClientRect().bottom ?? 0 }));
    assert.ok(Math.abs(top - under) < 70, `the chapter is ${top - under} pixels below what stays`);
  }
});

test('what the hub asks: the activity on the map, a yes that measures everything again, and a no that is taken back', async (t) => {
  const page = await openApp(t, { path: '/trails/lantern', viewport: WIDE });
  await waitForMap(page);
  const sent = recordMutations(page);
  const asked = chapter(page, 'Is this part of it?');
  await asked.getByText('97% of it on the trail, stage 5').waitFor();
  const show = asked.getByRole('button', { name: 'Show Down to Copperton on the map' });
  await show.click();
  assert.equal(await show.getAttribute('aria-pressed'), 'true');
  // the numbers of the others are out of sight while the map is at the activity
  await page.waitForFunction(() => [...document.querySelectorAll('.trail-number')].some((n) => n.getBoundingClientRect().x < 0));
  await asked.getByRole('button', { name: 'Yes, Down to Copperton is part of it' }).click();
  await asked.waitFor({ state: 'detached' });
  await chapter(page, 'Stage 5').getByRole('heading', { name: 'Kettle Hill – Copperton' }).waitFor();
  assert.equal(await done(page), '68%85 of 125 km (officially 128)4 of 6 stages');
  const isInside = () => {
    const [box, numbers] = [document.querySelector('.trip-map').getBoundingClientRect(), [...document.querySelectorAll('.trail-number')].map((n) => n.getBoundingClientRect())];
    return numbers.length === 6 && numbers.every((n) => n.left > box.left && n.right < box.right);
  };
  await page.waitForFunction(isInside); // the whole trail again, as there is nothing to ask about
  await page.getByRole('button', { name: /^Next, stage 6/ }).waitFor();

  await page.getByText('1 activity is not part of it').click();
  await page.getByText('1 other activity came by the trail').click();
  await page.getByRole('button', { name: 'No, Along the river is not part of it' }).click();
  await page.getByText('2 activities are not part of it').waitFor();
  await page.getByText('Sun 2 Nov 2025, 8.2 km').waitFor();
  await page.context().addCookies([{ name: 'mock-fail', value: 'AnswerTrailActivity', url: APP }]);
  await page.getByRole('button', { name: 'Evening run is part of it' }).click();
  const failure = page.getByRole('alert');
  await failure.waitFor();
  assert.ok((await failure.boundingBox()).y < WIDE.height, 'in sight from the end of the page');
  await page.context().addCookies([{ name: 'mock-fail', value: '', url: APP }]);
  await failure.getByRole('button', { name: 'Retry' }).click();
  await failure.waitFor({ state: 'detached' });
  await page.getByText('1 activity is not part of it').waitFor();
  await page.getByRole('listitem').filter({ hasText: 'Along the river' }).getByRole('button', { name: 'Along the river is part of it' }).click();
  await chapter(page, 'Stage 6').getByText('8 of 26 km. 2 June 2026').waitFor();
  assert.deepEqual(sent.map((s) => [s.name, s.variables.input.activityId, s.variables.input.isPart]), [
    ['AnswerTrailActivity', 'c1', true],
    ['AnswerTrailActivity', 'c2', false],
    ['AnswerTrailActivity', 'c3', true],
    ['AnswerTrailActivity', 'c3', true],
    ['AnswerTrailActivity', 'c2', true],
  ]);
});

test('an outing gets a note, is taken out, and a failure is said', async (t) => {
  const page = await openApp(t, { path: '/trails/lantern' });
  const sent = recordMutations(page);
  const form = page.getByRole('dialog', { name: 'Into the fog' });
  await outing(page, 'Into the fog').getByRole('button', { name: 'Write something' }).click();
  await form.getByLabel('How was it?').fill('We turned back at the hut.');
  // closed by accident, what was written is still there
  await page.goBack();
  await form.waitFor({ state: 'detached' });
  await outing(page, 'Into the fog').getByRole('button', { name: 'Write something' }).click();
  assert.equal(await form.getByLabel('How was it?').inputValue(), 'We turned back at the hut.');
  await form.getByRole('button', { name: 'Save' }).click();
  await form.waitFor({ state: 'detached' });
  await outing(page, 'Into the fog').getByText('We turned back at the hut.').waitFor();

  await page.context().addCookies([{ name: 'mock-fail', value: 'AnswerTrailActivity', url: APP }]);
  await outing(page, 'Into the fog').getByRole('button', { name: 'Edit' }).click();
  await form.getByRole('button', { name: 'Not part of the trail' }).click();
  await form.getByRole('alert').waitFor();
  await page.context().addCookies([{ name: 'mock-fail', value: '', url: APP }]);
  await form.getByRole('button', { name: 'Not part of the trail' }).click();
  await form.waitFor({ state: 'detached' });
  await outing(page, 'Into the fog').waitFor({ state: 'detached' });
  await page.getByText('2 activities are not part of it').waitFor();
  assert.equal(await done(page), '44%55 of 125 km (officially 128)3 of 6 stages');
  assert.deepEqual(sent.map((s) => s.name), ['NoteTrailOuting', 'AnswerTrailActivity', 'AnswerTrailActivity']);
});

test('the photos of an outing: looked at with their place on the trail, one as the cover, and others chosen', async (t) => {
  const page = await openApp(t, { path: '/trails/lantern' });
  const sent = recordMutations(page);
  const viewer = page.getByRole('dialog', { name: 'Photos of the trail' });
  const shots = chapter(page, 'Stages 2 and 3').locator('.trip-shot');
  assert.equal(await shots.count(), 6);
  const top = async (shot) => Math.round((await shot.boundingBox()).y);
  assert.equal(await top(shots.last()), await top(shots.first()), 'all in one row on a phone');
  await shots.nth(0).click();
  await viewer.getByText('1 of 6').waitFor();
  await viewer.getByText(/^Stage 2, km \d+, Sun 8 Mar 2026 at 07:\d\d$/).waitFor();
  assert.equal(await viewer.getByRole('button', { name: /caption/ }).count(), 0);
  await viewer.getByRole('button', { name: 'Make it the cover' }).click();
  await viewer.getByText('The cover of the trail').waitFor();
  await page.goBack();
  await viewer.waitFor({ state: 'detached' });

  await outing(page, 'Two stages in a day').getByRole('button', { name: '6 of 120 photos shown' }).click();
  const picker = page.getByRole('dialog', { name: 'Photos of Two stages in a day' });
  const all = picker.locator('.trip-picks button');
  await all.nth(119).waitFor();
  assert.equal(await picker.locator('.trip-picks [aria-pressed="true"]').count(), 6);
  await all.nth(0).click();
  await page.goBack(); // the phone's Back saves the choice, too
  await outing(page, 'Two stages in a day').getByRole('button', { name: '7 of 120 photos shown' }).waitFor();
  assert.equal(await shots.count(), 7);
  assert.deepEqual(sent[0], { name: 'ChangeTrail', variables: { input: { id: 'lantern', coverPhotoId: 'w3-4' } } });
  assert.deepEqual([sent[1].name, sent[1].variables.input.photoIds.length], ['ChooseTrailPhotos', 7]);
});

test('an outing has a main photo: the large one of its stage, whatever the cover is', async (t) => {
  const page = await openApp(t, { path: '/trails/lantern', viewport: WIDE });
  const sent = recordMutations(page);
  const viewer = page.getByRole('dialog', { name: 'Photos of the trail' });
  const shots = chapter(page, 'Stages 2 and 3').locator('.trip-shot');
  const large = async () => {
    await shots.first().click();
    const nth = await viewer.locator('.trip-nth').textContent();
    await page.keyboard.press('Escape');
    await viewer.waitFor({ state: 'detached' });
    return nth;
  };
  assert.equal(await shots.count(), 5);
  assert.equal(await shots.last().textContent(), '+2', 'the others are behind the last one');
  assert.equal(await large(), '1 of 6', 'the cover is the second');
  await shots.nth(3).click();
  await viewer.getByText('4 of 6').waitFor();
  await viewer.getByRole('button', { name: 'Main photo of the outing' }).click();
  await viewer.getByText('The main photo of the outing').waitFor();
  await viewer.getByRole('button', { name: 'Make it the cover' }).waitFor();
  await page.keyboard.press('Escape');
  await viewer.waitFor({ state: 'detached' });
  assert.equal(await large(), '4 of 6');
  await shots.first().click();
  await viewer.getByRole('button', { name: 'Undo' }).click();
  await viewer.getByRole('button', { name: 'Main photo of the outing' }).waitFor();
  await page.keyboard.press('Escape');
  await viewer.waitFor({ state: 'detached' });
  assert.equal(await large(), '1 of 6');
  const main = (photoId) => ({ name: 'ChooseOutingMainPhoto', variables: { input: { trailId: 'lantern', activityId: 'w3', photoId } } });
  assert.deepEqual(sent, [main('w3-55'), main(null)]);
});

test('a main photo of an outing that is not among those shown by now: the page says so and shows those of now', async (t) => {
  const page = await openApp(t, { path: '/trails/lantern', viewport: WIDE });
  const viewer = page.getByRole('dialog', { name: 'Photos of the trail' });
  const show = (...ids) => `mutation { chooseTrailPhotos(input: { trailId: "lantern", activityId: "w3", photoIds: ${JSON.stringify(ids)} }) { userErrors { code } } }`;
  const said = 'That photo is not among those shown of this outing any more. To make it the main one, choose it for the page first.';
  const choose = async () => {
    await chapter(page, 'Stages 2 and 3').locator('.trip-shot').first().click();
    await viewer.getByRole('button', { name: 'Main photo of the outing' }).click();
  };
  // the hub suggests others while it answers
  await showOthersMeanwhile(page, 'ChooseOutingMainPhoto', show('w3-5', 'w3-12'));
  await choose();
  await viewer.getByText(said).waitFor();
  await page.keyboard.press('Escape');
  await viewer.waitFor({ state: 'detached' });
  await outing(page, 'Two stages in a day').getByRole('button', { name: '2 of 120 photos shown' }).waitFor();
  // others were chosen on another device: none of those looked at is left
  await page.unrouteAll();
  await ask(page, show('w3-90'));
  await choose();
  await viewer.waitFor({ state: 'detached' });
  await page.getByText(said).waitFor();
  await outing(page, 'Two stages in a day').getByRole('button', { name: '1 of 120 photos shown' }).waitFor();
});

test('a trail gets another name, text and length, a file without a way is refused, and it is removed', async (t) => {
  const page = await openApp(t, { path: '/trails/lantern' });
  const sent = recordMutations(page);
  const form = page.getByRole('dialog', { name: 'Edit the trail' });
  const edit = () => page.getByRole('button', { name: 'Edit', exact: true }).first().click();
  await edit();
  await form.getByRole('textbox', { name: 'Name' }).fill('Lanterns');
  await form.getByLabel('About the trail').fill('');
  await form.getByLabel('Official length in km').fill('');
  await form.getByRole('button', { name: 'Save' }).click();
  await form.waitFor({ state: 'detached' });
  await page.getByRole('heading', { name: 'Lanterns', exact: true }).waitFor();
  assert.equal(await done(page), '52%65 of 125 km3 of 6 stages');
  assert.deepEqual(sent, [{ name: 'ChangeTrail', variables: { input: { id: 'lantern', name: 'Lanterns', text: '', officialMeters: 0 } } }]);
  await edit();
  await form.getByLabel('Another GPX file').setInputFiles({ name: 'empty.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from('<gpx/>') });
  await form.getByRole('button', { name: 'Save' }).click();
  await form.getByText('There is no track with heights in this file.').waitFor();
  await form.getByRole('button', { name: 'Remove…' }).click();
  await form.getByRole('button', { name: 'Remove', exact: true }).click();
  await page.waitForURL(/\/adventures$/);
  await page.getByRole('link', { name: /^The Duck Round/ }).waitFor();
  await page.waitForFunction(() => ![...document.querySelectorAll('.trip-card b')].some((name) => /^(The )?Lantern( Way|s)$/.test(name.textContent)));
});

test('another line, and a finished trail by bike', async (t) => {
  const page = await openApp(t, { path: '/trails/goose' });
  await page.getByText('0 of 3 stages').waitFor();
  const form = page.getByRole('dialog', { name: 'Edit the trail' });
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await form.getByLabel('Another GPX file').setInputFiles({ name: 'goose.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from('<gpx/>') });
  await form.getByRole('button', { name: 'Save' }).click();
  await form.waitFor({ state: 'detached' });
  await page.getByText('0 of 2 stages').waitFor();

  await page.goto(`${APP}/trails/duck`);
  await page.getByText('All of it is done.').waitFor();
  assert.equal(await done(page), '100%105 of 105 km2 of 2 stages');
  await strip(page).getByText('105 km ridden').waitFor();
  assert.equal(await page.locator('.trail-next, .trail-ahead, .trail-pace, .trail-asked, .trail-others').count(), 0);
});

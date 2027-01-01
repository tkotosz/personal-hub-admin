// To decide: the deck of questions, their links from notifications, and the Home widget.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { APP, fingers, openApp, PHONE, pressLeaving, recordMutations, WIDE } from './app.mjs';

/** The card on top of the deck, by its title. */
const topCard = (page, name) => page.locator('.deck-top').and(page.getByRole('article', { name }));
/** The buttons under the card. */
const deckBar = (page) => page.getByRole('group', { name: 'Decide' });
/** The deck with one card on top, by its key. */
const openDeck = (t, card, options = {}) => openApp(t, { path: '/decisions?card=' + encodeURIComponent(card), ...options });
/** Swipes the top card sideways as a finger would, away from its buttons and links. */
async function swipeTop(page, dx, dy = 0) {
  const box = await page.locator('.deck-top').boundingBox();
  const [x, y] = [box.x + box.width / 2, box.y + 12];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 12 });
  await page.mouse.up();
}

for (const viewport of [PHONE, WIDE]) {
  test('to decide: a question shows what each choice does, and the answer is sent once at ' + viewport.width, async (t) => {
    const page = await openApp(t, { viewport, path: '/decisions' });
    const sent = recordMutations(page);
    const bill = topCard(page, 'The water bill is not the usual amount. What now?');
    await bill.getByText('Runs mail_update').waitFor();
    assert.equal(await page.locator('.deck-top').count(), 1, 'one card at a time');
    assert.match(await bill.innerText(), /inbox: false\s+read: true/);
    await bill.getByText('Does nothing: only your answer is kept.').waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'nothing wider than the screen');
    await bill.getByRole('button', { name: 'Add a comment' }).click();
    await bill.getByLabel('Comment').fill('Paid by hand');
    await bill.getByRole('button', { name: 'Archive the mail' }).click();
    await page.getByRole('status').getByText('Archive the mail').waitFor();
    await topCard(page, /Two bookmarks/).waitFor();
    assert.equal(sent.length, 0, 'it can still be undone');
    await page.getByRole('button', { name: 'Decided' }).click();
    await page.getByLabel('Decided').getByRole('link', { name: /The water bill/ }).click();
    assert.deepEqual(sent, [{ name: 'AnswerAutomationDecision', variables: { input: { id: 'd1', choice: 0, comment: 'Paid by hand' } } }]);
    await page.getByText('Paid by hand').waitFor();
    await page.getByRole('link', { name: 'Open its run' }).waitFor();
  });

  test('to decide: swiping approves or refuses a rule or skill, whose whole text is on the card at ' + viewport.width, async (t) => {
    const page = await openDeck(t, 'guidance:owner/g3', { viewport });
    const sent = recordMutations(page);
    const packing = topCard(page, 'New skill: packing');
    await packing.getByLabel('The text to approve').getByText('List the days first.').waitFor();
    await swipeTop(page, 40);
    await packing.waitFor();
    await swipeTop(page, 200);
    await page.getByRole('status').getByText('Approve').waitFor();
    await page.getByRole('button', { name: 'Undo' }).click();
    await packing.getByLabel('The text to approve').waitFor();
    assert.deepEqual(sent, [], 'an undone answer is never sent');
    await swipeTop(page, -200);
    await page.getByRole('status').getByText('Refuse').waitFor();
    await page.waitForRequest((r) => r.postData()?.includes('RemoveBrainGuidance') === true);
    assert.deepEqual(sent, [{ name: 'RemoveBrainGuidance', variables: { input: { memoryId: 'owner/g3' } } }]);
  });
}

test('to decide: a card touched on its way out still counts, and two fingers decide nothing', async (t) => {
  const page = await openDeck(t, 'guidance:owner/g3');
  const packing = topCard(page, 'New skill: packing');
  await packing.getByLabel('The text to approve').waitFor();
  const box = await page.locator('.deck-top').boundingBox();
  const [x, y] = [box.x + box.width / 2, box.y + 12];
  const touch = await fingers(page);
  await touch('touchStart', [x, y]);
  await touch('touchMove', [x + 60, y]);
  await touch('touchMove', [x + 120, y]);
  await page.locator('.deck-intent').waitFor();
  await touch('touchStart', [x + 120, y], [x - 60, y]);
  await touch('touchMove', [x + 160, y], [x - 100, y]);
  await touch('touchEnd');
  await page.waitForTimeout(500);
  assert.equal(await page.locator('.deck-intent').count(), 0);
  assert.equal(await page.getByRole('button', { name: 'Undo' }).count(), 0, 'nothing was answered');
  assert.ok(Math.abs((await page.locator('.deck-top').boundingBox()).x - box.x) < 1, 'the card came back');

  // the next tap is a tap
  await packing.getByRole('heading', { name: 'New skill: packing' }).evaluate((e) => e.addEventListener('click', () => (e.dataset.clicked = 'yes')));
  await page.touchscreen.tap(x, box.y + 30);
  await page.locator('.deck-top [data-clicked]').waitFor({ timeout: 3000 });

  await page.keyboard.press('ArrowRight');
  await pressLeaving(page, '.deck-top', [x, y]);
  await page.getByRole('status').getByText('Approve').waitFor();
  await packing.waitFor({ state: 'detached' });
});

test('to decide: a changed skill shows what changes; keeping the old one leaves it in force', async (t) => {
  const page = await openDeck(t, 'guidance:owner/g2');
  const sent = recordMutations(page);
  const tea = topCard(page, 'Changed skill: tea');
  assert.match(await tea.getByLabel('What changes').innerText(), /- Wait three minutes\.\s+\+ Wait five minutes\./);
  await deckBar(page).getByRole('button', { name: 'Keep the old one' }).click();
  await page.getByRole('status').getByText('Keep the old one').waitFor();
  // Looking at what is decided sends it first.
  await page.getByRole('button', { name: 'Decided' }).click();
  await page.getByLabel('Decided').waitFor();
  await page.goto(APP + '/agents');
  // Nothing of it waits, and it still guides.
  await page.getByLabel('Skills').getByRole('link', { name: /tea/ }).waitFor();
  assert.equal(await page.getByLabel('Waiting for you').getByText('tea').count(), 0);
  assert.deepEqual(sent, [{ name: 'SaveBrainGuidance', variables: { input: { memoryId: 'owner/g2', role: 'SKILL', name: 'tea', appliesWhen: 'making tea', text: 'Warm the pot.\nWait three minutes.' } } }]);
});

test('to decide: approving gives back the text that was read; the arrow keys swipe', async (t) => {
  const page = await openDeck(t, 'guidance:owner/g2', { viewport: WIDE });
  const sent = recordMutations(page);
  await topCard(page, 'Changed skill: tea').getByLabel('What changes').waitFor();
  await page.keyboard.press('ArrowRight');
  await page.getByRole('status').getByText('Approve').waitFor();
  await page.waitForRequest((r) => r.postData()?.includes('ApproveBrainGuidance') === true);
  assert.deepEqual(sent, [{ name: 'ApproveBrainGuidance', variables: { input: { memoryId: 'owner/g2', digest: 'd3' } } }]);
});

test('to decide: an answer that is refused brings its card back and says why', async (t) => {
  const page = await openDeck(t, 'guidance:owner/g3', { fail: ['ApproveBrainGuidance'] });
  await topCard(page, 'New skill: packing').getByLabel('The text to approve').waitFor();
  await deckBar(page).getByRole('button', { name: 'Approve' }).click();
  await page.getByText(/^Not done: New skill: packing\./).waitFor();
  await topCard(page, 'New skill: packing').waitFor();
});

test('to decide: one open again says why, is not swiped, and what may not be undone is asked once more', async (t) => {
  const page = await openDeck(t, 'd2');
  const sent = recordMutations(page);
  const older = topCard(page, /Two bookmarks/);
  await older.getByText('Your last answer did not work: The brain did not answer.').waitFor();
  await swipeTop(page, 200);
  await page.keyboard.press('ArrowRight');
  await older.getByRole('button', { name: 'Delete it', exact: true }).click();
  await older.getByRole('button', { name: 'Not now' }).click();
  await older.getByRole('button', { name: 'Delete it', exact: true }).click();
  assert.equal(await page.locator('.deck-held').count(), 0, 'nothing answered before the second yes');
  await older.getByRole('button', { name: 'Do it: Delete it' }).click();
  await page.getByRole('status').getByText('Delete it').waitFor();
  await page.waitForRequest((r) => r.postData()?.includes('AnswerAutomationDecision') === true);
  assert.equal(sent.length, 1);
});

test('to decide: a mail the brain held is answered on its card', async (t) => {
  const page = await openDeck(t, 'p1');
  const sent = recordMutations(page);
  const held = topCard(page, 'Your library card');
  assert.equal(await held.getByRole('link', { name: 'See what it is about' }).getAttribute('href'), '/mail?message=m7');
  await deckBar(page).getByRole('button', { name: 'Leave it out' }).click();
  await page.waitForRequest((r) => r.postData()?.includes('AnswerBrainProposal') === true);
  assert.deepEqual(sent, [{ name: 'AnswerBrainProposal', variables: { input: { proposalId: 'p1', choice: 1 } } }]);
});

test('to decide: later puts a card at the back, and what is decided elsewhere opens there', async (t) => {
  const page = await openDeck(t, 'provider:calendar');
  const calendar = topCard(page, /Changed connection: Calendar/);
  await calendar.waitFor();
  const waits = await page.locator('.deck-count').innerText();
  await deckBar(page).getByRole('button', { name: 'Later' }).click();
  await topCard(page, /water bill/).waitFor();
  assert.equal(await page.locator('.deck-count').innerText(), waits, 'it still waits');
  await page.goto(APP + '/decisions?card=anime');
  await topCard(page, /An anime not found on nyaa/).waitFor();
  await deckBar(page).getByRole('button', { name: 'Open' }).click();
  await page.waitForURL(/\/sources\?anime=all$/);
});

test('to decide: a card longer than the screen scrolls, with its buttons in reach', async (t) => {
  const page = await openDeck(t, 'd1');
  await topCard(page, /water bill/).waitFor();
  assert.match(await page.locator('.deck-top').evaluate((e) => getComputedStyle(e).touchAction), /^(auto|manipulation)$/, 'a card that is not swiped leaves touches alone');
  await page.goto(APP + '/decisions?card=guidance%3Aowner%2Fg3');
  await topCard(page, 'New skill: packing').getByLabel('The text to approve').waitFor();
  assert.equal(await page.locator('.deck-top').evaluate((e) => getComputedStyle(e).touchAction), 'pan-y', 'up and down scrolls the page');
  await page.locator('.deck-top').evaluate((e) => (e.style.minHeight = '3000px'));
  const bar = await deckBar(page).boundingBox();
  const tabs = await page.locator('.tabs').boundingBox();
  assert.ok(bar.y > 0 && bar.y + bar.height <= tabs.y, 'the buttons stay above the tab bar');
});

test('to decide: a service that cannot be asked is named, and the others still show', async (t) => {
  const page = await openApp(t, { path: '/decisions', fail: ['WaitingBills'] });
  await page.getByText('Could not ask Bills: something may wait there too.').waitFor();
  await topCard(page, /water bill/).waitFor();
});

test('to decide: nothing waits', async (t) => {
  const page = await openApp(t, { path: '/decisions', missing: ['automationDecisions', 'automationRuns', 'brainReviewPile', 'brainGuidance', 'bills', 'statements', 'syncUnmatchedAnime', 'syncManga', 'connectionsStatus'] });
  await page.getByText('Nothing waits for you.').waitFor();
});

test('a notification button answers once on opening, and says what was chosen', async (t) => {
  const page = await openApp(t);
  const sent = recordMutations(page);
  await page.goto(APP + '/decisions/d1/answer?choice=2&key=k1');
  await page.getByText('Answered: Leave it.').waitFor();
  await page.waitForLoadState('networkidle');
  assert.deepEqual(sent, [{ name: 'AnswerAutomationDecision', variables: { input: { id: 'd1', choice: 2, buttonKey: 'k1' } } }]);
  // pressed again on another device
  await page.reload();
  await page.getByText('Nothing was changed. It was decided already.').waitFor();
  await page.getByRole('link', { name: 'Open the question' }).click();
  await page.waitForURL(/\/decisions\/d1$/);
});

test('a link to an answer without the notification\'s key answers nothing', async (t) => {
  const page = await openApp(t);
  const sent = recordMutations(page);
  await page.goto(APP + '/decisions/d1/answer?choice=0');
  await page.getByText(/This link is not whole, so nothing was answered/).waitFor();
  await page.goto(APP + '/decisions/d1/answer?choice=0&key=other');
  await page.getByText(/Nothing was changed\./).waitFor();
  assert.equal(sent.length, 1, 'only the one with a key was sent, and refused');
});

test('to decide on Home: the count and the first questions, each leading to its page', async (t) => {
  const session = randomUUID();
  const page = await openApp(t, { session });
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Add To decide' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  const widget = page.locator('.home [data-widget="automations.decisions"]');
  await widget.getByText('wait for you').waitFor();
  await widget.getByRole('link', { name: /The water bill/ }).click();
  await page.waitForURL(/\/decisions\?card=d1$/);
});

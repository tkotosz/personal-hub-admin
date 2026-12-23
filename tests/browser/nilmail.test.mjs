// nilmail, sorting mail by swiping, and its Home widget.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { APP, homeLook, openApp, recordMutations, WIDE } from './app.mjs';

/**
 * Opens nilmail past its swipe guide, which each new device shows once. Records the mutations it sends, and the pictures
 * its emails ask for, which it answers.
 */
async function openNilmail(t, options = {}) {
  const page = await openApp(t, { ...options, path: '/mail/sort' });
  page.setDefaultTimeout(5000);
  const sent = recordMutations(page);
  const pictures = [];
  await page.route('https://pictures.example/**', (route) => {
    pictures.push(route.request().url());
    return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="200"><rect width="600" height="200" fill="#c96"/></svg>' });
  });
  await page.getByRole('button', { name: 'Got it' }).click();
  await page.locator('dialog').waitFor({ state: 'detached' });
  return { page, sent, pictures };
}

const cardShown = (page, subject) => page.locator('.swipe-card .mail-card-subject').getByText(subject, { exact: true }).waitFor();
const pileShown = (page, label) => page.getByRole('navigation', { name: 'Piles' }).getByRole('button', { name: label, exact: true }).waitFor();
const messageShown = (page, text) => page.getByRole('status').filter({ hasText: text }).waitFor();
/** The changes of conversations sent so far, one after the other. */
const mailChanges = (sent) =>
  sent
    .filter((m) => m.name === 'ChangeMailConversations')
    .flatMap((m) => m.variables.input.changes)
    .map((c) => ({ ...c, addLabelIds: c.addLabelIds.toSorted(), removeLabelIds: c.removeLabelIds.toSorted() }));

/** Drags the top card as a finger would. */
async function dragCard(page, dx, dy) {
  const box = await page.locator('.swipe-card').boundingBox();
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 12 });
  await page.mouse.up();
}

test('nilmail: a swipe sorts the newest mail, undo puts it back, and the page fits the phone', async (t) => {
  const { page, sent } = await openNilmail(t);
  await cardShown(page, 'Saturday walk by the lake');
  await pileShown(page, 'Unread · 20');
  await pileShown(page, 'Read · 3');
  assert.equal(await page.locator('.tabs, .top').count(), 0, 'no tab bar and no header');

  await dragCard(page, 320, 10);
  await messageShown(page, 'Archived');
  await cardShown(page, 'New prints this month');
  await pileShown(page, 'Unread · 19');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await cardShown(page, 'Saturday walk by the lake');
  await pileShown(page, 'Unread · 20');
  assert.deepEqual(mailChanges(sent), [
    { conversationId: 'walk', addLabelIds: [], removeLabelIds: ['INBOX', 'UNREAD'], trash: null },
    { conversationId: 'walk', addLabelIds: ['INBOX', 'UNREAD'], removeLabelIds: [], trash: null },
  ]);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight));
});

test('nilmail: the keys sort too, and a pile loads more than one batch', async (t) => {
  const { page, sent } = await openNilmail(t, { viewport: WIDE });
  await cardShown(page, 'Saturday walk by the lake');
  await page.keyboard.press('ArrowLeft');
  await messageShown(page, 'Moved to trash');
  await cardShown(page, 'New prints this month');
  await page.keyboard.press('Control+z');
  await cardShown(page, 'Saturday walk by the lake');
  await pileShown(page, 'Unread · 20');
  assert.deepEqual(mailChanges(sent).map(({ trash }) => trash), [true, false]);

  await page.getByRole('button', { name: /^Read · / }).click();
  await cardShown(page, 'The soup recipe');
  await page.getByRole('button', { name: /^Unread · / }).click();
  await cardShown(page, 'Saturday walk by the lake');
  // Down marks read, one after the other, past the first batch of fifteen. Gmail refuses the last one: it comes back.
  for (let left = 20; left > 0; left--) {
    const card = await page.locator('.swipe-card .mail-card-subject').textContent();
    await pileShown(page, `Unread · ${left}`);
    await page.keyboard.press('ArrowDown');
    if (left > 1) await page.waitForFunction((before) => document.querySelector('.swipe-card .mail-card-subject')?.textContent !== before, card);
  }
  await messageShown(page, 'Gmail refused the change');
  await cardShown(page, 'Your statement is ready');
  await pileShown(page, 'Unread · 1');
});

test('nilmail: the whole pile can be emptied', async (t) => {
  const { page } = await openNilmail(t);
  await page.getByRole('button', { name: /^Read · / }).click();
  for (const subject of ['The soup recipe', 'Your new library card', 'Map of the route']) {
    await cardShown(page, subject);
    await page.keyboard.press('ArrowRight');
  }
  await page.getByText('You emptied Read. Nice work.').waitFor();
});

test('nilmail: reading shows the mail with its pictures and runs nothing in it', async (t) => {
  const { page, sent, pictures } = await openNilmail(t);
  await cardShown(page, 'Saturday walk by the lake');
  const title = await page.title();
  const view = page.locator('dialog.read-view');
  await dragCard(page, 0, -340);
  await view.getByRole('heading', { name: 'Saturday walk by the lake' }).waitFor();
  await view.getByRole('button', { name: 'to me' }).waitFor();
  await view.getByText('map.pdf').waitFor();
  await view.getByRole('button', { name: 'Show all 3 messages' }).waitFor();
  await page.goBack();
  await view.waitFor({ state: 'detached' });
  await cardShown(page, 'Saturday walk by the lake');
  assert.equal(new URL(page.url()).pathname, '/mail/sort', "the phone's Back closes the mail, not nilmail");
  assert.deepEqual(mailChanges(sent), [{ conversationId: 'walk', addLabelIds: [], removeLabelIds: ['UNREAD'], trash: null }]);

  await page.keyboard.press('ArrowRight');
  await cardShown(page, 'New prints this month');
  await page.keyboard.press('ArrowUp');
  const frame = page.frameLocator('.message-frame');
  await frame.getByText('The letterpress workshop opens').waitFor();
  await page.waitForFunction(() => document.querySelector('.message-frame').contentDocument.querySelector('img').naturalWidth === 600);
  assert.deepEqual(pictures, ['https://pictures.example/header.png']);
  const inside = await page.locator('.message-frame').evaluate((element) => {
    const doc = element.contentDocument;
    return {
      scripts: doc.querySelectorAll('script').length,
      handlers: doc.querySelectorAll('[onload], [onerror]').length,
      links: [...doc.querySelectorAll('a')].map((a) => [a.textContent, a.getAttribute('href'), a.target]),
      fits: doc.body.getBoundingClientRect().width <= element.clientWidth + 2,
      background: doc.body.getAttribute('bgcolor'),
      button: doc.defaultView.getComputedStyle(doc.querySelector('.button')).backgroundColor,
    };
  });
  assert.deepEqual(inside, {
    scripts: 0,
    handlers: 0,
    links: [
      ['View online', 'https://fieldstudio.example/online', '_blank'],
      ['Book a place', 'https://fieldstudio.example/book', '_blank'],
      ['Broken link', null, '_blank'],
    ],
    fits: true,
    background: '#f4f4f4',
    button: 'rgb(14, 107, 92)',
  });
  assert.equal(await page.title(), title, 'nothing in the mail ran');
  await view.getByRole('button', { name: 'Archive', exact: true }).click();
  await view.waitFor({ state: 'detached' });
  await cardShown(page, 'Two books are due on Friday');
  await page.keyboard.press('ArrowUp');
  assert.equal(await view.getByRole('link', { name: 'https://library.example/renew' }).getAttribute('target'), '_blank');
});

test('nilmail: settings are kept in the hub; with pictures off none is asked for until shown', async (t) => {
  const session = randomUUID();
  const { page, sent } = await openNilmail(t, { session });
  await cardShown(page, 'Saturday walk by the lake');
  const settings = page.locator('dialog.settings-dialog');
  await page.getByRole('button', { name: 'Settings' }).click();
  await settings.getByRole('switch', { name: /Load images/ }).click();
  await settings.getByRole('button', { name: /^Edit Unread/ }).click();
  await settings.getByRole('button', { name: /^Left swipe:/ }).click();
  await settings.getByRole('button', { name: 'Add an action' }).click();
  await settings.getByRole('button', { name: /^Skip/ }).click();
  await settings.getByRole('button', { name: 'Add an action' }).waitFor();
  const saved = page.waitForResponse((r) => r.request().postData()?.includes('mutation SaveMailSortingSettings') ?? false);
  await saved;
  const [{ variables }] = sent.filter((m) => m.name === 'SaveMailSortingSettings').slice(-1);
  assert.equal(variables.key, 'mail.sorting');
  assert.equal(variables.document.loadImages, false);

  const { page: other, sent: later, pictures } = await openNilmail(t, { session, viewport: WIDE });
  await other.keyboard.press('ArrowLeft');
  await messageShown(other, 'Skipped');
  assert.deepEqual(mailChanges(later), []);
  await cardShown(other, 'New prints this month');
  await other.keyboard.press('ArrowUp');
  await other.frameLocator('.message-frame').getByText('The letterpress workshop opens').waitFor();
  assert.deepEqual(pictures, []);
  await other.getByRole('button', { name: 'Show images' }).click();
  await other.waitForFunction(() => document.querySelector('.message-frame').contentDocument?.querySelector('img')?.naturalWidth > 0);
  assert.deepEqual(pictures, ['https://pictures.example/header.png']);
});

test('nilmail: settings that cannot be read are never saved over', async (t) => {
  const { page, sent } = await openNilmail(t, { fail: ['MailSortingSettings'] });
  await cardShown(page, 'Saturday walk by the lake');
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('switch', { name: /Load images/ }).click();
  await page.getByText('The hub could not give your saved settings', { exact: false }).waitFor();
  await page.waitForTimeout(900);
  assert.deepEqual(sent.map((m) => m.name), []);
});

test('nilmail: unsubscribing asks the sender from the hub and archives, or opens their page', async (t) => {
  const { page, sent } = await openNilmail(t);
  await page.context().route('https://nighttrain.example/**', (route) => route.fulfill({ contentType: 'text/html', body: 'Leave the club' }));
  /** Marks read what is above the card, then unsubscribes from it in the read view. */
  const unsubscribe = async (subject, above) => {
    for (const each of above) {
      await cardShown(page, each);
      await page.keyboard.press('ArrowDown');
    }
    await cardShown(page, subject);
    await page.keyboard.press('ArrowUp');
    await page.locator('dialog.read-view').getByRole('button', { name: 'Unsubscribe and archive' }).click();
  };
  await unsubscribe('New prints this month', ['Saturday walk by the lake']);
  await messageShown(page, 'Unsubscribed and archived');
  assert.ok(mailChanges(sent).some((c) => c.conversationId === 'prints' && c.removeLabelIds.includes('INBOX')));

  const opened = page.context().waitForEvent('page');
  await unsubscribe('Seats are open for spring', ['Two books are due on Friday']);
  assert.equal((await opened).url(), 'https://nighttrain.example/leave');
  await messageShown(page, 'Finish unsubscribing in the new tab');

  await unsubscribe('Last chance, again', ['Meet the people behind the press']);
  await messageShown(page, 'the sender did not accept the unsubscribe request');
  assert.deepEqual(sent.filter((m) => m.name === 'UnsubscribeMail').map((m) => m.variables.input.conversationId), ['prints', 'stubborn']);
});

test('nilmail: the Home widget counts what is left and opens it; closing leads back to Home as it was', async (t) => {
  const page = await openApp(t);
  page.setDefaultTimeout(5000);
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Add nilmail' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByText('Home saved').waitFor();
  const tile = page.locator('.home [data-widget="mail.sort"]');
  await tile.getByText('20 to sort').waitFor();
  const before = await homeLook(page);

  await tile.click();
  await page.getByRole('button', { name: 'Got it' }).click();
  await cardShown(page, 'Saturday walk by the lake');
  await page.keyboard.press('ArrowRight');
  await pileShown(page, 'Unread · 19');
  await page.getByRole('button', { name: 'Close nilmail' }).click();
  await page.waitForURL(APP + '/');
  await tile.getByText('19 to sort').waitFor();
  assert.deepEqual(await homeLook(page), before);
});

test('nilmail says when mail is not running', async (t) => {
  const page = await openApp(t, { path: '/mail/sort', missing: ['mailConversations'] });
  await page.getByText('Not available: Mail is not running.').waitFor();
});

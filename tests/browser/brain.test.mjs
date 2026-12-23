// The brain: memories, agents, coupons, and what is shared to the app.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { APP, openApp, PHONE, recordMutations } from './app.mjs';

test('brain: found by words, narrowed to a kind, then the page of a memory', async (t) => {
  const page = await openApp(t, { path: '/brain/memories' });
  await page.getByLabel('Memories', { exact: true }).getByText('The color of the living room').waitFor();
  await page.getByRole('button', { name: 'Contracts' }).click();
  await page.waitForURL(/\?kind=CONTRACT$/);
  await page.getByLabel('Memories', { exact: true }).getByText('EX-1234').waitFor();
  await page.getByLabel('Search memories').fill('tea');
  await page.getByRole('search').getByRole('button', { name: 'Search' }).click();
  await page.waitForURL(/\?q=tea$/);
  assert.match(await page.getByLabel('Found').innerText(), /Robin Field\s+person · in a note/);
  await page.getByRole('button', { name: 'Contracts' }).click();
  await page.getByText('Nothing found.').waitFor();

  await page.goto(APP + '/brain/memories/owner/internet');
  await page.getByText('Two years, then month by month.').waitFor();
  assert.equal(await page.getByRole('link', { name: /contract\.pdf/ }).getAttribute('href'), '/browse?path=brain%2Fcontract%2Finternet&file=f1');
  assert.equal(await page.getByRole('link', { name: /The plans/ }).getAttribute('target'), '_blank');
  await page.getByLabel('Linked').getByText('Example Net').click();
  await page.waitForURL(/\/brain\/memories\/owner\/example-net$/);
  await page.getByLabel('Linked').getByText('with it · contract').waitFor();
});

test('brain: four minds, each with its own memories, the highest score first', async (t) => {
  const page = await openApp(t, { path: '/brain/memories' });
  const list = page.getByLabel('Memories', { exact: true });
  const whose = page.getByLabel('Whose memories');
  await list.getByRole('link').first().waitFor();
  assert.match(await list.getByRole('link').first().innerText(), /The model boat\s+topic · 2 links\s+Alex\s+2\.5/);
  await whose.getByRole('button', { name: 'Claude' }).click();
  await page.waitForURL(/\?mind=claude$/);
  await list.getByText('Which varnish dries clear').waitFor();
  assert.equal(await list.getByRole('link').count(), 1);
  assert.equal(await page.getByRole('button', { name: 'New note' }).count(), 0);
  await page.getByLabel('Search memories').fill('the');
  await page.getByRole('search').getByRole('button', { name: 'Search' }).click();
  await page.waitForURL(/\?mind=claude&q=the$/);
  await page.getByText('Nothing found.').waitFor();
  await whose.getByRole('button', { name: 'ChatGPT' }).click();
  await page.waitForURL(/\?mind=chatgpt&q=the$/);
  await page.getByLabel('Found').getByRole('link', { name: /How the knots are drawn\s*note · in title\s*ChatGPT/ }).waitFor();
  await page.goto(APP + '/brain/memories?mind=gemini');
  await page.getByText('None yet.').waitFor();
});

test('agents: a core memory says whose it is, and what it is linked to from either end', async (t) => {
  const page = await openApp(t, { path: '/mind?core=owner%2Fboat&of=chatgpt' });
  const linked = page.getByLabel('Linked');
  await linked.getByRole('link', { name: /Which varnish dries clear/ }).waitFor();
  assert.equal(await page.locator('.page-head .mind').innerText(), 'Alex');
  assert.match(await linked.innerText(), /Which varnish dries clear\s+about it · note\s+Claude\s+The color of the living room\s+related · note\s+Alex/);
  await linked.getByRole('link', { name: /Which varnish dries clear/ }).click();
  await page.waitForURL(/\/brain\/memories\/claude\/varnish$/);
  assert.equal(await page.locator('.page-head .mind').innerText(), 'Claude');
  await linked.getByText('about · topic').waitFor();
});

test('agents: links that could not be read cost only their part of the page', async (t) => {
  const page = await openApp(t, { fail: ['MemoryLinks'], path: '/agents?core=owner%2Fboat' });
  await page.getByRole('button', { name: 'Retry' }).waitFor();
  await page.getByLabel('Votes').waitFor();
  await page.context().clearCookies({ name: 'mock-fail' });
  await page.getByRole('button', { name: 'Retry' }).click();
  await page.getByLabel('Linked').getByText('Which varnish dries clear').waitFor();
});

test('a memory: a note added, changed and removed, a file attached, deleted and restored', async (t) => {
  const page = await openApp(t, { path: '/brain/memories/owner/robin' });
  const sent = recordMutations(page);
  const notes = page.getByLabel('Notes', { exact: true });
  await notes.getByText('Allergic to nuts.').waitFor();
  await page.getByLabel('Reminders', { exact: true }).getByText("Robin's birthday").waitFor();

  await page.getByRole('button', { name: 'Add a note' }).click();
  await page.getByRole('dialog').getByLabel('Text').fill('Moved to the coast.');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await notes.getByText('Moved to the coast.').waitFor();
  await notes.getByRole('button', { name: 'Edit' }).nth(1).click();
  await page.getByRole('dialog').getByLabel('Text').fill('Moved to the lake.');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await notes.getByText('Moved to the lake.').waitFor();
  await notes.getByRole('button', { name: 'Remove' }).nth(1).click();
  await page.getByText('Note removed.').waitFor();
  assert.equal(await page.getByText('Moved to the lake.').count(), 0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await notes.getByText('Moved to the lake.').waitFor();

  await page.getByLabel('File to attach').setInputFiles({ name: 'card.txt', mimeType: 'text/plain', buffer: Buffer.from('Hello') });
  await page.getByText('Attached card.txt.').waitFor();
  assert.equal(sent.at(-1).variables.input.path, 'brain/person/robin/card.txt');
  await page.getByLabel('Files and records').getByText('card.txt').waitFor();
  await page.getByLabel('File to attach').setInputFiles({ name: 'taken.txt', mimeType: 'text/plain', buffer: Buffer.from('Hello') });
  await page.getByLabel('Files and records').getByText('taken (2).txt').waitFor();

  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByText('Its reminder stays.').waitFor();
  await page.getByRole('button', { name: 'Delete the memory' }).click();
  await page.getByText('Deleted.').waitFor();
  assert.equal(await page.getByRole('button', { name: 'Add a note' }).count(), 0);
  await page.getByRole('button', { name: 'Restore' }).click();
  await page.getByRole('button', { name: 'Add a note' }).waitFor();
  assert.deepEqual(sent.map((s) => s.name), ['AddMemoryNote', 'ChangeMemoryNote', 'RemoveMemoryNote', 'UndoMemoryChange', 'AttachMemoryFile', 'AttachMemoryFile', 'DeleteMemory', 'RestoreMemory']);
});

test('Quick add: a note is kept with its text, then a reminder about it', async (t) => {
  const page = await openApp(t);
  const sent = recordMutations(page);
  await page.getByRole('button', { name: 'Quick add' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Note/ }).click();
  await page.getByRole('dialog').getByLabel('Title').fill('Spare key');
  await page.getByRole('dialog').getByLabel('Text').fill('With the neighbor.');
  await page.getByRole('dialog').getByRole('button', { name: 'Keep' }).click();
  await page.waitForURL(/\/brain\/memories\/owner\/made-/);
  await page.getByLabel('Notes', { exact: true }).getByText('With the neighbor.').waitFor();
  const id = new URL(page.url()).pathname.slice('/brain/memories/'.length);

  await page.getByRole('button', { name: 'Remind me about it' }).click();
  await page.getByRole('dialog').getByLabel('Title').fill('Get the key back');
  await page.getByRole('dialog').getByRole('button', { name: 'Add' }).click();
  await page.waitForURL(/\/automations\/reminders\/made-/);
  assert.deepEqual(sent.map((s) => s.name), ['CreateNote', 'AddMemoryNote', 'CreateAutomationReminder']);
  assert.equal(sent[2].variables.definition.context, `brain:${id}`);
  await page.getByRole('link', { name: 'Open what it is about' }).click();
  await page.getByLabel('Reminders', { exact: true }).getByText('Get the key back').waitFor();
});

test('a new note whose text could not be kept: trying again does not make a second one', async (t) => {
  const page = await openApp(t, { fail: ['AddMemoryNote'], path: '/brain/memories?new' });
  const sent = recordMutations(page);
  await page.getByRole('dialog').getByLabel('Title').fill('Spare key');
  await page.getByRole('dialog').getByLabel('Text').fill('With the neighbor.');
  await page.getByRole('dialog').getByRole('button', { name: 'Keep' }).click();
  await page.getByText(/The note is kept, but not its text/).waitFor();
  await page.context().clearCookies({ name: 'mock-fail' });
  await page.getByRole('dialog').getByRole('button', { name: 'Keep' }).click();
  await page.getByLabel('Notes', { exact: true }).getByText('With the neighbor.').waitFor();
  assert.deepEqual(sent.map((s) => s.name), ['CreateNote', 'AddMemoryNote', 'AddMemoryNote']);
});

/** Opens the share page with what the service worker would have kept. */
async function openShared(page, shared, files = []) {
  await page.evaluate(
    async ({ shared, files }) => {
      const cache = await caches.open('shared');
      const kept = files.map(({ name, type, body }, i) => ({ key: `/shared/s1/file/${i}`, name, type, size: body.length }));
      for (const [i, file] of files.entries()) await cache.put(kept[i].key, new Response(file.body, { headers: { 'content-type': file.type } }));
      await cache.put('/shared/s1', new Response(JSON.stringify({ title: '', text: '', url: '', at: Date.now(), ...shared, files: kept })));
    },
    { shared, files },
  );
  await page.goto(APP + '/share/s1');
  await page.getByRole('heading', { name: 'Keep in the brain' }).waitFor();
}

test('share: a link becomes a bookmark with one tap', async (t) => {
  const page = await openApp(t);
  const sent = recordMutations(page);
  await openShared(page, { title: 'A good read', text: 'https://www.example.com/read?utm_source=phone' });
  assert.equal(await page.getByRole('button', { name: /New bookmark/ }).getAttribute('aria-pressed'), 'true');
  await page.getByRole('button', { name: 'Keep' }).click();
  await page.waitForURL(/\/brain\/memories\/owner\/made-/);
  await page.getByRole('heading', { name: 'A good read' }).waitFor();
  const open = page.getByRole('link', { name: 'Open the page' });
  assert.equal(await open.getAttribute('href'), 'https://www.example.com/read');
  assert.equal(await open.getAttribute('target'), '_blank');
  assert.deepEqual(sent.map((s) => s.name), ['CreateBookmark', 'AddMemoryAddress']);
  await page.goto(APP + '/share/s1');
  await page.getByRole('heading', { name: 'Nothing shared' }).waitFor();
  await page.goto(APP + '/brain/memories?kind=BOOKMARK');
  await page.getByLabel('Memories').getByRole('link', { name: /A good read\s*example\.com/ }).waitFor();
});

test('share: a link can still be a note, with the address in it', async (t) => {
  const page = await openApp(t);
  const sent = recordMutations(page);
  await openShared(page, { title: 'A good read', text: 'https://example.com/read' });
  await page.getByRole('button', { name: /New note/ }).click();
  await page.getByLabel('Text', { exact: true }).fill('For the train');
  await page.getByRole('button', { name: 'Keep' }).click();
  await page.waitForURL(/\/brain\/memories\/owner\/made-/);
  await page.getByRole('link', { name: 'https://example.com/read' }).waitFor();
  assert.deepEqual(sent.map((s) => s.name), ['CreateNote', 'AddMemoryNote']);
  assert.equal(sent[1].variables.input.text, 'For the train\nhttps://example.com/read');
});

test('share: a page kept already is not kept twice, and one deleted comes back', async (t) => {
  const page = await openApp(t);
  const sent = recordMutations(page);
  const link = { title: 'Maps', text: 'https://example.com/maps?utm_source=phone' };
  await openShared(page, link);
  await page.getByRole('button', { name: /Maps for cyclists.*has this page already/s }).waitFor();
  assert.equal(await page.getByRole('button', { name: /New bookmark/ }).count(), 0);
  await page.getByLabel('Note (optional)').fill('The best for gravel.');
  await page.getByRole('button', { name: 'Keep' }).click();
  await page.waitForURL(/\/brain\/memories\/owner\/maps$/);
  await page.getByLabel('Notes', { exact: true }).getByText('The best for gravel.', { exact: true }).waitFor();
  assert.deepEqual(sent.map((s) => s.name), ['AddMemoryNote']);

  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Delete the memory' }).click();
  await page.getByText('deleted', { exact: true }).waitFor();
  await openShared(page, link);
  await page.getByRole('button', { name: /has this page, deleted/ }).waitFor();
  await page.getByRole('button', { name: 'Keep', exact: true }).click();
  await page.waitForURL(/\/brain\/memories\/owner\/maps$/);
  await page.getByRole('link', { name: 'Open the page' }).waitFor();
  assert.deepEqual(sent.map((s) => s.name), ['AddMemoryNote', 'DeleteMemory', 'RestoreMemory']);
});

test('share: when it could not look for the page, Keep looks first', async (t) => {
  const page = await openApp(t, { fail: ['MemoryAt'] });
  const sent = recordMutations(page);
  await openShared(page, { title: 'Maps', text: 'https://example.com/maps' });
  await page.getByRole('alert').waitFor();
  await page.context().clearCookies({ name: 'mock-fail' });
  await page.getByRole('button', { name: 'Keep' }).click();
  await page.getByRole('button', { name: /has this page already/ }).waitFor();
  assert.deepEqual(sent, []);
});

test('share: a bookmark whose address failed is tried again, and not made twice', async (t) => {
  const page = await openApp(t, { fail: ['AddMemoryAddress'] });
  const sent = recordMutations(page);
  await openShared(page, { title: 'A good read', text: 'https://example.com/read' });
  await page.getByRole('button', { name: 'Keep' }).click();
  await page.getByText(/Not everything is kept yet/).waitFor();
  await page.context().clearCookies({ name: 'mock-fail' });
  await page.getByRole('button', { name: 'Keep' }).click();
  await page.getByRole('link', { name: 'Open the page' }).waitFor();
  assert.deepEqual(sent.map((s) => s.name), ['CreateBookmark', 'AddMemoryAddress', 'AddMemoryAddress']);
});

test('share: files go to a memory found by typing; a failed step is tried again, and nothing twice', async (t) => {
  const page = await openApp(t, { fail: ['AttachMemoryFile'] });
  const sent = recordMutations(page);
  await openShared(page, { title: 'Scans' }, [{ name: 'one.txt', type: 'text/plain', body: 'One' }, { name: 'two.txt', type: 'text/plain', body: 'Two' }]);
  await page.getByLabel('Find a memory').fill('internet');
  await page.getByRole('group', { name: 'Where to' }).getByRole('button', { name: /Home internet/ }).click();
  assert.equal(await page.getByLabel('Title').count(), 0);
  await page.getByRole('button', { name: 'Keep' }).click();
  await page.getByText(/Not everything is kept yet/).waitFor();
  await page.context().clearCookies({ name: 'mock-fail' });
  await page.getByRole('button', { name: 'Keep' }).click();
  await page.waitForURL(/\/brain\/memories\/owner\/internet$/);
  const files = page.getByLabel('Files and records');
  await files.getByText('one.txt').waitFor();
  await files.getByText('two.txt').waitFor();
  await page.getByLabel('Notes', { exact: true }).getByText('Scans').waitFor();
  assert.deepEqual(sent.map((s) => s.name), ['AddMemoryNote', 'AttachMemoryFile', 'AttachMemoryFile', 'AttachMemoryFile']);
  assert.equal(sent.at(-1).variables.input.path, 'brain/contract/internet/two.txt');
});

test('coupons: from the list to the barcode for the till, then used', async (t) => {
  const page = await openApp(t);
  const sent = recordMutations(page);
  await page.goto(APP + '/coupons');
  const valid = page.getByLabel('Valid now').getByRole('link');
  assert.match(await valid.nth(0).innerText(), /free coffee[^]*last day/);
  await page.getByLabel('Later').getByText('starts in 3 days').waitFor();
  await valid.nth(1).click();
  await page.waitForURL(/\/coupons\/c1$/);
  await page.getByText('Take the paper: copies are not accepted.').waitFor();
  await page.getByText('Once only. Not with other coupons.').waitFor();

  await page.getByRole('button', { name: 'Show the barcode full screen' }).click();
  const full = page.getByRole('dialog', { name: 'Barcode' });
  await full.getByText('1234567890128').waitFor();
  assert.deepEqual(await full.boundingBox(), { x: 0, y: 0, ...PHONE });
  await full.click();
  await full.waitFor({ state: 'detached' });

  await page.getByRole('button', { name: 'Used', exact: true }).click();
  assert.equal(sent.length, 0);
  await page.getByRole('dialog').getByRole('button', { name: 'Yes, used' }).click();
  await page.getByText(/^used on /).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Used', exact: true }).count(), 0);
  assert.deepEqual(sent.map((s) => s.name), ['UseCoupon', 'StopCouponAlerts']);
  assert.deepEqual(sent[1].variables, { key: 'coupon:owner/c1' });
  await page.getByText('‹ Coupons').click();
  await page.getByLabel('Valid now').getByText('free coffee').waitFor();
  assert.equal(await page.getByText('500 Ft off').count(), 0);
});

test('coupons: a failed stop of the alerts is said, and can be tried again', async (t) => {
  const page = await openApp(t, { fail: ['StopCouponAlerts'], path: '/coupons/c1' });
  await page.getByRole('button', { name: 'Used', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Yes, used' }).click();
  await page.getByRole('alert').getByText(/marked used, but its alerts could not be stopped/).waitFor();
  await page.getByRole('button', { name: 'Used', exact: true }).waitFor();
});

test('agents: a changed skill shows what changes, and is approved with the text that was shown', async (t) => {
  const page = await openApp(t);
  const sent = recordMutations(page);
  await page.goto(APP + '/agents');
  await page.getByLabel('Waiting for you').getByRole('link', { name: /tea/ }).click();
  await page.waitForURL(/memory=owner%2Fg2$/);
  const changes = page.getByLabel('What changes');
  await changes.getByText('- Wait three minutes.').waitFor();
  await changes.getByText('+ Wait five minutes.').waitFor();
  await page.getByLabel('In force now').getByText('Wait three minutes.').waitFor();
  await page.getByRole('button', { name: 'Approve' }).click();
  await page.getByText(/^Approved: your agents follow it/).waitFor();
  assert.deepEqual(sent, [{ name: 'ApproveBrainGuidance', variables: { input: { memoryId: 'owner/g2', digest: 'd3' } } }]);
  await page.getByLabel('In force now').getByText('Wait five minutes.').waitFor();
  assert.equal(await page.getByRole('button', { name: 'Approve' }).count(), 0);
});

test('agents: a text that changed since it was shown is not approved, and is read again', async (t) => {
  const page = await openApp(t);
  await page.route('**/graphql', async (route) => {
    const body = route.request().postDataJSON();
    if (!/ApproveBrainGuidance/.test(body.query)) return route.fallback();
    body.variables.input.digest = 'older';
    await route.continue({ postData: JSON.stringify(body) });
  });
  await page.goto(APP + '/agents?memory=owner%2Fg3');
  await page.getByRole('button', { name: 'Approve' }).click();
  await page.getByRole('alert').getByText(/says something else by now/).waitFor();
  assert.equal(await page.getByText(/^Approved:/).count(), 0);
  await page.getByRole('button', { name: 'Retry' }).click();
  await page.getByRole('alert').waitFor({ state: 'detached' });
  await page.getByLabel('The text to approve').waitFor();
});

test('agents: a new skill is refused only after asking', async (t) => {
  const page = await openApp(t);
  const sent = recordMutations(page);
  await page.goto(APP + '/agents?memory=owner%2Fg3');
  await page.getByRole('button', { name: 'Refuse' }).click();
  assert.equal(sent.length, 0);
  await page.getByRole('dialog').getByRole('button', { name: 'Refuse it' }).click();
  await page.waitForURL(/\/agents$/);
  await page.getByLabel('Waiting for you').getByText('tea').waitFor();
  assert.equal(await page.getByText('packing').count(), 0);
  assert.deepEqual(sent, [{ name: 'RemoveBrainGuidance', variables: { input: { memoryId: 'owner/g3' } } }]);
});

test('agents: the core shows scores and votes, and the owner votes with a reason', async (t) => {
  const page = await openApp(t);
  const sent = recordMutations(page);
  await page.goto(APP + '/agents');
  await page.getByLabel('Rules', { exact: true }).getByText('Short answers').waitFor();
  await page.getByText(/1.240 of 10.000 characters used/).waitFor();
  assert.deepEqual(await page.getByLabel('Core memories').locator('.end').allTextContents(), ['Alex2.5', 'Alex0.9']);
  await page.getByLabel('Next in line').getByRole('link', { name: /The red kite/ }).click();
  await page.waitForURL(/core=owner%2Fkite&of=claude$/);
  await page.getByText("Next in line for Claude's core").waitFor();
  await page.getByLabel('Votes').getByText('Claude: opened it').waitFor();
  await page.getByLabel('Why (optional)').fill('Asked about it every week');
  await page.getByRole('button', { name: 'Vote up' }).click();
  await page.getByText('Your vote counts. Its score is 3.2 now: a core memory.').waitFor();
  await page.getByLabel('Votes').getByText('Asked about it every week').waitFor();
  await page.getByText('Core memory: Claude knows it at the start of every conversation').waitFor();
  assert.deepEqual(sent, [{ name: 'VoteOnBrainMemories', variables: { input: { votes: [{ memoryId: 'owner/kite', up: true, reason: 'Asked about it every week' }] } } }]);
  await page.getByRole('link', { name: 'Open the memory' }).click();
  await page.waitForURL(/\/brain\/memories\/owner(\/|%2F)kite$/);
});

test('agents: a vote down takes a memory out of the core, and says so', async (t) => {
  const page = await openApp(t);
  const sent = recordMutations(page);
  await page.goto(APP + '/agents');
  await page.getByLabel('Core memories').getByRole('link', { name: /Prefers green tea/ }).click();
  await page.getByRole('button', { name: 'Vote down' }).click();
  await page.getByText(/Its score is .2\.1 now: not in the core\./).waitFor();
  await page.getByText("This memory is neither in Claude's core nor next in line.").waitFor();
  assert.deepEqual(sent, [{ name: 'VoteOnBrainMemories', variables: { input: { votes: [{ memoryId: 'owner/tea', up: false }] } } }]);
  await page.getByRole('link', { name: 'Agents' }).first().click();
  await page.getByLabel('Core memories').getByRole('link', { name: /The model boat/ }).waitFor();
  assert.equal(await page.getByText('Prefers green tea').count(), 0);
});

test('agents: each agent has a core of its own', async (t) => {
  const page = await openApp(t, { path: '/agents' });
  const core = page.getByLabel('Core memories');
  await core.getByRole('link', { name: /The model boat/ }).waitFor();
  assert.equal(await core.getByText('How the knots are drawn').count(), 0);
  await page.getByLabel('Whose core').getByRole('button', { name: 'ChatGPT' }).click();
  await page.waitForURL(/\/agents\?of=chatgpt$/);
  await core.getByRole('link', { name: /How the knots are drawn/ }).click();
  await page.waitForURL(/core=chatgpt%2Fknots&of=chatgpt$/);
  await page.getByText('Core memory: ChatGPT knows it at the start of every conversation').waitFor();
  await page.getByLabel('Votes').getByText('ChatGPT: up').waitFor();
  await page.getByRole('link', { name: 'Agents' }).first().click();
  await page.waitForURL(/\/agents\?of=chatgpt$/);
  await page.getByLabel('Whose core').getByRole('button', { name: 'Gemini' }).click();
  await core.getByRole('link', { name: /The model boat/ }).waitFor();
  assert.equal(await core.getByText('How the knots are drawn').count(), 0);
});

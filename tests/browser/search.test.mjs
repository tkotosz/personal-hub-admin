// Search: what was found by its meaning, the memory about a thing, and a search by words only.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openApp } from './app.mjs';

test('search says what was found by its meaning and opens the memory about a thing', async (t) => {
  const page = await openApp(t, { path: '/search?q=loop' });
  await page.getByText('memory · brain · by meaning').waitFor();
  assert.equal(await page.getByText('by meaning').count(), 1, 'only the hit without the words says so');
  assert.equal(await page.getByText('Only the words were looked for').count(), 0);
  await page.getByRole('link', { name: 'Memory of Morning loop' }).click();
  await page.waitForURL(/\/brain\/memories\/owner\/boat$/);
});

test('search says when only the words were looked for', async (t) => {
  const page = await openApp(t, { path: '/search?q=offline' });
  await page.getByText('Only the words were looked for just now, not the meaning.').waitFor();
});

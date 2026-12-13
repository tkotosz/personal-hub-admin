// Browser tests against the mock API (npm run mock): the app logs in through the mock identity
// provider, every screen loads its data without an error message, and the main actions on the
// greetings screen go through. Every GraphQL operation the screens send runs against the snapshot
// of the composed admin API, so a query the real API would refuse fails here.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from 'playwright-core';

const APP = process.env.APP_URL ?? 'http://localhost:5173';

/** Waits for the mock server (started next to the tests) to answer. */
async function serverUp() {
  for (let tries = 0; tries < 120; tries++) {
    try {
      if ((await fetch(`${APP}/config.json`)).ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`${APP} did not answer`);
}

async function openApp(t) {
  await serverUp();
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const problems = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  page.on('pageerror', (error) => problems.push(error.message));
  t.after(async () => {
    await browser.close();
    assert.deepEqual(problems, [], 'no errors in the browser console');
  });
  await page.goto(APP);
  await page.getByRole('button', { name: 'Log out' }).waitFor();
  return page;
}

const SCREENS = ['Greetings', 'Activities', 'Videos', 'Files', 'Shares'];

test('every screen loads its data from the API without an error', async (t) => {
  const page = await openApp(t);
  for (const name of SCREENS) {
    await page.getByRole('navigation').getByRole('link', { name }).click();
    await page.waitForLoadState('networkidle');
    assert.equal(await page.locator('.error').count(), 0, `${name}: ${await page.locator('.error').allTextContents()}`);
  }
});

test('greetings: add one (the mutation is accepted by the API)', async (t) => {
  const page = await openApp(t);
  await page.getByLabel('New greeting').fill('Hello from the browser test');
  await page.getByRole('button', { name: 'Add' }).click();
  await page.waitForLoadState('networkidle');
  assert.equal(await page.locator('.error').count(), 0, (await page.locator('.error').allTextContents()).join('; '));
});

test('logging out goes through the identity provider and back', async (t) => {
  const page = await openApp(t);
  await page.getByRole('button', { name: 'Log out' }).click();
  // Back in the app: logged in again at once (a silent login, as with Dex's session) or offering
  // "Log in" (the app tries a silent login at most once a minute).
  await page.getByRole('button', { name: /^Log (in|out)$/ }).waitFor();
});

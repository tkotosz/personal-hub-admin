// The Weather page: a place's forecast, and following, putting first and removing places.
import assert from 'node:assert/strict';
import test from 'node:test';
import { openApp, recordMutations } from './app.mjs';

test('weather: the first place with its hours and week, another one with an old forecast', async (t) => {
  const page = await openApp(t, { path: '/weather' });
  await page.getByText('Riverton, Westland').waitFor();
  await page.getByRole('region', { name: 'Now' }).getByText('partly cloudy, feels like 4°').waitFor();
  assert.equal(await page.getByRole('region', { name: 'By the hour' }).getByRole('listitem').count(), 48);
  assert.equal(await page.getByRole('region', { name: 'The week' }).getByRole('listitem').count(), 7);
  assert.equal(await page.getByText(/The forecast is/).count(), 0);
  assert.equal(await page.getByRole('link', { name: 'Weather data by Open-Meteo.com' }).getAttribute('href'), 'https://open-meteo.com/');
  // the hours scroll in their card, not the page
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  await page.getByRole('button', { name: 'Lakeside' }).click();
  await page.waitForURL(/\?place=lakeside$/);
  await page.getByText('The forecast is 5 h old').waitFor();
});

test('weather: a place found by its name is followed, put first and removed', async (t) => {
  const page = await openApp(t, { path: '/weather' });
  const sent = recordMutations(page);
  await page.getByRole('button', { name: 'Add a place' }).click();
  await page.getByRole('searchbox', { name: 'Name of the place' }).fill('nowhere');
  await page.getByRole('button', { name: 'Find' }).click();
  await page.getByText('Nothing found by this name.').waitFor();
  await page.getByRole('searchbox', { name: 'Name of the place' }).fill('eastport');
  await page.getByRole('button', { name: 'Find' }).click();
  await page.getByRole('button', { name: 'Add Eastport, Eastland' }).click();
  await page.waitForURL(/\?place=eastport$/);
  await page.getByText('Eastport, Eastland').waitFor();

  await page.getByRole('button', { name: 'Show it on Home' }).click();
  await page.waitForURL(/\/weather$/);
  await page.getByText('Eastport, Eastland').waitFor();
  page.on('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Remove Eastport' }).click();
  await page.getByText('Riverton, Westland').waitFor();
  assert.deepEqual(sent, [
    { name: 'AddWeatherPlace', variables: { input: { name: 'Eastport', region: 'Eastland', latitude: 12, longitude: 22, timeZone: 'UTC' } } },
    { name: 'PromoteWeatherPlace', variables: { id: 'eastport' } },
    { name: 'RemoveWeatherPlace', variables: { id: 'eastport' } },
  ]);
});

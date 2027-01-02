// Browser tests against the mock API (npm run mock): the app logs in through the mock identity
// provider, Home draws its widgets, Edit Home changes and saves the layout, and every page loads
// its data. Every GraphQL operation runs against the snapshot of the composed admin API, so a
// query the real API would refuse fails here.
//
// Each test gets its own `mock-session` cookie, so what one test saves does not reach another.
// Two more cookies shape the mock: `mock-fail=<operation>,…` makes those operations fail, and
// `mock-missing=<field>,…` leaves those root fields out, as if their service were not running.
//
// This module is what the test files share; there is one of those per topic.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright-core';

export const APP = process.env.APP_URL ?? 'http://localhost:5180';
export const PHONE = { width: 390, height: 844 };
export const WIDE = { width: 1440, height: 900 };
/** The maps' tiles come from OpenFreeMap; the tests never reach it: maps draw an empty style. */
export const TILES = 'https://tiles.openfreemap.org/**';
const EMPTY_STYLE = JSON.stringify({ version: 8, sources: {}, layers: [{ id: 'ground', type: 'background', paint: { 'background-color': '#111' } }] });
/** The pages outside the shell: they have a close button instead of the account's. */
const FULL_SCREEN = { '/morning': 'Close Daybreak', '/mail/sort': 'Close nilmail', '/lunch': 'Tálválogató bezárása', '/base': 'Close Base', '/wornways': 'Close and go back to Personal Hub' };

/** The pages with a bar of their own instead of the shell, and what it is called. */
const BARS = [[/^\/trips\/./, 'Trip'], [/^\/trails\/./, 'Trail'], [/^\/lakes$/, 'Lakes'], [/^\/lakes\/./, 'Lake']];
/** What every page has once the app is open. */
const landmark = (address) => {
  const bar = BARS.find(([of]) => of.test(address));
  return bar === undefined ? ['button', { name: FULL_SCREEN[address] ?? 'Account' }] : ['navigation', { name: bar[1], exact: true }];
};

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

let browser;
async function theBrowser(t, hasScrollbars) {
  await serverUp();
  browser ??= chromium.launch(hasScrollbars ? { ignoreDefaultArgs: ['--hide-scrollbars'] } : {}); // the promise: a test may open the app twice at once
  t.after(async () => {
    const running = browser;
    browser = undefined;
    await (await running)?.close();
  });
  return browser;
}

/**
 * A page in a new browser context with the given cookies. Fails the test on any error in the browser console, except the
 * made-up failures a test asks for, the answers it loses (`connectionaborted`) and the pictures the frame of an email refuses.
 */
async function newPage(t, viewport, cookies, { hasScrollbars = false, timezoneId } = {}) {
  const context = await (await theBrowser(t, hasScrollbars)).newContext({ viewport, hasTouch: viewport === PHONE, timezoneId });
  await context.addCookies(cookies.map((c) => ({ ...c, url: APP })));
  await context.route(TILES, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: EMPTY_STYLE }));
  const page = await context.newPage();
  const problems = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && !/made-up failure|status of [45]\d\d|net::ERR_CONNECTION_ABORTED|"img-src data:"/.test(message.text())) problems.push(message.text());
  });
  page.on('pageerror', (error) => problems.push(error.message));
  t.after(async () => {
    await context.close();
    assert.deepEqual(problems, [], 'no errors in the browser console');
  });
  return page;
}

/** The day on which the made-up year of trips is: The Lantern Coast is under way. */
export const ON_THE_COAST = '2027-05-06T08:10:00';

/** Opens the app logged in, in a browser context of its own. `now` is the time its clock stays at; `hasScrollbars`: they take their room, as on a computer;
 * `timezoneId`: where the browser is. */
export async function openApp(t, { viewport = PHONE, session = randomUUID(), fail = [], missing = [], path = '/', now, hasScrollbars = false, timezoneId } = {}) {
  const cookies = [{ name: 'mock-session', value: session }];
  if (fail.length > 0) cookies.push({ name: 'mock-fail', value: fail.join(',') });
  if (missing.length > 0) cookies.push({ name: 'mock-missing', value: missing.join(',') });
  const page = await newPage(t, viewport, cookies, { hasScrollbars, timezoneId });
  if (now !== undefined) await page.clock.setFixedTime(new Date(now));
  await page.goto(APP + path);
  const [address] = path.split('?');
  // Wornways is an app of its own, in a frame.
  await (address === '/wornways' ? page.frameLocator('iframe') : page).getByRole(...landmark(address)).waitFor();
  await page.waitForLoadState('networkidle');
  return page;
}

/** Opens a public address as someone without a login; `asked`: the paths the page asks this server for. */
export async function openGuest(t, url, { viewport = PHONE, fail = [], timezoneId } = {}) {
  const page = await newPage(t, viewport, fail.length > 0 ? [{ name: 'mock-fail', value: fail.join(',') }] : [], { timezoneId });
  const asked = [];
  page.on('request', (request) => request.url().startsWith(APP) && asked.push(new URL(request.url()).pathname));
  await page.goto(url);
  return { page, asked };
}

/** The widget ids on Home, in order. */
export const homeWidgets = (page) => page.locator('.home [data-widget]').evaluateAll((all) => all.map((w) => w.dataset.widget));

/** The map of the page, or the part of the one map that the list does not lie over. */
export async function openMap(page) {
  const canvas = page.getByRole('region', { name: 'Map', exact: true }).locator('canvas.maplibregl-canvas');
  await canvas.waitFor();
  const [map, panel] = [await canvas.boundingBox(), page.locator('.map-panel')];
  if ((await panel.count()) === 0) return map;
  const list = await panel.boundingBox();
  return { ...map, height: Math.min(map.height, list.y <= map.y ? map.height : list.y - map.y) };
}

/** Taps the map at a part of its width and height, until what is there is drawn and has led to the address. */
export async function tapMap(page, [across, down], address) {
  for (let tries = 0; tries < 40 && !address.test(page.url()); tries++) {
    const { x, y, width, height } = await openMap(page);
    await page.mouse.click(x + width * across, y + height * down);
    await page.waitForTimeout(250);
  }
  await page.waitForURL(address);
}

export async function noScreenError(page, where) {
  const failures = page.locator('.error[role="alert"]');
  assert.equal(await failures.count(), 0, `${where}: ${await failures.allTextContents()}`);
}

/** The mutations (by operation name) the page sends, with their variables. */
export function recordMutations(page) {
  const sent = [];
  page.on('request', (request) => {
    const body = request.url().endsWith('/graphql') ? request.postDataJSON() : null;
    const name = /mutation\s+(\w+)/.exec(body?.query ?? '')?.[1];
    if (name !== undefined) sent.push({ name, variables: body.variables });
  });
  return sent;
}

/** What the mock answers to a query, past the page. */
export const ask = (page, query) => page.evaluate(async (query) => (await (await fetch('/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query }) })).json()).data, query);

/** From now on other photos are shown by the time the hub answers a choice of a main photo: it keeps the choice, but that photo is not among them. */
export const showOthersMeanwhile = (page, operation, query) =>
  page.route('**/graphql', async (route) => {
    if (!new RegExp(`^\\s*mutation ${operation}\\b`).test(route.request().postDataJSON()?.query ?? '')) return route.fallback();
    const response = await route.fetch();
    await ask(page, query);
    await route.fulfill({ response, body: (await response.text()).replace(/"mainPhotoId":"[^"]*"/g, '"mainPhotoId":null') });
  });

/** How Home is styled: the same before and after a page with styles of its own. */
export const homeLook = (page) =>
  page.evaluate(() => {
    const of = (selector) => {
      const { font, color, backgroundColor, padding, display } = getComputedStyle(document.querySelector(selector));
      return { font, color, backgroundColor, padding, display };
    };
    return [of('body'), of('.tabs a'), of('.home [data-widget]'), document.querySelector('meta[name="theme-color"]')?.content];
  });

/** Real touches, with as many fingers as there are points: `await touch('touchStart', [x, y], [x, y])`. */
export async function fingers(page) {
  const session = await page.context().newCDPSession(page);
  return async (type, ...points) => {
    await session.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    await page.waitForTimeout(40); // a card moves once a frame
  };
}

/** Waits until a card is on its way out, and presses where it was. */
export async function pressLeaving(page, card, [x, y]) {
  await page.mouse.move(x, y);
  await page.waitForFunction((selector) => Number(getComputedStyle(document.querySelector(selector)).opacity) < 1, card);
  await page.mouse.down();
  await page.mouse.up();
}

/** A phone, a tablet and a computer, for what has to fit at every width. */
export const WIDTHS = [{ width: 375, height: 812 }, { width: 768, height: 1024 }, { width: 1440, height: 900 }];

/** The buttons of the map of a trip or a trail, by what they say: each can be tapped, lies over nothing else that stands there, and the page is not wider than the window. */
export async function mapButtons(page) {
  const { names, problems } = await page.evaluate(() => {
    const frame = document.querySelector('.map-frame');
    const buttons = [...frame.querySelectorAll('.trip-map-tools button')];
    const others = [...frame.querySelectorAll('.maplibregl-ctrl-attrib'), ...(frame.open ? [] : document.querySelectorAll('.trip-bar > :not(.spacer), .trip-over-map, .trip-ribbon, .trail-strip, .plan-heights'))];
    // what the map is fitted to is clear of them: all of it, or the day of a plan
    others.push(...frame.querySelectorAll('.plan-date-pin, .plan-sight-pin, .plan-night-pin, .plan-point'));
    if (!buttons.some((one) => one.textContent.startsWith('Whole'))) others.push(...frame.querySelectorAll('.trip-number, .trail-number'));
    const name = (one) => one.ariaLabel ?? (one.textContent.trim() || one.className);
    const problems = [];
    if (document.documentElement.scrollWidth > innerWidth) problems.push(`the page is ${document.documentElement.scrollWidth} wide`);
    buttons.forEach((one, i) => {
      const a = one.getBoundingClientRect();
      if (a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight) problems.push(`${name(one)} is not in the window`);
      for (const [x, y] of [[a.left + 6, a.top + a.height / 2], [a.left + a.width / 2, a.top + a.height / 2], [a.right - 6, a.top + a.height / 2]]) if (!one.contains(document.elementFromPoint(x, y))) problems.push(`${name(one)} is covered`);
      for (const other of [...buttons.slice(i + 1), ...others]) {
        const b = other.getBoundingClientRect();
        if (b.width > 0 && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) problems.push(`${name(one)} over ${name(other)}`);
      }
    });
    return { names: buttons.map(name), problems };
  });
  assert.deepEqual(problems, [], `${page.viewportSize().width} pixels wide, ${names}`);
  return names;
}

/** What the map of a page fills: `window`, or its place in the page. */
export const mapFills = (page) =>
  page.evaluate(() => {
    const { left, top, width, height } = document.querySelector('.map-frame').getBoundingClientRect();
    return left === 0 && top === 0 && width === innerWidth && height === innerHeight ? 'window' : 'place';
  });

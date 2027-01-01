// What the package adventure-kit has for other apps and no page here shows: adventures on the map (kit/map.html).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { APP, openGuest, PHONE, TILES, WIDE } from './app.mjs';

const openKit = async (t, viewport, search = '') => {
  const { page } = await openGuest(t, `${APP}/tests/browser/kit/map.html${search}`, { viewport });
  await page.locator('body[data-ready]').waitFor();
  return page;
};
const link = (page) => page.getByRole('link', { name: 'The Lantern Way' });
const button = (page) => page.getByRole('button', { name: 'Around Kettle Lake' });
const opened = (page) => page.evaluate(() => window.opened);

test('kit: the adventures on the map have names that are links and buttons, clear of what lies over the map', async (t) => {
  const page = await openKit(t, WIDE);
  await link(page).waitFor();
  assert.equal(await link(page).getAttribute('href'), '/adventures/lantern-way');
  const [a, b] = [await link(page).boundingBox(), await button(page).boundingBox()];
  for (const box of [a, b]) assert.ok(box.x >= 260 && box.y >= 60 && box.x + box.width <= WIDE.width - 40 && box.y + box.height <= 600, JSON.stringify(box));
  assert.ok(a.y + a.height < b.y || b.y + b.height < a.y || a.x + a.width < b.x || b.x + b.width < a.x, 'beside each other');
  await link(page).click();
  await button(page).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: '2 photos' }).click();
  assert.deepEqual(await opened(page), ['lantern', 'kettle', 'owl,mill']);
  assert.equal(new URL(page.url()).pathname, '/tests/browser/kit/map.html', 'the app goes there, not the browser');
});

test('kit: a tap on a line opens its adventure, and the one that is lit stands out', async (t) => {
  const page = await openKit(t, WIDE);
  await button(page).waitFor();
  // the name stands beside the outermost point of its line
  const { x, y, width, height } = await button(page).boundingBox();
  for (let tries = 0; tries < 20 && !(await opened(page)).includes('kettle'); tries++) {
    for (const [dx, dy] of [[0, height / 2 + 13], [0, -height / 2 - 13]]) await page.mouse.click(x + width / 2 + dx, y + height / 2 + dy);
    await page.waitForTimeout(100);
  }
  assert.ok((await opened(page)).includes('kettle'));
  await page.mouse.move(5, 700);
  await page.evaluate(() => window.light('lantern'));
  await page.locator('.adventure-label.on', { hasText: 'The Lantern Way' }).waitFor();
  await button(page).hover();
  await page.locator('.adventure-label.on', { hasText: 'Around Kettle Lake' }).waitFor();
  assert.equal(await page.locator('.adventure-label.on').count(), 1);
});

test('kit: the app is told which adventure the mouse or the focus is on', async (t) => {
  const page = await openKit(t, WIDE);
  await button(page).waitFor();
  await page.mouse.move(5, 700);
  await page.evaluate(() => { window.pointed.length = 0; });
  const { x, y, width, height } = await button(page).boundingBox();
  await button(page).hover();
  await page.mouse.move(5, 700);
  await link(page).focus();
  await link(page).blur();
  assert.deepEqual(await page.evaluate(() => window.pointed), ['kettle', null, 'lantern', null]);
  // its line is on one side of its name
  await page.evaluate(() => { window.pointed.length = 0; });
  for (let tries = 0; tries < 20 && (await page.evaluate(() => window.pointed.length)) === 0; tries++) {
    for (const dy of [height / 2 + 13, -height / 2 - 13]) await page.mouse.move(x + width / 2 + (tries % 2), y + height / 2 + dy);
    await page.waitForTimeout(100);
  }
  assert.equal(await page.evaluate(() => window.pointed[0]), 'kettle');
});

/** How many points of the map have each line's own color: none while it is dim. */
const bright = async (page) => {
  const picture = (await page.locator('canvas').screenshot()).toString('base64');
  return page.evaluate(async (picture) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${picture}`)).blob());
    const drawing = new OffscreenCanvas(image.width, image.height).getContext('2d');
    drawing.drawImage(image, 0, 0);
    const { data } = drawing.getImageData(0, 0, image.width, image.height);
    const count = (color) => {
      let points = 0;
      for (let i = 0; i < data.length; i += 4) if (color.every((c, k) => Math.abs(data[i + k] - c) < 24)) points += 1;
      return points;
    };
    return { lantern: count([0x4a, 0xa8, 0xff]), kettle: count([0xfb, 0x92, 0x3c]) };
  }, picture);
};
/** Waits until the map has drawn it so. */
const brightUntil = async (page, isSo) => {
  for (let tries = 0; ; tries++) {
    const now = await bright(page);
    if (isSo(now)) return now;
    assert.ok(tries < 50, JSON.stringify(now));
    await page.waitForTimeout(100);
  }
};

test('kit: adventures that are not lit yet are dim with their names, and come up one by one', async (t) => {
  const page = await openKit(t, WIDE, '?dim');
  await page.waitForFunction(() => window.drawn.length > 0);
  await page.mouse.move(5, 700);
  const opacity = (label) => label.evaluate((e) => Number(getComputedStyle(e).opacity));
  // its name is a little of its color, too
  const isDim = (points) => points < 60;
  const isLit = (points) => points > 400;
  await link(page).waitFor();
  const dim = await bright(page);
  assert.ok(isDim(dim.lantern) && isDim(dim.kettle), JSON.stringify(dim));
  assert.deepEqual([await opacity(link(page)), await opacity(button(page))], [0.25, 0.25]);

  await page.evaluate(() => window.unlit(['kettle']));
  await brightUntil(page, ({ lantern, kettle }) => isLit(lantern) && isDim(kettle));
  await page.waitForFunction(() => getComputedStyle(document.querySelector('a.adventure-label')).opacity === '1');
  assert.equal(await opacity(button(page)), 0.25);

  // the mouse lights one at once, as ever
  await button(page).hover();
  await brightUntil(page, ({ lantern, kettle }) => isDim(lantern) && isLit(kettle));
  assert.equal(await opacity(button(page)), 1);
  await page.evaluate(() => window.unlit([]));
  await page.mouse.move(5, 700);
  await brightUntil(page, ({ lantern, kettle }) => isLit(lantern) && isLit(kettle));
  assert.equal(await page.evaluate(() => window.drawn.length), 1);

  // the last ones together, without a mouse
  await page.evaluate(() => window.unlit(['lantern', 'kettle']));
  await brightUntil(page, ({ lantern, kettle }) => isDim(lantern) && isDim(kettle));
  await page.evaluate(() => window.unlit([]));
  await brightUntil(page, ({ lantern, kettle }) => isLit(lantern) && isLit(kettle));
});

test('kit: nothing stays dim when the browser takes the drawing away meanwhile, and what is not lit yet is still dim after it', async (t) => {
  const page = await openKit(t, WIDE, '?dim');
  await page.waitForFunction(() => window.drawn.length > 0);
  await page.mouse.move(5, 700);
  const isDim = (points) => points < 60;
  const isLit = (points) => points > 400;
  const areDim = () => page.locator('.adventure-label').evaluateAll((all) => all.map((e) => e.matches('.unlit')));
  await page.evaluate(() => {
    const context = document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context');
    window.take = () => new Promise((done) => { document.querySelector('canvas').addEventListener('webglcontextlost', () => done(), { once: true }); context.loseContext(); });
    window.giveBack = () => context.restoreContext();
  });

  await page.evaluate(() => window.take());
  await page.evaluate(() => window.unlit(['kettle']));
  assert.deepEqual(await areDim(), [false, true], 'the names, without the lines');
  await page.evaluate(() => window.giveBack());
  await brightUntil(page, ({ lantern, kettle }) => isLit(lantern) && isDim(kettle));
  assert.deepEqual(await areDim(), [false, true]);

  await page.evaluate(() => window.take());
  await page.evaluate(() => window.unlit([]));
  await page.waitForFunction(() => [...document.querySelectorAll('.adventure-label')].every((e) => getComputedStyle(e).opacity === '1'));
  await page.evaluate(() => window.giveBack());
  await brightUntil(page, ({ lantern, kettle }) => isLit(lantern) && isLit(kettle));
});

test('kit: to light an adventure finds no place for the names again', async (t) => {
  const page = await openKit(t, WIDE, '?dim');
  await page.waitForFunction(() => window.drawn.length > 0);
  await page.evaluate(() => {
    const { get } = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth');
    window.measured = 0;
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { get() { window.measured += this.matches('.adventure-label') ? 1 : 0; return get.call(this); } });
  });
  for (const unlit of [['kettle'], []]) await page.evaluate((unlit) => window.unlit(unlit), unlit);
  assert.equal(await page.evaluate(() => window.measured), 0);
  await page.evaluate(() => window.map.cover(90));
  assert.ok(await page.evaluate(() => window.measured) > 0, 'but it does after a move');
});

test('kit: areas that are only the background are not tapped', async (t) => {
  const page = await openKit(t, WIDE);
  await button(page).waitFor();
  // away from the lines and the photos
  const at = [320, 560];
  /** Taps until it is drawn. */
  const tapped = async (isBackground) => {
    await page.evaluate((isBackground) => { window.opened.length = 0; window.drawAreas(isBackground); }, isBackground);
    for (let tries = 0; tries < 20 && !(await opened(page)).includes('countries'); tries++) {
      await page.mouse.click(...at);
      await page.waitForTimeout(100);
    }
    return (await opened(page)).at(-1);
  };
  assert.equal(await tapped(false), 'countries');
  assert.equal(await page.locator('.hub-map-name').count(), 1);
  assert.equal(await tapped(true), 'nothing');
  await page.mouse.move(at[0] + 3, at[1]);
  assert.equal(await page.locator('.hub-map-name').count(), 0);
});

test('kit: on a phone the page scrolls past the map, which flew to the adventures', async (t) => {
  const page = await openKit(t, { ...PHONE, height: 500 }, '?flight');
  assert.equal(await page.locator('.adventure-label').count(), 0, 'no names on the way');
  await page.locator('.adventure-label:visible').first().waitFor({ timeout: 10_000 });
  await page.mouse.move(200, 300);
  await page.mouse.wheel(0, 300);
  await page.waitForFunction(() => scrollY > 0);
});

test('kit: a flight that begins while the map still moves is over when it is there', async (t) => {
  const page = await openKit(t, WIDE);
  const [there, away, flown] = await page.evaluate(async () => {
    const { map, focus } = window;
    const there = map.view().zoom;
    map.goToGlobe();
    await new Promise((resolve) => setTimeout(resolve, 600));
    const away = map.view().zoom;
    await map.fly(focus);
    return [there, away, map.view().zoom];
  });
  assert.ok(Math.abs((await page.evaluate(() => window.zooms.at(-1))) - flown) < 0.01, 'the app is told where it came to');
  assert.ok(there - away > 0.5, `on its way out: ${there}, ${away}`);
  assert.ok(Math.abs(there - flown) < 0.01, `there: ${there}, ${flown}`);
});

test('kit: a tile that did not come is a gap, not a page without a map', async (t) => {
  const page = await openKit(t, WIDE);
  const source = { type: 'vector', tiles: ['https://tiles.openfreemap.org/tiles/{z}/{x}/{y}.pbf'], maxzoom: 14 };
  const style = { version: 8, sources: { ground: source }, layers: [{ id: 'roads', type: 'line', source: 'ground', 'source-layer': 'roads' }] };
  let tiles = 0;
  await page.route(TILES, async (route) => {
    if (!route.request().url().includes('/tiles/')) return route.fulfill({ json: style });
    tiles += 1;
    if (tiles % 4 === 1) return route.fulfill({ status: 503 });
    // the others are still on their way when it fails
    await new Promise((resolve) => setTimeout(resolve, 300));
    // the map no longer waits for those it flew past
    await route.fulfill({ status: 200, body: '' }).catch(() => undefined);
  });
  await page.goto(`${APP}/tests/browser/kit/map.html?flight`);
  await page.locator('.adventure-label:visible').first().waitFor({ timeout: 20_000 });
  assert.ok(tiles > 4, `${tiles} tiles`);
  assert.deepEqual(await opened(page), []);
});

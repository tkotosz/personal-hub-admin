import { count as grouped } from '@tkotosz/adventure-kit/words';
import { counted, day, facts, reading, row, rows } from './reading.ts';
import type { RoomDefinition, RoomDrive } from './room.ts';
import { event, link } from './routes.ts';
import { $, set } from './dom.ts';
import { lampFix, person } from './figures.ts';
import { phase } from './motion.ts';
import { at, brassLight, coral, dot, gold, ivory, lilac, night, path, rect, repeat, steel, steelLight, teal, txt } from './svg.ts';
import type { Tower } from './tower.ts';

export const stockScenes = {
  purchase: 'New purchase',
  update: 'Item updated',
  sold: 'Item sold',
  returned: 'Item returned',
  warranty: 'Warranty ending',
  idle: 'Taking stock',
};

type Deadline = { kind: string; date: string; daysLeft: number; item: { id: string; name: string } };
type Purchase = { id: string; shop: string; orderedOn: string; total: { amount: string; currency: string } | null; items: { name: string }[] };
type Stock = { total: number; ending: Deadline[]; purchases: Purchase[] };
/** A warranty that ends within these days gets a tag. */
const SOON = 30;
const stockReading = reading<Stock>({
  needs: ['items', 'warrantiesEnding', 'purchases'],
  async load(ask) {
    const answer = await ask<{ items: { totalCount: number }; warrantiesEnding: Deadline[]; purchases: { nodes: Purchase[] } }>(
      `query BaseStock { items(first: 1) { totalCount } warrantiesEnding(withinDays: ${SOON}) { kind date daysLeft item { id name } }
        purchases(first: 5) { nodes { id shop orderedOn total { amount currency } items { name } } } }`,
    );
    return { total: answer.items.totalCount, ending: answer.warrantiesEnding, purchases: answer.purchases.nodes };
  },
  sign: ({ total }) => counted(total, 'item'),
  details: ({ total, ending, purchases }) =>
    facts([[total, 'Things you have']]) +
    rows(
      'Ending soon',
      ending.map(({ kind, daysLeft, item }) =>
        row(
          `/inventory?item=${item.id}`,
          item.name,
          `${kind === 'WARRANTY' ? 'Warranty' : 'Return'} · ${daysLeft === 0 ? 'today' : `in ${counted(daysLeft, 'day')}`}`,
        ),
      ),
    ) +
    rows(
      'Bought last',
      purchases.map(({ id, shop, orderedOn, total: price, items }) =>
        row(
          `/inventory?purchase=${id}`,
          items.map(({ name }) => name).join(', ') || shop,
          [shop, day(orderedOn), price === null ? '' : `${grouped(Number(price.amount))} ${price.currency}`].filter(Boolean).join(' · '),
        ),
      ),
    ),
});

export function inventoryArt(w: number, h: number, F: number) {
  const box = (width: number, height: number, card = '#c68b56') =>
    rect(0, -height, width, height, card, 1) +
    rect(0, -height, width, 1, '#ffffff33') +
    rect(width / 2 - 1.6, -height, 3.2, height * 0.42, '#885332') +
    rect(1.5, -5, 7, 3.7, ivory, 0.4) +
    repeat(4, (i) => rect(2.5 + i * 1.3, -4.5, i === 1 ? 0.9 : 0.5, 2.7, night));
  const bin = (color: string) =>
    rect(0, -10, 19, 10, color, 1.4) +
    rect(-0.5, -12, 20, 3, color, 1) +
    rect(0, -9, 19, 1, '#00000040') +
    rect(6, -7, 7, 4, ivory, 0.6) +
    rect(7, -6, 5, 1, steel);
  const shelf = (x: number) =>
    at(
      x,
      0,
      rect(1, 21, 49, 66, '#232538', 1) +
        path('M3 23L48 86M48 23L3 86', 'none', '#393c50', 2) +
        repeat(2, (i) => rect(i * 48, 20, 3, 70, '#768097', 1) + rect(i * 48, 21, 1, 68, '#9ea6bc') + rect(i * 48 - 1, 87, 5, 3, night, 1)) +
        repeat(3, (i) =>
          at(
            0,
            38 + i * 18,
            rect(0, 0, 51, 4, steel, 1) +
              rect(0, 0, 51, 1.6, '#a4aabe') +
              repeat(2, (j) => dot(1.6 + j * 48, 2, 0.75, night)) +
              rect(20, 1, 11, 2.4, brassLight, 0.5),
          ),
        ),
    );
  const drill =
    path('M1 -13H14V-6H10L11 -2H5L6 -6H1Z', gold) +
    rect(0, -12, 4, 5, '#d07b37', 1) +
    rect(14, -12, 4, 5, night, 1) +
    rect(18, -10, 4, 1.2, steelLight) +
    rect(4, -3, 9, 3, night, 1) +
    path('M6 -11H10M6 -9H9', 'none', '#99643c', 0.8);
  const phones =
    path('M0 -4V-7C0 -16 13 -16 13 -7V-4', 'none', ivory, 2) + repeat(2, (i) => rect(i * 11 - 1, -8, 4, 8, lilac, 1.6) + rect(i * 11, -7, 2, 6, steel, 1));
  const helmet =
    path('M0 -2Q1 -13 12 -11Q18 -10 20 -3L13 -3L9 0Z', '#101420', steelLight, 0.7) +
    path('M5 -8L8 -6M10 -9L13 -7', 'none', '#8894aa', 1.3) +
    path('M13 -3H20', 'none', teal, 1.3);
  const camera =
    rect(3, -12, 6, 3, night, 1) +
    rect(0, -10, 16, 10, '#a6b0bd', 1.4) +
    rect(0, -7, 16, 6, night) +
    dot(8, -5, 5, steelLight) +
    dot(8, -5, 3.8, night) +
    dot(7, -6, 1.6, teal) +
    rect(12, -9, 3, 1.5, ivory);
  const tools =
    rect(6, -13, 10, 5, 'none', 1, 'stroke="#aaaabd" stroke-width="1.5"') +
    rect(0, -10, 22, 10, '#b24b44', 1) +
    rect(0, -7, 22, 1.5, night) +
    repeat(2, (i) => rect(4 + 12 * i, -8, 2, 4, brassLight));
  return (
    lampFix(78, F) +
    shelf(7) +
    shelf(98) +
    at(12, 38, drill) +
    at(38, 38, phones) +
    at(12, 56, bin('#528f90')) +
    at(33, 56, helmet) +
    at(12, 74, tools) +
    at(103, 38, box(20, 13)) +
    at(125, 38, box(17, 9, '#d9aa77')) +
    at(103, 56, camera) +
    at(122, 56, bin('#88759d')) +
    at(103, 74, box(13, 10, '#dca571')) +
    at(117, 74, box(11, 12)) +
    at(129, 74, box(14, 9, '#a87250')) +
    at(119, 44, dot(0, 0, 6, '#ffaf3033') + dot(0, 0, 3.8, gold) + txt(0, 2.3, '!', night, 6, 'middle', 800), 'id="stock-alert" opacity="0"') +
    at(
      89,
      84,
      path('M-9 0V-12H-14', 'none', '#b2b9c9', 1.6) +
        rect(-15, -13, 6, 2, night, 1) +
        rect(-10, 0, 21, 3, '#a8b2c5', 1) +
        rect(-9, 0, 19, 1, gold) +
        repeat(2, (i) => dot(i * 14 - 7, 4, 2.4, night) + dot(i * 14 - 7, 4, 1, steelLight)),
      'id="stock-cart"',
    ) +
    at(68, F, person({ shirt: '#ffb07a', walking: true, arm: null, hat: true }), 'id="storekeeper"') +
    at(46, 74, box(16, 11), 'id="stock-box"') +
    path('', 'none', '#ffb07a', 2.5, 'id="stock-arm"') +
    dot(0, 0, 1.3, '#d89969', 'id="stock-hand"') +
    path('', 'none', '#ff444c', 1, 'id="stock-laser"') +
    at(
      0,
      0,
      rect(-1, -4, 2, 5, night, 1) + rect(-2, -6, 7, 3.6, '#323a50', 1) + rect(4, -6, 1.6, 3.6, coral, 0.5) + dot(0, -4, 1.3, steelLight, 'id="stock-led"'),
      'id="stock-reader"',
    )
  );
}

function inventoryDrive(tower: Tower): RoomDrive {
  const room = $('#room-inventory');
  const worker = $('#storekeeper'),
    legs = worker.querySelectorAll('.walking-leg');
  const cart = $('#stock-cart'),
    box = $('#stock-box'),
    arm = $('#stock-arm'),
    hand = $('#stock-hand');
  const reader = $('#stock-reader'),
    laser = $('#stock-laser'),
    led = $('#stock-led'),
    alert = $('#stock-alert');
  let scene = 'idle',
    time = 0,
    ending = false;
  function place(el: Element, x: number, y: number, dir = 1) {
    set(el, 'transform', `translate(${x} ${y}) scale(${dir} 1)`);
  }
  function pose(x: number, dir: number, steps: number, hx: number, hy: number) {
    const swing = Math.sin(steps * 2 * Math.PI);
    place(worker, x, 90 - 0.65 * swing * swing, dir);
    legs.forEach((leg, i) => set(leg, 'transform', `rotate(${(i ? 1 : -1) * swing * 26})`));
    set(arm, 'd', `M${x + dir * 2} 74Q${(x + hx) / 2} ${hy + 3} ${hx} ${hy}`);
    place(hand, hx, hy);
  }
  function scan(t: number, x: number, dir: number, steps: number, tx: number, ty: number) {
    const raise = phase(t, 0, 420) - phase(t, 1590, 400);
    const hx = x + dir * 7,
      hy = 78 - raise * 7;
    pose(x, dir, steps, hx, hy);
    const targetY = ty + Math.sin(t * 0.014) * 1.6;
    const angle = ((Math.atan2(targetY - hy + 4, Math.abs(tx - hx)) * 180) / Math.PI) * raise;
    set(reader, 'transform', `translate(${hx} ${hy}) scale(${dir} 1) rotate(${angle} 0 -4)`);
    set(reader, 'opacity', 1);
    const on = t > 420 && t < 1210;
    set(laser, 'd', on ? `M${hx} ${hy - 4}L${tx} ${targetY}` : '');
    set(led, 'fill', t >= 1210 && t < 1900 ? '#62ff97' : steelLight);
    set(led, 'r', t >= 1210 && t < 1900 ? 2.3 : 1.3);
  }
  function inspect(t: number, left: boolean) {
    const walk = phase(t, 0, 1450),
      back = phase(t, 3550, 1450);
    const dir = left ? -1 : 1,
      x = 77 + dir * 13 * (walk - back);
    scan(t - 1450, x, back ? -dir : dir, (walk + back) * 2, left ? 41 : 111, left ? 50 : 51);
  }
  function transfer(t: number, buy: boolean) {
    // The same parcel travels in either direction between shelf and trolley.
    const roll = phase(t, 5450, 2400);
    const carry = phase(t, 2450, 1800);
    const f = buy ? 1 - carry : carry;
    const cx = 100 + roll * 43;
    const bx = 45 + (cx - 45) * f,
      by = 74 + 10 * f + 1.5 * Math.sin(f * Math.PI);
    place(cart, cx, 84);
    place(box, bx - 8, by);
    if (t < 2000) {
      scan(t, 79, buy ? 1 : -1, 0, bx - 3, by - 3);
      return;
    }
    set(reader, 'opacity', 0);
    set(laser, 'd', '');
    const grab = phase(t, 2000, 450),
      release = phase(t, 4250, 720);
    const x = 79 + (56 + 32 * f - 79) * grab * (1 - release) + roll * 43;
    const dir = release > 0.5 || f > 0.5 ? 1 : -1;
    const grip = grab * (1 - release);
    const hx = x + dir * 7;
    pose(
      x,
      dir,
      grab * (buy ? 1 : 2) + carry * 3 + release * (buy ? 2 : 1) + roll * 4,
      hx * (1 - grip) + (x + 0.6 * (bx - x)) * grip,
      78 + (by - 81) * grip - 6 * release,
    );
  }
  function render() {
    if (scene === 'purchase' || scene === 'sold' || scene === 'returned') transfer(time, scene === 'purchase');
    else if (scene === 'update' || scene === 'warranty') inspect(time, false);
    else inspect((time % 11000) - 3000, Math.floor(time / 11000) % 2 === 0);
  }
  function tick(dt: number) {
    if (tower.reduced) return;
    time += dt;
    // What was carried stays where it is for a moment, then the round goes on.
    if (scene !== 'idle' && time >= 7900) return time > 11_000 ? start('idle') : undefined;
    if (scene === 'update' && time >= 5500) return start('idle');
    render();
  }
  function start(next: string) {
    scene = next;
    time = tower.reduced && scene !== 'idle' ? 7900 : 0;
    place(cart, scene === 'idle' || scene === 'update' || scene === 'warranty' ? 118 : 100, 84);
    place(box, 37, 74);
    set(alert, 'opacity', scene === 'warranty' || ending ? 1 : 0);
    render();
  }
  function replay(next: string) {
    tower.show(room);
    start(next);
  }
  start('idle');
  return {
    tick,
    happened: (event) => {
      if (event.routine) return;
      if (event.type === 'inventory.purchase.created') start('purchase');
      if (event.type === 'inventory.item.gone') start('sold');
      if (/^inventory\.(item\.created|purchase\.updated)$/.test(event.type) && scene !== 'purchase') start('update');
    },
    learn({ ending: list }: Stock) {
      ending = list.length > 0;
      set(alert, 'opacity', scene === 'warranty' || ending ? 1 : 0);
    },
    replays: () => ({ choices: stockScenes }),
    replay,
  };
}

/** A storekeeper who checks what is on the shelves. */
export const inventory: RoomDefinition = {
  key: 'inventory',
  name: 'Inventory',
  about: 'Items currently owned, with purchases, receipts and warranties. An amber tag marks an expiring warranty.',
  page: '/inventory',
  seed: 85641661,
  wall: '#424158',
  color: '#ffb07a',
  art: () => inventoryArt,
  routes: [
    event('inventory', 'search', 'Search index update'),
    event('inventory', 'notifier', 'Notification requested'),
    link('Planned', 'Linked memories', 'inventory', 'brain'),
  ],
  reading: stockReading,
  drive: inventoryDrive,
};

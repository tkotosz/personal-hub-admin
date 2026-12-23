import type { RoomDefinition, RoomDrive } from './room.ts';
import { event, link } from './routes.ts';
import { phase as ease } from './motion.ts';
import type { HubEvent } from './demo.ts';
import { $, find, set } from './dom.ts';
import { deskAt, lampFix, person, win } from './figures.ts';
import { at, brass, brassLight, coral, dot, ivory, night, oval, paper, path, rect, repeat, steel, teal, txt } from './svg.ts';
import type { Tower } from './tower.ts';

type Flat = { name: string; x: number; color: string; count: number; action: string };
// Pending means not yet attached to a monthly settlement.
export const billFlats: Flat[] = [
  { name: 'A', x: 20, color: '#51c9bc', count: 4, action: 'settle' },
  { name: 'B', x: 37, color: '#f3b352', count: 3, action: 'settleB' },
  { name: 'C', x: 54, color: '#bc9bff', count: 2, action: 'settleC' },
];
export const billScenes = {
  arrival: 'New bill',
  pending: 'Pending bills',
  ...Object.fromEntries(billFlats.map((f) => [f.action, 'Settle ' + f.name])),
  clear: 'All settled',
};

export function billStack(flat: Flat, count: number) {
  return repeat(Math.min(5, count), (i) =>
    at((i % 2) - 1, -3 * i, rect(-7, -3, 14, 3, i % 2 ? paper : ivory, 0.5) + rect(-6, -2, 8, 0.7, '#b8ab90') + rect(3, -3, 3, 3, flat.color, 0.4)),
  );
}

export function billingArt(w: number, h: number, F: number) {
  const drawer = rect(0, 0, 28, 11, '#6b7798', 1) + rect(10, 5, 8, 1.6, brassLight, 0.5) + rect(2, 2, 8, 3, ivory, 0.4);
  return (
    win(w - 42, 24, 26, 22) +
    lampFix(69, F) +
    at(
      11.5,
      21,
      rect(-1, -1, 53, 33, night, 2) +
        rect(0, 0, 51, 31, '#252939', 1) +
        rect(0, 0, 51, 7, 'url(#copper)', 1) +
        txt(25.5, 5.5, 'JUNE', night, 5, 'middle', 800) +
        repeat(2, (i) => rect(16.7 + i * 17, 9, 0.6, 20, steel)) +
        billFlats
          .map(({ name, color, x }) =>
            at(
              x - 11.5,
              15,
              path('M-7 0L0 -6L7 0H5V6H-5V0Z', color) +
                txt(0, 4, name, night, 6, 'middle', 800) +
                txt(0, 14, '0', ivory, 7.5, 'middle', 700, 'class="flat-count"'),
            ),
          )
          .join(''),
    ) +
    deskAt(12, F - 16, 76) +
    '<g id="bill-pile"></g>' +
    oval(127, F, 19, 1.4, '#00000044') +
    rect(110, 48, 34, 42, '#55607e', 2) +
    rect(110, 48, 34, 2.4, '#ffffff22', 2) +
    at(113, 51, drawer) +
    at(113, 77, drawer) +
    rect(113, 64, 28, 11, night, 1) +
    at(113, 64, drawer, 'id="bill-drawer"') +
    at(82, 74, rect(-1, -8, 2, 7, night) + dot(0, -8, 2.6, coral) + rect(-4, -5, 8, 4, night, 1) + rect(-4, -1, 8, 1, coral), 'id="bill-stamp"') +
    at(94, F, person({ shirt: '#9ee07f', glasses: true, arm: null, walking: true }), 'id="accountant"') +
    at(70, 72, rect(-7, -2, 14, 4, ivory, 0.6) + rect(-5, -1, 6, 0.8, brass) + rect(1, -1.3, 4, 2.6, teal, 0.5, 'id="bill-mark"'), 'id="bill-sheet"') +
    '<g id="bill-bundle"></g>' +
    at(
      86,
      74,
      path('M2 -5Q7 -5 3 -2', 'none', ivory, 1.2) + rect(-3, -6, 6, 6, ivory, 1) + oval(0, -5.7, 2.7, 0.8, '#633824') + rect(-3, -3, 6, 1, teal),
      'id="bill-coffee"',
    ) +
    path('', 'none', '#9ee07f', 2.5, 'id="bill-sleeve"') +
    dot(0, 0, 1.3, '#dd9b70', 'id="bill-hand"')
  );
}

function billingDrive(tower: Tower): RoomDrive {
  const room = $('#room-bills'),
    sign = find(room, '.room-sign');
  const clerk = $('#accountant'),
    legs = clerk.querySelectorAll('.walking-leg');
  const stamp = $('#bill-stamp'),
    sheet = $('#bill-sheet'),
    mark = $('#bill-mark');
  const drawer = $('#bill-drawer'),
    cup = $('#bill-coffee'),
    sleeve = $('#bill-sleeve'),
    hand = $('#bill-hand');
  const bundle = $('#bill-bundle'),
    counts = room.querySelectorAll('.flat-count');
  let pending = billFlats.map((f) => f.count),
    time = 0,
    mode = 'idle',
    selected = false,
    revision = 0,
    flat = 0;
  function show() {
    const total = pending.reduce((sum, n) => sum + n, 0);
    const label = total ? total + ' pending' : 'Settled';
    tower.data.rooms.bills.sign = sign.textContent = label;
    set(sign, 'fill', total ? ivory : '#9ee07f');
    set(room, 'aria-label', 'Billing Department, ' + label + ', ' + summary());
    counts.forEach((el, i) => (el.textContent = String(pending[i])));
    $('#bill-pile').innerHTML = billFlats.map((f, i) => at(f.x, 74, billStack(f, pending[i]))).join('');
  }
  function summary() {
    return billFlats.map((f, i) => `Flat ${f.name} · ${pending[i]}`).join('   /   ');
  }
  function move(el: Element, x: number, y: number, angle = 0) {
    set(el, 'transform', `translate(${x} ${y}) rotate(${angle})`);
  }
  function pose(x: number, dir: number, gripX: number, gripY: number, stride = 0) {
    const swing = Math.sin(stride * Math.PI * 2),
      y = 90 - 0.7 * swing * swing;
    set(clerk, 'transform', `translate(${x} ${y}) scale(${dir} 1)`);
    legs.forEach((leg, i) => set(leg, 'transform', `rotate(${(i ? 1 : -1) * swing * 24})`));
    set(sleeve, 'd', `M${x + dir * 2} ${y - 16}Q${(x + gripX) / 2} ${gripY + 3} ${gripX} ${gripY}`);
    move(hand, gripX, gripY);
  }
  function rest() {
    mode = pending.some(Boolean) ? 'idle' : 'clear';
    time = 0;
    show();
    set(sheet, 'opacity', 0);
    bundle.replaceChildren();
    set(cup, 'opacity', mode === 'clear' ? 1 : 0);
    move(stamp, mode === 'clear' ? 66 : 82, 74);
    move(drawer, 113, 64);
    if (mode === 'clear') coffee();
    else pose(94, -1, 88, 78);
  }
  function coffee() {
    const sip = Math.max(0, Math.sin(time / 850)) ** 2;
    move(cup, 86 + 3 * sip, 74 - 2 * sip, 16 * sip);
    pose(94, -1, 89 + 3 * sip, 72 - sip);
  }
  function arrive(event: HubEvent) {
    if (selected && event.revision !== revision) return;
    flat = pending.indexOf(Math.min(...pending));
    if (tower.reduced) {
      pending[flat]++;
      return rest();
    }
    time = 0;
    mode = 'arrival';
    set(cup, 'opacity', 0);
    move(stamp, 82, 74);
    move(sheet, 70, 72);
    set(sheet, 'opacity', 1);
    set(mark, 'fill', billFlats[flat].color);
    set(mark, 'opacity', 0);
    sign.textContent = 'New bill';
  }
  const phase = (start: number, duration: number) => ease(time, start, duration);
  function receive(previous: number) {
    const approach = phase(0, 1000),
      lift = phase(1050, 450) - phase(2220, 450);
    const press = phase(1600, 180) - phase(1880, 240);
    const sx = 82 - 10 * lift,
      sy = 74 - 7 * lift + 3 * press;
    move(stamp, sx, sy);
    set(mark, 'opacity', time >= 1770 ? 1 : 0);
    const target = billFlats[flat].x;
    const grab = phase(2700, 450),
      walk = phase(3150, 1400),
      back = phase(4930, 1500);
    const x = 94 - 5 * approach - 10 * lift - 10 * grab + (target - 70) * walk + (85 - target) * back;
    const px = 70 + (target - 70) * walk;
    const py = 72 - (Math.min(pending[flat], 5) * 3 + 3) * walk + 3 * phase(4550, 350);
    move(sheet, px, py);
    if (time < 2700) {
      const reach = phase(600, 450);
      pose(x, -1, x - 5 + (sx - x + 5) * reach, 78 + (sy - 86) * reach, approach + lift);
    } else if (time < 4930) {
      pose(x, -1, 82 + (px + 3 - 82) * grab, 66 + (py - 66) * grab, grab + walk * (4 - flat));
    } else {
      if (previous < 4930) {
        pending[flat]++;
        show();
        set(sheet, 'opacity', 0);
      }
      pose(x, 1, x + 6, 78, back * (5 - flat));
    }
    if (time >= 6430) rest();
  }
  function archive(previous: number) {
    const f = billFlats[flat],
      approach = phase(0, 1700),
      walk = phase(2100, 2100);
    const file = phase(4650, 550),
      back = phase(5800, 800);
    const x = 94 + (f.x + 8 - 94) * approach + (94 - f.x) * walk - 8 * back;
    const open = phase(4200, 450) - phase(5250, 500);
    move(drawer, 113 - 8 * open, 64 + 3 * open);
    const py = 74 + 3 * phase(1700, 400) - 4 * file;
    if (previous < 1700 && time >= 1700) {
      bundle.innerHTML = billStack(f, pending[flat]);
      pending[flat] = 0;
      show();
    }
    if (time < 1700) {
      pose(x, -1, x - 7, 78 - 7 * approach, approach * (5 - flat));
    } else if (time < 5250) {
      const turn = phase(1700, 400);
      const px = f.x + 18 * turn + (94 - f.x) * walk + 3 * file;
      set(bundle, 'transform', `translate(${px} ${py}) scale(${1 - 0.24 * turn} ${1 - 0.4 * turn})`);
      set(bundle, 'opacity', 1 - phase(4980, 220));
      pose(x, turn > 0.5 ? 1 : -1, px - 1, py - 3, walk * (7 - flat));
    } else pose(x, back ? -1 : 1, back ? x - 6 : 110, back ? 78 : 72, back);
    if (time >= 6600) rest();
  }
  function tick(dt: number) {
    if (tower.reduced || mode === 'idle') return;
    const previous = time;
    time += dt;
    if (mode === 'clear') coffee();
    if (mode === 'arrival') receive(previous);
    if (mode === 'archive') archive(previous);
  }
  function replay(state: string) {
    tower.show(room);
    selected = true;
    revision++;

    if (state === 'pending') pending = billFlats.map((f) => f.count);
    if (state === 'clear') pending.fill(0);
    rest();
    if (state === 'arrival' && !tower.data.coreDown) {
      tower.hold(8000);
      sign.textContent = 'Incoming';
      set(room, 'aria-label', 'Billing Department, incoming bill');
      tower.spawn({ ...tower.data.events.find((e) => e.type === 'files.file.created')!, revision, previewSpeed: 4 });
    }
    const target = billFlats.findIndex((f) => f.action === state);
    if (target >= 0) {
      flat = target;
      if (!pending[flat]) return;
      if (tower.reduced) {
        pending[flat] = 0;
        rest();
      } else mode = 'archive';
    }
  }
  /** What can be replayed now, by the name `replay` takes. */
  function scenes() {
    return Object.fromEntries(
      Object.entries(billScenes).filter(([id]) => {
        if (id === 'arrival') return !tower.data.coreDown;
        const target = billFlats.findIndex((f) => f.action === id);
        return target < 0 || pending[target] > 0;
      }),
    );
  }
  rest();
  return {
    tick,
    arrive,
    busy: (event) => selected && event.to.includes('bills'),
    replays: () => ({ note: `June · ${summary()}`, heading: 'Preview billing · simulated', choices: scenes() }),
    replay,
  };
}

/** An accountant who puts each bill on the pile of its flat. */
export const bills: RoomDefinition = {
  key: 'bills',
  name: 'Billing Department',
  about: 'Bills are paid automatically. Pending bills are waiting to be attached to a monthly settlement for their flat.',
  page: '/bills',
  seed: 715575438,
  nameSize: 8.1,
  color: '#9ee07f',
  art: () => billingArt,
  routes: [
    event('files', 'bills', 'File created or moved'),
    event('bills', 'search', 'Search index update'),
    event('bills', 'notifier', 'Notification requested'),
    link('Planned', 'Linked memories', 'bills', 'brain'),
  ],
  drive: billingDrive,
};

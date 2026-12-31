import { when } from '@tkotosz/adventure-kit/words';
import { counted, reading, row, rows } from './reading.ts';
import type { RoomDefinition, RoomDrive } from './room.ts';
import { event, link } from './routes.ts';
import { phase as ease } from './motion.ts';
import { $, find, set } from './dom.ts';
import { deskAt, lampFix, person, win } from './figures.ts';
import { at, brass, brassLight, coral, dot, escaped, ivory, night, oval, paper, path, rect, repeat, steel, teal, txt } from './svg.ts';
import type { Tower } from './tower.ts';

type Property = { id: string; name: string };
type BillRow = { id: string; label: string | null; provider: string | null; propertyName: string | null; reason: string | null; createdAt: string };
type Books = {
  /** The flats, with how many of their bills are not in a statement yet. */
  flats: (Property & { count: number })[];
  unassigned: { totalCount: number; nodes: BillRow[] };
  unreadable: { totalCount: number; nodes: BillRow[] };
  drafts: { totalCount: number; nodes: { id: string; propertyName: string | null; month: string }[] };
  latest: BillRow[];
};
const billRow = ({ id, label, provider, propertyName, reason, createdAt }: BillRow) =>
  row(`/bills?bill=${id}`, label ?? provider ?? 'Not read', [propertyName, reason, when(createdAt)].filter(Boolean).join(' · '));

const booksReading = reading<Books>({
  needs: ['properties', 'bills', 'statements'],
  async load(ask) {
    const { properties } = await ask<{ properties: Property[] }>('query BaseFlats { properties { id name } }');
    const BILLS = '{ totalCount nodes { id label provider propertyName reason createdAt } }';
    type Count = { totalCount: number };
    const answer = await ask<Record<string, Count> & Pick<Books, 'unassigned' | 'unreadable' | 'drafts'> & { latest: { nodes: BillRow[] } }>(
      `query BaseBills${properties.length > 0 ? `(${properties.map((_, i) => `$p${i}: ID!`).join(', ')})` : ''} {
        ${properties.map((_, i) => `p${i}: bills(first: 1, filter: { propertyId: $p${i}, inStatement: false }) { totalCount }`).join(' ')}
        unassigned: bills(first: 5, filter: { state: UNASSIGNED }) ${BILLS} unreadable: bills(first: 5, filter: { state: UNREADABLE }) ${BILLS}
        latest: bills(first: 5) ${BILLS} drafts: statements(first: 5, filter: { status: DRAFT }) { totalCount nodes { id propertyName month } } }`,
      Object.fromEntries(properties.map(({ id }, i) => [`p${i}`, id])),
    );
    const { unassigned, unreadable, drafts, latest } = answer;
    return { flats: properties.map((flat, i) => ({ ...flat, count: answer[`p${i}`].totalCount })), unassigned, unreadable, drafts, latest: latest.nodes };
  },
  sign({ flats }) {
    const total = flats.reduce((sum, { count }) => sum + count, 0);
    return total > 0 ? `${total} pending` : 'Settled';
  },
  trouble({ unassigned, unreadable }) {
    const list = [
      ...(unreadable.totalCount > 0 ? [`${counted(unreadable.totalCount, 'bill')} could not be read.`] : []),
      ...(unassigned.totalCount > 0 ? [`${counted(unassigned.totalCount, 'bill')} of no flat yet.`] : []),
    ];
    return list.length > 0 ? { lamp: 'warn', why: list.join(' ') } : null;
  },
  details: ({ flats, unassigned, unreadable, drafts, latest }) =>
    rows('Needs you', [...unreadable.nodes, ...unassigned.nodes].map(billRow)) +
    rows(
      'Not in a statement yet',
      flats.map(({ name, count }) => row('/bills?tab=bills', name, counted(count, 'bill'))),
    ) +
    rows(
      'Draft statements',
      drafts.nodes.map(({ id, propertyName, month }) => row(`/bills?statement=${id}`, propertyName ?? 'Statement', month)),
    ) +
    rows('Came last', latest.map(billRow)),
});

/** The board and the desk have room for this many flats. The details list them all. */
const ROOM_FOR = 3;
const PLACES = [[37], [28, 46], [20, 37, 54]];
const COLORS = ['#51c9bc', '#f3b352', '#bc9bff'];
type Flat = { id: string; letter: string; x: number; color: string };
export function flatsOf(all: Property[]): Flat[] {
  const shown = all.slice(0, ROOM_FOR);
  const taken = new Set<string>();
  return shown.map(({ id, name }, i) => {
    const letters = [...name.toUpperCase()].filter((letter) => /[\p{L}\p{N}]/u.test(letter));
    const letter = letters.find((one) => !taken.has(one)) ?? String(i + 1);
    taken.add(letter);
    return { id, letter, x: PLACES[shown.length - 1][i], color: COLORS[i] };
  });
}
const thisMonth = () => new Date().toLocaleDateString('en-GB', { timeZone: 'Europe/Budapest', month: 'long' }).toUpperCase();

export function billStack(flat: Flat, count: number) {
  return repeat(Math.min(5, count), (i) =>
    at((i % 2) - 1, -3 * i, rect(-7, -3, 14, 3, i % 2 ? paper : ivory, 0.5) + rect(-6, -2, 8, 0.7, '#b8ab90') + rect(3, -3, 3, 3, flat.color, 0.4)),
  );
}

/** The houses on the board, with how many bills of each are on the desk. */
const houses = (flats: Flat[], pending: number[]) =>
  repeat(Math.max(0, flats.length - 1), (i) => rect((flats[i].x + flats[i + 1].x) / 2 - 11.8, 9, 0.6, 20, steel)) +
  flats
    .map(({ letter, color, x }, i) =>
      at(
        x - 11.5,
        15,
        path('M-7 0L0 -6L7 0H5V6H-5V0Z', color) +
          txt(0, 4, escaped(letter), night, 6, 'middle', 800) +
          txt(0, 14, String(pending[i]), ivory, 7.5, 'middle', 700),
      ),
    )
    .join('');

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
        txt(25.5, 5.5, '', night, 5, 'middle', 800, 'id="bill-month"') +
        '<g id="bill-flats"></g>',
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
  const bundle = $('#bill-bundle');
  let flats: Flat[] = [],
    /** What is on the desk of each flat, and what the hub says there is. */
    pending: number[] = [],
    books: Books | null = null,
    time = 0,
    mode = 'idle',
    /** Seconds until what was only acted out is put right again. */
    pretending = 0,
    flat = 0;
  function show() {
    const isSettled = books !== null && !pending.some(Boolean);
    set(sign, 'fill', isSettled ? '#9ee07f' : ivory);
    $('#bill-month').textContent = thisMonth();
    $('#bill-flats').innerHTML = houses(flats, pending);
    $('#bill-pile').innerHTML = flats.map((f, i) => at(f.x, 74, billStack(f, pending[i]))).join('');
  }
  /** Puts on the desk what the hub says. */
  function putRight() {
    if (books === null) return;
    flats = flatsOf(books.flats);
    pending = flats.map((_, i) => books!.flats[i].count);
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
    if (pretending <= 0) putRight();
    mode = books === null || pending.some(Boolean) ? 'idle' : 'clear';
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
  /** The bills of a flat; the first one stands for those of a flat that is not on the board. */
  const placeOf = (property: string | undefined) =>
    Math.max(
      0,
      flats.findIndex(({ id }) => id === property),
    );
  function arrive(property: string | undefined) {
    if (flats.length === 0) return;
    flat = placeOf(property);
    if (tower.reduced) return rest();
    time = 0;
    mode = 'arrival';
    set(cup, 'opacity', 0);
    move(stamp, 82, 74);
    move(sheet, 70, 72);
    set(sheet, 'opacity', 1);
    set(mark, 'fill', flats[flat].color);
    set(mark, 'opacity', 0);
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
    const target = flats[flat].x;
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
    const f = flats[flat],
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
    if (pretending > 0) {
      pretending -= dt / 1000;
      if (pretending <= 0 && (mode === 'idle' || mode === 'clear')) rest();
    }
    if (tower.reduced || mode === 'idle') return;
    const previous = time;
    time += dt;
    if (mode === 'clear') coffee();
    if (mode === 'arrival') receive(previous);
    if (mode === 'archive') archive(previous);
  }
  /** Takes a flat's bills to the drawer. */
  function settle(property: string | undefined) {
    if (flats.length === 0) return;
    flat = placeOf(property);
    if (!pending[flat] || tower.reduced) return rest();
    time = 0;
    mode = 'archive';
  }
  function replay(state: string) {
    tower.show(room);
    // The desk is as the hub says again a while after what was only acted out.
    pretending = 25;
    if (state === 'arrival') return arrive(flats[0]?.id);
    if (state === 'clear') {
      pending.fill(0);
      return rest();
    }
    settle(state);
  }
  /** What can be replayed now, by the name `replay` takes. */
  function scenes() {
    if (flats.length === 0) return {};
    const settled = flats.flatMap(({ id, letter }, i) => (pending[i] > 0 ? [[id, `Settle ${letter}`]] : []));
    return { arrival: 'New bill', ...Object.fromEntries(settled), clear: 'All settled' };
  }
  rest();
  return {
    tick,
    learn(known: Books) {
      books = known;
      if ((mode === 'idle' || mode === 'clear') && pretending <= 0) rest();
    },
    happened: ({ type, property }) => {
      if (mode === 'arrival' || mode === 'archive') return;
      if (type === 'bills.bill.imported' || type === 'bills.bill.assigned') arrive(property);
      if (type === 'bills.statement.created' || type === 'bills.statement.sent') settle(property);
    },
    replays: () => (flats.length === 0 ? null : { choices: scenes() }),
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
  reading: booksReading,
  drive: billingDrive,
};

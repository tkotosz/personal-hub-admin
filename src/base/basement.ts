import type { Entry, HubEvent, RoomKey, TowerData } from './data.ts';
import { $, set } from './dom.ts';
import { lampFix, person } from './figures.ts';
import { MACHINES, machineX } from './layout.ts';
import { alarmOf, labelOf, lampOf, openable } from './room.ts';
import { at, brassLight, coral, dot, escaped, gold, ivory, lilac, night, oval, paper, path, rand, rect, repeat, steel, steelLight, teal, txt } from './svg.ts';
import type { Tower } from './tower.ts';

const DOOR = { x: -17, y: 18, width: 34, height: 42 };

/** Files: a safe. Its door hangs on the left; behind it lie the files. */
function vault(metal: string, bronze: string) {
  const folder = (x: number, height: number, color: string) => rect(x, 36 - height, 4.4, height, color, 0.8) + rect(x + 1, 38.5 - height, 2.4, 3, paper, 0.4);
  const inside =
    rect(DOOR.x, DOOR.y, DOOR.width, DOOR.height, '#2a1f2b', 1.5) +
    rect(DOOR.x + 1.5, DOOR.y + 1, DOOR.width - 3, DOOR.height - 2, '#ffcf7a', 1, 'opacity=".28"') +
    [coral, teal, gold, lilac, '#7fb2f0', coral].map((color, i) => folder(-15 + i * 5, [13, 15, 12, 14, 13, 15][i], color)).join('') +
    rect(DOOR.x, 36, DOOR.width, 2, brassLight) +
    // a photo leaning on the wall, and a pile of papers
    rect(-14, 43, 13, 15, ivory, 0.8) +
    rect(-12.5, 44.5, 10, 9, '#63a9d8') +
    path('M-12.5 53.5l3.5 -4.5 2.5 2.5 2 -2 2 4z', '#3d6d58') +
    dot(-5.3, 46.8, 1.3, gold) +
    repeat(5, (i) => rect(2 + (i % 2), 55.2 - i * 2.6, 12, 2.1, i % 2 ? paper : ivory, 0.4)) +
    rect(DOOR.x + 2, 57.6, DOOR.width - 4, 1.8, brassLight);
  const wheel =
    dot(0, 0, 3.4, night) +
    repeat(3, (i) => `<g transform="rotate(${120 * i})">` + rect(-1.3, -9.5, 2.6, 9.5, bronze, 1) + dot(0, -9.8, 2, gold) + '</g>') +
    dot(0, 0, 2.6, metal);
  const dial =
    dot(0, 0, 1.2, coral) +
    repeat(12, (i) => `<g transform="rotate(${30 * i})">` + rect(-0.35, -5.7, 0.7, i % 3 ? 1.3 : 2.2, night) + '</g>') +
    path('M0 0V-3', 'none', coral, 1.2);
  const door =
    '<g id="vault-bolts">' +
    repeat(3, (i) => rect(31, 7 + i * 12.5, 6, 3.6, bronze, 1)) +
    '</g>' +
    rect(0, 0, DOOR.width, DOOR.height, night, 2) +
    rect(0.7, 0.7, DOOR.width - 1.4, DOOR.height - 1.4, '#8f9ab5', 1.6) +
    rect(0.7, 0.7, DOOR.width - 1.4, 1.2, '#d8deec', 0.6) +
    rect(3.5, 3.5, DOOR.width - 7, DOOR.height - 7, '#6f7a96', 1.4) +
    rect(3.5, 3.5, DOOR.width - 7, 1, '#4b5470', 0.5) +
    at(17, 11.8, dot(0, 0, 7.4, night) + dot(0, 0, 6.4, ivory) + `<g id="vault-dial">${dial}</g>`) +
    at(17, 29.5, `<g id="vault-lock">${wheel}</g>`);
  return (
    rect(-20, 63, 7, 4, night, 1) +
    rect(13, 63, 7, 4, night, 1) +
    rect(-22.5, 13.5, 45, 51, night, 3) +
    rect(-21.5, 14.5, 43, 49, metal, 2.5) +
    inside +
    at(DOOR.x, DOOR.y, `<g id="vault-door">${door}</g>`) +
    [22, 48].map((y) => rect(-20.5, y, 4.5, 8, night, 1) + rect(-20, y + 0.6, 3.4, 6.8, bronze, 1)).join('')
  );
}

/** A ticket with a link on it: whoever has it gets the file. */
const ticket =
  path('M-14 0H14V6.5a2.2 2.2 0 0 0 0 4.4V18H-14V10.9a2.2 2.2 0 0 0 0 -4.4Z', ivory, night, 0.8) +
  `<g transform="translate(0 9) rotate(-35)" fill="none" stroke="#14907f" stroke-width="2.3">` +
  '<rect x="-9.2" y="-3" width="10.4" height="6" rx="3"/><rect x="-1.2" y="-3" width="10.4" height="6" rx="3"/></g>';

/** Shares: prints tickets for the world outside. */
function linkMachine(metal: string, bronze: string) {
  return (
    rect(-21, 14, 42, 26, night, 3) +
    rect(-19.5, 15.5, 39, 23, '#123446', 2) +
    dot(0, 27, 10, '#1f6f8f') +
    `<g fill="none" stroke="#8ff0e4" stroke-width="1"><circle cy="27" r="10"/>` +
    repeat(3, (i) => `<ellipse class="meridian" cy="27" rx="${[0, 5, 8.6][i]}" ry="10"/>`) +
    '<path d="M-10 27H10M-8.5 21.8H8.5M-8.5 32.2H8.5"/></g>' +
    [
      [-15, 21],
      [15.5, 24],
      [-14.5, 33],
      [14.5, 34],
    ]
      .map(([x, y]) => dot(x, y, 1.3, gold, 'class="tw"'))
      .join('') +
    // the ticket shows below the slot and disappears into the tray
    rect(-18, 43, 36, 24, '#1b2531', 2) +
    `<svg x="-18" y="45" width="36" height="19" overflow="hidden"><g transform="translate(18 0)"><g id="share-ticket">${ticket}</g></g></svg>` +
    rect(-20, 41, 40, 5, bronze, 1.5) +
    rect(-16, 43.6, 32, 1.6, night, 0.8) +
    rect(-20, 63, 40, 5.5, metal, 1.5)
  );
}

export function basementRoom(data: TowerData, ground: number) {
  const metal = 'url(#socketSteel)',
    bronze = 'url(#copper)';
  const room = (key: RoomKey) => openable(key, labelOf(data, key));
  let s =
    rect(0, 0, 320, 144, '#312635') +
    repeat(14, (row) =>
      repeat(19, (i) => rect(1 + i * 16 + (row % 2) * 8, 28 + row * 8, 15.2, 7.2, ['#573d42', '#604347', '#533b42', '#49363e'][rand(4)], 1)),
    ) +
    rect(0, 30, 320, 109, '#14132755') +
    rect(0, 137, 320, 7, steel) +
    rect(0, 137, 320, 1.3, steelLight);
  for (const x of [6, 70, 130, 190, 250, 314]) {
    s +=
      rect(x - 4, 30, 8, 107, '#484453') + rect(x - 4, 30, 1, 107, '#766574') + rect(x - 5, 126, 10, 11, 'url(#shell)', 1) + rect(x - 5, 40, 10, 9, steel, 1);
    if (x > 6 && x < 314) s += lampFix(x, 137, 48);
  }
  s += at(
    6,
    4,
    rect(0, 0, 308, 26, night, 3) +
      rect(1, 1, 306, 24, metal, 2) +
      rect(3, 3, 302, 20, '#101724', 2) +
      rect(5, 5, 50, 16, bronze, 1.5) +
      txt(30, 16, 'JOURNAL', night, 8, 'middle', 900) +
      txt(62, 16, '', gold, 8, 'start', 700, 'id="journal-clock"') +
      '<svg x="107" y="4" width="195" height="18" overflow="hidden">' +
      txt(0, 12, '', ivory, 9, 'start', 600, 'id="journal-line"') +
      '</svg>' +
      alarmOf(0, 0, 308, 26, 3) +
      lampOf(data, 'journal', 302, 4.5, 1.6) +
      rect(0, 0, 308, 26, 'transparent', 3, 'class="hit"'),
    room('journal'),
  );

  // The return pipe runs behind the vault, out through the foundation.
  s +=
    rect(0, 116, 106, 13, night, 4) +
    rect(0, 118, 104, 9, metal) +
    '<svg x="0" y="119" width="100" height="7" overflow="hidden">' +
    rect(0, 0, 100, 7, '#213a4a') +
    rect(0, 1, 11, 5, ivory, 2, 'id="outbound-capsule"') +
    '</svg>' +
    repeat(3, (i) => rect(3 + i * 31, 116, 4, 13, bronze, 1));
  const rotor = (radius: number, id: string) =>
    `<g id="${id}">` +
    repeat(5, (i) => `<g transform="rotate(${72 * i})">` + rect(-1.3, -radius, 2.6, radius, bronze, 1) + '</g>') +
    dot(0, 0, 3, metal) +
    '</g>';
  const panels: Record<(typeof MACHINES)[number], string> = {
    files: vault(metal, bronze),
    shares: linkMachine(metal, bronze),
    search:
      rect(-23, 14, 46, 54, '#613d33', 1) +
      repeat(12, (i) =>
        at(
          -21 + (i % 3) * 14,
          16 + Math.floor(i / 3) * 12.6,
          rect(0, 0, 13, 12, night, 1) +
            '<g class="index-card">' +
            rect(0, 0, 13, 11.3, '#ae734c', 1) +
            rect(1, 1, 11, 1, '#eab16e') +
            rect(3, 3, 7, 3, paper, 0.5) +
            rect(4, 7, 5, 2, '#573733', 1) +
            '</g>',
        ),
      ) +
      '<g id="catalog-scan">' +
      rect(-24, -3, 48, 6, '#71fff52a') +
      rect(-22, 0, 44, 1, teal) +
      rect(-25, -3, 4, 7, metal, 1) +
      rect(21, -3, 4, 7, metal, 1) +
      '</g>',
    preferences:
      repeat(3, (i) =>
        at(
          -14 + 14 * i,
          26,
          dot(0, 0, 6.5, night) + dot(0, 0, 5, metal) + path(`M0 0l${4 * i - 4} -4`, 'none', night, 1.6) + dot(0, -9, 1.6, [gold, teal, coral][i]),
        ),
      ) +
      repeat(8, (i) =>
        at(
          -16.5 + 11 * (i % 4),
          42 + Math.floor(i / 4) * 16,
          rect(-4, -6, 8, 13, night, 2) +
            rect(-3, -4, 6, 9, steel, 1) +
            rect(-3, i % 3 ? -4 : 1, 6, 4, i % 3 ? teal : gold, 1) +
            dot(0, 9, 1.2, i % 3 ? teal : gold),
        ),
      ),
    backups:
      path('M-11 16H11A9 9 0 0 1 11 34H-11A9 9 0 0 1 -11 16Z', night, steelLight, 1) +
      repeat(2, (i) => at(i * 22 - 11, 25, dot(0, 0, 8, steel) + rotor(7, 'tape-' + i))) +
      repeat(4, (i) =>
        at(-21, 37 + i * 8, rect(0, 0, 42, 7, night, 1) + dot(4, 3.5, 1.5, teal, 'class="tw"') + repeat(7, (j) => rect(9 + j * 3, 2, 1.6, 3, steel, 1))),
      ) +
      path('M9 55V51a4 4 0 0 1 8 0v4', 'none', gold, 2) +
      rect(6, 54, 14, 10, bronze, 2) +
      dot(13, 59, 1.6, night),
  };
  MACHINES.forEach((key, i) => {
    const x = machineX(i) - 20;
    s += at(
      x,
      60,
      oval(0, 76, 27, 2, '#0006') +
        rect(-23, 67, 46, 9, metal, 1) +
        rect(-26, 0, 52, 72, night, 3) +
        rect(-25, 1, 50, 69, ['#434d65', '#31404c', '#81513b', '#444862', '#35394d'][i], 2) +
        rect(-24, 2, 48, 10, bronze, 1) +
        txt(0, 9.5, data.rooms[key].name, night, key === 'preferences' ? 6.7 : 8, 'middle', 800) +
        panels[key] +
        rect(-21, 69.6, 42, 5.6, night, 1) +
        alarmOf(-26, 0, 52, 76, 3) +
        lampOf(data, key, -17.5, 72.4, 1.5) +
        txt(1.5, 74.3, escaped(data.rooms[key].sign), '#ffdf9a', 5, 'middle', 700, `data-sign="${key}" data-fit="32" data-size="5"`) +
        rect(-27, -1, 54, 78, 'transparent', 2, 'class="hit"'),
      room(key),
    );
  });
  const worker =
    person({ hat: true, shirt: '#3989c6', walking: true, arm: false }) +
    path('M2 -16L5 -12L9 -14', 'none', '#3989c6', 3) +
    '<g id="torch">' +
    path('M12 -16L34 -28V-10L12 -13Z', '#fff2b644') +
    rect(7, -16, 6, 3, night, 1) +
    rect(12, -17, 2, 5, gold, 1) +
    '</g>';
  s +=
    '<g pointer-events="none">' + repeat(4, (i) => dot(0, 0, 2 + i * 0.4, '#fff9ec', `class="pipe-steam" opacity="0"`)) + `<g id="caretaker">${worker}</g></g>`;
  return at(20, ground + 6, s, 'id="basement"');
}

/** The safe is opened, closed, and its dial turned once in this many seconds. */
const SAFE = 12;
const TICKET = 5;

export function basementDrive(tower: Tower) {
  const line = $<SVGTextElement>('#journal-line'),
    worker = $('#caretaker'),
    slip = $('#share-ticket');
  const legs = worker.querySelectorAll('.walking-leg'),
    cards = document.querySelectorAll('.index-card');
  const meridians = document.querySelectorAll('.meridian');
  const steam = document.querySelectorAll('.pipe-steam');
  let time = 0,
    last: Entry | undefined,
    age = 0,
    /** Seconds into what the safe and the printer do; at their ends they rest. */
    safe = SAFE,
    ticket = TICKET,
    /** Seconds the search has left to look around, and where its light is. */
    scanning = 0,
    sweep = 0;
  /** A file was stored, a link was made, something was indexed. */
  function happened({ type, from }: HubEvent) {
    if (type === 'files.file.created' && safe >= SAFE) safe = 0;
    if (type === 'shares.share.created') ticket = 0;
    if (type.includes('.searchDocument.') || from === 'search') scanning = 6;
  }
  function tick(dt: number) {
    const event = tower.journal.at(-1);
    if (event !== undefined && event !== last) {
      last = event;
      age = 0;
      $('#journal-clock').textContent = event.time;
      line.textContent = event.text;
      set(line, 'fill', event.failed ? coral : /sent|updated|finished|created|archived|imported|completed|saved/i.test(event.type) ? teal : ivory);
      set(line, 'font-size', 9);
      // A long one gets smaller letters, down to where they can still be read.
      set(line, 'font-size', Math.max(5.5, Math.min(9, 1730 / line.getComputedTextLength())));
    }
    age += dt;
    if (age <= 200 + dt) set(line, 'y', 12 + (tower.reduced ? 0 : Math.max(0, 14 - age / 14)));
    if (tower.reduced && dt) return;
    const s = dt / 1000;
    time += s;
    safe = Math.min(SAFE, safe + s);
    ticket = Math.min(TICKET, ticket + s);
    scanning = Math.max(0, scanning - s);
    const t = time;
    // The safe: dial, wheel, door open for a while, and the same way back.
    const between = (from: number, to: number) => {
      const u = Math.min(1, Math.max(0, (safe - from) / (to - from)));
      return u * u * (3 - 2 * u);
    };
    const unlocked = between(3, 4) - between(9.4, 10.4);
    const open = between(4.1, 5.2) - between(8.2, 9.2);
    set($('#vault-dial'), 'transform', `rotate(${230 * between(1, 1.8) - 330 * between(1.9, 2.8) + 100 * between(10.5, 11.5)})`);
    set($('#vault-lock'), 'transform', `rotate(${240 * unlocked})`);
    set($('#vault-bolts'), 'transform', `translate(${-4 * unlocked} 0)`);
    set($('#vault-door'), 'transform', `skewY(${9 * Math.sin(open * Math.PI * 0.5)}) scale(${1 - 0.84 * open} 1)`);
    for (const i of [0, 1]) set($('#tape-' + i), 'transform', `rotate(${t * 90})`);
    // A ticket is printed, rests, and drops through the tray into the pipe.
    const phase = ticket;
    set(slip, 'transform', `translate(0 ${phase < 3 ? Math.min(0, -19 + phase * 24) : Math.min(24, (phase - 3) ** 2 * 90)})`);
    meridians.forEach((line, i) => set(line, 'rx', Math.abs(10 * Math.sin(((t * 0.35 + i / 3) % 1) * Math.PI - Math.PI / 2))));
    set($('#outbound-capsule'), 'x', 100 - (phase - 3.65) * 90);
    sweep += scanning > 0 ? s : 0;
    set($('#catalog-scan'), 'transform', `translate(0 ${41 + 24 * Math.sin(sweep)})`);
    set($('#catalog-scan'), 'opacity', scanning > 0 ? 1 : 0.35);
    cards.forEach((card, i) =>
      set(card, 'transform', `translate(0 ${scanning > 0 && (Math.floor(sweep / 2) * 5) % 12 === i ? 3 * Math.sin(((sweep % 2) * Math.PI) / 2) : 0})`),
    );
    steam.forEach((p, i) => {
      const u = Math.max(0, 1 - ((t % 8) - i * 0.22) / 1.8);
      set(p, 'opacity', u < 1 ? u * 0.38 : 0);
      set(p, 'transform', `translate(${5 + Math.sin(t * 4 + i) * 2} ${87 + 29 * u})`);
    });
    // Stop in the gaps and aim the light into each adjacent cabinet.
    const cycle = (t + 4) % 40,
      dir = cycle < 20 ? 1 : -1,
      leg = cycle % 20;
    const progress = Math.min(1, (leg % 4) / 2.6);
    const distance = Math.floor(leg / 4) + progress;
    const x = dir === 1 ? 10 + distance * 60 : 310 - distance * 60;
    set(worker, 'transform', `translate(${x} 137) scale(${dir} 1)`);
    legs.forEach((el, i) => set(el, 'transform', `rotate(${(i ? 24 : -24) * Math.sin(progress * 8 * Math.PI)})`));
    set($('#torch'), 'transform', `rotate(${-15 + 14 * Math.sin(t * 3)} 9 -14)`);
  }
  tick(0);
  /** Acts out what an event would do, and shows it. */
  function act(type: string) {
    const from = type.split('.')[0];
    tower.show($('#room-' + from));
    happened({ type, from, to: [], text: '', simulated: true });
  }
  return { tick, happened, act };
}

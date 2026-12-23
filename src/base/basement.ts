import type { Entry, RoomKey, TowerData } from './demo.ts';
import { $, set } from './dom.ts';
import { lampFix, person } from './figures.ts';
import { MACHINES, machineX } from './layout.ts';
import { openable } from './room.ts';
import { at, brass, coral, dot, gold, ivory, night, oval, paper, path, rand, rect, repeat, steel, steelLight, teal, txt } from './svg.ts';
import type { Tower } from './tower.ts';

export function basementRoom(data: TowerData, ground: number) {
  const metal = 'url(#socketSteel)',
    bronze = 'url(#copper)';
  const room = (key: RoomKey) => openable(key, data.rooms[key].name);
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
    files:
      rect(-22, 14, 44, 44, metal, 4) +
      dot(0, 36, 20, night) +
      dot(0, 36, 18, '#808ba4') +
      repeat(12, (i) => dot(Math.sin((i * Math.PI) / 6) * 16, 36 + Math.cos((i * Math.PI) / 6) * 16, 1, steel)) +
      dot(0, 36, 14, steel) +
      dot(0, 36, 11, night) +
      at(0, 36, rotor(12, 'vault-lock')) +
      rect(-14, 60, 28, 5, night, 1) +
      rect(-9, 62, 18, 6, paper, 0.6) +
      rect(-6, 64, 12, 0.8, brass),
    shares:
      rect(-12, 14, 24, 47, night, 5) +
      rect(-9, 15, 18, 46, '#275364', 3) +
      rect(-7, 16, 3, 43, '#92f3f442', 1) +
      rect(-15, 14, 30, 6, bronze, 1) +
      '<g id="dispatch-shell">' +
      rect(-7, 0, 14, 20, ivory, 4) +
      rect(-7, 2, 14, 4, coral, 1) +
      rect(-7, 14, 14, 4, coral, 1) +
      rect(-4, 8, 8, 4, steel, 1) +
      '</g>' +
      rect(-18, 53, 36, 16, metal, 2) +
      rect(-15, 55, 30, 11, night, 1) +
      repeat(3, (i) => path(`M${-6 + i * 7} 57l-4 3.5 4 3.5`, 'none', teal, 1.7)),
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

export function basementDrive(tower: Tower) {
  const line = $<SVGTextElement>('#journal-line'),
    worker = $('#caretaker'),
    shell = $('#dispatch-shell');
  const legs = worker.querySelectorAll('.walking-leg'),
    cards = document.querySelectorAll('.index-card');
  const steam = document.querySelectorAll('.pipe-steam');
  let time = 0,
    last: Entry | undefined,
    age = 0;
  function tick(dt: number) {
    const event = tower.journal.at(-1)!;
    if (event !== last) {
      last = event;
      age = 0;
      $('#journal-clock').textContent = event.time;
      line.textContent = event.text;
      set(
        line,
        'fill',
        /fail|offline|refused|error|down/i.test(event.text)
          ? coral
          : /sent|updated|finished|created|archived|imported|completed|saved/i.test(event.text + ' ' + event.type)
            ? teal
            : ivory,
      );
      set(line, 'font-size', 9);
      set(line, 'font-size', Math.min(9, 1730 / line.getComputedTextLength()));
    }
    age += dt;
    if (age <= 200 + dt) set(line, 'y', 12 + (tower.reduced ? 0 : Math.max(0, 14 - age / 14)));
    if (tower.reduced && dt) return;
    time += dt / 1000;
    const t = time;
    set($('#vault-lock'), 'transform', `rotate(${45 * Math.sin(t * 0.8)})`);
    for (const i of [0, 1]) set($('#tape-' + i), 'transform', `rotate(${t * 90})`);
    const phase = (t + 1) % 5;
    set(shell, 'transform', `translate(0 ${24 + Math.min(30, Math.max(0, phase - 3) * 45)})`);
    set(shell, 'opacity', Math.min(1, phase * 4));
    set($('#outbound-capsule'), 'x', 100 - (phase - 3.65) * 90);
    set($('#catalog-scan'), 'transform', `translate(0 ${41 + 24 * Math.sin(t)})`);
    cards.forEach((card, i) => set(card, 'transform', `translate(0 ${(Math.floor(t / 2) * 5) % 12 === i ? 3 * Math.sin(((t % 2) * Math.PI) / 2) : 0})`));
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
  return tick;
}

import { when } from '@tkotosz/adventure-kit/words';
import { facts, reading, row, rows } from './reading.ts';
import type { RoomDefinition, RoomDrive } from './room.ts';
import { event, link } from './routes.ts';
import { $, find, set } from './dom.ts';
import { clockFace, lampFix, terminal, wire } from './figures.ts';
import { at, brassLight, cls, coral, dot, escaped, gold, ivory, lilac, night, path, rect, repeat, steelLight, teal } from './svg.ts';
import type { Tower } from './tower.ts';

// Mailroom cutaway. Coordinates are local to the half-width room.
export function envelope(color: string, scale = 1) {
  return (
    `<g transform="scale(${scale})">` +
    rect(-7, -4.5, 14, 9, '#fff1ce', 0.8, 'stroke="#754932" stroke-width=".6"') +
    path('M-7 -4L0 1L7 -4M-7 4L-2 0M7 4L2 0', 'none', '#c69365', 0.65) +
    rect(2.5, -4, 3.8, 2.5, color, 0.3) +
    '</g>'
  );
}

export function mailroomArt(w: number, h: number, F: number) {
  const wood = '#693b30',
    trim = '#d39761';
  const letters = [teal, gold, coral, lilac];
  // Paneled wall, brass clock and framed winged letter.
  let s =
    rect(3, 16, w - 6, F - 16, '#50323a') +
    repeat(14, (i) => rect(5 + i * 10.6, 17, 9.7, 48, '#633f41')) +
    rect(3, 62, w - 6, 3, wood) +
    rect(3, 62, w - 6, 0.8, trim) +
    dot(21, 30, 11.5, 'url(#copper)') +
    clockFace(21, 30, 9) +
    rect(64, 22, 32, 21, 'url(#copper)', 1) +
    rect(66, 24, 28, 17, '#243346', 1) +
    repeat(3, (i) => rect(68 + i * 2, 29 + i * 2.7, 24 - i * 4, 1.3, gold, 0.5)) +
    at(80, 32.5, envelope(coral, 0.91)) +
    lampFix(49, F, 16);
  // Incoming line, brass slot and wicker basket.
  s +=
    wire([
      [4, 48],
      [12, 48],
    ]) +
    terminal([4, 48]) +
    rect(9, 43, 26, 12, 'url(#copper)', 2) +
    rect(12, 46, 20, 6, night, 1) +
    rect(12, 46, 20, 5, '#a86c41', 0.8, 'id="mail-flap"') +
    rect(10, 76, 24, 14, wood, 1) +
    rect(9, 75, 26, 3, trim, 1) +
    repeat(3, (i) => at(17 + i * 5, 66 - (i % 2) * 2, envelope(letters[i], 0.8))) +
    path('M9 67H35L32 76H12Z', '#af6940', night, 0.6) +
    repeat(5, (i) => rect(13 + i * 4, 68, 1.1, 7, '#754331')) +
    repeat(3, (i) => rect(10 + i, 67 + i * 3, 24 - i * 2, 1.3, '#eab16c', 0.5));
  // Pigeonholes with individual label holders, then two deep archive drawers.
  s +=
    rect(102, 23, 46, 67, '#3d2321', 1) +
    rect(100, 21, 50, 4, 'url(#copper)', 1) +
    rect(102, 25, 2, 64, trim) +
    rect(146, 25, 2, 64, trim) +
    repeat(12, (i) =>
      at(
        105 + (i % 3) * 13.6,
        26 + Math.floor(i / 3) * 11,
        rect(0, 0, 13, 10, '#281d22', 0.5) +
          ([1, 3, 5, 7, 9].includes(i) ? at(6.5, 5, envelope(letters[i % 4], 0.75)) : '') +
          rect(0, 7.4, 13, 3, '#905039') +
          rect(4, 8, 5, 1.7, '#edbe7e', 0.4),
      ),
    ) +
    repeat(2, (i) =>
      at(105, 71 + i * 9, rect(0, 0, 40, 8, '#90543a', 0.8) + rect(14, 2, 12, 4, wood, 1) + rect(16, 3, 8, 1.8, gold, 0.6), i ? '' : 'id="mail-drawer"'),
    ) +
    at(111.5, 64, envelope(gold, 0.75), 'id="mail-filed" opacity="0"');
  // Desk, outgoing tray, ink pad and the clerk's terminal.
  s +=
    rect(40, 77, 57, 13, wood, 1) +
    rect(43, 80, 51, 9, '#492a27', 1) +
    rect(38, 75, 61, 4, 'url(#copper)', 1) +
    at(53, 84, envelope(teal, 0.75)) +
    rect(44, 85, 18, 3, '#995e40', 1) +
    path('M67 85H76L73 82M76 85L73 88', 'none', gold, 1) +
    rect(59, 73, 11, 2, '#b44042', 0.6) +
    rect(84, 69, 3, 6, steelLight) +
    rect(77, 59, 17, 13, night, 1.5) +
    rect(79, 61, 13, 9, '#224852', 1, 'id="mail-monitor"') +
    path('M81 63H89M81 65H86M81 67H88', 'none', teal, 0.8) +
    rect(95, 49, 1.4, 26, brassLight) +
    dot(95.7, 49, 1.5, gold) +
    path('M96 50H105L102 53L105 56H96Z', '#ff5556', 'none', 0, 'id="mail-flag" opacity="0"');
  // Green glass shade, with a pull chain.
  s +=
    path('M42 57L36 75H65L55 57Z', 'url(#cone)') +
    rect(46, 57, 2, 18, brassLight) +
    rect(42, 73, 10, 2, 'url(#copper)', 1) +
    path('M39 57Q39 50 44 50H53Q58 50 58 57Z', '#218765', night, 0.8) +
    path('M42 54Q42 52 46 52H51', 'none', '#95e3ae', 1) +
    rect(39, 57, 19, 1.4, '#ffe7a4', 0.7) +
    path('M55 58V65', 'none', gold, 0.45) +
    dot(55, 65, 0.8, gold);
  const uniform = '#304e7b',
    skin = '#f4b985';
  const clerk =
    repeat(2, (i) => at(i ? 1.6 : -1.6, -10, cls('postal-leg', rect(-1.5, 0, 3, 9, night, 1) + rect(-1.6, 8, 4.7, 2, '#201b2a', 1)))) +
    rect(-5, -21, 10, 13, uniform, 2) +
    path('M-3 -21L0 -18L3 -21', ivory) +
    path('M-4 -20L4 -11', 'none', trim, 1.4) +
    rect(-5, -11, 10, 2, night) +
    dot(2.5, -16, 1, gold) +
    dot(0, -25, 4.8, skin) +
    dot(2.5, -25, 0.7, night) +
    path('M-5 -23L-6 -28H4L-2 -26L-3 -22Z', '#422b28') +
    rect(-6, -32, 12, 5.5, uniform, 2) +
    rect(-5.5, -28, 13, 1.6, night, 0.6) +
    dot(0.5, -30, 1.4, gold) +
    at(2, -18, cls('postal-arm', path('M0 0L5 4', 'none', uniform, 3) + dot(5, 4, 1.6, skin)));
  s +=
    at(63, F, clerk, 'id="postal-clerk"') +
    at(0, 0, envelope(gold), 'id="mail-letter" opacity="0"') +
    at(72, 75, rect(-3, -2, 6, 2, night, 0.5) + rect(-1, -6, 2, 4, trim) + dot(0, -6, 2.2, coral), 'id="mail-stamp"');
  return s;
}

type Inbox = { inbox: { conversations: number; unread: number } | null; status: { problem: string | null; lastNotificationAt: string | null } };
const mailReading = reading<Inbox>({
  needs: ['mailStatus', 'mailLabelCount'],
  load: (ask) =>
    ask<Inbox>('query BaseInbox { inbox: mailLabelCount(labelId: "INBOX") { conversations unread } status: mailStatus { problem lastNotificationAt } }'),
  sign: ({ inbox }) => (inbox === null ? '' : `${inbox.conversations} in the inbox`),
  trouble: ({ status }) => (status.problem === null ? null : { lamp: 'warn', why: escaped(status.problem) }),
  details: ({ inbox, status }) =>
    (inbox === null
      ? ''
      : facts([
          [inbox.conversations, 'Conversations'],
          [inbox.unread, 'Unread'],
        ])) + (status.lastNotificationAt === null ? '' : `<p>Gmail last told of a change ${when(status.lastNotificationAt)}.</p>`),
  // Subjects are only asked for when somebody wants to read them.
  async more(ask) {
    const { mailStatus } = await ask<{ mailStatus: { recentMessages: { messageId: string }[] } }>(
      'query BaseLetters { mailStatus { recentMessages(first: 6) { messageId } } }',
    );
    const ids = mailStatus.recentMessages.map(({ messageId }) => messageId);
    if (ids.length === 0) return '';
    type Letter = { messageId: string; subject: string; receivedAt: string; from: { name: string | null; address: string } | null } | null;
    const letters = await ask<Record<string, Letter>>(
      `query BaseLetter(${ids.map((_, i) => `$m${i}: String!`).join(', ')}) { ${ids.map((_, i) => `m${i}: mailMessage(messageId: $m${i}) { messageId subject receivedAt from { name address } }`).join(' ')} }`,
      Object.fromEntries(ids.map((id, i) => [`m${i}`, id])),
    );
    return rows(
      'Latest letters',
      Object.values(letters).flatMap((letter) =>
        letter === null
          ? []
          : [
              row(
                `/mail?message=${encodeURIComponent(letter.messageId)}`,
                letter.subject || '(no subject)',
                [letter.from?.name ?? letter.from?.address, when(letter.receivedAt)].filter(Boolean).join(' · '),
              ),
            ],
      ),
    );
  },
});

// Use the tower clock for walking, stamping and filing so Pause freezes the room.
function mailroomDrive(tower: Tower): RoomDrive {
  const clerk = $('#postal-clerk'),
    letter = $('#mail-letter'),
    stamp = $('#mail-stamp');
  const legs = clerk.querySelectorAll('.postal-leg'),
    arm = find(clerk, '.postal-arm');
  const flap = $('#mail-flap'),
    flag = $('#mail-flag'),
    monitor = $('#mail-monitor');
  const filed = $('#mail-filed'),
    drawer = $('#mail-drawer');
  const jobs: { archive: boolean; important: boolean }[] = [];
  const sleeve = find(arm, 'path'),
    hand = find(arm, 'circle');
  let elapsed = 0;
  // The sleeve and hand are local to the shoulder. The prop is in room coordinates.
  let shoulderX = 0,
    shoulderY = 0,
    facing = 1;
  function reach(x: number, y: number) {
    const dx = (x - shoulderX) * facing,
      dy = y - shoulderY;
    set(sleeve, 'd', `M0 0Q${dx * 0.35} ${dy * 0.5 + 2} ${dx} ${dy}`);
    set(hand, 'cx', dx);
    set(hand, 'cy', dy);
  }
  const move = (el: Element, x: number, y: number, scale = 1) => set(el, 'transform', `translate(${x} ${y}) scale(${scale})`);
  function walk(x: number, dir: number, stride: number) {
    const swing = Math.sin(stride * Math.PI * 8);
    set(clerk, 'transform', `translate(${x} ${90 - 0.6 * swing * swing}) scale(${dir} 1)`);
    legs.forEach((leg, i) => set(leg, 'transform', `rotate(${(i ? 1 : -1) * swing * 24})`));
    shoulderX = x + 2 * dir;
    shoulderY = 72 - 0.6 * swing * swing;
    facing = dir;
    reach(shoulderX + dir * (4 + swing), shoulderY + 4);
  }
  function reset() {
    jobs.length = elapsed = 0;
    walk(63, 1, 0);
    move(stamp, 72, 75);
    move(drawer, 105, 71);
    for (const el of [letter, flag, filed]) set(el, 'opacity', 0);
    set(monitor, 'fill', '#224852');
    set(flap, 'height', 5);
  }
  function enqueue(archive: boolean, important: boolean) {
    if (tower.reduced) {
      set(filed, 'opacity', archive ? 0 : 1);
      set(flag, 'opacity', !archive && important ? 1 : 0);
      return;
    }
    // More letters than the clerk can sort are on the desk already.
    if (jobs.length < 3) jobs.push({ archive, important });
  }
  function tick(dt: number) {
    if (!jobs.length) return;
    const { archive, important } = jobs[0];
    const t = (elapsed += dt);
    const phase = (start: number, length: number) => Math.max(0, Math.min(1, (t - start) / length));
    let end;
    if (archive) {
      // The command has arrived back from Automations.
      set(monitor, 'fill', t < 1200 ? '#f6ac51' : '#224852');
      const approach = phase(450, 1300),
        file = phase(1850, 740),
        back = phase(3050, 1300);
      walk(63 + 39 * (approach - back), back > 0 ? -1 : 1, approach + back);
      set(filed, 'opacity', file === 0 ? 1 : 0);
      set(letter, 'opacity', file > 0 && file < 1 ? 1 : 0);
      move(letter, 111.5 + 3 * file, 64 + 12 * file, 0.75);
      if (t >= 1750 && t < 2700) reach(108 + 3 * file, 65 + 12 * file);
      move(drawer, 105, 71 + 4 * (phase(1600, 350) - phase(2590, 390)));
      if (file === 1) set(flag, 'opacity', 0);
      end = 4350;
    } else {
      const drop = phase(180, 500),
        pickup = phase(1170, 410);
      const approach = phase(90, 1050),
        desk = phase(1580, 1060);
      const sort = phase(3490, 1290),
        deposit = phase(4780, 440),
        back = phase(5460, 1250);
      const x = 63 - 32 * (approach - desk) + 39 * (sort - back);
      walk(x, t < 1580 || back > 0 ? -1 : 1, approach + desk + sort + back);
      set(flap, 'height', 5 - 4 * (phase(0, 160) - phase(510, 230)));
      set(flag, 'opacity', important && t > 650 ? 1 : 0);
      set(filed, 'opacity', deposit === 1 ? 1 : 0);
      set(letter, 'opacity', t > 180 && deposit < 1 ? 1 : 0);
      const lx = t < 1580 ? 22 + 2 * pickup : x - 7 + 14 * desk + 2.5 * deposit;
      const ly = t < 1580 ? 49 + 13 * drop * drop + 11 * pickup : 73 - 4 * Math.sin(Math.PI * desk) - 9 * deposit;
      move(letter, lx, ly, 0.85 - 0.1 * deposit);
      if (t > 1070 && t < 5400) reach(lx + (t < 1580 ? 4 : -3), ly + 2);
      const lift = phase(2700, 230) - phase(3130, 270);
      const press = phase(2780, 150) - phase(2930, 130) + phase(3050, 120) - phase(3170, 200);
      const stampY = 75 - 4 * lift - 4 * press;
      move(stamp, 72, stampY);
      if (t >= 2700 && t < 3400) reach(71, stampY - 5);
      end = 6710;
    }
    if (t >= end) {
      jobs.shift();
      elapsed = 0;
      walk(63, 1, 0);
    }
  }
  return {
    tick,
    happened: (event) => {
      if (event.type === 'mail.message.received') enqueue(false, event.important ?? false);
      if (event.type === 'mail.message.archived') enqueue(true, false);
    },
    arrive: (event) => {
      // A real one is an event of its own, once Gmail has done it.
      if (event.type === 'mail.archive' && event.simulated) enqueue(true, false);
    },
    reset,
    replays: () => (tower.data.coreDown || tower.data.automationsDown ? null : { choices: { archive: 'Watch a letter arrive and get archived' } }),
    replay: () => tower.rule('multi', true),
  };
}

/** A clerk who sorts the letters that arrive. */
export const mail: RoomDefinition = {
  key: 'mail',
  name: 'Mailroom',
  about:
    'Letters arrive from Gmail. Colored stickers show labels, and a red flag marks important mail. The clerk sorts letters into pigeonholes and files archived mail in the drawers.',
  page: '/mail',
  seed: 201015559,
  wall: '#594154',
  color: teal,
  art: () => mailroomArt,
  usesKeys: true,
  routes: [
    event('connections', 'mail', 'Gmail access granted'),
    event('mail', 'automations', 'Check event against rules'),
    link('Access', 'Archive mail directly', 'automations', 'mail'),
    link('Planned', 'Linked memories', 'mail', 'brain'),
  ],
  reading: mailReading,
  drive: mailroomDrive,
};

import { when } from '../ui/format.ts';
import { reading, row, rows } from './reading.ts';
import type { RoomDefinition, RoomDrive } from './room.ts';
import { cargoOf } from './sync.ts';
import { link } from './routes.ts';
import { $, find, set } from './dom.ts';
import { person, poster, win } from './figures.ts';
import { phase } from './motion.ts';
import { at, brass, brassLight, coral, dot, gold, ivory, night, oval, paper, path, rect, repeat, steel, teal, txt } from './svg.ts';
import type { Tower } from './tower.ts';

type Headline = { id: string; source: string; title: string; firstSeenAt: string };
type Paper = { headlines: Headline[] };
const paperReading = reading<Paper>({
  needs: ['syncSources', 'syncItems'],
  async load(ask) {
    const { syncSources, syncItems } = await ask<{ syncSources: { nodes: { name: string; kind: string }[] }; syncItems: { nodes: Headline[] } }>(
      'query BasePaper { syncSources(first: 100) { nodes { name kind } } syncItems(first: 60) { nodes { id source title firstSeenAt } } }',
    );
    const papers = syncSources.nodes.filter(({ name, kind }) => cargoOf(name, kind) === 'news').map(({ name }) => name);
    return { headlines: syncItems.nodes.filter(({ source }) => papers.includes(source)).slice(0, 8) };
  },
  sign: () => '',
  details: ({ headlines }) =>
    rows(
      'Latest headlines',
      headlines.map(({ id, source, title, firstSeenAt }) => row(`/sources?item=${id}`, title, `${source} · ${when(firstSeenAt)}`)),
    ) || '<p>No fresh news.</p>',
});
const NAME = 'MORNING NEWS • ';

export function morningTV() {
  const anchor =
    dot(0, -5, 4, '#e1a172') +
    path('M-4 -5Q-5 -11 1 -10Q6 -10 4 -5L1 -8Z', '#372338') +
    dot(-1.6, -5, 0.45, night) +
    dot(1.6, -5, 0.45, night) +
    oval(0, -3.3, 1, 0.4, '#894347', 'id="news-mouth"');
  return (
    rect(9, 70, 44, 16, '#683d31', 2) +
    rect(7, 69, 48, 3, 'url(#copper)', 1) +
    repeat(2, (i) => rect(11 + 33 * i, 85, 5, 5, '#402932', 1) + rect(11 + 29 * i, 73, 11, 11, '#945941', 1) + dot(19 + i * 23, 78, 1, brassLight)) +
    rect(24, 73, 14, 11, night, 1) +
    rect(25, 75, 12, 3, steel, 1) +
    dot(35, 76.4, 0.7, teal) +
    repeat(3, (i) => rect(25, 79 + i * 1.5, 10 + i, 1.3, [gold, ivory, coral][i])) +
    path('M17 65L14 69M45 65L48 69', 'none', night, 2) +
    rect(9, 40, 44, 27, night, 2) +
    '<svg x="11" y="42" width="40" height="22" overflow="hidden">' +
    rect(0, 0, 40, 22, '#446aa1') +
    path('M18 0H40V16H9Z', '#345387') +
    dot(30, 8, 6, '#74bed3') +
    path('M25 5L31 3L33 6L30 7L29 10L32 10L30 14L27 8Z', '#c8ecda') +
    path('M2 17Q2 10 10 10T18 17Z', '#26294d') +
    path('M7 10L10 15L13 10Z', ivory) +
    at(10, 11, anchor, 'id="news-anchor"') +
    rect(0, 15, 40, 2, '#e99757') +
    rect(0, 17, 40, 5, '#842e48') +
    txt(
      0,
      21,
      '',
      ivory,
      3.8,
      'start',
      700,
      'id="news-ticker" xml:space="preserve" style="font-family:monospace" textLength="45" lengthAdjust="spacingAndGlyphs"',
    ) +
    '</svg>' +
    dot(48, 65.5, 0.65, teal)
  );
}

export function morningArt(w: number, h: number, F: number) {
  const center = w / 2;
  const newspaper =
    rect(-10, -5, 20, 5, paper, 1) +
    rect(-9, -7, 19, 6, ivory, 0.6) +
    rect(-8, -6, 16, 1, steel) +
    rect(-8, -4, 5, 2.4, '#718699') +
    repeat(2, (i) => rect(-2, -4 + i * 1.5, 10 - i, 0.7, brass));
  // Wood trim, a woven rug and the window overlooking the tower sky.
  let s =
    rect(3, 68, w - 6, 2, '#916049') +
    rect(3, 70, w - 6, 20, '#50323a') +
    repeat(18, (i) => rect(5 + i * 8.5, 70, 1, 20, '#ffffff0d')) +
    path('M46 83H132L143 90H35Z', '#9f4257', '#d59167', 1) +
    repeat(10, (i) => at(48 + i * 9, 86.5, path('M-3 0L0 -1.6L3 0L0 1.6Z', i % 2 ? gold : paper))) +
    win(center - 20, 25, 40, 33) +
    rect(53, 21, 50, 2, 'url(#copper)', 1) +
    repeat(2, (i) =>
      at(
        center,
        23,
        `<g transform="scale(${i ? -1 : 1} 1)">` +
          path('M-24 0H-13Q-13 9 -20 20L-16 36H-24Z', '#aa4b60') +
          path('M-19 1L-22 19L-21 34', 'none', '#da7f77', 1.3) +
          rect(-25, 19, 6, 2, gold, 1) +
          '</g>',
      ),
    ) +
    rect(53, 59, 50, 3, 'url(#copper)', 1) +
    poster(117, 26, 21, 16, rect(0, 0, 21, 16, '#b15560') + dot(12, 7, 4, gold) + path('M0 13L7 6L13 12L17 9L21 12V16H0Z', '#443650'), brass);
  // Pendant and warm pool of light on the coffee table.
  s +=
    path('M72 33H84L105 78H52Z', 'url(#cone)') +
    oval(78, 33, 22, 18, 'url(#plasmaGlow)', 'opacity=".45"') +
    rect(77, 15, 2, 12, night) +
    dot(78, 33, 3, '#fff4c4') +
    path('M68 33Q70 25 78 25T88 33Z', 'url(#copper)') +
    oval(78, 33, 10, 1.4, '#ffe4a3') +
    morningTV();
  // Upholstered chair, seated viewer and low coffee table.
  s +=
    oval(126, F, 20, 1.3, '#0005') +
    repeat(2, (i) => rect(111 + i * 25, 84, 4, 6, '#352433', 1)) +
    rect(113, 54, 30, 31, '#254652', 7) +
    rect(116, 55, 26, 22, '#52858a', 6) +
    repeat(2, (i) => dot(128 + i * 8, 62, 1.2, '#305969')) +
    rect(121, 62, 11, 15, '#ca735a', 3, 'transform="rotate(12 126 69)"') +
    rect(108, 75, 34, 11, '#416b76', 4) +
    rect(108, 74, 28, 5, '#74a4a4', 2) +
    at(120, 80, person({ sit: true, flip: true, shirt: gold, arm: null, turnHead: true }), 'id="news-reader"') +
    rect(131, 69, 14, 17, '#355e6a', 4) +
    rect(130, 68, 15, 6, '#619294', 3) +
    rect(64, 79, 4, 11, '#513032', 1) +
    rect(101, 79, 4, 11, '#513032', 1) +
    rect(61, 78, 47, 5, '#8c5138', 1) +
    rect(60, 77, 49, 2.5, 'url(#copper)', 1) +
    at(77, 77, newspaper) +
    at(79, 75, newspaper, 'id="fresh-paper" opacity="0"') +
    oval(104, 76.5, 5, 1, ivory) +
    at(104, 76, path('M2 -5Q7 -5 3 -1', 'none', coral, 1.3) + rect(-3, -6, 6, 6, coral, 1.2) + oval(0, -5.6, 2.8, 0.85, '#533327'), 'id="news-cup"') +
    '<g id="news-steam">' +
    repeat(2, () => path('M0 0q-2 -2 0 -4t0 -4', 'none', ivory, 0.8)) +
    '</g>' +
    path('', 'none', gold, 2.6, 'id="news-arm"') +
    dot(0, 0, 1.4, '#e7a671', 'id="news-hand"');
  return s;
}

function morningDrive(tower: Tower): RoomDrive {
  const sheet = $('#fresh-paper'),
    ticker = $('#news-ticker'),
    mouth = $('#news-mouth');
  const reader = $('#news-reader'),
    head = find(reader, '.turn-head');
  const cup = $('#news-cup'),
    steam = $('#news-steam').children;
  const hand = $('#news-hand'),
    arm = $('#news-arm');
  let crawl = NAME.repeat(3);
  let time = 0,
    delivery: number | null = null;
  function deliver() {
    delivery = tower.reduced ? null : 0;
    set(sheet, 'opacity', tower.reduced ? 1 : 0);
  }
  function tick(dt: number) {
    time += dt;
    if (delivery !== null) {
      delivery += dt;
      const slide = phase(delivery, 250, 1050);
      set(sheet, 'opacity', phase(delivery, 250, 350));
      set(sheet, 'transform', `translate(${62 + 17 * slide} ${69 + 6 * slide}) rotate(${-12 * (1 - slide)})`);
      if (slide === 1) delivery = null;
    }
    const t = time % 12500;
    // Keep only the visible stretch of the crawl inside the room's bounds.
    const offset = time / 250,
      start = Math.floor(offset) % crawl.length;
    const line = (crawl + crawl).slice(start, start + 18);
    if (ticker.textContent !== line) ticker.textContent = line;
    set(ticker, 'x', -2.5 * (offset % 1));
    set(mouth, 'ry', 0.25 + 0.5 * Math.abs(Math.sin(time / 94) * Math.cos(time / 490)));
    const reach = phase(t, 3150, 720) - phase(t, 6910, 720);
    const lift = phase(t, 3870, 1100) - phase(t, 5810, 1100);
    const sip = phase(t, 4970, 390) - phase(t, 5430, 380);
    const lean = 4 * reach - 3 * lift;
    set(reader, 'transform', `translate(${120 - lean} 80)`);
    set(head, 'transform', `rotate(${-4 + 20 * reach - 27 * lift - 8 * sip} 0 -20)`);
    const cx = 104 + 10 * lift,
      cy = 76 - 11 * lift;
    set(cup, 'transform', `translate(${cx} ${cy}) rotate(${19 * sip})`);
    for (let i = 0; i < 2; i++) {
      const u = (time / 2000 + i * 0.5) % 1;
      set(steam[i], 'transform', `translate(${cx - 1 + 2 * i} ${cy - 7 - 5 * u}) scale(.7 ${0.4 + u * 0.6})`);
      set(steam[i], 'opacity', 0.47 * Math.sin(u * Math.PI) * (1 - lift));
    }
    const hx = 114 + (cx + 3 - 114) * reach,
      hy = 71 + (cy - 2 - 71) * reach;
    set(arm, 'd', `M${118 - lean} 64Q${119 - lean} 73 ${hx} ${hy}`);
    set(hand, 'transform', `translate(${hx} ${hy})`);
  }
  function replay() {
    tower.show($('#room-morning'));
    time = 0;
    deliver();
    tick(0);
  }
  tick(0);
  return {
    tick: tower.reduced ? undefined : tick,
    happened: (event) => {
      if (event.type === 'sync.item.received' && !event.routine) deliver();
    },
    learn({ headlines }: Paper) {
      const line = headlines.map(({ title }) => `${title.toUpperCase()} • `).join('');
      crawl = line === '' ? NAME.repeat(3) : NAME + line;
    },
    replays: () => (tower.reduced ? null : { choices: { paper: 'Deliver a fresh newspaper' } }),
    replay,
  };
}

/** Breakfast with the morning edition. */
export const morning: RoomDefinition = {
  key: 'morning',
  name: 'Morning News',
  about: 'The morning edition: news, videos and the cinema calendar from the followed sources.',
  page: '/morning',
  seed: 201015559,
  wall: '#564454',
  art: () => morningArt,
  routes: [link('Access', 'Morning edition', 'sync', 'morning'), link('Planned', 'Linked memories', 'morning', 'brain')],
  service: 'sync',
  reading: paperReading,
  isAbout: ({ from }) => from === 'sync',
  drive: morningDrive,
};

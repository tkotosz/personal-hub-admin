import type { HubEvent, MindKey, TowerData } from './demo.ts';
import { deskAt, lampFix, person } from './figures.ts';
import { type Point, viaLeft, viaRight } from './layout.ts';
import type { RoomArt, RoomDefinition } from './room.ts';
import { event, link } from './routes.ts';
import { at, brass, brassLight, cls, coral, dot, gold, ivory, lilac, night, oval, paper, path, rand, rect, repeat, steelLight, teal, txt } from './svg.ts';

/** Each mind's tank: the gradients of its brain and glow, and the edge of the brain. */
const LOOKS: Record<MindKey, { color: string; edge: string; glow: string }> = {
  owner: { color: 'azure', edge: '#294b9e', glow: 'azureGlow' },
  claude: { color: 'lilacb', edge: '#4f4583', glow: 'violetGlow' },
  chatgpt: { color: 'mint', edge: '#196b71', glow: 'sphereGlow' },
  gemini: { color: 'pink', edge: '#983455', glow: 'light' },
};

/** The middle of each mind's tank. */
const TANKS: Record<MindKey, number> = { owner: 39, claude: 104, chatgpt: 216, gemini: 281 };

const brainArt =
  ({ minds }: TowerData): RoomArt =>
  (_w, _h, F) => {
    let s = lampFix(160, F) + path('M39 24V19H281V24', 'none', brassLight, 1.4);
    const tank = (id: MindKey) => {
      const { name, count } = minds[id],
        { color, edge, glow } = LOOKS[id],
        cx = TANKS[id];
      const label = name + ' · ' + count;
      const tx = cx - 25,
        ty = 28,
        tw = 50,
        th = F - 24 - ty;
      let t = oval(cx, F, 30, 2, '#00000055') + rect(cx - 30, F - 22, 60, 22, '#3a3346', 3) + rect(cx - 28, F - 19, 56, 2, brassLight, 1);
      t +=
        path(`M${cx - 18} 15V${ty} M${cx + 18} 15V${ty} M${cx} 15V${ty - 6}`, 'none', brass, 2.4) +
        rect(tx - 3, ty - 5, tw + 6, 7, brass, 2.4) +
        rect(tx - 3, ty - 5, tw + 6, 2, '#ffffff2a', 2);
      t += oval(cx, ty + th / 2, 40, 52, `url(#${glow})`);
      t += rect(tx, ty, tw, th, `url(#${id}-liquid)`, 6);
      const bubbles = (n: number, klass: string, spread: number, size: number) =>
        repeat(
          n,
          () =>
            `<circle class="bub ${klass}" cx="${cx - spread / 2 + rand(spread)}" cy="${ty + th - 4}" r="${size + rand(10) / 10}" fill="#ffffffaa" style="--t:${2 + rand(30) / 10}s;--dl:-${rand(40) / 10}s;--h:-${th - 10}px"/>`,
        );
      t += bubbles(8, '', 40, 1.1) + bubbles(20, 'burstb', 42, 1.4) + bubbles(12, 'streamb', 6, 0.8);
      t += at(cx, ty + th * 0.46, cls('bob', brainShape(`url(#${color})`, edge, 0.52)));
      t +=
        rect(tx, ty, tw, th, 'none', 6, `stroke="#d9f4ff88" stroke-width="1.6"`) +
        rect(tx + 6, ty + 6, 4, th - 14, '#ffffff22', 2) +
        rect(tx + 12, ty + 6, 1.4, th - 30, '#ffffff16', 1);
      t +=
        rect(tx, ty, tw, th, 'url(#glass)', 6) +
        repeat(12, (i) => rect(tx + tw - 6, ty + 9 + i * 4.6, i % 3 ? 2 : 4, 0.65, '#fff9')) +
        rect(tx - 3, ty - 5, tw + 6, 5, 'url(#copper)', 1.5) +
        rect(tx - 2, ty + th - 2, tw + 4, 4, 'url(#copper)', 1.5) +
        repeat(7, (i) => dot(tx + 1 + i * 8, ty - 2.6, 0.8, '#734634'));
      t += rect(cx - 28, F - 15, 56, 10, '#2b2534', 1.5) + rect(cx - 27, F - 14, 54, 1, '#ffffff14') + txt(cx, F - 7.6, label, '#ffe4a3', 6.9, 'middle', 700);
      return `<g id="tank-${id}" class="tank" role="button" aria-label="${label} memories" tabindex="0" data-mind="${id}">${t}</g>`;
    };
    for (const id of Object.keys(TANKS) as MindKey[]) s += tank(id);
    s +=
      deskAt(147, F - 18, 26) +
      repeat(5, (i) => rect(150 + (i % 2), F - 21 - i * 2.4, 15, 2.4, i % 2 ? ivory : paper, 0.5)) +
      txt(160, F - 38, '3', gold, 9, 'middle', 800) +
      rect(167, F - 25, 4, 7, ivory, 1);
    s += at(140, F, person({ coat: true, shirt: coral, glasses: true }));
    s += at(180, F, person({ coat: true, flip: true, shirt: teal, hold: rect(3, 4, 5, 7, ivory, 0.5) }));
    s += at(
      160,
      63,
      rect(-15, -15, 30, 29, night, 2) +
        path('M-10 1L0 -9L10 3L-2 9Z M0 -9L-2 9', 'none', steelLight, 1) +
        dot(-10, 1, 2, '#72aeff') +
        dot(0, -9, 2, lilac) +
        dot(10, 3, 2, teal) +
        dot(-2, 9, 2, coral),
    );
    return s;
  };

function brainShape(color: string, edge: string, size: number) {
  const half =
    path('M-1 -19C-1 -29 -14 -31 -18 -24Q-29 -24 -30 -13C-40 -9 -39 3 -34 7Q-37 18 -25 20C-24 29 -6 33 -2 23Z', color, edge, 1.3) +
    path(
      'M-18 -24Q-21 -18 -15 -15T-12 -6M-30 -13Q-23 -16 -22 -8T-14 -1Q-7 -1 -7 5M-34 7Q-31 2 -26 4T-19 10M-25 20Q-26 14 -19 14Q-9 14 -10 8M-2 17Q-14 14 -14 23M-2 -10Q-9 -10 -8 -18',
      'none',
      edge,
      2,
    ) +
    path('M-27 -17Q-25 -21 -22 -21M-15 -24Q-10 -28 -6 -24', 'none', '#fffcf596', 2);
  return `<g transform="scale(${size})">${half}<g transform="scale(-1 1)">${half}</g></g>`;
}

/** The outer tanks are wired through the wall beside them, the inner ones through the ceiling. */
function tankWay({ tank = 'owner' }: HubEvent, top: number): Point[] {
  const x = 20 + TANKS[tank];
  const middle = top + 68;
  if (tank === 'owner') return [[x, middle], ...viaLeft(middle)];
  if (tank === 'gemini') return [[x, middle], ...viaRight(middle)];
  return [[x, middle], [x, top - 4], ...viaRight(top - 4).slice(1)];
}

/** A tank for each mind, and the review pile on the desk. */
export const brain: RoomDefinition = {
  key: 'brain',
  name: 'Brain lab',
  about: 'Memories, linked: your mind and one for each agent, Claude, ChatGPT and Gemini. The papers on the desk are the review pile.',
  page: '/brain/memories',
  seed: 2080837744,
  height: 142,
  wall: '#2f2a40',
  art: brainArt,
  way: tankWay,
  routes: [
    event('brain', 'search', 'Memory indexed'),
    event('search', 'brain', 'Reindex requested'),
    event('brain', 'automations', 'Check event against rules'),
    link('Access', 'Agent tools', 'agents', 'brain'),
    link('Access', 'Owner access', 'admin', 'brain'),
    ...['sync', 'automations', 'files', 'journal'].map((part) => link('Planned', 'Linked memories', part, 'brain')),
  ],
  drive: ({ pulse }) => ({
    // A memory saved bubbles its tank, a read one streams.
    arrive: ({ tank, read }) => {
      if (tank) pulse('tank-' + tank, read ? 'stream' : 'burst', 3200);
    },
  }),
};

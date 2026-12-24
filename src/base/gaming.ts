import type { RoomDefinition, RoomDrive } from './room.ts';
import { isShelved, shelf } from './media.ts';
import { event, link } from './routes.ts';
import { $, find, set } from './dom.ts';
import { at, cls, coral, dot, gold, grad, ivory, lilac, night, oval, path, rect, repeat, steel, steelLight, teal } from './svg.ts';
import type { Tower } from './tower.ts';

// Original animated previews on a 60 × 28 monitor.
export const gameDemos: Record<string, { name: string; color: string }> = {
  racing: { name: 'Neon circuit', color: '#58ecff' },
  platform: { name: 'Sky gardens', color: '#89f4ad' },
  space: { name: 'Asteroid patrol', color: '#ef87ff' },
};

export function gamingArt() {
  const accent = 'currentColor';
  const fan =
    dot(0, 0, 6.6, '#262349', 'stroke="currentColor" stroke-width="1.2"') +
    cls(
      'pc-fan',
      repeat(5, (i) => `<path transform="rotate(${i * 72})" d="M0 0Q-6 -4 0 -6Q3 -3 0 0" fill="#9997dd"/>`),
    ) +
    dot(0, 0, 1.8, accent);
  const controller =
    path('M-8 2Q-8 -7 -3 -5H3Q8 -7 8 2Q8 6 4 3L2 1H-2L-4 3Q-8 6 -8 2', ivory) +
    path('M-6 -2H-2M-4 -4V0', 'none', night, 1.3) +
    dot(4, -1, 1, '#9654dd') +
    dot(6, -3, 1, '#268db4');
  let s =
    '<g id="game-den" color="#58ecff">' +
    '<defs>' +
    grad('race-sky', '#39266c', '#ff6a99', '#ffc277') +
    grad('garden-sky', '#326cba', '#ade8eb') +
    '<radialGradient id="desk-aura"><stop stop-color="currentColor" stop-opacity=".38"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></radialGradient></defs>' +
    rect(3, 16, 150, 74, '#18132f') +
    repeat(8, (i) => at(6 + i * 12, 18, rect(0, 0, 11, 38, '#27213f', 1) + repeat(3, (j) => rect(1 + j * 3, 1, 1.4, 36, '#332b50', 0.5)))) +
    oval(61, 49, 60, 37, 'url(#desk-aura)') +
    path('M7 87H150M100 18V87', 'none', '#9660e9', 1.3) +
    path('M11 28L17 20L23 28L29 20L35 28', 'none', accent, 1.4, 'filter="url(#neonGlow)"') +
    repeat(2, (i) =>
      at(
        107 + i * 21,
        19,
        rect(-1, -1, 19, 22, night) +
          rect(0, 0, 17, 20, i ? '#454b95' : '#783671') +
          (i
            ? path('M1 17L9 2L16 17L9 13Z', teal) + path('M9 10V18', 'none', ivory, 1)
            : dot(8, 8, 6, gold) + path('M0 18L6 10L10 15L13 12L17 16V20H0Z', night)),
      ),
    ) +
    // Desk, glass PC case and monitor.
    rect(7, 63, 92, 4, '#55456b', 1) +
    rect(7, 63, 92, 1, accent) +
    repeat(2, (i) => rect(10 + i * 83, 67, 3, 23, night)) +
    rect(9, 31, 22, 32, night, 2) +
    rect(11, 33, 18, 28, '#303359', 1) +
    at(20, 40, fan) +
    at(20, 54, fan) +
    path('M11 48L23 33H28L11 55Z', '#ffffff1c') +
    rect(33, 19, 64, 32, night, 2) +
    rect(63, 51, 4, 8, steelLight) +
    rect(56, 58, 18, 1.6, night) +
    '<svg x="35" y="21" width="60" height="28" overflow="hidden"><g id="mini-game"></g></svg>' +
    rect(39, 59, 25, 4, night, 1) +
    repeat(10, (i) => rect(40 + i * 2.35, 60, 1.6, 2, i % 3 ? accent : lilac, 0.3)) +
    oval(86, 61, 3, 1.9, accent) +
    // Games, collectibles and console.
    rect(105, 43, 43, 45, '#100e21', 1) +
    repeat(3, (i) => rect(104, 45 + i * 20, 45, 2, '#735690', 1)) +
    repeat(7, (i) => at(108 + i * 3.4, 51, rect(0, 0, 3, 14, [lilac, coral, teal, gold][i % 4]) + rect(0.5, 2, 2, 3, night) + rect(0.5, 11, 2, 1, ivory))) +
    repeat(2, (i) =>
      at(
        112 + i * 14,
        45,
        rect(-3, -4, 6, 4, steel, 1) +
          rect(-5, -10, 10, 7, i ? gold : teal, 2) +
          path('M-4 -9V-12L-1 -9M1 -9L4 -12V-9', i ? gold : teal) +
          rect(-3, -8, 6, 3, night, 1) +
          dot(-1.6, -6.5, 0.7, ivory) +
          dot(1.6, -6.5, 0.7, ivory),
      ),
    ) +
    at(139, 60, controller) +
    at(138, 80, controller) +
    rect(108, 73, 20, 12, '#e2daf6', 2) +
    rect(108, 77, 20, 4, night) +
    rect(110, 78, 10, 1, accent) +
    dot(125, 79, 1, teal);
  // High-back chair, cutouts, stitching and castors.
  s +=
    rect(68, 79, 3, 9, steelLight) +
    path('M58 88L70 85L82 88', 'none', steel, 2) +
    repeat(3, (i) => dot(58 + i * 12, 88, 2, night)) +
    '<g id="gaming-player">' +
    path('M64 68L54 61M76 68L86 61', 'none', '#976bee', 4, 'id="gaming-arms"') +
    dot(0, 0, 2, '#da956a', 'id="gaming-left"') +
    dot(0, 0, 2, '#da956a', 'id="gaming-right"') +
    rect(62, 60, 16, 13, '#734db8', 4) +
    dot(70, 56, 6, '#e19d6b') +
    path('M64 57Q61 50 66 50L65 48L71 49Q78 48 76 57L74 60H66Z', '#342039') +
    path('M63 56C63 44 77 44 77 56', 'none', accent, 1.7) +
    repeat(2, (i) => rect(61 + i * 14, 54, 4, 6, night, 1.5) + rect(62 + i * 14, 55, 2, 4, accent, 1)) +
    path('M60 81L62 73L59 67L64 61H76L81 67L78 73L80 81Z', '#242338', accent, 1.2) +
    repeat(2, (i) => rect(63 + i * 9, 65, 5, 3, '#090a18', 1.3, 'stroke="#71678b" stroke-width=".6"')) +
    path('M63 71L66 74V80M77 71L74 74V80', 'none', accent, 1) +
    rect(60, 79, 20, 4, night, 1.5) +
    '</g></g>';
  return s;
}

export function gameScreen(id: string) {
  if (id === 'racing')
    return (
      rect(0, 0, 60, 28, 'url(#race-sky)') +
      dot(42, 9, 7, '#ffdc8c') +
      path('M0 12L8 5L18 11L23 7L38 12L55 7L60 10V28H0Z', '#512669') +
      path('', '#23223f', '#fa7ccd', 1, 'id="race-road"') +
      path('', 'none', ivory, 1, 'id="race-stripes"') +
      at(
        30,
        25,
        path('M-7 0V-4L-4 -8H4L7 -4V0Z', '#e53c61') +
          path('M-5 -5L-3 -7H3L5 -5Z', night) +
          rect(-6, -3, 12, 1, ivory) +
          repeat(2, (i) => rect(-6 + i * 9, 0, 3, 1.4, night)),
        'id="race-car"',
      )
    );
  if (id === 'platform')
    return (
      rect(0, 0, 60, 28, 'url(#garden-sky)') +
      dot(47, 6, 4, '#fff3a6') +
      path('M0 24L12 8L24 22L37 10L60 25V28H0Z', '#448481') +
      repeat(4, () => cls('game-island', path('M-8 0L-4 7H5L8 0Z', '#80534b') + rect(-8, -1, 16, 3, '#83df70', 1))) +
      at(20, 16, rect(-3, -6, 6, 6, '#ffb53b', 1) + rect(-1, -5, 4, 2, night) + dot(1, -4, 0.6, ivory) + rect(-5, -3, 2, 3, coral), 'id="game-jumper"')
    );
  return (
    rect(0, 0, 60, 28, '#1b1844') +
    repeat(24, (i) => dot((i * 23) % 59, (i * i) % 27, 0.45, ivory)) +
    dot(45, 5, 7, '#674399') +
    at(8, 14, path('M-4 -5L6 0L-4 5L-2 0Z', teal) + path('M-3 -1L-7 0L-3 1Z', gold), 'id="game-ship"') +
    path('', 'none', '#ffe292', 1.4, 'id="game-shot"') +
    cls('game-rock', path('M-5 -1L-2 -5L4 -4L6 1L2 5L-4 4Z', '#bd8ea7') + dot(2, -1, 2, '#795478')) +
    cls(
      'game-burst',
      repeat(7, (i) => `<path transform="rotate(${i * 51})" d="M3 0H7" stroke="#ffca65" stroke-width="1.5"/>`),
    )
  );
}

function gamingDrive(tower: Tower): RoomDrive {
  const den = $('#game-den'),
    screen = $('#mini-game'),
    fans = den.querySelectorAll('.pc-fan');
  const player = $('#gaming-player'),
    arms = $('#gaming-arms'),
    hands = [$('#gaming-left'), $('#gaming-right')];
  const move = (el: Element, x: number, y: number, angle = 0) => set(el, 'transform', `translate(${x} ${y}) rotate(${angle})`);
  let time = 0,
    animate: (t: number) => number;
  function racing() {
    const road = $('#race-road'),
      stripes = $('#race-stripes'),
      car = $('#race-car');
    return (t: number) => {
      const curve = Math.sin(t * 1.35);
      const x = 30 + curve * 16;
      set(road, 'd', `M${x - 2} 11Q${x - 5} 15 1 29H59Q${x + 5} 15 ${x + 2} 11Z`);
      let d = '';
      for (let i = 0; i < 5; i++) {
        const f = (t * 1.3 + i / 5) % 1,
          y = 11 + 18 * f * f;
        d += `M${x + (30 - x) * f * f} ${y}l${-curve * f * 2} ${0.5 + f * 2}`;
      }
      set(stripes, 'd', d);
      move(car, 30 + curve * 5, 25, -curve * 4);
      return curve * 8;
    };
  }
  function platform() {
    const islands = screen.querySelectorAll('.game-island'),
      jumper = $('#game-jumper');
    return (t: number) => {
      const f = t % 1,
        step = Math.floor(t);
      const height = (i: number) => (i % 2 ? 17 : 23);
      islands.forEach((el, i) => move(el, 20 + (i - 1 - f) * 20, height(step + i - 1)));
      move(jumper, 20, height(step) + (height(step + 1) - height(step)) * f - 36 * f * (1 - f) - 1);
      return 0;
    };
  }
  function space() {
    const ship = $('#game-ship'),
      shot = $('#game-shot'),
      rock = find(screen, '.game-rock'),
      burst = find(screen, '.game-burst');
    return (t: number) => {
      const f = t % 2,
        y = 14 + 6 * Math.cos((Math.PI * t) / 2);
      move(ship, 8, y);
      const target = 14 + 6 * Math.cos((Math.PI * (t - f + 1.5)) / 2);
      move(rock, 65 - 20 * f, target, t * 90);
      set(rock, 'opacity', f < 1.5 ? 1 : 0);
      const u = (f - 1.1) / 0.4;
      set(shot, 'd', u >= 0 && u < 1 ? `M${14 + 21 * u} ${y + (target - y) * u}h5` : '');
      move(burst, 35, target);
      set(burst, 'opacity', f < 1.5 ? 0 : Math.max(0, 1 - (f - 1.5) * 2));
      return 0;
    };
  }
  function tick(dt: number) {
    time += dt / 1000;
    const lean = animate(time);
    set(player, 'transform', `rotate(${lean * 0.72} 70 81)`);
    fans.forEach((fan, i) => set(fan, 'transform', `rotate(${time * (160 + i * 25)})`));
    const cheer = Math.sin(Math.PI * Math.min(1, Math.max(0, ((time % 10) - 7) / 1.3)));
    const y = 61 - 13 * cheer;
    set(arms, 'd', `M64 68Q54 69 54 ${y}M76 68Q86 69 86 ${y}`);
    hands.forEach((hand, i) => move(hand, 54 + 32 * i, y));
  }
  function show(id: string) {
    set(den, 'color', gameDemos[id].color);
    screen.innerHTML = gameScreen(id);
    animate = { racing, platform, space }[id as 'racing' | 'platform' | 'space']();
    time = 0.35;
    tick(0);
  }
  function replay(id: string) {
    tower.show($('#room-gaming'));
    show(id);
  }
  show('racing');
  let game = 0;
  return {
    tick: tower.reduced ? undefined : tick,
    happened: (event) => {
      if (isShelved('gaming', event)) show(Object.keys(gameDemos)[++game % 3]);
    },
    replays: () => ({ heading: 'Choose a game', choices: Object.fromEntries(Object.entries(gameDemos).map(([id, { name }]) => [id, name])) }),
    replay,
  };
}

/** Someone at the computer, playing a small game that really moves. */
export const gaming: RoomDefinition = {
  key: 'gaming',
  name: 'Gaming Room',
  about: 'Games in the Media collection, including Steam imports. Pick a game to preview it on the monitor.',
  page: '/media?kind=GAME',
  seed: 715575438,
  color: '#ff9ed2',
  art: () => gamingArt,
  routes: [event('gaming', 'search', 'Search index update'), link('Planned', 'Linked memories', 'gaming', 'brain')],
  service: 'media',
  reading: shelf(['GAME'], 'game', 'games', 'Playing now'),
  drive: gamingDrive,
};

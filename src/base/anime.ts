import type { RoomDefinition, RoomDrive } from './room.ts';
import { event, link } from './routes.ts';
import { $, set } from './dom.ts';
import { phase } from './motion.ts';
import { at, brassLight, cls, coral, dot, gold, grad, ivory, night, oval, paper, path, rect, repeat, steel, teal } from './svg.ts';
import { type Shelf, shelf } from './media.ts';
import type { Tower } from './tower.ts';

// The reading room shares the Media service with Library, Cinema and Gaming.
export const animeModes = { anime: 'Watch anime', manga: 'Read manga' };

export function blossomWindow() {
  const blossom = (x: number, y: number, r: number) =>
    at(
      x,
      y,
      dot(0, 0, r, '#c9698b') +
        repeat(5, (i) => dot(Math.cos(i * 1.26) * r * 0.62, Math.sin(i * 1.26) * r * 0.56, r * 0.65, i % 2 ? '#ef91a8' : '#ffb9c9')) +
        dot(-1, -1, r * 0.48, '#ffdae0'),
    );
  const screen = rect(0, 0, 10, 46, '#ead1a8') + rect(4.5, 0, 1, 46, '#91614d') + repeat(6, (i) => rect(0, 4 + i * 8, 10, 1, '#91614d'));
  return (
    rect(43, 20, 69, 51, '#472736') +
    '<svg x="46" y="23" width="63" height="46" overflow="hidden">' +
    rect(0, 0, 63, 46, 'url(#sky)') +
    path('M0 39L9 31L17 35L37 12L57 34L63 30V46H0Z', '#656185') +
    path('M26 25L37 12L48 24L41 21L39 24L35 20L32 23Z', '#f6e5e3') +
    path('M0 38Q21 27 38 36T63 31V46H0Z', '#39475b') +
    path('M10 46Q21 33 16 22L9 11L13 9L21 23Q29 19 36 4L39 5Q32 21 22 27L20 46Z', '#4d2e42') +
    path('M19 30L29 27L34 21M19 20L22 7M26 21L26 12L20 9', 'none', '#4d2e42', 1.8) +
    [
      [6, 13, 9],
      [13, 5, 8],
      [21, 12, 6],
      [24, 3, 7],
      [32, 6, 6],
      [39, 1, 5],
      [12, 21, 5],
      [32, 23, 3],
    ]
      .map(([x, y, r]) => blossom(x!, y!, r!))
      .join('') +
    repeat(9, () => oval(0, 0, 1.3, 0.7, '#ffccd8', 'class="sakura-petal"')) +
    '</svg>' +
    at(45, 23, screen) +
    at(100, 23, screen) +
    repeat(2, (i) => rect(54 + i * 45, 22, 2, 47, '#693c38')) +
    rect(42, 68, 71, 3, '#693c38')
  );
}

// A scarfed fighter braces, gathers light between both hands, then lunges.
export function energyDuel() {
  const cyan = '#67edff';
  return (
    '<svg x="114" y="42" width="33" height="18" overflow="hidden"><g id="anime-film">' +
    '<defs>' +
    grad('duel-sky', '#211438', '#723b93', '#fc897f') +
    '<radialGradient id="duel-light"><stop stop-color="#fff"/><stop offset=".45" stop-color="#6ffbff"/><stop offset="1" stop-color="#009aff" stop-opacity="0"/></radialGradient></defs>' +
    rect(0, 0, 33, 18, 'url(#duel-sky)') +
    path('M0 11L4 8L13 14L21 9L25 12L30 6L33 8V18H0Z', '#412466') +
    path('M0 16L13 15L22 17L33 15V18H0Z', night) +
    '<g id="duel-sparks">' +
    repeat(12, () => path('', 'none', cyan, 0.55)) +
    '</g>' +
    path('', 'none', night, 2.4, 'id="duel-legs"') +
    '<g id="duel-fighter">' +
    path('M-2 0L-1 -5L2 -6L2 0Z', gold) +
    rect(-2, -1, 4, 1.3, '#d13b58') +
    dot(1, -7, 2.1, '#e99466') +
    path('M-1 -6L-3 -8L-1 -8L-2 -10L1 -9L3 -10L3 -8L0 -7Z', ivory) +
    dot(2, -7, 0.45, night) +
    path('M1 -5H-2L-5 -7L-9 -6', 'none', '#ff4664', 1.3, 'id="duel-scarf"') +
    path('', 'none', gold, 1.5, 'id="duel-arms"') +
    '</g>' +
    '<g id="duel-beam">' +
    path('M0 -3L19 -7V7L0 3Z', '#00bfff') +
    path('M0 -2L19 -5V5L0 2Z', cyan) +
    path('M0 -1L19 -3V3L0 1Z', 'white') +
    '</g>' +
    '<g id="duel-orb">' +
    dot(0, 0, 10, 'url(#duel-light)') +
    dot(0, 0, 5, '#edffff', 'stroke="#48eaff" stroke-width="1"') +
    oval(0, 0, 7, 5.8, 'none', 'stroke="#abfcff" stroke-width=".6" stroke-dasharray="9 3"') +
    '</g></g></svg>'
  );
}

export function duelDrive() {
  const fighter = $('#duel-fighter'),
    legs = $('#duel-legs'),
    arms = $('#duel-arms'),
    scarf = $('#duel-scarf');
  const orb = $('#duel-orb'),
    beam = $('#duel-beam'),
    sparks = $('#duel-sparks').children;
  return (time: number) => {
    const t = time % 6;
    const charge = phase(t, 0, 3.3),
      fire = phase(t, 3.4, 0.22) - phase(t, 4.65, 0.55);
    const power = (0.16 + 0.84 * charge) * (1 - phase(t, 4.7, 0.6)) + 0.16 * phase(t, 5.5, 0.5);
    const brace = phase(t, 0, 3) - phase(t, 5, 1);
    const x = 8 - brace + 2 * fire,
      y = 11 + brace - fire;
    set(fighter, 'transform', `translate(${x} ${y}) rotate(${15 * fire})`);
    set(legs, 'd', `M2 16L${x - 2} 14L${x} ${y}L12 12L14 16`);
    set(scarf, 'd', `M1 -5H-2Q-5 ${-7 + Math.sin(t * 7)} -9 -6`);
    const spread = 1 + 2.4 * brace - 2.8 * fire;
    set(arms, 'd', `M1 -4L4 ${-3 + spread}H6M1 -4L4 ${-3 - spread}H6`);
    const center = 15 + 3 * brace + fire;
    set(orb, 'transform', `translate(${center} 8.5) scale(${power * (1 + 0.045 * Math.sin(t * 15))}) rotate(${t * 108})`);
    set(beam, 'transform', `translate(${center} 8.5) scale(${fire} ${fire})`);
    for (let i = 0; i < sparks.length; i++) {
      const a = i * 2.4 + t * 0.6,
        f = (t * 1.35 + i * 0.37) % 1,
        r = 4 * power + 12 * (1 - f);
      const dx = Math.cos(a),
        dy = Math.sin(a);
      set(sparks[i], 'd', `M${center + r * dx} ${8.5 + r * dy}l${dx * 2} ${dy * 2}`);
      set(sparks[i], 'opacity', Math.sin(f * Math.PI) * power * (1 - fire));
    }
  };
}

export function animeArt() {
  const wood = '#633a36',
    trim = '#a6684b';
  let s =
    rect(3, 16, 150, 60, '#aa7359') +
    rect(3, 18, 150, 53, '#80504a') +
    repeat(5, (i) => rect(5 + i * 36, 18, 3, 55, wood)) +
    rect(3, 16, 150, 4, wood) +
    blossomWindow() +
    rect(3, 73, 150, 17, '#d4b578') +
    repeat(8, (i) => rect(3, 74 + i * 2, 150, 0.5, '#bfa36b')) +
    path('M3 81H153M46 73L39 90M108 73L115 90', 'none', '#64644b', 1.6);
  // Matching spines group each manga series.
  const spines = ['#eee3cf', '#d99784', '#8db9bd', '#f3dfaf', '#d0bdd8'];
  s +=
    rect(8, 28, 33, 48, wood, 1) +
    rect(10, 30, 29, 44, '#382638') +
    repeat(3, (r) =>
      at(
        9,
        44 + r * 15,
        repeat(8, (i) =>
          at(
            2 + i * 3.4,
            0,
            rect(0, -12, 3, 12, spines[r + (i < 5 ? 0 : 1)], 0.4) +
              rect(0, -11, 3, 2, r % 2 ? teal : '#ce5258') +
              rect(0.8, -8, 1.3, 4, steel) +
              dot(1.5, -1.7, 0.7, night),
          ),
        ) + rect(0, 0, 31, 2, trim),
      ),
    ) +
    rect(7, 27, 35, 3, trim) +
    rect(13, 24, 12, 3, night) +
    rect(14, 22, 11, 2, ivory);
  // Paper lanterns, with a warm pool of light around each shade.
  for (const x of [46, 109]) {
    s += at(
      x,
      31,
      oval(0, 1, 16, 15, 'url(#plasmaGlow)') +
        rect(-0.6, -15, 1.2, 9, night) +
        rect(-3, -8, 6, 16, wood, 1) +
        rect(-5.5, -7, 11, 14, '#ffb665', 5) +
        rect(-3.6, -6.5, 7.2, 13, '#ffe5ac', 3.5) +
        repeat(5, (i) => rect(-5, -4 + i * 2, 10, 0.5, '#b44b3655')) +
        rect(-0.6, 8, 1.2, 4, coral),
    );
  }
  // Television and wooden cabinet.
  s +=
    rect(112, 65, 37, 11, wood, 1) +
    rect(111, 64, 39, 2, trim) +
    repeat(2, (i) => rect(114 + i * 17, 67, 16, 7, '#88564a', 1) + dot(126 - i * 7, 70, 1, brassLight)) +
    rect(128, 60, 5, 4, night) +
    rect(112, 40, 37, 22, night, 1.5) +
    energyDuel() +
    dot(145, 61, 0.6, teal);
  // Low tea table, floor cushion and a reader sitting cross-legged.
  s +=
    oval(60, 85, 15, 3, '#843853') +
    rect(47, 81, 27, 4, '#b9566d', 2) +
    repeat(2, (i) => rect(77 + i * 23, 76, 3, 9, wood)) +
    rect(74, 74, 32, 4, wood, 1) +
    rect(74, 73, 32, 2, trim, 1) +
    rect(88, 70, 13, 3, '#37586b', 0.4) +
    rect(88, 71, 12, 1, ivory) +
    rect(89, 67, 12, 3, coral, 0.4) +
    rect(89, 68, 11, 1, paper) +
    path('M77 68H84L83 73H78Z', '#acd7c6') +
    oval(80.5, 68, 3.5, 1, '#6b8641') +
    path('M80 66q-2 -2 0 -4t0 -4', 'none', ivory, 0.7, 'id="tea-steam"') +
    at(
      61,
      86,
      rect(-4, -19, 8, 12, '#577b9b', 2) +
        path('M-3 -17L0 -12L3 -17', 'none', '#accad1', 1) +
        cls(
          'turn-head',
          dot(0, -22.5, 4, '#e4a77b') +
            path('M-4 -21Q-6 -27 0 -27Q4 -27 5 -24L1 -24L-2 -20Z', '#422b35') +
            dot(2.2, -22.5, 0.6, night) +
            dot(-3, -21, 1, '#e4a77b'),
        ),
      'id="tatami-reader"',
    ) +
    oval(61, 80, 8, 3, night) +
    path('M55 78L65 82M67 78L57 82', 'none', '#38364c', 3.5) +
    path('M62 70Q63 76 68 75', 'none', '#577b9b', 2.7, 'id="tatami-arm"') +
    at(
      69,
      75,
      path('M-6 -8L0 -6L6 -8V0L0 2L-6 0Z', ivory, '#be4760', 0.9) +
        repeat(2, (i) => rect(-5 + 6 * i, -5, 4, 3, steel) + rect(-5 + 6 * i, -1, 4, 0.7, steel)) +
        path('M0 -6V2', 'none', night, 0.6) +
        path('M0 1V-6L5 -8V-1Z', paper, steel, 0.35, 'id="manga-leaf"') +
        dot(-4, 0, 1.2, '#e4a77b'),
      'id="manga-volume"',
    );
  return s;
}

function animeDrive(tower: Tower): RoomDrive {
  const petals = document.querySelectorAll('.sakura-petal'),
    duel = duelDrive();
  const head = $('#tatami-reader .turn-head'),
    arm = $('#tatami-arm'),
    tea = $('#tea-steam');
  const volume = $('#manga-volume'),
    leaf = $('#manga-leaf'),
    film = $('#anime-film');
  let time = 0,
    reading = false;
  function tick(dt: number) {
    time += dt / 1000;
    petals.forEach((petal, i) => {
      const f = (time / (4 + (i % 4)) + i * 0.381) % 1;
      const x = 12 + i * 3 + 12 * f + 3 * Math.sin(f * 7 + i);
      set(petal, 'transform', `translate(${x} ${46 * f}) rotate(${f * 480 + i * 71})`);
    });
    if (!reading) duel(tower.reduced ? 3.2 : time);
    set(tea, 'transform', `translate(${Math.sin(time * 2)} ${-time % 3})`);
    set(tea, 'opacity', 0.65 * Math.sin((Math.PI * (time % 3)) / 3));
    set(head, 'transform', `rotate(${(reading ? 22 : -9) + 2 * Math.sin(time * 2)} 0 -20)`);
    if (reading) {
      const turn = Math.min(1, (time % 5) / 1.1);
      set(leaf, 'transform', `scale(${Math.cos(turn * Math.PI)} ${1 + 0.38 * Math.sin(turn * Math.PI)})`);
    }
  }
  function show(id: string) {
    reading = id === 'manga';
    set(volume, 'visibility', reading ? 'visible' : 'hidden');
    set(film, 'opacity', reading ? 0 : 1);
    set(arm, 'd', reading ? 'M62 70Q62 75 65 75' : 'M62 70Q62 77 66 78');
    tick(0);
  }
  function replay(id: string) {
    tower.show($('#room-anime'));
    show(id);
  }
  show('anime');
  let latest: string | undefined;
  /** What was added last decides whether it is an evening with a film or with a book. */
  function learn({ added: [entry] }: Shelf) {
    if (entry === undefined || entry.id === latest) return;
    latest = entry.id;
    show(entry.kind === 'MANGA' ? 'manga' : 'anime');
  }
  return { tick: tower.reduced ? undefined : tick, learn, replays: () => ({ heading: 'Preview', choices: animeModes }), replay };
}

/** A tatami room with a screen, a shelf of manga and cherry blossoms outside. */
export const anime: RoomDefinition = {
  key: 'anime',
  name: 'Anime & Manga',
  about: 'Anime and manga in the Media collection, including MyAnimeList imports.',
  page: '/media?kind=ANIME',
  seed: 715575438,
  color: '#ff9ed2',
  art: () => animeArt,
  routes: [event('anime', 'search', 'Search index update'), link('Planned', 'Linked memories', 'anime', 'brain')],
  service: 'media',
  reading: shelf(['ANIME', 'MANGA'], 'title', 'titles', 'Under way'),
  drive: animeDrive,
};

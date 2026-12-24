import type { RoomDefinition, RoomDrive } from './room.ts';
import { event, link } from './routes.ts';
import { $, set } from './dom.ts';
import { phase } from './motion.ts';
import { at, brass, brassLight, cls, coral, dot, gold, grad, ivory, night, oval, path, rect, repeat, steel, steelLight, teal } from './svg.ts';
import { isShelved, shelf } from './media.ts';
import type { Tower } from './tower.ts';

// Three miniature, original films for the shared Media collection.
export const cinemaFilms = { space: 'Orbit', city: 'Night drive', mountains: 'Alpine sunset' };

export function filmArt(film: string) {
  if (film === 'space') {
    return (
      rect(0, 0, 88, 38, 'url(#orbit-sky)') +
      repeat(46, (i) => dot((i * 37) % 88, (i * i * 3 + i * 11) % 37, 0.28 + (i % 4) * 0.12, ivory)) +
      dot(64, 18, 14, 'url(#film-planet)') +
      path('M42 25Q37 21 51 18M77 12Q96 9 82 16Q65 24 42 25', 'none', '#ffda9d', 1.6) +
      dot(73, 5, 2, '#b5e5fc') +
      path('M0 37Q37 24 88 34V38H0Z', '#455384') +
      path('M0 36Q37 23 88 33', 'none', '#78d5ed', 1.2) +
      at(
        20,
        21,
        path('M-6 0L-14 3L-6 4Z', '#6ae8fe') +
          path('M-7 0L-9 -5L-2 -2Q5 -4 10 0L-2 4H-7Z', ivory) +
          path('M-4 1L-7 6L4 1Z', coral) +
          oval(3, -0.6, 2.4, 1.3, '#335d85'),
        'id="film-motion"',
      )
    );
  }
  if (film === 'city') {
    const skyline = repeat(10, (i) => {
      const h = 10 + ((i * 7) % 16);
      return at(
        11 * i,
        27 - h,
        rect(0, 0, 10, h, i % 2 ? '#263057' : '#3e396e') + repeat(3, (j) => rect(2, 2 + j * 3, 5, 1.2, (i + j) % 3 ? gold : '#87dcff')),
      );
    });
    return (
      rect(0, 0, 88, 38, 'url(#drive-sky)') +
      dot(66, 8, 5, '#ffe7be') +
      '<g id="film-motion">' +
      skyline +
      '</g>' +
      rect(0, 26, 88, 12, '#19192c') +
      rect(0, 26, 88, 1.2, '#ff9b8b') +
      '<g id="film-road">' +
      repeat(7, (i) => rect(16 * i, 35, 8, 1, ivory)) +
      '</g>' +
      at(
        38,
        31,
        path('M10 -3L41 -1L41 3L10 -1Z', '#ffe69666') +
          path('M-12 0V-5L-6 -6L-2 -10H6L10 -6L15 -4V0Z', '#e95853') +
          path('M-4 -6L-1 -9H5L8 -6Z', '#91dcf4') +
          rect(12, -4, 3, 2, ivory) +
          repeat(2, (i) => dot(-6 + i * 15, 0, 3, night) + dot(-6 + i * 15, 0, 1.4, steelLight)),
      )
    );
  }
  return (
    rect(0, 0, 88, 38, 'url(#alpine-sky)') +
    dot(56, 15, 9, '#ffe69f') +
    path('M0 29L18 10L32 21L42 11L66 25L83 9L88 14V38H0Z', '#a05978') +
    path('M11 17L18 10L26 16L20 14L18 16L16 14ZM36 17L42 11L52 17L43 14L42 16Z', '#ffdcc3') +
    path('M0 18L41 31L88 19V38H0Z', '#483a65') +
    repeat(18, (i) => at(5 * i, 38, path(`M-5 0L0 -${5 + Math.abs(9 - i) * (1 + (i % 2) * 0.5)}L5 0Z`, '#232842'))) +
    at(
      0,
      0,
      repeat(3, (i) => at(-6 * i, (i % 2) * 4, path('M-2 0Q0 0 1 1Q2 0 4 0', 'none', night, 0.9))),
      'id="film-motion"',
    )
  );
}

export function cinemaArt() {
  const seat = (x: number, y: number) =>
    at(
      x,
      y,
      rect(-8, -11, 16, 13, '#300f26', 4) +
        rect(-7, -11, 14, 10, '#a32f48', 3) +
        rect(-6, -9, 12, 8, '#78233c', 2) +
        rect(-8, -5, 2.5, 6, '#50142c', 1) +
        rect(6, -5, 2.5, 6, '#50142c', 1),
    );
  let s =
    '<defs>' +
    '<linearGradient id="velvet"><stop stop-color="#590e29"/><stop offset=".56" stop-color="#bf2944"/><stop offset="1" stop-color="#78122a"/></linearGradient>' +
    '<linearGradient id="cinema-light"><stop stop-color="#fff5c3"/><stop offset="1" stop-color="#fff5c3" stop-opacity=".16"/></linearGradient>' +
    grad('orbit-sky', '#12163d', '#3b4288', '#915aa1') +
    grad('drive-sky', '#394589', '#fa89a4') +
    grad('alpine-sky', '#ed746e', '#ffbd77') +
    '<radialGradient id="film-planet" cx=".28" cy=".24" r=".8"><stop stop-color="#fff5c3"/><stop offset=".45" stop-color="#ffac68"/><stop offset="1" stop-color="#ab4267"/></radialGradient>' +
    '</defs>' +
    rect(3, 16, 150, 74, '#25162b') +
    rect(30, 21, 96, 44, '#100e20', 1) +
    '<svg x="34" y="24" width="88" height="38" overflow="hidden"><g id="film-screen">' +
    filmArt('space') +
    '</g></svg>' +
    rect(19, 63, 118, 3, 'url(#copper)', 1);
  // Velvet drapes gather in the wings when the lights go down.
  for (const side of [1, -1]) {
    s +=
      `<g transform="translate(${side === 1 ? 0 : 156} 0) scale(${side} 1)">` +
      at(
        19,
        21,
        cls(
          'cinema-drape',
          rect(0, 0, 16, 42, '#671634') + repeat(5, (i) => rect(i * 3.2, 0, 3.2, 42, 'url(#velvet)', 0.5)) + rect(15.5, 0, 0.5, 42, '#efa851'),
        ),
      ) +
      oval(11, 47, 10, 16, 'url(#plasmaGlow)') +
      rect(8, 41, 6, 9, '#ffce87', 2) +
      rect(7, 49, 8, 2, brass, 1) +
      repeat(3, (i) => rect(9 + i * 3, 68 + i * 8, 6, 1.6, gold, 0.5)) +
      '</g>';
  }
  s +=
    rect(18, 18, 120, 5, '#861c3a', 1) +
    rect(18, 22, 120, 1, brassLight) +
    path('M18 29L122 24V62L18 32Z', 'url(#cinema-light)', 'none', 0, 'id="projector-beam"') +
    rect(11, 16, 2, 10, steel) +
    rect(6, 25, 11, 9, steel, 1) +
    rect(15, 27, 5, 6, night, 1) +
    rect(19, 27, 2, 6, '#fff5cd', 1) +
    dot(9, 30, 1, teal) +
    rect(3, 16, 150, 74, '#ffcd85', 0, 'id="house-light" opacity="0"') +
    path('M74 66H82L91 90H65Z', '#7f233a') +
    repeat(3, (i) => rect(75 - i * 2, 70 + i * 8, 6 + i * 4, 1.2, gold, 0.6));
  // One viewer in the front row, seen from behind.
  s += at(
    96,
    70,
    rect(-6, -3, 12, 8, '#41858a', 2) +
      dot(0, -6, 5, '#d99465') +
      dot(-4.3, -5, 1.2, '#d99465') +
      dot(4.3, -5, 1.2, '#d99465') +
      path('M-5 -6Q-6 -12 0 -12Q6 -12 5 -6L3 -3H-3Z', '#342134'),
    'id="moviegoer"',
  );
  for (const side of [-1, 1]) {
    s += repeat(3, (i) => seat(78 + side * (18 + i * 17), 80)) + repeat(3, (i) => seat(78 + side * (22 + i * 18), 89));
  }
  return (
    s +
    at(
      106,
      74,
      path('M-4 -7H4L3 0H-3Z', ivory) +
        repeat(3, (i) => rect(-3 + i * 2.5, -7, 1.3, 7, '#da394c')) +
        repeat(6, (i) => dot(-3 + i * 1.25, -7 - (i % 2), 1.45, i % 2 ? gold : ivory)),
    ) +
    path('', 'none', '#4e9693', 2.5, 'id="popcorn-arm"') +
    dot(0, 0, 1.4, '#e3a06d', 'id="popcorn-hand"')
  );
}

function cinemaDrive(tower: Tower): RoomDrive {
  const screen = $('#film-screen'),
    curtains = document.querySelectorAll('.cinema-drape');
  const beam = $('#projector-beam'),
    light = $('#house-light'),
    viewer = $('#moviegoer');
  const arm = $('#popcorn-arm'),
    hand = $('#popcorn-hand');
  let film = 'space',
    next: string | null = null,
    elapsed = 0,
    time = 0;
  let motion = $('#film-motion'),
    road: Element;
  function show(id: string) {
    film = id;
    screen.innerHTML = filmArt(id);
    motion = $('#film-motion');
    road = $('#film-road');
    time = 0;
  }
  function tick(dt: number) {
    time += dt / 1000;
    let closed = 0;
    if (next) {
      elapsed += dt / 1000;
      closed = phase(elapsed, 0, 1.1) - phase(elapsed, 1.95, 1.2);
      if (elapsed >= 1.1 && film !== next) show(next);
      if (elapsed >= 3.15) next = null;
    }
    curtains.forEach((el) => set(el, 'transform', `scale(${1 + 2.7 * closed} 1)`));
    set(light, 'opacity', closed * 0.17);
    set(beam, 'opacity', (1 - closed) * (0.24 + 0.02 * Math.sin(time * 16)));
    if (film === 'space') {
      set(motion, 'transform', `translate(${31 - 15 * Math.cos(time * 0.54)} ${18 + 7 * Math.cos(time * 0.72)}) rotate(${-12 * Math.sin(time * 0.72)})`);
    } else if (film === 'city') {
      for (let i = 0; i < motion.children.length; i++) {
        const x = ((i * 11 + 121 - ((time * 12) % 110)) % 110) - 11;
        set(motion.children[i], 'transform', `translate(${x} ${17 - ((i * 7) % 16)})`);
      }
      set(road, 'transform', `translate(${-((time * 48) % 16)} 0)`);
    } else set(motion, 'transform', `translate(${((time * 7) % 112) - 5} ${9 + 2 * Math.sin(time * 2)})`);
    const t = time % 7,
      bite = phase(t, 1.4, 0.75) - phase(t, 2.65, 0.85);
    const x = 106 - 5 * bite,
      y = 66 - 3 * bite;
    set(viewer, 'transform', `translate(96 70) rotate(${5 * bite})`);
    set(arm, 'd', `M100 70Q106 72 ${x} ${y}`);
    set(hand, 'transform', `translate(${x} ${y})`);
  }
  function change(id?: string) {
    const films = Object.keys(cinemaFilms);
    const target = id ?? films[(films.indexOf(film) + 1) % films.length];
    if (tower.reduced) show(target);
    else {
      next = target;
      elapsed = 0;
    }
    tick(0);
  }
  function replay(id: string) {
    tower.show($('#room-cinema'));
    change(id);
  }
  tick(0);
  return {
    tick: tower.reduced ? undefined : tick,
    happened: (event) => {
      if (isShelved('cinema', event)) change();
    },
    replays: () => ({ heading: 'Choose a feature', choices: cinemaFilms }),
    replay,
  };
}

/** A film on the screen, and one viewer with popcorn. */
export const cinema: RoomDefinition = {
  key: 'cinema',
  name: 'Cinema',
  about: 'Movies and series in the Media collection. A newly logged movie changes the feature.',
  page: '/media?kind=MOVIE',
  seed: 715575438,
  color: '#ff9ed2',
  art: () => cinemaArt,
  routes: [event('cinema', 'search', 'Search index update'), link('Planned', 'Linked memories', 'cinema', 'brain')],
  service: 'media',
  reading: shelf(['MOVIE', 'SERIES'], 'title', 'titles', 'Watching now'),
  drive: cinemaDrive,
};

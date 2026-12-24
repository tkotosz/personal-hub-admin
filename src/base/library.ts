import type { RoomDefinition, RoomDrive } from './room.ts';
import { event, link } from './routes.ts';
import { shelf } from './media.ts';
import type { Tower } from './tower.ts';
import { $, set } from './dom.ts';
import { clockFace, person } from './figures.ts';
import { at, brass, brassLight, cls, coral, dot, gold, ivory, night, oval, path, pick, rand, rect, repeat } from './svg.ts';

// Reading room in the left bay of the media floor.
export function libraryArt(w: number, h: number, F: number) {
  const walnut = '#532f29',
    trim = '#a66840',
    ink = '#291c25';
  const colors = ['#9e4445', '#e2ad65', '#547e78', '#6d85a0', '#d27a55', '#887090', '#bda877', '#39615b'];
  function spine(x: number, y: number, width: number, height: number, color: string) {
    return at(
      x,
      y - height,
      rect(0, 0, width, height, color, 0.45) +
        rect(0.35, 0.5, 0.5, height - 1, '#ffffff30') +
        rect(0.5, 1.3, width - 1, 0.65, '#ffdf95bb') +
        rect(0.5, height - 2, width - 1, 0.65, '#ffdf95aa'),
    );
  }
  function bookcase(x: number) {
    let shelves = rect(x, 20, 30, 67, ink, 1);
    for (let row = 0; row < 5; row++) {
      const y = 33 + row * 13;
      let pos = 0;
      while (pos < 25) {
        const width = 3 + rand(3);
        if (pos + width > 26) break;
        shelves += spine(x + 2 + pos, y, width, 7 + rand(5), pick(colors));
        pos += width + 0.45;
      }
      shelves += rect(x, y, 30, 2, trim) + rect(x, y + 1.5, 30, 1, walnut);
    }
    return shelves + rect(x, 20, 2, 67, walnut) + rect(x + 28, 20, 2, 67, walnut);
  }
  let s =
    rect(3, 16, w - 6, F - 16, '#50323a') +
    rect(3, 66, w - 6, 24, '#342129') +
    rect(3, 65, w - 6, 2, trim) +
    bookcase(8) +
    bookcase(38) +
    rect(6, 18, 64, 3, 'url(#copper)', 1) +
    rect(7, 86, 62, 4, walnut, 1) +
    rect(7, 29, 62, 1.4, brassLight, 1);
  // Wheels ride on the upper rail. The feet lean out into the room.
  s += at(
    31,
    30,
    repeat(2, (i) => dot(i * 13, 0, 2.1, night) + dot(i * 13, 0, 1.1, gold)) +
      '<g transform="skewX(-10)">' +
      repeat(8, (i) => rect(0, 4 + i * 7, 13, 1.6, '#d2995e', 0.6)) +
      repeat(2, (i) => rect(i * 13 - 1, 0, 2.2, 58, walnut, 1) + rect(i * 13 - 0.6, 1, 1, 56, '#d19958', 0.5) + dot(i * 13, 58, 1.8, night)) +
      '</g>',
  );
  // Mantel, clock and fire.
  s +=
    rect(73, 51, 32, 39, '#815042', 1) +
    repeat(6, (i) => rect(73, 55 + i * 6, 32, 1, '#603835')) +
    rect(70, 49, 38, 4, 'url(#copper)', 1) +
    rect(71, 86, 36, 4, trim, 1) +
    path('M77 86V68C77 53 101 53 101 68V86Z', ink, '#c08357', 1.3) +
    clockFace(89, 36, 9) +
    oval(89, 77, 27, 24, 'url(#plasmaGlow)', 'id="hearth-light"') +
    repeat(3, (i) =>
      at(83 + i * 6, 82, cls('library-flame', path('M0 0Q-7 -2 -2 -10L0 -16Q1 -10 4 -8Q9 -1 0 0Z', '#ee703b') + path('M0 0Q-4 -1 0 -9Q6 -1 0 0Z', '#ffda72'))),
    ) +
    path('M81 83L96 80M82 80L97 84', 'none', '#794331', 3) +
    rect(78, 84, 22, 2, night) +
    repeat(5, (i) => rect(80 + i * 4, 80, 1, 5, night));
  // Reading light, rug and a deep green chair.
  s +=
    oval(122, 89, 28, 2.5, '#ab5350') +
    oval(122, 89, 22, 1.4, '#e4ad6f') +
    rect(108, 43, 1.5, 45, brassLight) +
    rect(104, 87, 10, 2, brass, 1) +
    path('M100 45L104 35H114L118 45Z', gold) +
    oval(109, 45, 9, 1.6, '#fff0bb') +
    path('M101 46H117L143 83H92Z', 'url(#cone)') +
    oval(112, 49, 27, 26, 'url(#plasmaGlow)') +
    rect(120, 51, 25, 35, '#234744', 6) +
    rect(121, 52, 22, 29, '#49746a', 5) +
    repeat(2, (i) => rect(114 + i * 24, 84, 4, 6, ink, 1) + dot(131 + i * 7, 59, 1.2, '#30564e')) +
    rect(111, 75, 31, 11, '#326158', 4) +
    rect(110, 73, 28, 6, '#69947a', 2) +
    at(126, 80, person({ flip: true, sit: true, shirt: '#c56f50', glasses: true, turnHead: true, arm: null }), 'id="book-reader"') +
    rect(135, 69, 11, 17, '#284f49', 3) +
    rect(134, 68, 12, 5, '#588675', 2);
  const page = path('M0 0V-7Q4 -10 8 -9V-2Z', ivory) + repeat(3, (i) => path(`M1 ${-6 + i * 1.6}l5 -1.3`, 'none', '#ad987e', 0.55));
  s +=
    at(
      117,
      73,
      path('M-9 -3L0 0L9 -3', 'none', '#843444', 2) +
        '<g transform="scale(-1 1)">' +
        page +
        '</g>' +
        page +
        '<g id="book-page">' +
        page +
        '</g>' +
        path('M0 0L0 3L1 2', 'none', coral, 0.9),
    ) +
    path('M128 65Q130 74 123 71', 'none', '#c56f50', 3) +
    dot(123, 71, 1.5, '#e3a16f') +
    dot(110, 70, 1.1, '#e3a16f');
  return s;
}

function libraryDrive(tower: Tower): RoomDrive {
  const flames = document.querySelectorAll('.library-flame'),
    light = $('#hearth-light');
  const head = $('#book-reader .turn-head'),
    page = $('#book-page');
  let time = 0;
  function tick(dt: number) {
    time += dt / 1000;
    flames.forEach((flame, i) => {
      const t = time * 5 + i * 2.7;
      const height = 0.8 + 0.17 * Math.sin(t) + 0.1 * Math.sin(t * 2.4) - 0.15 * Math.abs(i - 1);
      set(flame, 'transform', `skewX(${9 * Math.cos(t * 0.7)}) scale(1 ${height})`);
    });
    set(light, 'opacity', 0.8 + 0.12 * Math.sin(time * 6) + 0.08 * Math.sin(time * 11));
    const turn = Math.min(1, Math.max(0, ((time % 9) - 3) / 1.4));
    const angle = Math.PI * turn,
      lift = Math.sin(angle);
    set(page, 'transform', `scale(${Math.cos(angle)} ${1 + 0.65 * lift})`);
    set(page, 'opacity', turn === 0 || turn === 1 ? 0 : 1);
    set(head, 'transform', `rotate(${19 + 3 * Math.sin(time * 1.8) - 6 * lift} 0 -20)`);
  }
  tick(0);
  return { tick: tower.reduced ? undefined : tick };
}

/** A reading room by the fire. */
export const library: RoomDefinition = {
  key: 'library',
  name: 'Library',
  about: 'Books you’re reading, want to read or have finished. Part of the Media collection.',
  page: '/media?kind=BOOK',
  seed: 1404488458,
  wall: '#50323a',
  color: '#ff9ed2',
  art: () => libraryArt,
  routes: [event('library', 'search', 'Search index update'), link('Planned', 'Linked memories', 'library', 'brain')],
  service: 'media',
  reading: shelf(['BOOK'], 'book', 'books', 'Reading now'),
  drive: libraryDrive,
};

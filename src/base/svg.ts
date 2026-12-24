// Colors and the small functions the tower is drawn with. Each one gives a piece of SVG as text: the picture has thousands of
// parts and is drawn once, so it goes in as one string.

/** The tower's width in drawing units, without the lifts. */
export const W = 360;

export const night = '#141827';
export const brass = '#8a7a58';
export const brassLight = '#c9b37e';
export const ivory = '#f5f2ea';
export const paper = '#e8dcc0';
export const teal = '#53d5c6';
export const coral = '#ff8496';
export const gold = '#ffc46b';
export const lilac = '#a99be0';
export const steel = '#3c4360';
export const steelLight = '#7d869f';

// Seeded randomness, so every load draws the same picture.
const SEED = 42;
let seed = SEED;
/** A whole number from 0 up to, not including, `n`. */
export const rand = (n: number): number => {
  seed = (seed * 16807) % 2147483647;
  return Math.floor((seed / 2147483647) * n);
};
export const pick = <T>(list: T[]): T => list[rand(list.length)];
/** Draws with the random numbers from a given start, whatever was drawn before: the same start gives the same picture. */
export function fromSeed<T>(start: number, draw: () => T): T {
  seed = start;
  return draw();
}
export const fromStart = <T>(draw: () => T): T => fromSeed(SEED, draw);

/** A text from the hub, safe inside HTML and its attributes. The drawings and dialogs take their texts as HTML. */
export const escaped = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const rect = (x: number, y: number, w: number, h: number, fill: string, r = 0, extra = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${extra}/>`;
export const dot = (x: number, y: number, r: number, fill: string, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
export const oval = (x: number, y: number, rx: number, ry: number, fill: string, extra = '') =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${extra}/>`;
export const path = (d: string, fill = 'none', stroke = 'none', width = 1, extra = '') =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
/** Moves what is drawn around (0, 0) to its place. */
export const at = (x: number, y: number, content: string, extra = '') => `<g transform="translate(${x} ${y})" ${extra}>${content}</g>`;
export const cls = (name: string, content: string, style = '') => `<g class="${name}" ${style ? `style="${style}"` : ''}>${content}</g>`;
export const txt = (x: number, y: number, text: string, fill = ivory, size = 7, anchor = 'start', weight = 600, extra = '') =>
  `<text x="${x}" y="${y}" fill="${fill}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" ${extra}>${text}</text>`;
export const repeat = (n: number, draw: (i: number) => string) => Array.from({ length: n }, (_, i) => draw(i)).join('');
/** A gradient from top to bottom. */
export const grad = (id: string, ...colors: string[]) =>
  `<linearGradient id="${id}" x2="0" y2="1">${colors.map((c, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient>`;

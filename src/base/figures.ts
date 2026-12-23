import type { Point } from './layout.ts';
import { at, brass, cls, coral, dot, gold, ivory, lilac, night, oval, path, pick, rect, repeat, steel, teal } from './svg.ts';

export const SKINS = ['#ecac81', '#bd7650', '#ffd2a3', '#9a5b3c', '#e0a47a'];
export const HAIRS = ['#302333', '#6e3c36', '#daa269', '#394461', '#c7c2cf', '#8a4b2c'];
export const SHIRTS = [teal, coral, gold, lilac, '#7fc8ff', '#9ee07f'];
export const PANTS = ['#2b3550', '#3b2f4a', '#4a3a2a', '#26303f', '#1f2a2e'];
/** A darker shade of a #rrggbb colour. */
export const shade = (c: string) =>
  '#' +
  [1, 3, 5]
    .map((i) =>
      Math.round(parseInt(c.slice(i, i + 2), 16) * 0.72)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');

type Look = {
  flip?: boolean;
  shirt?: string;
  sit?: boolean;
  hold?: string;
  coat?: boolean;
  hat?: boolean;
  phones?: boolean;
  glasses?: boolean;
  /** Waves by itself, hangs still, or is not drawn (null): the room draws and moves its own. */
  arm?: boolean | null;
  /** Legs, body and arm the lift and the broker's crew move; `walking`: only the legs. */
  inspector?: boolean;
  walking?: boolean;
  turnHead?: boolean;
};
/**
 * A person standing on (0, 0). `arm` waves the front arm (the CSS animation), `sit` sits them on
 * something at their hips' height, `hold` is drawn in the front hand; hats and headphones by option.
 */
export function person({
  flip = false,
  shirt,
  sit = false,
  hold = '',
  arm = true,
  coat = false,
  hat = false,
  phones = false,
  glasses = false,
  inspector = false,
  walking = false,
  turnHead = false,
}: Look = {}): string {
  const skin = pick(SKINS),
    hair = pick(HAIRS),
    pants = pick(PANTS);
  shirt = shirt ?? pick(SHIRTS);
  let s = sit ? '' : oval(0, 0.4, 5.5, 1.3, '#00000055');
  // Legs and shoes
  if (inspector) {
    for (const side of [-1, 1]) s += at(side * 1.35, -9, cls('stride', rect(-1.3, 0, 2.6, 8.6, pants, 1) + oval(0.6, 8.5, 2.2, 1, night)));
    s += '<g class="inspector-body">';
  } else if (walking) {
    for (const side of [-1, 1]) s += at(side * 1.6, -9, cls('walking-leg', rect(-1.3, 0, 2.6, 8.6, pants, 1) + oval(0.6, 8.5, 2.2, 1, night)));
  } else
    s += sit
      ? rect(-2.6, -10, 9, 3.2, pants, 1.4) + rect(4.4, -8, 3, 7.6, pants, 1.2) + oval(6.6, -0.5, 2.6, 1.1, night)
      : rect(-3, -9.5, 2.6, 9, pants, 1) + rect(0.4, -9.5, 2.6, 9, pants, 1) + oval(-1.8, -0.5, 2.2, 1, night) + oval(2.2, -0.5, 2.2, 1, night);
  // Back arm
  s += path('M-2.6 -16L-4.4 -10.5', 'none', shade(coat ? ivory : shirt), 2.2) + dot(-4.5, -10, 1.1, skin);
  // Torso
  if (coat)
    s +=
      rect(-4.4, -18.6, 8.8, 12.4, ivory, 2.6) +
      rect(0.6, -18.6, 3.8, 12.4, '#00000014', 2) +
      rect(-1, -18, 2, 6, shirt, 0.6) +
      path('M0 -12V-6.4', 'none', '#c9c3b4', 0.5);
  else s += rect(-4.2, -18.6, 8.4, 10.6, shirt, 2.6) + rect(0.6, -18.6, 3.6, 10.6, '#00000022', 2) + rect(-4.2, -9, 8.4, 1, '#00000044');
  if (inspector && !coat) s += rect(-4, -13, 8, 1.4, '#ffe18a') + rect(-4, -10, 8, 1.7, night);
  // Head
  if (turnHead) s += '<g class="turn-head">';
  s +=
    rect(-1, -19.6, 2, 1.6, skin) +
    dot(0, -22.6, 3.8, skin) +
    dot(-3.4, -22.4, 1, skin) +
    dot(2.1, -22.9, 0.55, night) +
    path('M1.5 -20.6Q2.4 -20.2 3 -20.8', 'none', '#00000055', 0.4);
  s += pick([
    path('M-3.9 -23Q-4.3 -27.6 0 -27.2Q4.3 -27.6 3.9 -23Q1 -25.4 -3.9 -23Z', hair),
    path('M-3.9 -22Q-4.6 -27.8 0 -27.2Q4.4 -27.4 3.9 -23.6Q0 -25.2 -2.4 -22.2V-18.8H-4.2Z', hair),
    path('M-3.9 -23Q-4.3 -27.6 0 -27.2Q4.3 -27.6 3.9 -23Q1 -25.4 -3.9 -23Z', hair) + dot(-3.6, -27, 2, hair),
    path('M-3.9 -22.4Q-4 -25 -3 -25.4M3.9 -22.4Q4 -25 3 -25.4', 'none', hair, 1.2),
  ]);
  if (glasses) s += rect(0.6, -23.8, 3, 1.8, 'none', 0.6, `stroke="${night}" stroke-width=".5"`);
  if (phones) s += path('M-4.2 -22.6Q-4.4 -28.4 0 -28.2Q4.4 -28.4 4.2 -22.6', 'none', night, 1.1) + rect(-5.2, -24, 2, 3.4, night, 1);
  if (hat)
    s +=
      path('M-4.6 -24.4Q-4.6 -29.6 0 -29.6Q4.6 -29.6 4.6 -24.4Z', gold) + rect(-5.8, -24.8, 11.8, 1.3, '#e0a530', 0.6) + rect(-0.6, -29.4, 1.2, 4.8, '#e0a530');
  if (turnHead) s += '</g>';
  // Front arm
  const front = path('M0 0L4 5.5', 'none', coat ? ivory : shirt, 2.3) + dot(4.4, 6, 1.2, skin) + hold;
  if (arm !== null) s += at(2.6, -16.4, inspector ? cls('inspect-arm', front) : arm ? cls('arm', front) : front);
  if (inspector) s += '</g>';
  return `<g transform="scale(${flip ? -1 : 1} 1)">${s}</g>`;
}

// ---------------------------------------------------------------- furnishings

export function win(x: number, y: number, w: number, h: number, { curtain = false } = {}) {
  let s = rect(x - 2, y - 2, w + 4, h + 4, '#20243a', 1.5) + rect(x, y, w, h, 'url(#sky)', 1);
  s += path(`M${x + 3} ${y + h - 3}L${x + w * 0.45} ${y + 3}M${x + 7} ${y + h - 3}L${x + w * 0.45 + 4} ${y + 3}`, 'none', '#ffffff22', 1.4);
  s += rect(x + w / 2 - 0.6, y, 1.2, h, '#20243a') + rect(x, y + h / 2 - 0.6, w, 1.2, '#20243a');
  s += rect(x - 3.5, y + h + 1.5, w + 7, 2.4, '#6a7190', 1);
  if (curtain)
    s += path(
      `M${x - 2} ${y - 2}Q${x + 4} ${y + h / 2} ${x - 1} ${y + h + 1}H${x - 4}V${y - 2}Z M${x + w + 2} ${y - 2}Q${x + w - 4} ${y + h / 2} ${x + w + 1} ${y + h + 1}H${x + w + 4}V${y - 2}Z`,
      '#a8566f',
    );
  return s;
}
export function lampFix(x: number, F: number, top = 15) {
  return (
    path(`M${x - 18} ${F}L${x - 3} ${top + 4}H${x + 3}L${x + 18} ${F}Z`, 'url(#cone)', 'none', 0, 'class="nightglow"') +
    oval(x, F, 22, 2.6, '#ffe9b033', 'class="nightglow"') +
    oval(x, top + 7, 17, 15, 'url(#plasmaGlow)', 'opacity=".55"') +
    rect(x - 0.5, top, 1, 3, night) +
    path(`M${x - 5} ${top + 6}Q${x} ${top + 1} ${x + 5} ${top + 6}Z`, 'url(#copper)') +
    dot(x, top + 6, 1.6, '#ffe9b0')
  );
}
export function deskAt(x: number, y: number, w: number) {
  return (
    oval(x + w / 2, y + 15.6, w / 2 + 2, 1.3, '#00000044') +
    rect(x, y, w, 2.6, '#d9cfb8', 1) +
    rect(x + 1, y + 2.6, w - 2, 5, brass) +
    rect(x + 1, y + 2.6, w - 2, 1, '#00000033') +
    rect(x + 2, y + 7.6, 2.2, 8, night) +
    rect(x + w - 4.2, y + 7.6, 2.2, 8, night)
  );
}
export function plant(x: number, F: number) {
  return (
    oval(x, F, 6, 1.2, '#00000044') +
    path(`M${x - 4} ${F - 9}H${x + 4}L${x + 3} ${F}H${x - 3}Z`, '#b86b4b') +
    rect(x - 4.6, F - 10, 9.2, 2, '#cf7d5a', 0.8) +
    path(
      `M${x} ${F - 10}Q${x - 9} ${F - 16} ${x - 7} ${F - 24}Q${x - 2} ${F - 16} ${x} ${F - 10}M${x} ${F - 10}Q${x + 8} ${F - 18} ${x + 6} ${F - 27}Q${x + 1} ${F - 18} ${x} ${F - 10}M${x} ${F - 10}Q${x - 1} ${F - 20} ${x + 1} ${F - 30}`,
      '#4f9a6a',
      '#3b7a52',
      0.6,
    )
  );
}
export function poster(x: number, y: number, w: number, h: number, inner: string, frame = '#2a2436') {
  return rect(x - 1.5, y - 1.5, w + 3, h + 3, frame, 1) + `<svg x="${x}" y="${y}" width="${w}" height="${h}" overflow="hidden">${inner}</svg>`;
}
export function clockFace(x: number, y: number, r: number) {
  return at(
    x,
    y,
    dot(0, 0, r + 1.2, '#2a2f45') +
      dot(0, 0, r, ivory) +
      repeat(12, (i) => `<g transform="rotate(${i * 30})">${rect(-0.3, -r + 0.8, 0.6, i % 3 ? 1.2 : 2, night)}</g>`) +
      `<g class="clock-h">${rect(-0.6, -r * 0.5, 1.2, r * 0.55, night, 0.5)}</g><g class="clock-m">${rect(-0.4, -r * 0.8, 0.8, r * 0.85, night, 0.4)}</g>` +
      dot(0, 0, 0.9, coral),
  );
}

// ---------------------------------------------------------------- room shell

export function wire(points: Point[]) {
  const d = 'M' + points.map((p) => p.join(' ')).join('L');
  return path(d, 'none', '#101323', 3.3) + path(d, 'none', '#8c8faa', 1.5);
}

export function terminal([x, y]: Point) {
  return dot(x, y, 3, night) + dot(x, y, 2, '#aab0c9') + dot(x, y, 0.9, steel);
}

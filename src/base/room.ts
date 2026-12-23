import { STATES, type RoomKey, type TowerData } from './demo.ts';
import { at, dot, ivory, rect, repeat, txt } from './svg.ts';

/** Draws what is inside a room of width `w` and height `h`; its floor is at `F`. */
export type RoomArt = (w: number, h: number, F: number) => string;

const WALLS: Partial<Record<RoomKey, string>> = {
  mail: '#594154',
  activities: '#304959',
  brain: '#2f2a40',
  library: '#50323a',
  inventory: '#424158',
  morning: '#564454',
};

/** What makes a group a room one can open, by tap or by keyboard. */
export const openable = (key: RoomKey, label: string) => `id="room-${key}" class="room" data-key="${key}" tabindex="0" role="button" aria-label="${label}"`;

/** A room's walls, floor and title bar around what is drawn inside. */
export function shell(data: TowerData, key: RoomKey, x: number, y: number, w: number, h: number, art: RoomArt): string {
  const room = data.rooms[key];
  const F = h - 6;
  let s = rect(-1.2, -1.2, w + 2.4, h + 2.4, '#0b0e1d', 3) + rect(0, 0, w, h, 'url(#frame)', 2.4);
  // Back wall: panels, wainscot, a shadow under the ceiling
  s += rect(3, 15, w - 6, h - 18, WALLS[key] ?? 'url(#wall)');
  s += repeat(Math.floor((w - 6) / 18), (i) => rect(3 + 18 * (i + 1), 15, 0.7, F - 15 - 14, '#ffffff0d'));
  s += rect(3, F - 14, w - 6, 14, '#00000026') + rect(3, F - 14.6, w - 6, 1.2, '#ffffff1a');
  s += rect(3, 15, w - 6, 3, '#262b40') + rect(3, 18, w - 6, 10, 'url(#shadeTop)');
  s += rect(3, 15, w - 6, h - 18, '#070917', 0, 'class="dim"');
  s += art(w, h, F);
  // Floor boards
  s +=
    rect(3, F, w - 6, 3.4, '#4a3a33') +
    repeat(Math.floor((w - 6) / 14), (i) => rect(9 + i * 14 + (i % 2) * 4, F, 0.6, 3.4, '#00000033')) +
    rect(3, F, w - 6, 0.8, '#ffffff22');
  // Title bar with rivets
  s += rect(1.2, 1.2, w - 2.4, 12.6, 'url(#shell)', 1.2) + rect(1.2, 1.2, w - 2.4, 1, '#ffffff22', 1.2);
  s += [2.6, w - 2.6].map((rx) => dot(rx, h - 2.4, 0.7, '#ffffff55')).join('');
  s += txt(7, 11, room.name, ivory, key === 'bills' ? 8.1 : 9.2, 'start', 700);
  s += txt(w - 14, 10.8, room.sign, '#d2d7e9', 7.7, 'end', 500, 'class="room-sign"');
  s += dot(w - 7, 7.4, 2.6, '', `class="lamp ${room.lamp}"`);
  s += rect(0, 0, w, h, 'transparent', 2.4, 'class="hit"');
  return at(x, y, s, openable(key, `${room.name}, ${STATES[room.lamp]}`));
}

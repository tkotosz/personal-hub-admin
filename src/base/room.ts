import { type HubEvent, type RoomKey, STATES, type TowerData } from './data.ts';
import type { Point } from './layout.ts';
import type { Reading } from './reading.ts';
import type { Route } from './routes.ts';
import { at, dot, escaped, fromSeed, ivory, night, path, rect, repeat, steel, txt } from './svg.ts';
import type { Tower } from './tower.ts';

/** Draws what is inside a room of width `w` and height `h`; its floor is at `F`. */
export type RoomArt = (w: number, h: number, F: number) => string;

/** What can be acted out in a room: a button for each of `choices` (its label by the value `replay` gets). */
export type Replays = { note?: string; heading?: string; choices: Record<string, string> };

/** What lives in a room while it is in the tower. All of it is optional: a room may just stand there. */
export type RoomDrive = {
  /** Moves the room on by `dt` milliseconds. Not given when nothing moves, or when the owner asked for less motion. */
  tick?: (dt: number) => void;
  /** Something happened anywhere in the hub. */
  happened?: (event: HubEvent) => void;
  /** A light has reached this room: a real event it listens to, or a rule's action. */
  arrive?: (event: HubEvent) => void;
  /** The hub has told something new of the room; null when it does not answer. */
  learn?: (known: never) => void;
  /** Drops what is under way, because a rule is about to be acted out alone. */
  reset?: () => void;
  replays?: () => Replays | null;
  replay?: (value: string) => void;
};

/**
 * A room one can put into the tower: everything about it, in its own file. The tower gives it its place, wires, lift stop and
 * lights. To add a room, write such a definition and put it into the list in rooms.ts.
 */
export type RoomDefinition = {
  /** Kept in saved arrangements: never rename one. */
  key: RoomKey;
  name: string;
  about: string;
  /** The page of the admin app the room stands for. */
  page?: string;
  /** The service of the hub behind it, when that is called something else. */
  service?: string;
  /** What it asks the hub. */
  reading?: Reading;
  /** Which of the journal's entries are about it, when not all of its service's are. */
  isAbout?: (event: HubEvent) => boolean;
  /** A whole floor of this height. Without it the room takes half a floor. */
  height?: number;
  /** The color of the back wall. */
  wall?: string;
  /** The color of the lights it sends. */
  color?: string;
  /** Font size of the name above the room, for a long one. */
  nameSize?: number;
  /** Where its random details start: another number gives, for example, other people. */
  seed?: number;
  art: (data: TowerData) => RoomArt;
  /** It uses the key of an outside service: a gold wire leads to it. */
  usesKeys?: boolean;
  /** Its links to other parts of the tower, for the map. Those to a room that is not in the tower are left out. */
  routes?: Route[];
  /** The way of an event's light from inside the room to the core, when it is not the room's own wire. `top` is the room's ceiling. */
  way?: (event: HubEvent, top: number) => Point[];
  drive?: (tower: Tower) => RoomDrive;
};

/** What a room is read out as: its name, its line and how it is. */
export function labelOf({ rooms }: TowerData, key: RoomKey): string {
  const { name, sign, lamp } = rooms[key];
  return [name, sign, STATES[lamp]].filter(Boolean).join(', ');
}
/** The lamp of a room or part, found again by its key when it changes. */
export const lampOf = ({ rooms }: TowerData, key: RoomKey, x: number, y: number, r: number) =>
  dot(x, y, r, '', `class="lamp ${rooms[key].lamp}" data-lamp="${key}"`);

/** The glowing edge of a small part, there only while something is wrong with it. Its room says so (`data-health`). */
export const alarmOf = (x: number, y: number, w: number, h: number, r: number) =>
  `<g class="alarm">${rect(x - 2, y - 2, w + 4, h + 4, 'none', r + 2, 'class="halo"')}${rect(x, y, w, h, 'none', r)}</g>`;

/** What makes a group a room one can open, by tap or by keyboard. */
export const openable = (key: RoomKey, label: string) =>
  `id="room-${key}" class="room" data-key="${key}" tabindex="0" role="button" aria-label="${escaped(label)}"`;

/** The frame around a room and its back wall: panels, wainscot, a shadow under the ceiling. */
function walls(w: number, h: number, color: string): string {
  const F = h - 6;
  return (
    rect(-1.2, -1.2, w + 2.4, h + 2.4, '#0b0e1d', 3) +
    rect(0, 0, w, h, 'url(#frame)', 2.4) +
    rect(3, 15, w - 6, h - 18, color) +
    repeat(Math.floor((w - 6) / 18), (i) => rect(3 + 18 * (i + 1), 15, 0.7, F - 15 - 14, '#ffffff0d')) +
    rect(3, F - 14, w - 6, 14, '#00000026') +
    rect(3, F - 14.6, w - 6, 1.2, '#ffffff1a') +
    rect(3, 15, w - 6, 3, '#262b40') +
    rect(3, 18, w - 6, 10, 'url(#shadeTop)') +
    rect(3, 15, w - 6, h - 18, '#070917', 0, 'class="dim"')
  );
}
/** Floor boards, and the title bar with its rivets. */
function floorAndBar(w: number, h: number): string {
  const F = h - 6;
  return (
    rect(3, F, w - 6, 3.4, '#4a3a33') +
    repeat(Math.floor((w - 6) / 14), (i) => rect(9 + i * 14 + (i % 2) * 4, F, 0.6, 3.4, '#00000033')) +
    rect(3, F, w - 6, 0.8, '#ffffff22') +
    rect(1.2, 1.2, w - 2.4, 12.6, 'url(#shell)', 1.2) +
    rect(1.2, 1.2, w - 2.4, 1, '#ffffff22', 1.2) +
    [2.6, w - 2.6].map((x) => dot(x, h - 2.4, 0.7, '#ffffff55')).join('')
  );
}

/** A room in its place: walls, floor and title bar around what is drawn inside. */
export function shell(data: TowerData, room: RoomDefinition, x: number, y: number, w: number, h: number): string {
  const { name, sign } = data.rooms[room.key];
  const s =
    walls(w, h, room.wall ?? 'url(#wall)') +
    fromSeed(room.seed ?? seedOf(room.key), () => room.art(data)(w, h, h - 6)) +
    floorAndBar(w, h) +
    txt(7, 11, name, ivory, room.nameSize ?? 9.2, 'start', 700) +
    txt(w - 14, 10.8, escaped(sign), '#d2d7e9', 7.7, 'end', 500, `class="room-sign" data-sign="${room.key}"`) +
    lampOf(data, room.key, w - 7, 7.4, 2.6) +
    rect(0, 0, w, h, 'transparent', 2.4, 'class="hit"');
  return at(x, y, s, openable(room.key, labelOf(data, room.key)));
}
const seedOf = (key: string) => [...key].reduce((sum, letter) => sum * 31 + letter.charCodeAt(0), 7) % 2147483646 || 1;

/** Half a floor nobody has moved into: lights off, a ladder and two boxes, nothing to open. */
export function emptyRoom(x: number, y: number, w: number, h: number): string {
  const F = h - 6,
    wood = '#6b5148';
  const box = (width: number, height: number) =>
    rect(0, -height, width, height, wood, 1) + rect(0, -height, width, 1.4, '#8a6a5c', 1) + rect(width / 2 - 2, -height, 4, height, '#a98a6b66');
  const s =
    walls(w, h, '#262b40') +
    path(`M34 ${F}L44 30M56 ${F}L46 30`, 'none', steel, 2) +
    repeat(5, (i) => rect(35.5 + i * 1.9, F - 10 - i * 10, 18 - i * 3.6, 1.4, steel, 0.5)) +
    at(92, F, box(24, 17)) +
    at(97, F - 17, box(15, 11)) +
    path(`M${w / 2} 15V24`, 'none', night, 1) +
    dot(w / 2, 26, 2.4, '#4a5170') +
    rect(3, 15, w - 6, h - 18, '#070917', 0, 'opacity=".45"') +
    floorAndBar(w, h) +
    txt(7, 11, 'Empty', '#8b90a8', 9.2, 'start', 600);
  return at(x, y, s, 'class="empty-room" pointer-events="none"');
}

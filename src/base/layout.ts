import type { MindKey, RoomKey } from './demo.ts';
import { W } from './svg.ts';

// Where everything is, in drawing units: x 20..340 is the tower, the wires run outside it at x 11 and 349, the lifts beyond them.

export type Point = [number, number];
type Box = { x: number; w: number };

export const LEFT: Box = { x: 20, w: 156 };
export const RIGHT: Box = { x: 184, w: 156 };
export const FULL: Box = { x: 20, w: 320 };
export const ROOF = 176;
export const WIRE_L = 11;
export const WIRE_R = 349;

/** Extra headroom for the sagging leads, without moving the floors or their ports. */
export const rigHeight = 38;
export const skyHeight = rigHeight + 50;

/** The floors from the roof down: top, height, rooms (two side by side, or one over the full width). */
export const FLOORS: [number, number, [RoomKey, Box][]][] = [];
{
  let y = ROOF + 8;
  const floors: [number, [RoomKey, Box][]][] = [
    [239, [['core', FULL]]],
    [142, [['brain', FULL]]],
    [148, [['activities', FULL]]],
    [
      96,
      [
        ['mail', LEFT],
        ['morning', RIGHT],
      ],
    ],
    [
      96,
      [
        ['library', LEFT],
        ['cinema', RIGHT],
      ],
    ],
    [
      96,
      [
        ['anime', LEFT],
        ['gaming', RIGHT],
      ],
    ],
    [
      96,
      [
        ['bills', LEFT],
        ['inventory', RIGHT],
      ],
    ],
  ];
  for (const [h, rooms] of floors) {
    FLOORS.push([y, h, rooms]);
    y += h + 8;
  }
}
export const floorOf = (key: RoomKey) => FLOORS.find(([, , rooms]) => rooms.some(([k]) => k === key))!;
export const CORE_TOP = floorOf('core')[0];
export const CORE: Point = [180, CORE_TOP + 48];
export const CORE_IN = CORE[1];
export const GROUND = FLOORS.at(-1)![0] + FLOORS.at(-1)![1] + 8;
/** The basement's ceiling wire. */
export const CEIL = GROUND + 48;
export const H = GROUND + 172;

// The core's four receivers trace the same circle around it. Artwork and moving signals use the same coordinates.
export const fieldRadius = 36;
export const sideMounts: Point[] = [
  [160 - fieldRadius, 48],
  [160 + fieldRadius, 48],
];
const lowerMountY = 48 + Math.sqrt(fieldRadius ** 2 - 19 ** 2);
// Continue radially out of the lower sockets until the wires meet the catwalk.
const lowerOffset = (19 * (95 - 48)) / (lowerMountY - 48);
export const brokerLead: Point[] = [
  [82, 119],
  [82, 103],
  [84, 98],
  [89, 95],
  [160 - lowerOffset, 95],
  [141, lowerMountY],
  [160, 48],
];
export const returnLead: Point[] = [
  [274, 145],
  [274, 103],
  [272, 98],
  [267, 95],
  [160 + lowerOffset, 95],
  [179, lowerMountY],
  [160, 48],
];
export const directLead: Point[] = [
  [301, 167],
  [312, 167],
  [316, 171],
  [316, 181],
  [320, 185],
  [329, 185],
];
export const localLeads: Record<string, Point[] | undefined> & Record<'clock' | 'manual', Point[]> = {
  clock: [
    [36, 121],
    [36, 114],
    [39, 111],
    [64, 111],
    [68, 115],
    [68, 124],
  ],
  manual: [
    [36, 205],
    [36, 194],
    [39, 191],
    [54, 191],
    [58, 187],
    [58, 156],
    [62, 152],
    [68, 152],
  ],
};

const intoCore = (x: number): Point[] => [[x, CORE_IN], [20 + sideMounts[x < 180 ? 0 : 1][0], CORE_IN], CORE];
const viaLeft = (y: number): Point[] => [[24, y], [WIRE_L, y], ...intoCore(WIRE_L)];
const viaRight = (y: number): Point[] => [[336, y], [WIRE_R, y], ...intoCore(WIRE_R)];

export const MACHINES = ['files', 'shares', 'search', 'preferences', 'backups'] as const satisfies RoomKey[];
/** The middle of a basement machine. */
export const machineX = (i: number) => 60 + i * 60;
const machinePort = (i: number): Point[] => {
  const x = machineX(i);
  const side = x < 180 ? WIRE_L : WIRE_R;
  return [[x, GROUND + 66], [x, CEIL], [side, CEIL], ...intoCore(side)];
};

/** The way from each room to the core. */
export const PORTS = {
  journal: [[180, GROUND + 35], [180, CEIL], [WIRE_L, CEIL], ...intoCore(WIRE_L)],
  admin: [[78, ROOF], ...intoCore(78)],
  agents: [[292, ROOF], ...intoCore(292)],
  connections: [[180, ROOF - 6], [180, ROOF + 4], [WIRE_L, ROOF + 4], ...intoCore(WIRE_L)],
  core: [CORE],
  sync: [[WIRE_L, ROOF - 54], ...intoCore(WIRE_L)],
  notifier: [[WIRE_R, ROOF - 54], ...intoCore(WIRE_R)],
  automations: brokerLead.map(([x, y]): Point => [20 + x, CORE_TOP + y]),
} as Record<RoomKey, Point[]>;
for (const [y, h, rooms] of FLOORS) for (const [key, box] of rooms) PORTS[key] ??= box === RIGHT ? viaRight(y + h / 2) : viaLeft(y + h / 2);
MACHINES.forEach((key, i) => (PORTS[key] = machinePort(i)));

/** The middle of each mind's tank, inside the Brain lab. */
export const TANKS: Record<MindKey, number> = { owner: 39, claude: 104, chatgpt: 216, gemini: 281 };
export function tankPort(mind: MindKey): Point[] {
  const x = 20 + TANKS[mind];
  const top = floorOf('brain')[0];
  const middle = top + 68;
  if (mind === 'owner') return [[x, middle], ...viaLeft(middle)];
  if (mind === 'gemini') return [[x, middle], ...viaRight(middle)];
  return [[x, middle], [x, top - 4], [WIRE_R, top - 4], ...intoCore(WIRE_R)];
}

/** The way of something handed over directly, around the core. */
export function accessPath(start: Point, end: Point, centerTank = false): Point[] {
  const side = start[0] < 180 ? WIRE_L : WIRE_R;
  const y = start[1] === ROOF ? ROOF + 4 : start[1];
  const targetY = centerTank ? floorOf('brain')[0] - 4 : end[1];
  const points: Point[] = [start, [start[0], y], [side, y], [side, targetY], [end[0], targetY], end];
  return points.filter(([px, py], i) => i === 0 || points[i - 1][0] !== px || points[i - 1][1] !== py);
}
// Packets and routes follow the workshop's two output wires.
const outputWire = (points: Point[]) => points.map(([x, y]): Point => [20 + x, CORE_TOP + y]);
export const notificationPath = outputWire(returnLead);
export function archivePath(): Point[] {
  const y = floorOf('mail')[0] - 4;
  return [...outputWire(directLead), [WIRE_R, y], [WIRE_L, y], PORTS.mail[1], PORTS.mail[0]];
}

/** The middle of the transformer house, beside the electrician. */
export const transformerOffset = W / 2 - (128 + 87 / 2);

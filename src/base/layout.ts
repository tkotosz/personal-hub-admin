import type { RoomKey } from './data.ts';
import type { RoomDefinition } from './room.ts';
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
export const skyHeight = rigHeight + 48;

/** The control room comes right below the roof, the owner's rooms below it. */
export const CORE_TOP = ROOF + 8;
export const CORE_HEIGHT = 239;
export const CORE: Point = [180, CORE_TOP + 48];
export const CORE_IN = CORE[1];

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

/** The way into the core from one of the wires outside the tower. */
const intoCore = (x: number): Point[] => [[x, CORE_IN], [20 + sideMounts[x < 180 ? 0 : 1][0], CORE_IN], CORE];
export const viaLeft = (y: number): Point[] => [[24, y], [WIRE_L, y], ...intoCore(WIRE_L)];
export const viaRight = (y: number): Point[] => [[336, y], [WIRE_R, y], ...intoCore(WIRE_R)];

export const MACHINES = ['files', 'shares', 'search', 'preferences', 'backups'] as const satisfies RoomKey[];
/** The middle of a basement machine. */
export const machineX = (i: number) => 60 + i * 60;

/** Half rooms after each other share a floor; one with a height of its own takes a whole one. */
export function floorsOf<T extends { height?: number }>(rooms: T[]): T[][] {
  const floors: T[][] = [];
  let waiting: T[] | null = null;
  for (const room of rooms) {
    if (room.height === undefined && waiting !== null) {
      waiting.push(room);
      waiting = null;
    } else {
      floors.push([room]);
      waiting = room.height === undefined ? floors.at(-1)! : null;
    }
  }
  return floors;
}
const HALF_HEIGHT = 96;

export type Floor = { y: number; h: number; rooms: { room: RoomDefinition; box: Box }[]; /** The half nobody is in. */ empty: Box | null };
/** Everything that follows from which rooms are in the tower, and in what order. */
export type Building = {
  floors: Floor[];
  ground: number;
  /** The wire under the basement's ceiling. */
  ceiling: number;
  height: number;
  /** The way to the core from each part and room in the tower; none for a room that is not in it. */
  ports: Record<RoomKey, Point[] | undefined>;
  /** Where the lifts stop, from the roof down. */
  stops: number[];
};
export function buildingOf(rooms: RoomDefinition[]): Building {
  let y = CORE_TOP + CORE_HEIGHT + 8;
  const floors = floorsOf(rooms).map((side): Floor => {
    const [first, second] = side;
    const h = first.height ?? HALF_HEIGHT;
    const floor: Floor =
      first.height !== undefined
        ? { y, h, rooms: [{ room: first, box: FULL }], empty: null }
        : { y, h, rooms: [{ room: first, box: LEFT }, ...(second ? [{ room: second, box: RIGHT }] : [])], empty: second ? null : RIGHT };
    y += h + 8;
    return floor;
  });
  const ground = y;
  const ceiling = ground + 48;

  const ports: Building['ports'] = {
    journal: [[180, ground + 35], [180, ceiling], [WIRE_L, ceiling], ...intoCore(WIRE_L)],
    admin: [[78, ROOF], ...intoCore(78)],
    agents: [[292, ROOF], ...intoCore(292)],
    connections: [[180, ROOF - 6], [180, ROOF + 4], [WIRE_L, ROOF + 4], ...intoCore(WIRE_L)],
    core: [CORE],
    sync: [[WIRE_L, ROOF - 54], ...intoCore(WIRE_L)],
    notifier: [[WIRE_R, ROOF - 54], ...intoCore(WIRE_R)],
    automations: brokerLead.map(([x, y]): Point => [20 + x, CORE_TOP + y]),
  };
  for (const { y, h, rooms } of floors) for (const { room, box } of rooms) ports[room.key] = (box === RIGHT ? viaRight : viaLeft)(y + h / 2);
  MACHINES.forEach((key, i) => {
    const x = machineX(i),
      side = x < 180 ? WIRE_L : WIRE_R;
    ports[key] = [[x, ground + 66], [x, ceiling], [side, ceiling], ...intoCore(side)];
  });

  const stops = [ROOF - 2, CORE_TOP + 90, CORE_TOP + CORE_HEIGHT - 6, ...floors.map(({ y, h }) => y + h - 6), ground + 144];
  return { floors, ground, ceiling, height: ground + 172, ports, stops };
}
/** The parts and rooms a gold wire leads to: they use the key of an outside service. */
export const keyUsers = ({ floors }: Building): RoomKey[] => [
  ...floors.flatMap(({ rooms }) => rooms.filter(({ room }) => room.usesKeys).map(({ room }) => room.key)),
  'sync',
  'notifier',
  'files',
  'journal',
];
/** The ceiling of a room in the tower. */
export const topOf = ({ floors }: Building, key: RoomKey) => floors.find(({ rooms }) => rooms.some(({ room }) => room.key === key))!.y;

/** The way of something handed over directly, around the core. `end` is where it goes, and how it comes out of there. */
export function accessPath(start: Point, [end, exit]: Point[]): Point[] {
  const side = start[0] < 180 ? WIRE_L : WIRE_R;
  const y = start[1] === ROOF ? ROOF + 4 : start[1];
  // What has its way out through the ceiling is reached from there too.
  const targetY = exit !== undefined && exit[0] === end[0] ? exit[1] : end[1];
  const points: Point[] = [start, [start[0], y], [side, y], [side, targetY], [end[0], targetY], end];
  return points.filter(([px, py], i) => i === 0 || points[i - 1][0] !== px || points[i - 1][1] !== py);
}
// Packets and routes follow the workshop's two output wires.
const outputWire = (points: Point[]) => points.map(([x, y]): Point => [20 + x, CORE_TOP + y]);
export const notificationPath = outputWire(returnLead);
/** From the workshop's second output straight into a room, over its ceiling when the room is on the other side. */
export function handoverPath(building: Building, key: RoomKey): Point[] {
  const [pin, junction] = building.ports[key]!;
  // The machines in the basement hang on the wire under its ceiling.
  if (junction[1] === building.ceiling) return [...outputWire(directLead), [WIRE_R, building.ceiling], junction, pin];
  const y = topOf(building, key) - 4;
  const across: Point[] =
    junction[0] === WIRE_L
      ? [
          [WIRE_R, y],
          [WIRE_L, y],
        ]
      : [];
  return [...outputWire(directLead), ...across, junction, pin];
}

/** The middle of the transformer house, beside the electrician. */
export const transformerOffset = W / 2 - (128 + 87 / 2);

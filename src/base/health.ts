import type { ServiceState } from '../journal/api.ts';
import { type Health, type Lamp, NOT_SAID, type RoomKey, together, type TowerData } from './data.ts';
import { connectionsRoom, serviceName } from './outside.ts';
import { roomOf } from './places.ts';
import type { Readings } from './reading.ts';
import { escaped } from './svg.ts';

const LAMPS: Record<ServiceState['health'], Lamp> = { OK: 'ok', ATTENTION: 'warn', FAILING: 'fail', UNKNOWN: 'unknown' };
export function serviceHealth({ health, problems }: ServiceState): Health {
  if (health === 'OK') return { lamp: 'ok' };
  if (health === 'UNKNOWN') return { lamp: 'unknown', why: 'Nobody has looked how this one is.' };
  return { lamp: LAMPS[health], why: problems.map(({ title, detail }) => `<b>${escaped(title)}.</b> ${escaped(detail)}`).join('<br>') || undefined };
}

const serviceOf = (data: TowerData, key: RoomKey) => data.rooms[key].service ?? key;

/** How the service behind a room is. One the hub does not tell about is fine as long as it answers. */
function ofService(data: TowerData, readings: Readings, key: RoomKey, runs: (reading: string) => boolean): Health {
  if (key === 'core' && data.coreDown) return { lamp: 'fail', why: 'The message broker does not answer. Messages have stopped.' };
  if (data.services === null) return NOT_SAID;
  const state = data.services.find(({ service }) => service === serviceOf(data, key));
  if (state !== undefined) return serviceHealth(state);
  return readings[key]?.needs.every(runs) === false ? { lamp: 'off', why: 'This service is not running.' } : { lamp: 'ok' };
}

/** What needs the owner in a room beyond how its service is: a source that fails, a bill nobody could read. */
export function troubleOf(data: TowerData, readings: Readings, key: RoomKey): Health | null {
  if (key === 'core') return orphans(data);
  const known = data.known[key];
  return known === undefined || known === null ? null : (readings[key]?.trouble?.(known) ?? null);
}
/** Messages nobody will ever fetch. */
function orphans({ queues, coreDown }: TowerData): Health | null {
  const stuck = (coreDown ? [] : (queues ?? [])).filter(({ isRead, waiting }) => !isRead && waiting > 0);
  if (stuck.length === 0) return null;
  const why = stuck.map(
    ({ name, waiting }) => `${waiting === 1 ? '1 message waits' : `${waiting} messages wait`} in ${escaped(name)}, which no service reads.`,
  );
  return { lamp: 'warn', why: why.join(' ') };
}

export function healthOf(data: TowerData, readings: Readings, key: RoomKey, runs: (reading: string) => boolean): Health {
  const service = ofService(data, readings, key, runs);
  if (key === 'connections') return together(service.lamp === 'unknown' ? { lamp: 'ok' } : service, connectionsRoom(data.outside));
  return together(service, troubleOf(data, readings, key) ?? { lamp: 'ok' });
}

/** Something that needs the owner. `key` is the room it is about, or the mast (`ext-…`). */
export type Issue = Health & { key: string; name: string };

/** What needs the owner, the worst first: each service once, however many rooms it has, and what is wrong in a room or on the roof. */
export function issuesOf(data: TowerData, readings: Readings, inTower: (key: RoomKey) => boolean): Issue[] {
  const keys = Object.keys(data.rooms);
  const all: Issue[] = [];
  for (const state of data.services ?? []) {
    const rooms = keys.filter((key) => serviceOf(data, key) === state.service);
    const key = rooms.find(inTower) ?? rooms[0] ?? roomOf(state.service);
    all.push({ key, name: rooms.length === 1 ? data.rooms[key].name : serviceName(state.service, {}), ...serviceHealth(state) });
  }
  if (data.coreDown && !all.some(({ key, lamp }) => key === 'core' && lamp === 'fail')) {
    all.push({ key: 'core', name: data.rooms.core.name, lamp: 'fail', why: 'The message broker does not answer. Messages have stopped.' });
  }
  for (const key of keys) {
    const trouble = troubleOf(data, readings, key);
    if (trouble !== null) all.push({ key, name: data.rooms[key].name, ...trouble });
  }
  for (const { key, name, lamp, why } of data.outside) all.push({ key: 'ext-' + key, name, lamp, why });
  return all.filter(({ lamp }) => lamp === 'fail' || lamp === 'warn').sort((a, b) => a.lamp.localeCompare(b.lamp));
}

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ServiceState } from '../journal/api.ts';
import { sceneOf, trackOf } from './activities.ts';
import { flatsOf } from './billing.ts';
import { codesOf } from './broker.ts';
import { nothingKnown, type Queue, type TowerData } from './data.ts';
import { healthOf, issuesOf } from './health.ts';
import { queuesOf } from './hub.ts';
import { lastRun, READINGS, type Rules } from './parts.ts';
import { cargoOf } from './sync.ts';

beforeEach(() => void vi.useFakeTimers({ now: new Date('2027-03-01T12:00:00Z') }));
afterEach(() => void vi.useRealTimers());
const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

const service = (name: string, health: ServiceState['health'], detail = 'Because.') =>
  ({ service: name, health, since: null, problems: health === 'OK' ? [] : [{ title: 'Trouble', detail }] }) as unknown as ServiceState;
const queue = (name: string, more: Partial<Queue> = {}): Queue => ({ name, waiting: 0, inProgress: 0, rate: 0, isRead: true, ...more });
const knowing = (more: Partial<TowerData>): TowerData => ({ ...nothingKnown(), outside: [], ...more });
const runs = () => true;
const anywhere = () => true;

describe('how a room is', () => {
  it('is not claimed before the hub has said it', () => {
    expect(healthOf(knowing({}), READINGS, 'mail', runs).lamp).toBe('unknown');
    expect(healthOf(knowing({ services: [] }), READINGS, 'mail', runs).lamp).toBe('ok');
    expect(healthOf(knowing({ services: [] }), READINGS, 'mail', () => false).lamp).toBe('off');
  });

  it('is how its service is, also when that has another name, with the reason as text', () => {
    const data = knowing({ services: [service('media', 'FAILING', '<b>5</b> tries'), service('admin-mcp', 'ATTENTION')] });
    expect(healthOf(data, READINGS, 'library', runs)).toEqual({ lamp: 'fail', why: '<b>Trouble.</b> &#60;b&#62;5&#60;/b&#62; tries' });
    expect(healthOf(data, READINGS, 'agents', runs).lamp).toBe('warn');
  });

  it('gives an issue once for each service, the worst first', () => {
    const data = knowing({ services: [service('mail', 'ATTENTION'), service('media', 'FAILING'), service('bills', 'OK')] });
    expect(issuesOf(data, READINGS, anywhere).map(({ name, lamp }) => [name, lamp])).toEqual([
      ['Media', 'fail'],
      ['Mailroom', 'warn'],
    ]);
  });

  it('has messages nobody will fetch as an issue, but not those of a stopped broker', () => {
    const queues = [queue('rentals', { waiting: 3, isRead: false }), queue('old', { isRead: false }), queue('mail', { waiting: 9 })];
    expect(issuesOf(knowing({ queues }), READINGS, anywhere).map(({ why }) => why)).toEqual(['3 messages wait in rentals, which no service reads.']);
    expect(issuesOf(knowing({ queues, coreDown: true }), READINGS, anywhere).map(({ why }) => why)).toEqual([
      'The message broker does not answer. Messages have stopped.',
    ]);
  });

  it('counts a missing or failed backup', () => {
    const trouble = (...backups: object[]) => READINGS.backups!.trouble!({ backups });
    expect(trouble({ time: ago(9), outcome: 'OK', subject: 'databases' })).toBeNull();
    expect(trouble({ time: ago(40), outcome: 'OK', subject: 'databases' })?.lamp).toBe('fail');
    expect(trouble({ time: ago(9), outcome: 'OK', subject: 'databases' }, { time: ago(10), outcome: 'FAILED', subject: 'databases' })).toBeNull();
    expect(trouble({ time: ago(9), outcome: 'OK', subject: 'databases' }, { time: ago(10), outcome: 'FAILED', subject: 'files' })?.why).toMatch(
      /of files failed/,
    );
    expect(trouble()?.lamp).toBe('warn');
  });
});

describe('the queues', () => {
  const reading = (seconds: number, handled: number) => ({
    readAt: new Date(Date.parse('2027-03-01T12:00:00Z') + seconds * 1000).toISOString(),
    queues: [{ name: 'mail', waiting: 1, inProgress: 0, handled, isRead: true }],
  });

  it('tell how much goes through them only from the second reading on', () => {
    const rate = (...[now, before]: ReturnType<typeof reading>[]) => queuesOf(now, before ?? null)[0].rate;
    expect(rate(reading(0, 100))).toBeNull();
    expect(rate(reading(5, 110), reading(0, 100))).toBe(2);
    expect(rate(reading(5, 3), reading(0, 100))).toBeNull();
    expect(rate(reading(0, 100), reading(0, 100))).toBeNull();
  });

  it('get codes of their own', () => {
    expect(codesOf(['admin-mcp', 'inventory', 'search', 'searches', 'shares'])).toEqual({
      'admin-mcp': 'MCP',
      inventory: 'INV',
      search: 'SEA',
      searches: 'SER',
      shares: 'SHA',
    });
    expect(new Set(Object.values(codesOf(['aa', 'aa-aa', 'aaa', 'aaaa']))).size).toBe(4);
  });
});

describe('what the rooms make of their answers', () => {
  it('picks the machine and the ground for a sport', () => {
    const scenes = {
      gravel_cycling: 'bike land',
      indoor_cycling: 'bike power',
      virtual_ride: 'bike power',
      trail_running: 'run land',
      treadmill_running: 'run power',
    };
    const more = { lap_swimming: 'swim pool', open_water_swimming: 'swim lake', cross_country_skiing: 'ski land', hiking: 'hike land', yoga: 'hike land' };
    for (const [sport, scene] of Object.entries({ ...scenes, ...more })) {
      const { kit, ground } = sceneOf(sport);
      expect(`${sport}: ${kit} ${ground}`).toBe(`${sport}: ${scene}`);
    }
  });

  it('draws a track inside the screen, and none without places', () => {
    const at = (latitude: number | null, longitude: number | null) => ({ latitude, longitude, power: null });
    const line = trackOf([at(10, 20), at(null, null), at(10.4, 20.1), at(10.2, 20.9)])!;
    const numbers = line.match(/-?[\d.]+/g)!.map(Number);
    expect(numbers).toHaveLength(6);
    expect(numbers.every((n, i) => n >= 0 && n <= (i % 2 ? 66 : 122))).toBe(true);
    expect(line).not.toContain('NaN');
    expect(trackOf([at(10, 20), at(10, 20)])).not.toContain('NaN');
    expect(trackOf([at(null, null), at(10, 20)])).toBeUndefined();
  });

  it('gives each flat a letter of its own, for the first three', () => {
    const flats = ['Oak Street', 'Orchard', '12 Mill Lane', 'Elm'].map((name, i) => ({ id: `p${i}`, name }));
    expect(flatsOf(flats as never).map(({ letter }) => letter)).toEqual(['O', 'R', '1']);
    expect(flatsOf([])).toEqual([]);
  });

  it('says on the pad how many sources fail, in red once it has been a day', () => {
    const source = (name: string, hours?: number) => ({
      name,
      enabled: true,
      status: { failingSince: hours === undefined ? null : new Date(Date.now() - hours * 3_600_000).toISOString(), lastProblem: null },
    });
    const { sign, trouble } = READINGS.sync!;
    const known = (...sources: object[]) => ({ sources, items: [] });
    expect(sign(known(source('a'), source('b')))).toBe('2 sources');
    expect(trouble!(known(source('a')))).toBeNull();
    expect(sign(known(source('a'), source('b', 2)))).toBe('1 failing');
    expect(trouble!(known(source('b', 2)))?.lamp).toBe('warn');
    expect(trouble!(known(source('b', 2), source('c', 30)))?.lamp).toBe('fail');
  });

  it('drops what a source is about', () => {
    expect(cargoOf('Along the river', 'YOUTUBE')).toBe('video');
    expect(cargoOf('City Journal', 'FEED')).toBe('news');
    expect(cargoOf('nyaa', 'FEED')).toBe('crate');
    expect(cargoOf('Teletál', undefined)).toBe('lunch');
    expect(cargoOf('new one', 'SOMETHING_NEW')).toBe('crate');
    expect(cargoOf('gone', undefined)).toBe('crate');
  });

  it('takes the last run that did something to act out again', () => {
    const run = (id: string, status: string, kind?: string) => ({
      id,
      ruleName: id,
      status,
      error: null,
      trigger: null,
      snapshot: null,
      startedAt: ago(1),
      steps: kind === undefined ? [] : [{ stepId: 's', kind, status: 'DONE' }],
    });
    const last = (...list: object[]) => lastRun({ rules: [], runs: list } as unknown as Rules)?.id;
    expect(last(run('a', 'RUNNING'), run('b', 'SUCCEEDED'), run('c', 'SUCCEEDED', 'notify'))).toBe('c');
    expect(last(run('a', 'RUNNING'), run('b', 'SUCCEEDED'))).toBe('b');
    expect(last()).toBeUndefined();
  });

  it('counts the rules that are on, and says when the next one starts', () => {
    const rule = (name: string, nextStart: string | null, enabled = true) => ({
      id: name,
      name,
      enabled,
      nextStart,
      pausedReason: null,
      triggerKind: 'schedule',
      runs: { nodes: [] },
    });
    const sign = (...rules: object[]) => READINGS.automations!.sign({ rules, runs: [] });
    expect(sign(rule('a', ago(-3)), rule('b', ago(-1), false), rule('c', null))).toBe('2 rules · next 16:00');
    expect(sign(rule('a', ago(-30)))).toBe('1 rule · next Tue 19:00');
  });
});

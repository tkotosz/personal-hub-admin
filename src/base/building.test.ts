import { describe, expect, it } from 'vitest';
import { nothingKnown } from './data.ts';
import { draw } from './draw.ts';
import { buildingOf, CORE_TOP, floorsOf, handoverPath, WIRE_L, WIRE_R } from './layout.ts';
import { liftTrip } from './lifts.ts';
import type { RoomDefinition } from './room.ts';
import { ROOMS } from './rooms.ts';
import { event, routesOf } from './routes.ts';
import { rect } from './svg.ts';

const room = (key: string) => ROOMS.find((r) => r.key === key)!;
const rooms = (...keys: string[]) => keys.map(room);
const drawn = (arrangement: RoomDefinition[], catalog = ROOMS) => draw(nothingKnown({ catalog }), buildingOf(arrangement));
const parts = (svg: string) => [...svg.matchAll(/data-key="([^"]+)"/g)].map(([, key]) => key);

describe('the building', () => {
  it('puts half rooms after each other on one floor, and gives a whole one its own', () => {
    const keys = (list: RoomDefinition[]) => floorsOf(list).map((floor) => floor.map((r) => r.key));
    expect(keys(ROOMS)).toEqual([['brain'], ['activities'], ['mail', 'morning'], ['library', 'cinema'], ['anime', 'gaming'], ['bills', 'inventory']]);
    expect(keys(rooms('mail', 'brain', 'cinema', 'anime', 'bills'))).toEqual([['mail'], ['brain'], ['cinema', 'anime'], ['bills']]);
    expect(keys([])).toEqual([]);
  });

  it('is as tall as its rooms, with an empty half beside a room without a neighbor', () => {
    const none = buildingOf([]),
      one = buildingOf(rooms('mail')),
      two = buildingOf(rooms('mail', 'cinema'));
    expect(none.ground).toBeLessThan(one.ground);
    expect(two.ground).toBe(one.ground);
    expect(one.floors[0].empty).not.toBeNull();
    expect(two.floors[0].empty).toBeNull();
    expect(drawn(rooms('mail'))).toContain('class="empty-room"');
    expect(drawn(rooms('mail', 'cinema'))).not.toContain('class="empty-room"');
  });

  it('wires a room on the side it is on, and hands things over to it there', () => {
    const left = buildingOf(rooms('mail', 'cinema')),
      right = buildingOf(rooms('cinema', 'mail'));
    expect(left.ports.mail![1][0]).toBe(WIRE_L);
    expect(right.ports.mail![1][0]).toBe(WIRE_R);
    for (const building of [left, right]) expect(handoverPath(building, 'mail').at(-1)).toEqual(building.ports.mail![0]);
    expect(right.ports.library).toBeUndefined();
  });

  it('has a lift stop at every floor, and the lifts visit each once a round', () => {
    for (const arrangement of [[], rooms('mail'), ROOMS, [...ROOMS, ...ROOMS]]) {
      const { stops, floors } = buildingOf(arrangement);
      expect(stops.length).toBe(floors.length + 4);
      expect([...stops].sort((a, b) => a - b)).toEqual(stops);
      for (const first of [1, 3]) {
        const trip = liftTrip(stops.length, first);
        expect(trip[0]).toBe(first);
        expect([...trip].sort((a, b) => a - b)).toEqual(stops.map((_, i) => i));
      }
    }
  });
});

describe('the rooms', () => {
  it('are each drawn once, whatever is taken out, and look the same wherever they are', () => {
    for (const out of ROOMS) {
      const svg = drawn(ROOMS.filter((r) => r !== out));
      expect(parts(svg)).not.toContain(out.key);
      for (const r of ROOMS) if (r !== out) expect(parts(svg).filter((key) => key === r.key)).toHaveLength(1);
      expect(svg).not.toMatch(/undefined|NaN/);
    }
    const inside = (svg: string, key: string) => svg.slice(svg.indexOf(`id="room-${key}"`)).slice(0, 4000);
    expect(inside(drawn([...ROOMS].reverse()), 'library')).toBe(inside(drawn(ROOMS), 'library'));
  });

  it('have keys and pages of their own', () => {
    expect(new Set(ROOMS.map((r) => r.key)).size).toBe(ROOMS.length);
    const building = Object.keys(buildingOf([]).ports);
    for (const r of ROOMS) {
      expect(building).not.toContain(r.key);
      expect(r.page).toMatch(/^\//);
    }
  });

  it('only link to what is in the tower', () => {
    const steps = (arrangement: RoomDefinition[]) => routesOf(nothingKnown(), buildingOf(arrangement)).flatMap((route) => route.steps);
    expect(steps(ROOMS)).toContain('brain');
    expect(steps(ROOMS.filter((r) => r.key !== 'brain'))).not.toContain('brain');
    expect(steps([])).not.toContain('mail');
  });

  it('need nothing but a definition: one made up here gets its place, wire and routes', () => {
    const attic: RoomDefinition = {
      key: 'attic',
      name: 'Attic',
      about: 'Made up for this test.',
      art: () => (w, _h, F) => rect(w / 2, F - 10, 10, 10, '#fff', 0, 'id="attic-box"'),
      usesKeys: true,
      routes: [event('attic', 'search', 'Search index update')],
    };
    const catalog = [...ROOMS, attic];
    const svg = drawn(catalog, catalog);
    expect(parts(svg)).toContain('attic');
    for (const part of ['id="attic-box"', '>Attic<', 'id="feed-attic"']) expect(svg).toContain(part);
    expect(routesOf(nothingKnown({ catalog }), buildingOf(catalog)).some((route) => route.steps[0] === 'attic')).toBe(true);
    expect(buildingOf(catalog).floors[0].y).toBeGreaterThan(CORE_TOP);
  });
});

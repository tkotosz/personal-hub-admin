import { encoded } from '@tkotosz/adventure-kit/map';
import { describe, expect, it } from 'vitest';
import { roadDays } from './choices.ts';
import { at, day, route, time, version } from './made.ts';
import { endPlace, minuteOf, momentIn, sunset } from './moment.ts';

const PARIS = 'Europe/Paris';
const utc = (text: string) => new Date(`${text}Z`);

describe('the day it is', () => {
  const moment = (days: ReturnType<typeof day>[], when: string, choices = {}) => {
    const found = momentIn(roadDays(days, choices), PARIS, choices, utc(when));
    return found === null ? null : [found.index + 1, found.minute];
  };

  it('goes by the clocks of the trip, not by those of the phone', () => {
    expect(minuteOf('2031-06-01', PARIS, utc('2031-06-01T06:10'))).toBe(at(8, 10));
    expect(minuteOf('2031-01-01', PARIS, utc('2031-01-01T06:10'))).toBe(at(7, 10));
    expect(minuteOf('2031-06-01', 'Asia/Kathmandu', utc('2031-06-01T00:00'))).toBe(at(5, 45));
    expect(minuteOf('2031-06-02', PARIS, utc('2031-06-01T21:30'))).toBe(-30);
    expect(minuteOf('2031-06-01', PARIS, utc('2031-06-01T22:30'))).toBe(1470);
  });
  it('is none before the trip and after it', () => {
    const days = [day(1), day(2)];
    expect([moment(days, '2031-05-31T21:59'), moment(days, '2031-05-31T22:00'), moment(days, '2031-06-01T21:59'), moment(days, '2031-06-01T22:00'), moment(days, '2031-06-02T21:59'), moment(days, '2031-06-02T22:00')]).toEqual([null, [1, 0], [1, 1439], [2, 0], [2, 1439], null]);
  });
  it('stays with the evening while it has times after midnight, late as they may be', () => {
    const days = [day(1, { versions: [version('The plan', [time(at(22), 'Leave'), time(at(24, 30), 'At the room')])] }), day(2)];
    expect([moment(days, '2031-06-01T22:20'), moment(days, '2031-06-01T22:34'), moment(days, '2031-06-01T22:35')]).toEqual([[1, 1460], [1, 1474], [2, 35]]);
    const late = { '2031-06-01': { late: 60, lateAt: at(23) } };
    expect([moment(days, '2031-06-01T23:34', late), moment(days, '2031-06-01T23:35', late)]).toEqual([[1, 1534], [2, 95]]);
  });
  it('but not with a train that arrives in the morning', () => {
    const times = [time(at(22), 'Night train', { kind: 'FIXED', arrivesAt: 1440 + at(9) })];
    expect(moment([day(1, { versions: [version('The plan', times)] }), day(2)], '2031-06-01T22:00')).toEqual([2, 0]);
    const listed = [time(1440 + at(9), 'Arrive')];
    expect([moment([day(1, { versions: [version('The plan', listed)] }), day(2)], '2031-06-02T02:59'), moment([day(1, { versions: [version('The plan', listed)] }), day(2)], '2031-06-02T03:00')]).toEqual([[1, 1440 + at(4, 59)], [2, at(5)]]);
  });
  it('a day in a zone to the west begins when the one before is over, with its own clocks', () => {
    const days = [day(1), day(2, { timeZone: 'Europe/London' }), day(3)];
    expect([moment(days, '2031-06-01T21:59'), moment(days, '2031-06-01T22:00'), moment(days, '2031-06-02T07:00')]).toEqual([[1, 1439], [2, -60], [2, at(8)]]);
    // and back to the east: until midnight in London
    expect([moment(days, '2031-06-02T22:59'), moment(days, '2031-06-02T23:00')]).toEqual([[2, 1439], [3, 60]]);
  });
});

describe('sunset', () => {
  const near = (found: number | null, hour: number, minute: number) => expect(Math.abs(found! - at(hour, minute)), `${found}`).toBeLessThanOrEqual(2);
  it('is by the clocks of the zone, in summer and in winter', () => {
    near(sunset([-0.13, 51.5], '2031-06-21', 'Europe/London'), 21, 21);
    near(sunset([-0.13, 51.5], '2031-06-21', PARIS), 22, 21);
    near(sunset([-0.13, 51.5], '2031-12-21', 'Europe/London'), 15, 53);
    near(sunset([2.35, 48.86], '2031-03-20', PARIS), 19, 3);
    near(sunset([-74, 40.7], '2031-07-04', 'America/New_York'), 20, 30);
    near(sunset([151.2, -33.87], '2031-01-10', 'Australia/Sydney'), 20, 9);
  });
  it('is none where the sun stays up, or down', () => expect([sunset([25, 71], '2031-06-21', 'Europe/Oslo'), sunset([25, 71], '2031-12-21', 'Europe/Oslo')]).toEqual([null, null]));
  it('is at the end of the day, or of the nearest day with a line', () => {
    const line = (longitude: number) => route(10, { line: encoded([[0, 50], [longitude, 50]]) });
    const days = roadDays([day(1), day(2, { route: line(5) }), day(3), day(4, { route: line(7) })], {});
    expect([0, 1, 2, 3].map((index) => endPlace(days, index)?.[0])).toEqual([5, 5, 5, 7]);
    expect(endPlace(roadDays([day(1)], {}), 0)).toBeNull();
  });
});

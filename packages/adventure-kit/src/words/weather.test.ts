import { describe, expect, it } from 'vitest';
import { age, clock, compass, dayAt, dayName, degrees, skySign, temperatures, warning, windOfDay, windWords } from './weather.ts';

type Day = Parameters<typeof warning>[0];
const day = (changed: Partial<Day> = {}): Day => ({ sky: 'OVERCAST', precipitationChancePercent: 10, precipitationMillimeters: 0, gustsMetersPerSecond: 5, ...changed });

describe('the weather in words', () => {
  it('rounds degrees, without a minus zero', () => {
    expect([degrees(6.5), degrees(-0.4), degrees(-3.2)]).toEqual(['7°', '0°', '−3°']);
  });

  it('gives both ends of a temperature that changed a lot', () => {
    expect([temperatures(7.2, 5, 9.9), temperatures(7.5, 4, 11.2), temperatures(-1, -3.4, 2)]).toEqual(['7°', '4 to 11°', '−3 to 2°']);
  });

  it('names the wind by where it comes from, and gusts only when they stand out', () => {
    expect([0, 22, 23, 325, 350, 360].map(compass)).toEqual(['N', 'N', 'NE', 'NW', 'N', 'N']);
    expect(windWords({ metersPerSecond: 3.6, gustsMetersPerSecond: 8.4, directionDegrees: 325 })).toBe('13 km/h NW, gusts 30');
    expect(windWords({ metersPerSecond: 3.6, gustsMetersPerSecond: 5, directionDegrees: 90 })).toBe('13 km/h E');
  });

  it('tells the gusts of a day that is over only when they were strong', () => {
    expect(windOfDay({ metersPerSecond: 3.6, gustsMetersPerSecond: 11, directionDegrees: 325 })).toBe('💨 13 km/h NW, gusts 40');
    expect(windOfDay({ metersPerSecond: 3.6, gustsMetersPerSecond: 10.9, directionDegrees: 325 })).toBe('💨 13 km/h NW');
  });

  it('has a moon at night, and rain either way', () => {
    expect([skySign('CLEAR'), skySign('CLEAR', false), skySign('RAIN', false)]).toEqual(['☀️', '🌙', '🌧️']);
  });

  it('says rain or snow when likely, else strong gusts, else nothing', () => {
    expect(warning(day())).toBeNull();
    expect(warning(day({ precipitationChancePercent: 60, precipitationMillimeters: 2, gustsMetersPerSecond: 20 }))).toBe('rain 60%');
    expect(warning(day({ precipitationChancePercent: 60, precipitationMillimeters: 2, sky: 'SNOW' }))).toBe('snow 60%');
    expect(warning(day({ precipitationChancePercent: null, gustsMetersPerSecond: 15 }))).toBe('gusts 54 km/h');
  });

  it('tells the hour and the day at the place, wherever the browser is', () => {
    expect(clock('2026-12-23T22:00:00.000Z', 'Asia/Tokyo')).toBe('07:00');
    const now = new Date('2026-12-23T22:00:00Z');
    expect(dayAt(now, 'Asia/Tokyo')).toBe('2026-12-24');
    expect(['2026-12-24', '2026-12-25', '2026-12-26'].map((d) => dayName(d, now, 'Asia/Tokyo'))).toEqual(['Today', 'Tomorrow', 'Sat']);
  });

  it('says how old a forecast is once it is over three hours', () => {
    const now = new Date('2026-12-24T12:00:00Z');
    expect(age(null, now)).toBeNull();
    expect(age('2026-12-24T09:01:00Z', now)).toBeNull();
    expect(age('2026-12-24T07:00:00Z', now)).toBe('5 h old');
    expect(age('2026-12-21T12:00:00Z', now)).toBe('3 days old');
  });
});

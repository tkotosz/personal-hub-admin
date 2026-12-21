import { describe, expect, it } from 'vitest';
import { durationSeconds, durationText, ownSnooze, reminderRoute, snoozeEnd, stepsText } from './reminders.ts';

describe('reminderRoute', () => {
  it('knows the three addresses', () => {
    expect(reminderRoute('/automations/reminders/r1')).toEqual({ id: 'r1', action: 'show' });
    expect(reminderRoute('/automations/reminders/r1/done')).toEqual({ id: 'r1', action: 'done' });
    expect(reminderRoute('/automations/reminders/r%201/snooze')).toEqual({ id: 'r 1', action: 'snooze' });
  });

  it('leaves everything else', () => {
    expect(reminderRoute('/automations')).toBeNull();
    expect(reminderRoute('/automations/reminders/')).toBeNull();
    expect(reminderRoute('/automations/reminders/r1/other')).toBeNull();
    expect(reminderRoute('/automations/reminders/%E0%A4%A')).toBeNull();
  });
});

describe('durations', () => {
  it('takes a number and s, m, h or d', () => {
    expect(durationSeconds('30s')).toBe(30);
    expect(durationSeconds('15m')).toBe(900);
    expect(durationSeconds('1h')).toBe(3600);
    expect(durationSeconds('2d')).toBe(172800);
  });

  it('refuses what the service refuses', () => {
    for (const bad of ['', '0m', '1w', '1', 'h', '-1h', '01h', '1.5h', '1000000d', ' 1h', '1H', '999999x', null, undefined]) expect(durationSeconds(bad)).toBeNull();
  });

  it('is said in words', () => {
    expect(durationText('1h')).toBe('1 hour');
    expect(durationText('15m')).toBe('15 minutes');
    expect(durationText('1d')).toBe('1 day');
  });

  it('is the reminder\'s own snooze, a day by default', () => {
    expect(ownSnooze({ snooze: '1h' })).toBe('1h');
    expect(ownSnooze({})).toBe('1d');
    expect(ownSnooze({ snooze: 'soon' })).toBe('1d');
    expect(ownSnooze(null)).toBe('1d');
  });

  it('ends that long after now', () => {
    expect(snoozeEnd(3600, new Date('2026-12-22T11:00:00Z')).toISOString()).toBe('2026-12-22T12:00:00.000Z');
  });
});

describe('stepsText', () => {
  it('says each alert', () => {
    expect(stepsText({ steps: [{ days: 3, at: '09:00' }, { days: 1, at: '18:00' }, { days: 0, at: '08:00' }, { minutes: 60 }, { minutes: 0 }, { minutes: 90 }, { minutes: 2880 }] })).toEqual([
      '3 days before, 09:00',
      'The day before, 18:00',
      'On the day, 08:00',
      '1 hour before',
      'At the time',
      '90 minutes before',
      '2 days before',
    ]);
  });

  it('is empty without steps', () => {
    expect(stepsText({})).toEqual([]);
    expect(stepsText(null)).toEqual([]);
  });
});

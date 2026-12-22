import { describe, expect, it } from 'vitest';
import { alertsOf, cron, formOf, newForm, toDefinition } from './reminderForm.ts';

const reminder = (definition: { title: string; date: string } & Record<string, unknown>, date = definition.date) => ({ title: definition.title, date, definition });

describe('a rhythm from the day', () => {
  it.each([
    ['weekly', '2031-05-02', '* * 5'],
    ['weekly', '2031-05-04', '* * 0'],
    ['monthly', '2031-05-11', '11 * *'],
    ['monthly', '2031-05-31', 'L * *'],
    ['monthly', '2031-04-30', 'L * *'],
    ['monthly', '2031-05-30', '30 * *'],
    ['monthly', '2031-02-28', '28 * *'],
    ['yearly', '2031-03-15', '15 3 *'],
    ['yearly', '2032-02-29', 'L 2 *'],
  ] as const)('%s on %s', (repeat, day, written) => expect(cron(repeat, day)).toBe(written));
});

describe('a new reminder', () => {
  it('starts all day tomorrow', () => expect(newForm('2031-12-31').date).toBe('2032-01-01'));

  it('holds only what was chosen', () => {
    const form = { ...newForm('2031-05-01'), title: ' Dentist ' };
    expect(toDefinition(form, null)).toEqual({ title: 'Dentist', date: '2031-05-02', type: 'at' });
    expect(toDefinition({ ...form, time: '10:30', repeat: 'monthly', until: '2031-09-02', alerts: 'event', sticky: true, closesItself: true, ageFrom: '1990' }, null)).toEqual({
      title: 'Dentist', date: '2031-05-02', time: '10:30', repeat: '2 * *', until: '2031-09-02', type: 'event', sticky: true, closesItself: true, ageFrom: 1990,
    });
  });
});

describe('an edited reminder', () => {
  const birthday = reminder(
    { zone: 'Europe/Budapest', title: 'Robin', date: '2030-03-15', type: 'event', repeat: '15 3 *', ageFrom: 1990, closesItself: true, context: 'brain:owner/robin', snooze: '1h' },
    '2031-03-15',
  );

  it('goes back exactly as it was when nothing is touched, its first day and key order too', () => {
    const own = reminder({ title: 'Own', date: '2031-05-01', time: '08:00', repeat: '* * 1-5', steps: [{ minutes: 5 }], sticky: false, until: '2031-09-01' });
    for (const r of [birthday, own, reminder({ title: 'Bare', date: '2031-05-01' })]) {
      expect(JSON.stringify(toDefinition(formOf(r), r))).toBe(JSON.stringify(r.definition));
    }
  });

  it('shows the day it waits for, and moves the rhythm with it', () => {
    const form = formOf(birthday);
    expect(form).toMatchObject({ date: '2031-03-15', repeat: 'yearly', alerts: 'event', ageFrom: '1990' });
    expect(toDefinition({ ...form, date: '2031-03-16' }, birthday)).toEqual({ ...birthday.definition, date: '2031-03-16', repeat: '16 3 *' });
  });

  it('stops repeating: the end goes too', () => {
    const r = reminder({ title: 'Rent', date: '2031-01-11', repeat: '11 * *', until: '2031-05-11' }, '2031-03-11');
    expect(toDefinition({ ...formOf(r), repeat: 'never' }, r)).toEqual({ title: 'Rent', date: '2031-03-11' });
  });

  it('keeps a rhythm and alerts the form has no choice for, until others are chosen', () => {
    const r = reminder({ title: 'Walk', date: '2031-05-01', type: 'deadline', repeat: '* * 1-5', steps: [{ days: 2, at: '09:00' }] });
    const form = formOf(r);
    expect(form).toMatchObject({ repeat: 'kept', alerts: 'kept' });
    expect(toDefinition({ ...form, date: '2031-05-05' }, r)).toEqual({ ...r.definition, date: '2031-05-05' });
    expect(toDefinition({ ...form, alerts: 'at', repeat: 'weekly' }, r)).toEqual({ title: 'Walk', date: '2031-05-01', type: 'at', repeat: '* * 4' });
  });

  it('drops what was emptied or switched off', () => {
    const r = reminder({ title: 'Call', date: '2031-05-01', time: '09:15', sticky: true, closesItself: true, ageFrom: 1990 });
    expect(toDefinition({ ...formOf(r), time: '', sticky: false, closesItself: false, ageFrom: '' }, r)).toEqual({ title: 'Call', date: '2031-05-01' });
  });
});

it("says a reminder's alerts: its own, or its type's", () => {
  expect(alertsOf({ type: 'event', steps: [{ minutes: 0 }] })).toEqual(['At the time']);
  expect(alertsOf({ type: 'event' })).toEqual(['3 days before, 09:00', 'On the day, 08:00']);
  expect(alertsOf({ type: 'event', time: '10:00' })).toEqual(['The day before, 18:00', '1 hour before']);
  expect(alertsOf({})).toEqual(['On the day, 09:00']);
  expect(alertsOf({ type: 'deadline' })).toHaveLength(3);
});

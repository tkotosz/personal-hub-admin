import { addDays } from '@tkotosz/adventure-kit/words';
import { stepsText, type Reminder } from './reminders.ts';

/**
 * The reminder form and what it stands for in a reminder's definition. The service takes a
 * definition as a whole, and a changed one plans its alerts anew: so what the owner did not touch,
 * and what the form cannot show, goes back exactly as it was.
 */
export type Repeat = 'never' | 'weekly' | 'monthly' | 'yearly' | 'kept';
export type Alerts = 'at' | 'event' | 'deadline' | 'kept';
export type ReminderForm = {
  title: string;
  date: string;
  /** Empty: the whole day. */
  time: string;
  /** `kept`: a rhythm the form has no choice for, left as it is. */
  repeat: Repeat;
  /** The last day it may repeat on; empty: no end. */
  until: string;
  /** `kept`: alerts of its own (`steps`), left as they are. */
  alerts: Alerts;
  /** The year its count starts (a birth year); empty: it counts nothing. */
  ageFrom: string;
  sticky: boolean;
  closesItself: boolean;
};

type Definition = Record<string, unknown>;
const definitionOf = (reminder: Pick<Reminder, 'definition'>): Definition => (reminder.definition ?? {}) as Definition;
const text = (value: unknown): string => (typeof value === 'string' ? value : '');

const lastOfMonth = (day: string): boolean => addDays(day, 1).endsWith('-01');

/** The rhythm as the service writes it: the last three fields of a cron line (day, month, weekday). */
export function cron(repeat: 'weekly' | 'monthly' | 'yearly', day: string): string {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number];
  if (repeat === 'weekly') return `* * ${new Date(Date.UTC(year, month - 1, date)).getUTCDay()}`;
  // Months without a 29th, 30th or 31st would be passed over: the month's last day never is.
  if (repeat === 'monthly') return date > 28 && lastOfMonth(day) ? 'L * *' : `${date} * *`;
  return month === 2 && date === 29 ? 'L 2 *' : `${date} ${month} *`;
}

function repeatOf(definition: Definition, day: string): Repeat {
  const repeat = text(definition.repeat).trim().replace(/\s+/g, ' ');
  if (repeat === '') return 'never';
  return (['weekly', 'monthly', 'yearly'] as const).find((r) => cron(r, day) === repeat) ?? 'kept';
}

/** An empty form for a new reminder: all day tomorrow, so its first alert is not over already. */
export const newForm = (today: string): ReminderForm => ({
  title: '', date: addDays(today, 1), time: '', repeat: 'never', until: '', alerts: 'at', ageFrom: '', sticky: false, closesItself: false,
});

/** The form of a reminder as it is, on the day it waits for. */
export function formOf(reminder: Pick<Reminder, 'title' | 'date' | 'definition'>): ReminderForm {
  const d = definitionOf(reminder);
  return {
    title: reminder.title,
    date: reminder.date,
    time: text(d.time),
    repeat: repeatOf(d, reminder.date),
    until: text(d.until),
    alerts: d.steps !== undefined ? 'kept' : d.type === 'event' || d.type === 'deadline' ? d.type : 'at',
    ageFrom: typeof d.ageFrom === 'number' ? String(d.ageFrom) : '',
    sticky: d.sticky === true,
    closesItself: d.closesItself === true,
  };
}

/** The definition to save: `before` with what the form changed, or a new one. */
export function toDefinition(form: ReminderForm, before: Pick<Reminder, 'title' | 'date' | 'definition'> | null): Definition {
  const definition: Definition = before === null ? {} : { ...definitionOf(before) };
  const was = before === null ? null : formOf(before);
  const changed = (field: keyof ReminderForm) => was === null || form[field] !== was[field];
  const put = (field: string, value: unknown) => {
    if (value === undefined) delete definition[field];
    else definition[field] = value;
  };

  if (changed('title')) put('title', form.title.trim());
  const moved = changed('date');
  if (moved || changed('repeat')) {
    put('date', form.date);
    if (form.repeat === 'never') put('repeat', undefined);
    else if (form.repeat !== 'kept') put('repeat', cron(form.repeat, form.date));
  }
  if (changed('time')) put('time', form.time || undefined);
  if (form.repeat === 'never') put('until', undefined);
  else if (changed('until')) put('until', form.until || undefined);
  if (changed('alerts') && form.alerts !== 'kept') {
    put('type', form.alerts);
    put('steps', undefined);
  }
  if (changed('ageFrom')) put('ageFrom', form.ageFrom === '' ? undefined : Number(form.ageFrom));
  if (changed('sticky')) put('sticky', form.sticky || undefined);
  if (changed('closesItself')) put('closesItself', form.closesItself || undefined);
  return definition;
}

/** When a reminder without alerts of its own alerts, by its type: the service's own times. */
export function alertsText(type: 'at' | 'event' | 'deadline', allDay: boolean): string[] {
  if (type === 'at') return [allDay ? 'On the day, 09:00' : 'At the time'];
  if (type === 'event') return allDay ? ['3 days before, 09:00', 'On the day, 08:00'] : ['The day before, 18:00', '1 hour before'];
  return ['14, 7, 3, 2 and 1 days before, 09:00', 'On the day, 09:00, 13:00 and 17:00', 'After it every day, 09:00, until done'];
}

/** The alerts of a reminder in words: its own, or its type's. */
export function alertsOf(definition: unknown): string[] {
  const d = (definition ?? {}) as Definition;
  const own = stepsText(d);
  return own.length > 0 ? own : alertsText(d.type === 'event' || d.type === 'deadline' ? d.type : 'at', text(d.time) === '');
}

import { graphql, type UserError } from '../api.ts';

/**
 * Automations' reminders: a thing with a day, alerts before it, and an occurrence (`<day>@<revision>`,
 * which changes whenever the reminder is changed, so a link meant for one occurrence refuses to act
 * on a newer one).
 */
export type Reminder = {
  id: string;
  title: string;
  date: string;
  occurrence: string;
  dueAt: string;
  /** OPEN, DONE or CANCELLED. */
  status: string;
  /** Who made it: `owner` (here or through an agent), or `rule:<id>`. */
  source: string;
  link: string | null;
  nextAlert: string | null;
  snoozedUntil: string | null;
  definition: unknown;
};

export type ReminderPayload = { reminder: Reminder | null; userErrors: UserError[] };

const REMINDER = 'id title date occurrence dueAt status source link nextAlert snoozedUntil definition';
const ERRORS = 'userErrors { path code message }';

export async function getReminder(token: string, id: string): Promise<Reminder | null> {
  const data = await graphql<{ automationReminder: Reminder | null }>(token, `query AutomationReminder($id: ID!) { automationReminder(id: $id) { ${REMINDER} } }`, { id });
  return data.automationReminder;
}

/**
 * `fromNotification`: the call comes from a notification's button page, so the service does not
 * withdraw the notification (the device that showed it closed it already).
 */
export async function doneReminder(token: string, id: string, occurrence: string, fromNotification = false): Promise<ReminderPayload> {
  const data = await graphql<{ doneAutomationReminder: ReminderPayload }>(
    token,
    `mutation DoneAutomationReminder($id: ID!, $occurrence: String!, $fromNotification: Boolean) { doneAutomationReminder(id: $id, occurrence: $occurrence, fromNotification: $fromNotification) { reminder { ${REMINDER} } ${ERRORS} } }`,
    fromNotification ? { id, occurrence, fromNotification } : { id, occurrence },
  );
  return data.doneAutomationReminder;
}

export async function snoozeReminder(token: string, id: string, occurrence: string, until: Date, fromNotification = false): Promise<ReminderPayload> {
  const data = await graphql<{ snoozeAutomationReminder: ReminderPayload }>(
    token,
    `mutation SnoozeAutomationReminder($id: ID!, $occurrence: String!, $until: String!, $fromNotification: Boolean) { snoozeAutomationReminder(id: $id, occurrence: $occurrence, until: $until, fromNotification: $fromNotification) { reminder { ${REMINDER} } ${ERRORS} } }`,
    fromNotification ? { id, occurrence, until: until.toISOString(), fromNotification } : { id, occurrence, until: until.toISOString() },
  );
  return data.snoozeAutomationReminder;
}

export async function cancelReminder(token: string, id: string, occurrence: string): Promise<ReminderPayload> {
  const data = await graphql<{ cancelAutomationReminder: ReminderPayload }>(
    token,
    `mutation CancelAutomationReminder($id: ID!, $occurrence: String!) { cancelAutomationReminder(id: $id, occurrence: $occurrence) { reminder { ${REMINDER} } ${ERRORS} } }`,
    { id, occurrence },
  );
  return data.cancelAutomationReminder;
}

/** `key` names this one request: the same key again gives the reminder already made. */
export async function createReminder(token: string, definition: object, key: string): Promise<ReminderPayload> {
  const data = await graphql<{ createAutomationReminder: ReminderPayload }>(
    token,
    `mutation CreateAutomationReminder($definition: JSON!, $key: String) { createAutomationReminder(definition: $definition, key: $key) { reminder { ${REMINDER} } ${ERRORS} } }`,
    { definition, key },
  );
  return data.createAutomationReminder;
}

/** `definition` replaces the reminder's as a whole. */
export async function updateReminder(token: string, id: string, occurrence: string, definition: object): Promise<ReminderPayload> {
  const data = await graphql<{ updateAutomationReminder: ReminderPayload }>(
    token,
    `mutation UpdateAutomationReminder($id: ID!, $occurrence: String!, $definition: JSON!) { updateAutomationReminder(id: $id, occurrence: $occurrence, definition: $definition) { reminder { ${REMINDER} } ${ERRORS} } }`,
    { id, occurrence, definition },
  );
  return data.updateAutomationReminder;
}

/** The address of a reminder's page. */
export const reminderLink = (id: string) => `/automations/reminders/${encodeURIComponent(id)}`;

export type ReminderRoute = { id: string; action: 'show' | 'done' | 'snooze' };

/** `/automations/reminders/<id>[/done|/snooze]`, or null for any other path. */
export function reminderRoute(path: string): ReminderRoute | null {
  const match = /^\/automations\/reminders\/([^/]+)(?:\/(done|snooze))?\/?$/.exec(path);
  if (match === null) return null;
  try {
    return { id: decodeURIComponent(match[1]!), action: (match[2] as 'done' | 'snooze' | undefined) ?? 'show' };
  } catch {
    return null;
  }
}

const UNITS: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400 };

/**
 * A length of time as the automations service writes one: a whole number (no leading zero, up to six
 * digits) and `s`, `m`, `h` or `d` (`30s`, `15m`, `1h`, `1d`): the service's rule `^[1-9][0-9]{0,5}[smhd]$`. Its
 * seconds, or null for anything else (`w` too: the service does not take weeks).
 */
export function durationSeconds(text: string | null | undefined): number | null {
  const match = /^([1-9][0-9]{0,5})([smhd])$/.exec(text ?? '');
  return match === null ? null : Number(match[1]) * UNITS[match[2]!]!;
}

/** A duration in words: `1h` is "1 hour", `15m` "15 minutes". */
export function durationText(text: string): string {
  const match = /^(\d+)([smhd])$/.exec(text);
  if (match === null) return text;
  const unit = { s: 'second', m: 'minute', h: 'hour', d: 'day' }[match[2]!]!;
  return `${match[1]} ${unit}${match[1] === '1' ? '' : 's'}`;
}

/** The snooze a reminder's own definition asks for (`snooze`), a day when it names none or a bad one. */
export function ownSnooze(definition: unknown): string {
  const snooze = (definition as { snooze?: unknown } | null)?.snooze;
  return typeof snooze === 'string' && durationSeconds(snooze) !== null ? snooze : '1d';
}

/** When a snooze of this duration started now ends. */
export const snoozeEnd = (seconds: number, now: Date = new Date()): Date => new Date(now.getTime() + seconds * 1000);

/** The alerts of a reminder (`definition.steps`) in words, in the order written. */
export function stepsText(definition: unknown): string[] {
  const steps = (definition as { steps?: unknown } | null)?.steps;
  if (!Array.isArray(steps)) return [];
  return steps.map((step: { days?: unknown; at?: unknown; minutes?: unknown } | null) => {
    if (typeof step?.minutes === 'number') {
      return step.minutes === 0 ? 'At the time' : `${minutes(step.minutes)} before`;
    }
    if (typeof step?.days === 'number' && typeof step.at === 'string') {
      const days = step.days === 0 ? 'On the day' : step.days === 1 ? 'The day before' : `${step.days} days before`;
      return `${days}, ${step.at}`;
    }
    return JSON.stringify(step);
  });
}

function minutes(total: number): string {
  if (total % 1440 === 0) return `${total / 1440} ${total === 1440 ? 'day' : 'days'}`;
  if (total % 60 === 0) return `${total / 60} ${total === 60 ? 'hour' : 'hours'}`;
  return `${total} minutes`;
}

/** The time as the owner reads it here, for example "22 Dec 2026, 13:05". */
export const localTime = (moment: Date | string): string =>
  new Date(moment).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

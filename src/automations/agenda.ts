import { addDays, countdown, shortDay } from '@tkotosz/adventure-kit/words';
import { graphql } from '../api.ts';

/** One day of a reminder, as the agenda lists it: a repeating one comes back once for every day. */
export type AgendaEntry = { id: string; title: string; date: string; status: string; definition: unknown };
type Page = { nodes: AgendaEntry[]; pageInfo: { hasNextPage: boolean; endCursor: string | null } };

/** The agenda from one local day to another (both included, at most 366 days), overdue ones first. */
export const AGENDA = `query ReminderAgenda($from: String!, $to: String!, $after: String) {
  automationAgenda(from: $from, to: $to, first: 100, after: $after) {
    nodes { id title date status definition }
    pageInfo { hasNextPage endCursor }
    userErrors { message }
  }
}`;

/** The service gives at most 100 days of reminders at once: a quarter of a year stays about under it. */
const WINDOW_DAYS = 92;
const YEAR_WINDOWS = 4;

async function loadWindow(token: string, from: string, to: string): Promise<AgendaEntry[]> {
  const nodes: AgendaEntry[] = [];
  let after: string | null = null;
  do {
    const { automationAgenda: page }: { automationAgenda: Page & { userErrors: { message: string }[] } } = await graphql(token, AGENDA, { from, to, after });
    if (page.userErrors.length > 0) throw new Error(page.userErrors.map((e) => e.message).join(' '));
    nodes.push(...page.nodes);
    after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
  } while (after !== null);
  return nodes;
}

/** Each reminder's next open day within `years` years from `today`, the soonest first. */
export async function loadReminders(token: string, today: string, years: number): Promise<AgendaEntry[]> {
  const windows = Array.from({ length: years * YEAR_WINDOWS }, (_, i) => addDays(today, i * WINDOW_DAYS));
  const loaded = await Promise.all(windows.map((from) => loadWindow(token, from, addDays(from, WINDOW_DAYS - 1))));
  return nextOpen(loaded.flat());
}

/** The first open day of every reminder: what is done is left out, and so are a repeating one's later days. */
export function nextOpen(entries: AgendaEntry[]): AgendaEntry[] {
  const next = new Map<string, AgendaEntry>();
  for (const entry of entries) {
    const known = next.get(entry.id);
    if (entry.status === 'OPEN' && (known === undefined || entry.date < known.date)) next.set(entry.id, entry);
  }
  const key = (e: AgendaEntry) => `${e.date} ${timeOf(e.definition) ?? ''}`;
  return [...next.values()].sort((a, b) => key(a).localeCompare(key(b)));
}

export type Group = { name: string; entries: AgendaEntry[] };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Overdue, Today, Next 7 days, then month by month; only the groups that hold something. */
export function groups(entries: AgendaEntry[], today: string): Group[] {
  const soon = addDays(today, 7);
  const made: Group[] = [];
  for (const entry of entries) {
    const [year, month] = entry.date.split('-').map(Number);
    const name = entry.date < today ? 'Overdue' : entry.date === today ? 'Today' : entry.date <= soon ? 'Next 7 days' : `${MONTHS[month! - 1]} ${year}`;
    const last = made.at(-1);
    if (last?.name === name) last.entries.push(entry);
    else made.push({ name, entries: [entry] });
  }
  return made;
}

const field = (definition: unknown, name: string): unknown => (definition as Record<string, unknown> | null)?.[name];
const text = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);

/** The time of day a reminder is for; null for the whole day. */
export const timeOf = (definition: unknown): string | null => text(field(definition, 'time'));

/** `turns 40`: for a reminder that counts years (`ageFrom`), on this day. */
export function ageText(definition: unknown, date: string): string | null {
  const from = field(definition, 'ageFrom');
  return typeof from === 'number' ? `turns ${Number(date.slice(0, 4)) - from}` : null;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** How a reminder repeats (`repeat`: a cron's day, month and weekday) in words; null when it does not. */
export function repeatText(definition: unknown): string | null {
  const repeat = text(field(definition, 'repeat'));
  if (repeat === null) return null;
  const [day = '', month = '', weekday = ''] = repeat.trim().split(/\s+/);
  const number = /^\d+$/;
  if (weekday === '*') {
    if (day === '*' && month === '*') return 'every day';
    if (day === 'L' && month === '*') return 'every month, on its last day';
    if (number.test(day) && month === '*') return 'every month';
    if ((number.test(day) || day === 'L') && number.test(month)) return 'every year';
  }
  if (day === '*' && month === '*') {
    if (weekday === '1-5') return 'every weekday';
    if (number.test(weekday) && WEEKDAYS[Number(weekday)] !== undefined) return `every ${WEEKDAYS[Number(weekday)]}`;
  }
  return `repeats (${repeat})`;
}

/** The line under a reminder's title: its day and time, how it repeats, the age it counts. */
export function whenText(entry: AgendaEntry): string {
  const time = timeOf(entry.definition);
  return [shortDay(entry.date) + (time === null ? '' : `, ${time}`), repeatText(entry.definition), ageText(entry.definition, entry.date)].filter((part) => part !== null).join(' · ');
}

/** How far its day is: `2 days over`, `today`, `tomorrow`, `in 5 days`. */
export function distance(date: string, today: string): { text: string; tone: 'bad' | 'warn' | 'plain' } {
  return { text: countdown(date, today), tone: date < today ? 'bad' : date === today ? 'warn' : 'plain' };
}

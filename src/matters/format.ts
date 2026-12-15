/**
 * How the matters screens write days, times, countdowns and counts. Days are the owner's local
 * `YYYY-MM-DD` texts; everything here is pure, so it is unit-tested.
 */

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LONG_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The parts of a `YYYY-MM-DD` day, read as a calendar day (no time zone involved). */
function parts(day: string): { year: number; month: number; date: number; weekday: number } {
  const [year, month, date] = day.split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, date)).getUTCDay();
  return { year, month, date, weekday };
}

/** Today as a `YYYY-MM-DD` day in the browser's time zone. */
export function today(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function addDays(day: string, days: number): string {
  const { year, month, date } = parts(day);
  const moved = new Date(Date.UTC(year, month - 1, date + days));
  return moved.toISOString().slice(0, 10);
}

/** Whole days from one day to another (negative when the other is earlier). */
export function daysBetween(from: string, to: string): number {
  const a = parts(from);
  const b = parts(to);
  return Math.round((Date.UTC(b.year, b.month - 1, b.date) - Date.UTC(a.year, a.month - 1, a.date)) / 86_400_000);
}

const isDay = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text);

/** `Mon 14 Dec` (anything that is no day, as it is) */
export function shortDay(day: string): string {
  if (!isDay(day)) return day;
  const { month, date, weekday } = parts(day);
  return `${DAY_NAMES[weekday]} ${date} ${MONTH_NAMES[month - 1]}`;
}

/** `Monday, 14 December` */
export function longDay(day: string): string {
  if (!isDay(day)) return day;
  const { month, date, weekday } = parts(day);
  const long = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][weekday];
  return `${long}, ${date} ${LONG_MONTHS[month - 1]}`;
}

/** The weekday's short name and the day of the month, for the agenda's day column. */
export function dayColumn(day: string): { date: number; name: string } {
  const { date, weekday } = parts(day);
  return { date, name: DAY_NAMES[weekday] };
}

/** `December 2026`, for grouping closed matters. */
export function monthOf(isoMoment: string): string {
  const moment = new Date(isoMoment);
  return `${LONG_MONTHS[moment.getMonth()]} ${moment.getFullYear()}`;
}

/** `1 h`, `2 h 30 min`, `45 min` */
export function duration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

/** `turns 35`, `10th anniversary` */
export function years(count: number, style: 'AGE' | 'ANNIVERSARY' | null): string {
  if (style === 'AGE') return `turns ${count}`;
  const tens = count % 100;
  const suffix = tens >= 11 && tens <= 13 ? 'th' : count % 10 === 1 ? 'st' : count % 10 === 2 ? 'nd' : count % 10 === 3 ? 'rd' : 'th';
  return `${count}${suffix} anniversary`;
}

/** How near a deadline is, for the radar: its words, and how hot (a bar filling over 14 days). */
export function countdown(deadline: string, on: string): { text: string; heat: 'hot' | 'warm' | 'calm'; fill: number } {
  const left = daysBetween(on, deadline);
  const text = left < 0 ? `${-left} ${-left === 1 ? 'day' : 'days'} over` : left === 0 ? 'today' : left === 1 ? 'tomorrow' : `in ${left} days`;
  const heat = left <= 1 ? 'hot' : left <= 7 ? 'warm' : 'calm';
  const fill = Math.max(0.06, Math.min(1, 1 - left / 14));
  return { text, heat, fill };
}

/** Now's heading: `1 today, 2 close deadlines`, or a calm one. */
export function heading(todayCount: number, closeDeadlines: number): string {
  const partsList = [];
  if (todayCount > 0) partsList.push(`${todayCount} today`);
  if (closeDeadlines > 0) partsList.push(`${closeDeadlines} close ${closeDeadlines === 1 ? 'deadline' : 'deadlines'}`);
  return partsList.length === 0 ? 'A quiet week' : partsList.join(', ');
}

/** A link's address without its scheme: `ride-notes.example/matra-gravel`. */
export function shortUrl(url: string): string {
  return url.replace(/^https?:\/\//, '').replace(/\/$/, '');
}

/** What a time pill says: `Mon 14 Dec, 17:30 · 1 h`, `by Mon 21 Dec`, `No time · collecting`. */
export function when(time: { kind: string; date: string | null; time: string | null; durationMinutes: number | null }): string {
  if (time.kind === 'NONE' || time.date === null) return 'No time · collecting';
  const day = shortDay(time.date);
  if (time.kind === 'DEADLINE') return `by ${day}${time.time === null ? '' : `, ${time.time}`}`;
  return `${day}${time.time === null ? '' : `, ${time.time}`}${time.durationMinutes === null ? '' : ` · ${duration(time.durationMinutes)}`}`;
}

/** A moment in the browser's time zone: `Today, 10:12`, `Fri, 15:40`, `3 Oct 2026`. */
export function moment(isoMoment: string, now: Date = new Date()): string {
  const at = new Date(isoMoment);
  const hm = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
  const days = daysBetween(today(at), today(now));
  if (days === 0) return `Today, ${hm}`;
  if (days === 1) return `Yesterday, ${hm}`;
  if (days > 1 && days < 7) return `${DAY_NAMES[at.getDay()]}, ${hm}`;
  return `${at.getDate()} ${MONTH_NAMES[at.getMonth()]} ${at.getFullYear()}`;
}

/** A tag as the service matches it: lower case, accents off, single spaces. */
export function tagKey(tag: string): string {
  return tag.normalize('NFD').replace(/\p{Mn}+/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** The tags with one more (typed, trimmed): kept once, spelled as a tag in use already when there is one. */
export function withTag(tags: string[], typed: string, known: string[] = []): string[] {
  const tag = typed.replace(/\s+/g, ' ').trim().slice(0, 40);
  if (tag === '' || tags.some((t) => tagKey(t) === tagKey(tag))) return tags;
  return [...tags, known.find((k) => tagKey(k) === tagKey(tag)) ?? tag];
}

/** Tags in use worth offering: not chosen yet, starting with (or holding) what is typed, at most `max`. */
export function suggestTags(known: string[], chosen: string[], typed: string, max = 8): string[] {
  const want = tagKey(typed);
  const open = known.filter((k) => !chosen.some((c) => tagKey(c) === tagKey(k)));
  if (want === '') return open.slice(0, max);
  const starts = open.filter((k) => tagKey(k).startsWith(want));
  const holds = open.filter((k) => !tagKey(k).startsWith(want) && tagKey(k).includes(want));
  return [...starts, ...holds].slice(0, max);
}

import { clock } from './words.ts';

const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const RULE = /^((?:(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)[-,\s]*)*)(.*)$/;

/** From, to in minutes of a day (an end after midnight is more than 1440); null when a part can't be read for sure. */
function spansOn(opening: string, weekday: number, isHoliday: boolean): [number, number][] | null {
  let spans: [number, number][] = [];
  /** What is said of public holidays counts more than the weekday, wherever it stands. */
  let onHolidays: [number, number][] | null = null;
  for (const rule of opening.replace(/\s*-\s*/g, '-').split(';').map((part) => part.trim()).filter((part) => part !== '')) {
    const [, days, hours] = RULE.exec(rule)!;
    const ranges = days.split(/[,\s]+/).filter((range) => range !== '');
    const times = [...hours.matchAll(/(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/g)].map(([, a, b, c, d]): [number, number] => [Number(a) * 60 + Number(b), Number(c) * 60 + Number(d)]);
    const isOff = /^(off|closed)$/.test(hours);
    const rest = hours.replace(/\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}/g, '').replace(/[,\s]/g, '');
    if (!isOff && (times.length === 0 || rest !== '')) return null;
    const isOn =
      ranges.length === 0 ||
      ranges.some((range) => {
        const [from, to = from] = range.split('-').map((name) => DAYS.indexOf(name));
        if (from < 0 || to < 0) return false;
        return from <= to ? from <= weekday && weekday <= to : weekday >= from || weekday <= to;
      });
    const open: [number, number][] = isOff ? [] : times.map(([from, to]) => [from, to <= from ? to + 1440 : to]);
    // a later rule is about its days alone
    if (isOn) spans = open;
    if (ranges.includes('PH')) onHolidays = open;
  }
  return isHoliday ? (onHolidays ?? spans) : spans;
}

/** `isOpen` is null when it depends on whether it is a public holiday. */
export type Hours = { isOpen: boolean | null; text: string };

function hoursAt(opening: string, weekday: number, minute: number, isHoliday: boolean): { isOpen: boolean; text: string } | null {
  const day = (weekday + Math.floor(minute / 1440) + 7) % 7;
  const at = ((minute % 1440) + 1440) % 1440;
  const [today, before] = [spansOn(opening, day, isHoliday), spansOn(opening, (day + 6) % 7, false)];
  if (today === null || before === null) return null;
  const spans = [...before.map(([from, to]): [number, number] => [from - 1440, to - 1440]).filter(([, to]) => to > 0), ...today];
  const now = spans.find(([from, to]) => from <= at && at < to);
  if (now !== undefined) return { isOpen: true, text: `open until ${clock(now[1])}` };
  if (today.length === 0) return { isOpen: false, text: 'closed that day' };
  const later = today.filter(([from]) => from > at).sort(([a], [b]) => a - b)[0];
  return { isOpen: false, text: later === undefined ? `closed since ${clock(Math.max(...today.map(([, to]) => to)))}` : `opens at ${clock(later[0])}` };
}

/**
 * Hours in OpenStreetMap's words at a minute of a weekday (Monday is 0): null when there are none, or they can't be read for sure.
 * Which country a place is in is not known, so a rule for public holidays is said and not decided. `isPerhapsHoliday`: it is one in
 * a country the day may be in, so hours that say nothing of holidays are not sure either.
 */
export function openAt(opening: string | null, weekday: number, minute: number, isPerhapsHoliday = false): Hours | null {
  if (opening === null) return null;
  if (opening.trim() === '24/7') return { isOpen: true, text: 'always open' };
  const [usual, holiday] = [hoursAt(opening, weekday, minute, false), hoursAt(opening, weekday, minute, true)];
  if (usual === null || holiday === null) return null;
  if (!opening.includes('PH')) return isPerhapsHoliday && usual.isOpen ? { ...usual, isOpen: null } : usual;
  if (usual.text === holiday.text || (!holiday.isOpen && usual.text.startsWith('closed'))) return usual;
  return { isOpen: usual.isOpen === holiday.isOpen ? usual.isOpen : null, text: `${usual.text}, ${holiday.text === 'closed that day' ? 'not on public holidays' : `on public holidays ${holiday.text}`}` };
}

/** All hours of a weekday (Monday is 0): `open 7:00–12:00, 14:00–18:00`. Null when they can't be read for sure. */
export function hoursOn(opening: string, weekday: number): string | null {
  if (opening.trim() === '24/7') return 'always open';
  const [usual, holiday] = [false, true].map((isHoliday) => {
    const spans = spansOn(opening, weekday, isHoliday);
    return spans && (spans.length === 0 ? 'closed on this day' : `open ${spans.map(([from, to]) => `${clock(from)}–${clock(to)}`).join(', ')}`);
  });
  if (usual === null || holiday === null) return null;
  if (usual === holiday) return usual;
  return `${usual}, ${holiday === 'closed on this day' ? 'not on public holidays' : `on public holidays ${holiday}`}`;
}

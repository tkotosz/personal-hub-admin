import { clock } from './words.ts';

const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const RULE = /^((?:(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)[-,\s]*)*)(.*)$/;

/** From, to in minutes of a day (an end after midnight is more than 1440); null when a part can't be read for sure. */
function spansOn(opening: string, weekday: number): [number, number][] | null {
  let spans: [number, number][] = [];
  for (const rule of opening.split(';').map((part) => part.trim()).filter((part) => part !== '')) {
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
        // PH: whether a day is a public holiday is not known here
        if (from < 0 || to < 0) return false;
        return from <= to ? from <= weekday && weekday <= to : weekday >= from || weekday <= to;
      });
    // a later rule is about its days alone
    if (isOn) spans = isOff ? [] : times.map(([from, to]) => [from, to <= from ? to + 1440 : to]);
  }
  return spans;
}

/** Hours in OpenStreetMap's words at a minute of a weekday (Monday is 0): null when there are none, or they can't be read for sure. */
export function openAt(opening: string | null, weekday: number, minute: number): { isOpen: boolean; text: string } | null {
  if (opening === null) return null;
  if (opening.trim() === '24/7') return { isOpen: true, text: 'always open' };
  const day = (weekday + Math.floor(minute / 1440) + 7) % 7;
  const at = ((minute % 1440) + 1440) % 1440;
  const [today, before] = [spansOn(opening, day), spansOn(opening, (day + 6) % 7)];
  if (today === null || before === null) return null;
  const spans = [...before.map(([from, to]): [number, number] => [from - 1440, to - 1440]).filter(([, to]) => to > 0), ...today];
  const now = spans.find(([from, to]) => from <= at && at < to);
  if (now !== undefined) return { isOpen: true, text: `open until ${clock(now[1])}` };
  if (today.length === 0) return { isOpen: false, text: 'closed that day' };
  const later = today.filter(([from]) => from > at).sort(([a], [b]) => a - b)[0];
  return { isOpen: false, text: later === undefined ? `closed since ${clock(Math.max(...today.map(([, to]) => to)))}` : `opens at ${clock(later[0])}` };
}

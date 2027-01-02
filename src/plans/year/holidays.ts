import { addDays } from '@tkotosz/adventure-kit/words';

/** Easter Sunday of the Gregorian calendar, worked out as Meeus, Jones and Butcher do. */
export function easterOf(year: number): string {
  const a = year % 19;
  const [b, c] = [Math.floor(year / 100), year % 100];
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((8 * b + 13) / 25) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 19 * l) / 433);
  const month = Math.floor((h + l - 7 * m + 90) / 25);
  const day = (h + l - 7 * m + 33 * month + 19) % 32;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** The public holidays of Hungary, as they are since 24 December became one. */
export function holidaysOf(year: number): Set<string> {
  const easter = easterOf(year);
  const fixed = ['01-01', '03-15', '05-01', '08-20', '10-23', '11-01', '12-24', '12-25', '12-26'].map((day) => `${year}-${day}`);
  // Good Friday, Easter Monday and Whit Monday
  return new Set([...fixed, ...[-2, 1, 50].map((days) => addDays(easter, days))]);
}

/** The days on which shops in Hungary are closed like on a holiday: Easter Sunday and Whit Sunday too, which nobody has to take off. */
export function shopHolidaysOf(year: number): Set<string> {
  const easter = easterOf(year);
  return new Set([...holidaysOf(year), easter, addDays(easter, 49)]);
}

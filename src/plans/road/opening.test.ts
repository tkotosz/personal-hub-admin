import { expect, it, test } from 'vitest';
import { at } from './made.ts';
import { hoursOn, openAt } from './opening.ts';

const [MONDAY, WEDNESDAY, SATURDAY, SUNDAY] = [0, 2, 5, 6];
const text = (opening: string, weekday: number, minute: number) => openAt(opening, weekday, minute)?.text ?? null;

test('open, not yet and not any more', () => {
  const hours = 'Mo-Fr 07:00-12:00,14:00-18:00; Sa 08:00-13:00';
  expect(text(hours, MONDAY, at(7))).toBe('open until 12:00');
  expect(text(hours, MONDAY, at(6, 59))).toBe('opens at 7:00');
  expect(text(hours, MONDAY, at(12))).toBe('opens at 14:00');
  expect(text(hours, MONDAY, at(18))).toBe('closed since 18:00');
  expect(text(hours, SATURDAY, at(12))).toBe('open until 13:00');
  expect(text(hours, SUNDAY, at(12))).toBe('closed that day');
  expect(openAt(hours, MONDAY, at(8))!.isOpen).toBe(true);
  expect(openAt(hours, SUNDAY, at(8))!.isOpen).toBe(false);
});

test('days: lists, ranges over the weekend, days off', () => {
  expect([text('We-Mo 07:00-13:00', MONDAY, at(9)), text('We-Mo 07:00-13:00', 1, at(9))]).toEqual(['open until 13:00', 'closed that day']);
  expect([text('Mo,We 09:00-17:00', WEDNESDAY, at(9)), text('Mo,We 09:00-17:00', 1, at(9))]).toEqual(['open until 17:00', 'closed that day']);
  expect([text('Mo - Fr 08:00 - 18:00', WEDNESDAY, at(9)), text('Mo-Fr 08:00-18:00; We - Fr off', 3, at(9))]).toEqual(['open until 18:00', 'closed that day']);
  expect(text('07:00-20:00; We off', WEDNESDAY, at(9))).toBe('closed that day');
  expect(text('Mo-Su 07:00-20:00; Su 08:00-12:00', SUNDAY, at(13))).toBe('closed since 12:00');
});

test('a public holiday is not known, so what depends on it is said and never sure', () => {
  const open = (opening: string, weekday: number, minute: number, isPerhapsHoliday = false) => openAt(opening, weekday, minute, isPerhapsHoliday);
  for (const opening of ['Mo-Su 07:00-20:00; PH off', 'PH off; Mo-Su 07:00-20:00', 'Mo-Sa 07:00-20:00; Su,PH off']) expect(open(opening, WEDNESDAY, at(9)), opening).toEqual({ isOpen: null, text: 'open until 20:00, not on public holidays' });
  expect(open('Mo-Fr 07:00-20:00; PH 08:00-12:00', WEDNESDAY, at(13))).toEqual({ isOpen: null, text: 'open until 20:00, on public holidays closed since 12:00' });
  expect(open('Mo-Fr 07:00-20:00; PH 08:00-12:00', SUNDAY, at(9))).toEqual({ isOpen: null, text: 'closed that day, on public holidays open until 12:00' });
  // the same on both, or closed either way
  expect(open('Mo-Su,PH 07:00-20:00', WEDNESDAY, at(9))).toEqual({ isOpen: true, text: 'open until 20:00' });
  expect(open('Mo-Sa 07:00-20:00; PH off', WEDNESDAY, at(21))).toEqual({ isOpen: false, text: 'closed since 20:00' });
  // on a day that is one in a country it may be in, only what says so is open
  expect(open('Mo-Sa 07:00-20:00', WEDNESDAY, at(9), true)).toEqual({ isOpen: null, text: 'open until 20:00' });
  expect([open('Mo-Su,PH 07:00-20:00', WEDNESDAY, at(9), true)!.isOpen, open('24/7', WEDNESDAY, at(9), true)!.isOpen, open('Mo-Sa 07:00-20:00', WEDNESDAY, at(21), true)!.isOpen]).toEqual([true, true, false]);
});

test('only the part of a rule about public holidays is about them, its weekdays keep their place', () => {
  const open = (opening: string) => openAt(opening, SUNDAY, at(15));
  for (const opening of ['PH,Mo-Su 07:00-20:00; Su 07:00-13:00', 'Mo-Su,PH 07:00-20:00; Su 07:00-13:00']) expect(open(opening), opening).toEqual({ isOpen: null, text: 'closed since 13:00, on public holidays open until 20:00' });
  expect(open('Mo-Su,PH 07:00-20:00; Su off')!.isOpen).not.toBe(true);
  expect(open('PH,Su off; Mo-Su 07:00-20:00')).toEqual({ isOpen: null, text: 'open until 20:00, not on public holidays' });
  expect(openAt('PH,Mo-Su 07:00-20:00; Su 07:00-13:00', SATURDAY, at(15))).toEqual({ isOpen: true, text: 'open until 20:00' });
});

test('hours after midnight', () => {
  const bar = 'Fr,Sa 18:00-02:00';
  expect([text(bar, SATURDAY, at(23)), text(bar, SUNDAY, at(1)), text(bar, SUNDAY, at(3)), text(bar, MONDAY, at(1))]).toEqual(['open until 2:00', 'open until 2:00', 'closed that day', 'closed that day']);
  // a minute after the midnight of Saturday is Sunday's
  expect(text('Su 00:00-05:00', SATURDAY, at(25))).toBe('open until 5:00');
  expect(text('24/7', SUNDAY, at(3))).toBe('always open');
});

it('says nothing of what it can not read for sure', () => {
  for (const opening of ['sunrise-sunset', 'Mo-Fr 08:00+', 'Apr-Oct 08:00-18:00', 'Mo-Fr 08:00-12:00, Sa 09:00-11:00', 'SH 08:00-12:00', 'by appointment', 'week 1-20 08:00-12:00']) expect(openAt(opening, MONDAY, at(9)), opening).toBeNull();
  expect(openAt(null, MONDAY, at(9))).toBeNull();
});

test('all hours of one day', () => {
  const hours = 'Mo-Fr 07:00-12:00,14:00-18:00; Sa 08:00-02:00';
  expect([MONDAY, SATURDAY, SUNDAY].map((day) => hoursOn(hours, day))).toEqual(['open 7:00–12:00, 14:00–18:00', 'open 8:00–2:00', 'closed on this day']);
  expect(hoursOn('24/7', MONDAY)).toBe('always open');
  expect(hoursOn('Mo-Su 09:00-17:00; PH off', MONDAY)).toBe('open 9:00–17:00, not on public holidays');
  expect(hoursOn('sunrise-sunset', MONDAY)).toBeNull();
});

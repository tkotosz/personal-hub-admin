import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import type { PlanDay, PlanPoint } from '../api.ts';
import { Call as PlanCall } from '../trip/parts.tsx';
import type { DayChoice } from './choices.ts';
import { day, planOf, route, time, withTimes } from './made.ts';
import { RoadView } from './RoadView.tsx';

const LINKS = { plan: '#plan', day: (number: number) => `#day/${number}` };
const words = (html: string) => html.replace(/<[^>]+>/g, '');
/** The page of a day at a moment of the clocks of Budapest, two hours ahead in summer. */
function page(planned: PlanDay, utc: string, choice: DayChoice = {}): string {
  const plan = { ...planOf('A trip', [planned]), timeZone: 'Europe/Budapest' };
  return renderToStaticMarkup(<RoadView plan={plan} choices={{ [planned.day]: choice }} choose={vi.fn()} now={new Date(`${planned.day}T${utc}Z`)} links={LINKS} />);
}
const point = (km: number, kind: PlanPoint['kind'], name: string, opening: string | null = null): PlanPoint => ({ alongMeters: km * 1000, kind, name, latitude: 0, longitude: 0, offMeters: null, opening, note: null, url: null });

it('a day without times: late is said and moves it, and past the guessed end all of the way is still ahead', () => {
  const ride = day(1, { route: route(80, { points: [point(12, 'WATER', 'Well of the Owl')] }) });
  const [onTime, late] = [words(page(ride, '08:00')), words(page(ride, '08:00', { late: 60, lateAt: 600 }))];
  expect(onTime).toContain('At km 31, by the plan and a start at 8:30. Slide to where you are');
  expect(late).toContain('At km 10, by the plan and a start at 9:30. Slide to where you are');
  expect([onTime.includes('min late'), late.includes('60 min late')]).toEqual([false, true]);
  const after = words(page(ride, '12:00'));
  for (const part of ['80 km today', 'By now you could be there', 'By the plan and a start at 8:30 you could be there by now. Slide to where you are', 'Well of the Owlkm 12']) expect(after).toContain(part);
  expect(after).not.toMatch(/You are there|0 km to go/);
});

it('a kilometer that was set moves on with the time, and a guess goes back to it', () => {
  const ride = day(1, { route: route(80, { points: [point(12, 'WATER', 'Well of the Owl'), point(60, 'WATER', 'Trough')] }) });
  const set = { km: 20, kmAt: 600 };
  expect(words(page(ride, '08:00', set))).toContain('At km 20, as you set it at 10:00');
  expect(words(page(ride, '09:00', set))).toContain('At km 41, reckoned from km 20, where you were at 10:00. Slide to where you are');
  expect(words(page(day(1, { route: route(50, { distanceMeters: 49_500 }) }), '09:00', { km: 49, kmAt: 600 }))).toContain('At km 50, as you set it at 10:00');
  const after = words(page(ride, '13:30', set));
  for (const part of ['From km 20, where you were at 10:00, it is 60 km', 'From km 20 at 10:00 you could be there by now. Slide to where you are', 'Troughkm 60']) expect(after).toContain(part);
});

it('late is not said when it changes nothing', () => {
  const train = (late: number, lateAt: number) => words(page(withTimes([time(360, 'Train', { kind: 'FIXED', arrivesAt: 680 })], { route: route(50) }), '10:30', { late, lateAt }));
  expect(train(60, 720)).toContain('Times, 60 min late');
  expect(train(60, 720)).toContain('At km 3');
  expect(train(15, 300)).not.toContain('min late');
});

it('a shop is green only when it is surely open', () => {
  // the days of these tests begin on Whit Sunday of 2031
  const shop = (planned: Partial<PlanDay>, opening: string) => page(day(1, { day: '2031-06-08', route: route(80, { points: [point(70, 'SHOP', 'Goose & Sons', opening)] }), ...planned }), '08:00');
  expect(shop({}, 'Mo-Su 06:00-20:00')).toContain('<span class="open">open until 20:00</span>');
  expect(shop({}, 'Mo-Su 06:00-20:00; PH off')).toContain('<span>open until 20:00, not on public holidays</span>');
  // Whit Monday
  const holiday = shop({ day: '2031-06-02' }, 'Mo-Sa 06:00-20:00');
  expect(holiday).toContain('<span>open until 20:00</span>');
  expect(holiday).toContain('It is a public holiday in Hungary');
  // the Sunday before it is none by law, but the shops are closed
  const sunday = shop({ day: '2031-06-01' }, 'Mo-Sa 06:00-20:00; Su 06:00-14:00');
  expect(sunday).toContain('<span>open until 14:00</span>');
  expect(sunday).toContain('It is a public holiday in Hungary');
  expect(shop({ day: '2031-06-02', timeZone: 'Europe/London' }, 'Mo-Sa 06:00-20:00')).toContain('class="open"');
});

it('the warnings of a day stand before what is ahead, and a day without one has no box', () => {
  const ride = { route: route(80, { points: [point(70, 'WATER', 'Trough')] }) };
  const warned = page(day(1, { ...ride, warnings: [{ what: 'Hunters are out', note: 'See [the days](https://hunters.example.com).' }, { what: 'No water', note: null }] }), '08:00');
  expect(warned).toContain('See <a href="https://hunters.example.com" target="_blank" rel="noopener noreferrer">the days</a>.');
  expect([warned.indexOf('Hunters are out') > 0, warned.indexOf('No water') < warned.indexOf('Trough')]).toEqual([true, true]);
  expect(page(day(1, ride), '08:00')).not.toContain('class="warnings"');
});

it('a number that can not be called is there to read', () => {
  expect(renderToStaticMarkup(<PlanCall phone="+33 1 99 00 12 34/35" label="Call" />)).toBe('<span class="plan-call">+33 1 99 00 12 34/35</span>');
  expect(renderToStaticMarkup(<PlanCall phone="1818" />)).toContain('href="tel:1818"');
  const both = renderToStaticMarkup(<PlanCall phone="1818 / 1819" label="Call" />);
  expect([words(both), both.match(/href="[^"]+"/g)]).toEqual(['18181819', ['href="tel:1818"', 'href="tel:1819"']]);
  const night = { name: 'Camping', text: null, url: null, phone: '+33 1 99 00 12 34/35', season: null, isBooked: false };
  expect(page(day(1, { night }), '08:00')).toContain('<span class="num">+33 1 99 00 12 34/35</span>');
});

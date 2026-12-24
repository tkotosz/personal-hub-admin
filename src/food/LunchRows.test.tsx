import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LunchRows } from './LunchRows.tsx';
import { orderedWindow, type OrderedDay, type OrderedDish } from './ordered.ts';

const dish = (code: string, kcal: number | null, more: Partial<OrderedDish> = {}): OrderedDish => ({ code, name: `Dish ${code}`, quantity: 1, kcal, photo: null, ...more });
const day = (date: string, kcal: number | null, ...dishes: OrderedDish[]): OrderedDay => ({ day: date, kcal, dishes });
const drawn = (at: string, ...foodOrderedDays: OrderedDay[]) => renderToStaticMarkup(<LunchRows data={{ foodOrderedDays }} now={new Date(at)} />);

const wednesday = day('2027-01-06', 1180, dish('F2', 690), dish('L1', 245, { quantity: 2 }));
const thursday = day('2027-01-07', 800, dish('P', 800));

describe('the Home widget "Lunch"', () => {
  it("shows today's dishes with all their portions until 14:00", () => {
    const html = drawn('2027-01-06T13:59:00', wednesday, thursday);
    for (const text of ['Today · 1,180 kcal', 'Dish F2', '690 kcal', 'L1 · 2 portions', '490 kcal']) expect(html).toContain(text);
    expect(html).not.toContain('Dish P');
  });

  it('shows the next lunch from 14:00, over days without one', () => {
    expect(drawn('2027-01-06T14:00:00', wednesday, thursday)).toContain('Tomorrow · 800 kcal');
    expect(drawn('2027-01-07T14:00:00', thursday, day('2027-01-11', 700, dish('F1', 700)))).toContain('Mon 11 Jan');
  });

  it('leaves out calories nobody knows, and shows a photo where there is one', () => {
    const html = drawn('2027-01-06T09:00:00', day('2027-01-06', null, dish('Z10', null), dish('F1', 700, { photo: 'https://photos.example/f1.webp' })));
    expect(html).toContain('<div class="sub">Today</div>');
    expect(html).toContain('src="https://photos.example/f1.webp"');
    expect(html.match(/kcal/g)).toHaveLength(1);
  });

  it('opens a dish at its own address', () => {
    expect(drawn('2027-01-06T14:00:00', thursday)).toContain('href="/food/lunches?lunch=2027-01-07/P"');
  });

  it('says when nothing is ordered', () => {
    expect(drawn('2027-01-06T15:00:00', wednesday)).toContain('Nothing ordered');
  });

  it('asks for today and the two weeks after it', () => {
    expect(orderedWindow(new Date('2026-12-28T23:30:00'))).toEqual({ from: '2026-12-28', through: '2027-01-11' });
  });
});

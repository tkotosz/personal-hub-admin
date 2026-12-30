import { describe, expect, it } from 'vitest';
import type { Order, OrderSummary, Pickup } from './api.ts';
import { contents, dayText, formOf, itemsOf, knownOf, newThing, orderInput, productsOf, putAwayLabel, standing, thingsOf, toPickUp, trackingLink, underShop } from './orders.ts';

const TODAY = '2032-03-10';
const parcel = (more: Partial<Pickup> = {}): Pickup => ({ status: 'READY_TO_PICK_UP', pickupPlace: null, pickupCode: null, pickupLastDay: null, ...more });
const order = (more: Partial<OrderSummary> = {}): OrderSummary => ({
  id: 'o1', shop: 'Example Tools', orderedOn: '2032-03-01', dueOn: null, arrivedOn: null, status: 'ORDERED', isLate: false, needsLook: false, isStray: false, closedAt: null, products: [], parcels: [], ...more,
});

describe('where an order is', () => {
  it.each([
    [{}, 'ordered', 'plain'],
    [{ dueOn: '2032-03-12' }, 'ordered · Fri 12 Mar', 'plain'],
    [{ status: 'SHIPPED', dueOn: '2032-03-12' }, 'on its way · Fri 12 Mar', 'plain'],
    [{ status: 'SHIPPED', dueOn: '2032-03-04', isLate: true }, 'late · Thu 4 Mar', 'bad'],
    [{ isLate: true }, 'late', 'bad'],
    [{ status: 'OUT_FOR_DELIVERY', dueOn: TODAY }, 'out for delivery', 'ok'],
    [{ status: 'READY_TO_PICK_UP', parcels: [parcel()] }, 'ready to pick up', 'warn'],
    [{ status: 'READY_TO_PICK_UP', parcels: [parcel({ pickupLastDay: '2032-03-13' })] }, 'pick up by Sat 13 Mar', 'warn'],
    [{ status: 'READY_TO_PICK_UP', parcels: [parcel({ pickupLastDay: '2032-03-11' })] }, 'pick up by Thu 11 Mar', 'bad'],
    [{ status: 'ARRIVED', isLate: true }, 'to put away', 'ok'],
    [{ status: 'PUT_AWAY' }, 'put away', 'plain'],
    [{ status: 'NEVER_CAME' }, 'never came', 'bad'],
  ] as [Partial<OrderSummary>, string, string][])('%o: %s', (more, text, tone) => {
    expect(standing(order(more), TODAY)).toEqual({ text, tone });
  });

  it('fetches first the parcel whose last day comes first', () => {
    const [none, later, sooner] = [parcel(), parcel({ pickupLastDay: '2032-03-14' }), parcel({ pickupLastDay: '2032-03-12' })];
    expect(toPickUp([none, later, parcel({ status: 'SHIPPED', pickupLastDay: '2032-03-11' }), sooner])).toBe(sooner);
    expect(toPickUp([none])).toBe(none);
    expect(toPickUp([])).toBeNull();
  });

  it('says the year only of a day far away', () => {
    expect(dayText('2032-01-02', TODAY)).toBe('Fri 2 Jan');
    expect(dayText('2031-12-31', '2032-01-02')).toBe('Wed 31 Dec');
    expect(dayText('2031-06-02', TODAY)).toBe('Mon 2 Jun 2031');
  });
});

it('names what is in it, and the code at a locker', () => {
  const products = [{ name: 'Kettle' }, { name: 'Mug' }, { name: 'Tray' }];
  expect(contents(order({ products }))).toBe('Kettle +2');
  expect(contents(order({ products: products.slice(0, 1) }))).toBe('Kettle');
  expect(contents(order())).toBe('what is in it is not known');
  expect(contents(order({ isStray: true }))).toBe('a parcel, its order is not known');
  const parcels = [parcel({ pickupCode: '0042', pickupPlace: 'Old Mill' })];
  expect(underShop(order({ products, parcels, status: 'READY_TO_PICK_UP' }))).toBe('code 0042 · Old Mill');
  expect(underShop(order({ products, parcels: [parcel()], status: 'READY_TO_PICK_UP' }))).toBe('Kettle +2');
  expect(underShop(order({ products, parcels, status: 'ARRIVED' }))).toBe('Kettle +2');
});

it("leads to the courier's page of a parcel, when it has one that takes the number", () => {
  expect(trackingLink({ courier: 'GLS Hungary', number: '12 3' })).toBe('https://gls-group.com/HU/hu/csomagkovetes/?match=12%203');
  expect(trackingLink({ courier: 'FOXPOST', number: 'A1' })).toBe('https://foxpost.hu/csomagkovetes/?code=A1');
  expect(trackingLink({ courier: 'Express One Hungary', number: '7' })).toBe('https://tracking.expressone.hu/?plc_number=7');
  expect(trackingLink({ courier: 'DPD', number: '7' }), 'no address of it is known that takes a number').toBeNull();
  expect(trackingLink({ courier: 'Example Courier', number: '7' })).toBeNull();
  expect(trackingLink({ courier: 'GLS', number: null })).toBeNull();
  expect(trackingLink({ courier: null, number: '7' })).toBeNull();
});

it('reads the form of an order: texts trimmed, empty ones none', () => {
  const form = { ...formOf(null, TODAY), shop: ' Example Tools ', total: '12 990,50', currency: 'eur', products: 'Drill\n\n Bits \n' };
  expect(orderInput(form)).toEqual({ shop: 'Example Tools', orderNumber: null, orderedOn: TODAY, expectedOn: null, total: { amount: '12990.50', currency: 'EUR' } });
  expect(productsOf(form)).toEqual([{ name: 'Drill' }, { name: 'Bits' }]);
  expect(orderInput({ ...form, total: ' ', expectedOn: '2032-03-12' })).toMatchObject({ total: null, expectedOn: '2032-03-12' });
});

describe('putting away', () => {
  const kept = {
    total: { amount: '100', currency: 'EUR' },
    products: [
      { line: 0, name: 'Kettle', quantity: 1, price: { amount: '80.00', currency: 'EUR' }, keeps: true, category: 'Kitchen', putAway: false },
      { line: 1, name: 'Tea', quantity: 3, price: null, keeps: false, category: null, putAway: false },
      { line: 2, name: 'Mug', quantity: 1, price: null, keeps: true, category: null, putAway: true },
    ],
  } satisfies Pick<Order, 'products' | 'total'>;

  it('ticks what the reader took for something that stays, without what is put away already', () => {
    expect(thingsOf(kept).map((t) => [t.name, t.stays, t.currency])).toEqual([['Kettle', true, 'EUR'], ['Tea', false, 'EUR']]);
  });

  it('sends the ticked ones with their line, and an added one without', () => {
    const things = thingsOf(kept);
    const added = { ...newThing(things, kept), name: ' Tray ', quantity: '', price: '5,5', warrantyMonths: '24' };
    expect(itemsOf([...things, added])).toEqual([
      { line: 0, item: { name: 'Kettle', quantity: 1, category: 'Kitchen', price: { amount: '80', currency: 'EUR' } } },
      { line: null, item: { name: 'Tray', quantity: 1, category: null, price: { amount: '5.5', currency: 'EUR' }, warrantyMonths: 24 } },
    ]);
    expect(newThing([...things, added], kept).key).not.toBe(added.key);
  });

  it('says of a ticked one what is known', () => {
    const [kettle, tea] = thingsOf(kept);
    expect([knownOf(kettle), knownOf(tea), knownOf({ ...tea, warrantyMonths: '24' })]).toEqual(['Kitchen · 80 EUR', '×3', '×3 · 24 months warranty']);
  });

  it('says on the button what happens', () => {
    expect([putAwayLabel(1, false), putAwayLabel(2, true), putAwayLabel(0, false), putAwayLabel(0, true)]).toEqual(['Put away 1 thing', 'Put away 2 things', 'Nothing stays, close it', 'Wait for the rest']);
  });
});

import { daysBetween, shortDay } from '@tkotosz/adventure-kit/words';
import { money } from '../inventory/api.ts';
import type { MailKind, Order, OrderInput, OrderStatus, OrderSummary, Parcel, ParcelStatus, Pickup, PutAwayItem } from './api.ts';

/** What the order pages and the widget say, and what their forms send. Everything here is pure. */

export const orderPath = (id: string): string => `/orders/${encodeURIComponent(id)}`;

/** `Mon 14 Dec`, with the year when it is another one. */
export function dayText(day: string, today: string): string {
  return day.slice(0, 4) === today.slice(0, 4) || Math.abs(daysBetween(today, day)) < 60 ? shortDay(day) : `${shortDay(day)} ${day.slice(0, 4)}`;
}

const STATUS: Record<OrderStatus, string> = {
  ORDERED: 'ordered',
  SHIPPED: 'on its way',
  OUT_FOR_DELIVERY: 'out for delivery',
  READY_TO_PICK_UP: 'ready to pick up',
  ARRIVED: 'to put away',
  PUT_AWAY: 'put away',
  CANCELED: 'canceled',
  NEVER_CAME: 'never came',
};
export const PARCEL_STATUS: Record<ParcelStatus, string> = { SHIPPED: 'on its way', OUT_FOR_DELIVERY: 'out for delivery', READY_TO_PICK_UP: 'ready to pick up', DELIVERED: 'delivered' };
export const MAIL_KIND: Record<MailKind, string> = {
  ORDERED: 'order',
  SHIPPED: 'shipped',
  DATE_CHANGED: 'new day',
  OUT_FOR_DELIVERY: 'out for delivery',
  READY_TO_PICK_UP: 'ready to pick up',
  DELIVERED: 'delivered',
  CANCELED: 'canceled',
  INVOICE: 'invoice',
  OTHER: 'other',
};

/** The parcel to fetch: of several, the one whose last day comes first. */
export function toPickUp<P extends Pickup>(parcels: P[]): P | null {
  const last = (p: P) => p.pickupLastDay ?? '9999';
  return parcels.filter((p) => p.status === 'READY_TO_PICK_UP').sort((a, b) => last(a).localeCompare(last(b)))[0] ?? null;
}

type Tone = 'ok' | 'warn' | 'bad' | 'plain';

/** Where an order is, in a few words, with the day that matters. */
export function standing(order: Pick<OrderSummary, 'status' | 'isLate' | 'dueOn' | 'parcels'>, today: string): { text: string; tone: Tone } {
  const { status, isLate, dueOn } = order;
  if (status === 'READY_TO_PICK_UP') {
    const last = toPickUp(order.parcels)?.pickupLastDay ?? null;
    if (last === null) return { text: STATUS[status], tone: 'warn' };
    return { text: `pick up by ${dayText(last, today)}`, tone: daysBetween(today, last) <= 1 ? 'bad' : 'warn' };
  }
  if (status === 'ARRIVED' || status === 'OUT_FOR_DELIVERY') return { text: STATUS[status], tone: 'ok' };
  if (status !== 'ORDERED' && status !== 'SHIPPED') return { text: STATUS[status], tone: status === 'NEVER_CAME' ? 'bad' : 'plain' };
  if (isLate) return { text: dueOn === null ? 'late' : `late · ${dayText(dueOn, today)}`, tone: 'bad' };
  return { text: dueOn === null ? STATUS[status] : `${STATUS[status]} · ${dayText(dueOn, today)}`, tone: 'plain' };
}

/** What was ordered: the first product and how many more. */
export function contents({ products, isStray }: Pick<OrderSummary, 'products' | 'isStray'>): string {
  if (products.length === 0) return isStray ? 'a parcel, its order is not known' : 'what is in it is not known';
  return products.length === 1 ? products[0].name : `${products[0].name} +${products.length - 1}`;
}

/** The line under an order's shop: at the locker the code matters, else what was ordered. */
export function underShop(order: Pick<OrderSummary, 'status' | 'products' | 'isStray' | 'parcels'>): string {
  const parcel = order.status === 'READY_TO_PICK_UP' ? toPickUp(order.parcels) : null;
  if (parcel === null || parcel.pickupCode === null) return contents(order);
  return [`code ${parcel.pickupCode}`, parcel.pickupPlace].filter((part) => part !== null).join(' · ');
}

/** The couriers whose tracking page takes the parcel's number in its address. */
const TRACKING: [RegExp, (number: string) => string][] = [
  [/^gls/i, (n) => `https://gls-group.com/HU/hu/csomagkovetes/?match=${n}`],
  [/^(magyar posta|mpl)/i, (n) => `https://www.posta.hu/nyomkovetes/nyitooldal?searchvalue=${n}`],
  [/^foxpost/i, (n) => `https://foxpost.hu/csomagkovetes/?code=${n}`],
  [/^(packeta|csomagküldő)/i, (n) => `https://tracking.packeta.com/hu/?id=${n}`],
  [/^express ?one/i, (n) => `https://tracking.expressone.hu/?plc_number=${n}`],
];

export function trackingLink({ courier, number }: Pick<Parcel, 'courier' | 'number'>): string | null {
  if (courier === null || number === null) return null;
  return TRACKING.find(([name]) => name.test(courier.trim()))?.[1](encodeURIComponent(number)) ?? null;
}

const text = (value: string): string | null => (value.trim() === '' ? null : value.trim());
/** An amount for a field: `24990.00` is `24990`. */
const amountText = (amount: string | undefined): string => (amount ?? '').replace(/\.0+$/, '');
/** `12 990,50` as the API takes it. */
function moneyInput(amount: string, currency: string) {
  const value = text(amount.replace(/\s/g, '').replace(',', '.'));
  return value === null ? null : { amount: value, currency: text(currency)?.toUpperCase() ?? 'HUF' };
}

/** The form of an order by hand, or of a correction (texts; empty: none). `products`: one a line, only for a new one. */
export type OrderForm = { shop: string; orderNumber: string; orderedOn: string; expectedOn: string; total: string; currency: string; products: string };

export function formOf(order: Order | null, today: string): OrderForm {
  return {
    shop: order?.shop ?? '',
    orderNumber: order?.orderNumber ?? '',
    orderedOn: order?.orderedOn ?? today,
    expectedOn: order?.expectedOn ?? '',
    total: amountText(order?.total?.amount),
    currency: order?.total?.currency ?? 'HUF',
    products: '',
  };
}

export function orderInput(form: OrderForm): OrderInput {
  return { shop: form.shop.trim(), orderNumber: text(form.orderNumber), orderedOn: form.orderedOn, expectedOn: text(form.expectedOn), total: moneyInput(form.total, form.currency) };
}

export const productsOf = (form: OrderForm): { name: string }[] => form.products.split('\n').flatMap((line) => (line.trim() === '' ? [] : [{ name: line.trim() }]));

/** Something of an order that may stay: a product of it (`line`), or one the owner adds (null). */
export type Thing = { key: number; line: number | null; stays: boolean; name: string; quantity: string; category: string; price: string; currency: string; warrantyMonths: string };

/** What is not put away yet, ticked when the mail's reader took it for something that stays. */
export function thingsOf(order: Pick<Order, 'products' | 'total'>): Thing[] {
  return order.products
    .filter((p) => !p.putAway)
    .map((p) => ({
      key: p.line,
      line: p.line,
      stays: p.keeps,
      name: p.name,
      quantity: String(p.quantity),
      category: p.category ?? '',
      price: amountText(p.price?.amount),
      currency: p.price?.currency ?? order.total?.currency ?? 'HUF',
      warrantyMonths: '',
    }));
}

export function newThing(things: Thing[], order: Pick<Order, 'total'>): Thing {
  const key = Math.max(999, ...things.map((t) => t.key)) + 1;
  return { key, line: null, stays: true, name: '', quantity: '1', category: '', price: '', currency: order.total?.currency ?? 'HUF', warrantyMonths: '' };
}

/** The ticked ones, as the API takes them. */
export function itemsOf(things: Thing[]): PutAwayItem[] {
  return things
    .filter((t) => t.stays)
    .map((t) => {
      const months = Number(t.warrantyMonths);
      return {
        line: t.line,
        item: { name: t.name.trim(), quantity: Number(t.quantity) || 1, category: text(t.category), price: moneyInput(t.price, t.currency), ...(months > 0 && { warrantyMonths: Math.round(months) }) },
      };
    });
}

/** What is known of a ticked one, for its line: `×2 · Kitchen · 24 990 HUF`. */
export const knownOf = (t: Thing): string =>
  [Number(t.quantity) > 1 && `×${t.quantity.trim()}`, t.category.trim(), money(moneyInput(t.price, t.currency)), Number(t.warrantyMonths) > 0 && `${t.warrantyMonths.trim()} months warranty`]
    .filter((part) => part !== false && part !== '')
    .join(' · ');

/** What the button of the ticked list does. */
export function putAwayLabel(ticked: number, restToCome: boolean): string {
  if (ticked === 0) return restToCome ? 'Wait for the rest' : 'Nothing stays, close it';
  return `Put away ${ticked} ${ticked === 1 ? 'thing' : 'things'}`;
}

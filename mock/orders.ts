/**
 * Made-up orders: one that arrived, one at a locker, one on its way, one that is late, a parcel only its courier wrote about,
 * and closed ones. Days are counted from today, so they stay as they are meant. What is changed is kept per session; the
 * session `orders-none` has none.
 */
type Context = { session: string };
type Money = { amount: string; currency: string };
type Product = { line: number; name: string; quantity: number; price: Money | null; keeps: boolean; category: string | null; putAway: boolean };
type Parcel = { number: string | null; courier: string | null; status: string; expectedOn: string | null; pickupPlace: string | null; pickupCode: string | null; pickupLastDay: string | null; deliveredOn: string | null; toldAt: string };
type Mail = { messageId: string; subject: string; sender: string; kind: string; receivedAt: string };
type Order = {
  id: string; shop: string; orderNumber: string | null; orderedOn: string; expectedOn: string | null; total: Money | null; status: string; isLate: boolean; needsLook: boolean; isStray: boolean;
  arrivedOn: string | null; closedAt: string | null; purchase: { id: string } | null; products: Product[]; parcels: Parcel[]; mails: Mail[];
};
type Changes = { shop: string; orderNumber: string | null; orderedOn: string; expectedOn: string | null; total: Money | null };
type PutAway = { orderId: string; items: { line: number | null }[]; restToCome: boolean };

const at = (days: number) => new Date(Date.now() + days * 86_400_000);
/** The local day, as the page counts it. */
const day = (days: number) => {
  const d = at(days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** The service gives every amount with its two decimals. */
const huf = (amount: string): Money => ({ amount: `${amount}.00`, currency: 'HUF' });
const product = (line: number, name: string, amount: string | null, more: Partial<Product> = {}): Product => ({
  line, name, quantity: 1, price: amount === null ? null : huf(amount), keeps: true, category: null, putAway: false, ...more,
});
const parcel = (status: string, days: number, more: Partial<Parcel> = {}): Parcel => ({
  number: null, courier: null, status, expectedOn: null, pickupPlace: null, pickupCode: null, pickupLastDay: null, deliveredOn: null, toldAt: at(days).toISOString(), ...more,
});
const mail = (messageId: string, kind: string, sender: string, subject: string, days: number): Mail => ({ messageId, kind, sender, subject, receivedAt: at(days).toISOString() });
const order = (id: string, shop: string, days: number, more: Partial<Order> = {}): Order => ({
  id, shop, orderNumber: null, orderedOn: day(days), expectedOn: null, total: null, status: 'ORDERED', isLate: false, needsLook: false, isStray: false,
  arrivedOn: null, closedAt: null, purchase: null, products: [], parcels: [], mails: [], ...more,
});

const made = (): Order[] => [
  order('kettle', 'Lantern & Kettle', -6, {
    status: 'ARRIVED', arrivedOn: day(0), orderNumber: 'LK-1001', total: huf('31480'),
    products: [
      product(0, 'Copper kettle, 2 l', '24990', { category: 'Kitchen' }),
      product(1, 'Descaler, 6 tablets', '1990', { keeps: false }),
      product(2, 'Wool socks', '3500', { quantity: 2, category: 'Clothes' }),
    ],
    parcels: [parcel('DELIVERED', 0, { number: '1000000001', courier: 'GLS', deliveredOn: day(0) })],
    mails: [mail('m-k1', 'ORDERED', 'Lantern & Kettle', 'We have your order', -6), mail('m-k2', 'DELIVERED', 'GLS', 'Your parcel is delivered', 0)],
  }),
  order('books', 'Paper Boat Books', -4, {
    status: 'READY_TO_PICK_UP', orderNumber: '20017', total: huf('8980'),
    products: [product(0, 'The Lighthouse Atlas', '8980', { category: 'Books' })],
    parcels: [parcel('READY_TO_PICK_UP', 0, { number: 'CLFOX0000000001', courier: 'Foxpost', pickupPlace: 'Locker at the Old Mill', pickupCode: '482913', pickupLastDay: day(1) })],
    mails: [mail('m-b1', 'ORDERED', 'Paper Boat Books', 'Thank you for your order', -4), mail('m-b2', 'READY_TO_PICK_UP', 'Foxpost', 'Your parcel waits in the locker', 0)],
  }),
  order('lamp', 'Nut & Bolt', -35, {
    status: 'ORDERED', isLate: true, orderNumber: 'NB-77', total: { amount: '39.90', currency: 'EUR' }, products: [product(0, 'Head lamp', null)],
    mails: [mail('m-l1', 'ORDERED', 'Nut & Bolt', 'Order NB-77', -35)],
  }),
  order('rack', 'Example Bikes', -2, {
    status: 'SHIPPED', expectedOn: day(2), needsLook: true, orderNumber: '555-1', total: huf('45000'), products: [product(0, 'Rear rack', '39000'), product(1, 'Frame bag', '6000')],
    parcels: [parcel('SHIPPED', -1, { number: '1000000002', courier: 'Example Courier', expectedOn: day(2) })],
    mails: [mail('m-r1', 'ORDERED', 'Example Bikes', 'Your order 555-1', -2), mail('m-r2', 'SHIPPED', 'Example Bikes', 'Your order is on its way', -1)],
  }),
  order('stray', 'Example Bikes Ltd.', -1, {
    status: 'SHIPPED', isStray: true, parcels: [parcel('SHIPPED', -1, { number: '1000000003', courier: 'GLS' })],
    mails: [mail('m-s1', 'SHIPPED', 'GLS', 'A parcel is on its way to you', -1)],
  }),
  order('mug', 'Lantern & Kettle', -60, { status: 'PUT_AWAY', closedAt: at(-50).toISOString(), arrivedOn: day(-50), purchase: { id: 'p1' }, products: [product(0, 'Enamel mug', '2990', { putAway: true })] }),
  order('tent', 'Example Outdoor', -90, { status: 'NEVER_CAME', closedAt: at(-40).toISOString(), products: [product(0, 'Tent pegs', '1990')] }),
];

const kept = new Map<string, Order[]>();
function ordersOf(session: string): Order[] {
  const own = kept.get(session) ?? (session === 'orders-none' ? [] : made());
  kept.set(session, own);
  return own;
}
const isOpen = (o: Order) => o.closedAt === null;
function shown(all: Order[], o: Order): object {
  return { ...o, dueOn: o.expectedOn, createdAt: at(-1).toISOString(), updatedAt: at(0).toISOString(), mayBelongTo: () => (o.isStray ? all.filter((other) => isOpen(other) && !other.isStray && o.shop.startsWith(other.shop)).map((other) => shown(all, other)) : []) };
}
function change(session: string, id: string, to: (order: Order) => Partial<Order>) {
  const all = ordersOf(session);
  const found = all.find((o) => o.id === id);
  if (found === undefined) return { order: null, userErrors: [{ path: ['id'], code: 'NOT_FOUND', message: 'There is no such order.' }] };
  const changed = { ...found, ...to(found) };
  const next = all.map((o) => (o.id === id ? changed : o));
  kept.set(session, next);
  return { order: shown(next, changed), userErrors: [] };
}

export const orderQueries = {
  pendingOrders: (_: unknown, _arguments: unknown, { session }: Context) => {
    const all = ordersOf(session);
    return { orders: all.filter(isOpen).map((o) => shown(all, o)), mailsWaiting: all.length === 0 ? 0 : 1 };
  },
  inventoryOrder: (_: unknown, { id }: { id: string }, { session }: Context) => {
    const all = ordersOf(session);
    const found = all.find((o) => o.id === id);
    return found === undefined ? null : shown(all, found);
  },
  closedOrders: (_: unknown, _arguments: unknown, { session }: Context) => {
    const all = ordersOf(session);
    const nodes = all.filter((o) => !isOpen(o)).sort((a, b) => b.closedAt!.localeCompare(a.closedAt!)).map((o) => shown(all, o));
    return { nodes, totalCount: nodes.length, pageInfo: { hasNextPage: false, endCursor: null } };
  },
};

export const orderMutations = {
  addOrder: (_: unknown, { input }: { input: Changes & { products: { name: string }[] } }, { session }: Context) => {
    if (input.total !== null && !/^\d+(\.\d{1,2})?$/.test(input.total.amount)) return { order: null, userErrors: [{ path: ['input', 'total', 'amount'], code: 'INVALID_MONEY', message: 'An amount is a number with at most two decimals.' }] };
    const added = order(crypto.randomUUID(), input.shop, 0, { ...input, products: input.products.map((p, i) => product(i, p.name, null)) });
    kept.set(session, [...ordersOf(session), added]);
    return { order: shown(ordersOf(session), added), userErrors: [] };
  },
  updateOrder: (_: unknown, { id, input }: { id: string; input: Changes }, { session }: Context) => change(session, id, () => ({ ...input, needsLook: false })),
  markOrderArrived: (_: unknown, { id }: { id: string }, { session }: Context) => change(session, id, () => ({ status: 'ARRIVED', isLate: false, arrivedOn: day(0) })),
  putAwayOrder: (_: unknown, { input: { orderId, items, restToCome } }: { input: PutAway }, { session }: Context) =>
    change(session, orderId, (o) => ({
      products: o.products.map((p) => (items.some((i) => i.line === p.line) ? { ...p, putAway: true } : p)),
      purchase: items.length > 0 ? { id: 'p1' } : o.purchase,
      ...(restToCome ? { status: 'ORDERED', arrivedOn: null, parcels: [] } : { status: 'PUT_AWAY', closedAt: at(0).toISOString() }),
    })),
  closeOrder: (_: unknown, { id, as }: { id: string; as: string }, { session }: Context) => change(session, id, () => ({ status: as, closedAt: at(0).toISOString() })),
  reopenOrder: (_: unknown, { id }: { id: string }, { session }: Context) => change(session, id, (o) => ({ status: o.arrivedOn === null ? 'ORDERED' : 'ARRIVED', closedAt: null })),
  mergeOrder: (_: unknown, { id, into }: { id: string; into: string }, { session }: Context) => {
    const stray = ordersOf(session).find((o) => o.id === id)!;
    kept.set(session, ordersOf(session).filter((o) => o.id !== id));
    return change(session, into, (o) => ({ parcels: [...o.parcels, ...stray.parcels], mails: [...o.mails, ...stray.mails] }));
  },
};

import { graphql, type UserError } from '../api.ts';
import type { Connection, Money } from '../inventory/api.ts';

export type OrderStatus = 'ORDERED' | 'SHIPPED' | 'OUT_FOR_DELIVERY' | 'READY_TO_PICK_UP' | 'ARRIVED' | 'PUT_AWAY' | 'CANCELED' | 'NEVER_CAME';
export type OrderEnd = 'PUT_AWAY' | 'CANCELED' | 'NEVER_CAME';
export type ParcelStatus = 'SHIPPED' | 'OUT_FOR_DELIVERY' | 'READY_TO_PICK_UP' | 'DELIVERED';
export type MailKind = 'ORDERED' | 'SHIPPED' | 'DATE_CHANGED' | 'OUT_FOR_DELIVERY' | 'READY_TO_PICK_UP' | 'DELIVERED' | 'CANCELED' | 'INVOICE' | 'OTHER';

/** Where a parcel can be picked up, as a list needs it. */
export type Pickup = { status: ParcelStatus; pickupPlace: string | null; pickupCode: string | null; pickupLastDay: string | null };

/** An order as the lists and the widget show it. */
export type OrderSummary = {
  id: string;
  shop: string;
  orderedOn: string;
  dueOn: string | null;
  arrivedOn: string | null;
  status: OrderStatus;
  isLate: boolean;
  needsLook: boolean;
  isStray: boolean;
  closedAt: string | null;
  products: { name: string }[];
  parcels: Pickup[];
};

/** `price`: what all of them cost. `keeps` and `category` are guesses. */
export type Product = { line: number; name: string; quantity: number; price: Money | null; keeps: boolean; category: string | null; putAway: boolean };
export type Parcel = Pickup & { number: string | null; courier: string | null; expectedOn: string | null; deliveredOn: string | null; toldAt: string };
export type OrderMail = { messageId: string; subject: string; sender: string; kind: MailKind; receivedAt: string };

export type Order = Omit<OrderSummary, 'products' | 'parcels'> & {
  orderNumber: string | null;
  expectedOn: string | null;
  total: Money | null;
  products: Product[];
  parcels: Parcel[];
  mails: OrderMail[];
  mayBelongTo: OrderSummary[];
  purchase: { id: string } | null;
};

export type Pending = { orders: OrderSummary[]; mailsWaiting: number };
export type OrderPayload = { order: Order | null; userErrors: UserError[] };
type MoneyInput = { amount: string; currency: string };
export type OrderInput = { shop: string; orderNumber: string | null; orderedOn: string; expectedOn: string | null; total: MoneyInput | null };
export type PutAwayItem = { line: number | null; item: { name: string; quantity: number; category: string | null; price: MoneyInput | null; warrantyMonths?: number } };

const SUMMARY = 'id shop orderedOn dueOn arrivedOn status isLate needsLook isStray closedAt products { name } parcels { status pickupPlace pickupCode pickupLastDay }';
const ORDER =
  'id shop orderNumber orderedOn expectedOn dueOn arrivedOn status isLate needsLook isStray closedAt total { amount currency } ' +
  'products { line name quantity price { amount currency } keeps category putAway } ' +
  'parcels { number courier status expectedOn pickupPlace pickupCode pickupLastDay deliveredOn toldAt } ' +
  `mails { messageId subject sender kind receivedAt } mayBelongTo { ${SUMMARY} } purchase { id }`;

/** What the page and the Home widget ask for. */
export const PENDING = `pendingOrders { orders { ${SUMMARY} } mailsWaiting }`;

export async function pendingOrders(token: string): Promise<Pending> {
  return (await graphql<{ pendingOrders: Pending }>(token, `query PendingOrders { ${PENDING} }`)).pendingOrders;
}

export async function closedOrders(token: string, after: string | null): Promise<Connection<OrderSummary>> {
  const data = await graphql<{ closedOrders: Connection<OrderSummary> }>(
    token,
    `query ClosedOrders($after: String) { closedOrders(first: 20, after: $after) { nodes { ${SUMMARY} } pageInfo { hasNextPage endCursor } totalCount } }`,
    { after },
  );
  return data.closedOrders;
}

export async function getOrder(token: string, id: string): Promise<Order | null> {
  return (await graphql<{ inventoryOrder: Order | null }>(token, `query InventoryOrder($id: ID!) { inventoryOrder(id: $id) { ${ORDER} } }`, { id })).inventoryOrder;
}

async function change(token: string, field: string, signature: string, call: string, variables: Record<string, unknown>): Promise<OrderPayload> {
  const data = await graphql<Record<string, OrderPayload>>(
    token,
    `mutation ${field[0].toUpperCase()}${field.slice(1)}(${signature}) { ${field}(${call}) { order { ${ORDER} } userErrors { path code message } } }`,
    variables,
  );
  return data[field];
}

export const addOrder = (token: string, input: OrderInput & { products: { name: string }[] }) => change(token, 'addOrder', '$input: AddOrderInput!', 'input: $input', { input });
export const updateOrder = (token: string, id: string, input: OrderInput) => change(token, 'updateOrder', '$id: ID!, $input: UpdateOrderInput!', 'id: $id, input: $input', { id, input });
export const markArrived = (token: string, id: string) => change(token, 'markOrderArrived', '$id: ID!', 'id: $id', { id });
export const putAway = (token: string, input: { orderId: string; items: PutAwayItem[]; restToCome: boolean }) => change(token, 'putAwayOrder', '$input: PutAwayOrderInput!', 'input: $input', { input });
export const closeOrder = (token: string, id: string, as: OrderEnd) => change(token, 'closeOrder', '$id: ID!, $as: InventoryOrderEnd!', 'id: $id, as: $as', { id, as });
export const reopenOrder = (token: string, id: string) => change(token, 'reopenOrder', '$id: ID!', 'id: $id', { id });
export const mergeOrder = (token: string, id: string, into: string) => change(token, 'mergeOrder', '$id: ID!, $into: ID!', 'id: $id, into: $into', { id, into });

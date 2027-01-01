import { graphql, type UserError } from '../api.ts';
import { photoInWords } from '../site/words.ts';
import { typedGrams, type Weight, type WeightSource } from './weights.ts';

export type Money = { amount: string; currency: string };
export type ItemStatus = 'IN_USE' | 'RETURNED' | 'SOLD' | 'GIVEN_AWAY' | 'THROWN_OUT' | 'LOST' | 'BROKEN';
export type StatusFilter = 'IN_USE' | 'GONE' | 'ANY';
export type Acquired = 'BOUGHT' | 'GIFT' | 'OTHER';

export type InventoryFile = { id: string; fileId: string; path: string; name: string; mediaType: string | null; role: string };
export type Category = { id: string; name: string; itemCount: number; inUseCount: number };

export type ItemSummary = {
  id: string;
  name: string;
  brand: string | null;
  model: string | null;
  quantity: number;
  category: { id: string; name: string } | null;
  location: string | null;
  acquiredOn: string | null;
  price: Money | null;
  warrantyUntil: string | null;
  status: ItemStatus;
};

export type Item = ItemSummary & {
  details: string | null;
  serialNumber: string | null;
  acquired: Acquired;
  warrantyNote: string | null;
  returnBy: string | null;
  goneOn: string | null;
  goneAmount: Money | null;
  weight: Weight | null;
  about: string | null;
  officialLink: { url: string | null } | null;
  /** The one of its photos visitors of the owner's site see. */
  sitePhoto: { id: string } | null;
  kits: { id: string; name: string }[];
  purchase: { id: string; shop: string; orderedOn: string; orderNumber: string | null; orderLink: string | null; total: Money | null } | null;
  entries: { id: string; kind: 'NOTE' | 'LINK' | 'FILE'; createdAt: string; text: string | null; url: string | null; title: string | null; file: InventoryFile | null }[];
  purchaseFiles: InventoryFile[];
  deletedAt: string | null;
};

export type Purchase = {
  id: string;
  shop: string;
  seller: string | null;
  orderNumber: string | null;
  orderedOn: string;
  total: Money | null;
  orderLink: string | null;
  files: InventoryFile[];
  items: ItemSummary[];
};

export type Deadline = { kind: 'WARRANTY' | 'RETURN'; date: string; daysLeft: number; item: { id: string; name: string } };
export type SpendingGroup = { category: { id: string; name: string } | null; year: number | null; totals: Money[]; itemCount: number };
export type Connection<T> = { nodes: T[]; pageInfo: { hasNextPage: boolean; endCursor: string | null }; totalCount: number };
export type ItemFilter = { categoryId: string | null; status: StatusFilter; location: string | null; query: string | null };

type Payload<K extends string, T> = { [key in K]: T | null } & { userErrors: UserError[] };

export const STATUS_LABEL: Record<ItemStatus, string> = {
  IN_USE: 'In use',
  RETURNED: 'Returned',
  SOLD: 'Sold',
  GIVEN_AWAY: 'Given away',
  THROWN_OUT: 'Thrown out',
  LOST: 'Lost',
  BROKEN: 'Broken',
};
export const GONE_STATUSES: ItemStatus[] = ['SOLD', 'GIVEN_AWAY', 'THROWN_OUT', 'RETURNED', 'LOST', 'BROKEN'];

const MONEY = 'amount currency';
const FILE = 'id fileId path name mediaType role';
const SUMMARY = `id name brand model quantity category { id name } location acquiredOn price { ${MONEY} } warrantyUntil status`;
const ITEM =
  `${SUMMARY} details serialNumber acquired warrantyNote returnBy goneOn goneAmount { ${MONEY} } weight { grams from } about officialLink { url } sitePhoto { id } kits { id name } ` +
  `purchase { id shop orderedOn orderNumber orderLink total { ${MONEY} } } ` +
  `entries { id kind createdAt text url title file { ${FILE} } } purchaseFiles { ${FILE} } ` +
  'deletedAt';
const PURCHASE = `id shop seller orderNumber orderedOn total { ${MONEY} } orderLink files { ${FILE} } items { ${SUMMARY} }`;
const ERRORS = 'userErrors { path code message }';

/** "129 990 HUF", "49.99 EUR". */
export function money(value: Money | null): string {
  if (value === null) return '';
  const number = Number(value.amount);
  const shown = Number.isNaN(number) ? value.amount : number.toLocaleString('hu-HU', { maximumFractionDigits: 2 });
  return `${shown} ${value.currency}`;
}

/** Brand and model, or what there is of them. */
export function makeOf(item: Pick<ItemSummary, 'brand' | 'model'>): string {
  return [item.brand, item.model].filter((part) => part !== null && part !== '').join(' ');
}

export async function listItems(token: string, filter: ItemFilter, after: string | null): Promise<Connection<ItemSummary>> {
  const data = await graphql<{ items: Connection<ItemSummary> }>(
    token,
    `query InventoryItems($filter: ItemFilter, $after: String) { items(filter: $filter, first: 30, after: $after) { nodes { ${SUMMARY} } pageInfo { hasNextPage endCursor } totalCount } }`,
    { filter, after },
  );
  return data.items;
}

export async function getItem(token: string, id: string): Promise<Item | null> {
  return (await graphql<{ item: Item | null }>(token, `query InventoryItem($id: ID!) { item(id: $id) { ${ITEM} } }`, { id })).item;
}

export async function listCategories(token: string): Promise<Category[]> {
  return (await graphql<{ itemCategories: Category[] }>(token, 'query InventoryCategories { itemCategories { id name itemCount inUseCount } }')).itemCategories;
}

export async function listLocations(token: string): Promise<{ name: string; itemCount: number }[]> {
  return (await graphql<{ itemLocations: { name: string; itemCount: number }[] }>(token, 'query InventoryLocations { itemLocations { name itemCount } }')).itemLocations;
}

export async function listPurchases(token: string, query: string | null, after: string | null): Promise<Connection<Purchase>> {
  const data = await graphql<{ purchases: Connection<Purchase> }>(
    token,
    `query InventoryPurchases($filter: PurchaseFilter, $after: String) { purchases(filter: $filter, first: 20, after: $after) { nodes { ${PURCHASE} } pageInfo { hasNextPage endCursor } totalCount } }`,
    { filter: query === null ? null : { query }, after },
  );
  return data.purchases;
}

export async function getPurchase(token: string, id: string): Promise<Purchase | null> {
  return (await graphql<{ purchase: Purchase | null }>(token, `query InventoryPurchase($id: ID!) { purchase(id: $id) { ${PURCHASE} } }`, { id })).purchase;
}

export async function listDeadlines(token: string, withinDays: number): Promise<Deadline[]> {
  const data = await graphql<{ warrantiesEnding: Deadline[] }>(
    token,
    'query InventoryDeadlines($withinDays: Int) { warrantiesEnding(withinDays: $withinDays) { kind date daysLeft item { id name } } }',
    { withinDays },
  );
  return data.warrantiesEnding;
}

export async function spending(token: string, groupBy: 'CATEGORY' | 'YEAR', from: string | null): Promise<SpendingGroup[]> {
  const data = await graphql<{ itemSpending: SpendingGroup[] }>(
    token,
    `query InventorySpending($groupBy: ItemSpendingGroupBy!, $from: String) { itemSpending(groupBy: $groupBy, from: $from) { category { id name } year totals { ${MONEY} } itemCount } }`,
    { groupBy, from },
  );
  return data.itemSpending;
}

async function itemMutation(token: string, name: string, signature: string, call: string, variables: Record<string, unknown>): Promise<Payload<'item', Item>> {
  const data = await graphql<Record<string, Payload<'item', Item>>>(token, `mutation ${name[0].toUpperCase()}${name.slice(1)}(${signature}) { ${name}(${call}) { item { ${ITEM} } ${ERRORS} } }`, variables);
  return data[name];
}

export const createItem = (token: string, input: Record<string, unknown>) => itemMutation(token, 'createItem', '$input: CreateItemInput!', 'input: $input', { input });
export const updateItem = (token: string, id: string, input: Record<string, unknown>) =>
  itemMutation(token, 'updateItem', '$id: ID!, $input: UpdateItemInput!', 'id: $id, input: $input', { id, input });
export const markGone = (token: string, input: { itemId: string; status: ItemStatus; on: string | null; amount: { amount: string } | null }) =>
  itemMutation(token, 'markItemGone', '$input: MarkItemGoneInput!', 'input: $input', { input });
export const markInUse = (token: string, id: string) => itemMutation(token, 'markItemInUse', '$id: ID!', 'id: $id', { id });
export const deleteItem = (token: string, id: string) => itemMutation(token, 'deleteItem', '$id: ID!', 'id: $id', { id });
export const restoreItem = (token: string, id: string) => itemMutation(token, 'restoreItem', '$id: ID!', 'id: $id', { id });

/** `entryId`: one of its photos, or null for none. */
export async function chooseSitePhoto(token: string, itemId: string, entryId: string | null): Promise<Payload<'item', Item>> {
  const answer = await itemMutation(token, 'chooseSitePhoto', '$itemId: ID!, $entryId: ID', 'itemId: $itemId, entryId: $entryId', { itemId, entryId });
  return { ...answer, userErrors: answer.userErrors.map(photoInWords) };
}

async function entryMutation(token: string, name: string, type: string, input: Record<string, unknown>): Promise<Payload<'item', Item>> {
  const data = await graphql<Record<string, Payload<'item', Item>>>(
    token,
    `mutation ${name[0].toUpperCase()}${name.slice(1)}($input: ${type}!) { ${name}(input: $input) { item { ${ITEM} } ${ERRORS} } }`,
    { input },
  );
  return data[name];
}

export const addNote = (token: string, itemId: string, text: string) => entryMutation(token, 'addItemNote', 'AddItemNoteInput', { itemId, text });
export const addLink = (token: string, itemId: string, url: string, title: string | null) => entryMutation(token, 'addItemLink', 'AddItemLinkInput', { itemId, url, title });

export async function removeEntry(token: string, id: string): Promise<Payload<'item', Item>> {
  const data = await graphql<{ removeItemEntry: Payload<'item', Item> }>(token, `mutation RemoveItemEntry($id: ID!) { removeItemEntry(id: $id) { item { ${ITEM} } ${ERRORS} } }`, { id });
  return data.removeItemEntry;
}

/** The add and change form, as the inputs hold it (text; empty = none). */
export type ItemForm = {
  name: string;
  brand: string;
  model: string;
  category: string;
  location: string;
  quantity: string;
  acquiredOn: string;
  price: string;
  currency: string;
  warrantyUntil: string;
  returnBy: string;
  serialNumber: string;
  details: string;
  weight: string;
  weightFrom: WeightSource;
  about: string;
  officialLink: string;
};

export function formOf(item: Item | null): ItemForm {
  return {
    name: item?.name ?? '',
    brand: item?.brand ?? '',
    model: item?.model ?? '',
    category: item?.category?.name ?? '',
    location: item?.location ?? '',
    quantity: String(item?.quantity ?? 1),
    acquiredOn: item?.acquiredOn ?? new Date().toISOString().slice(0, 10),
    price: item?.price?.amount ?? '',
    currency: item?.price?.currency ?? 'HUF',
    warrantyUntil: item?.warrantyUntil ?? '',
    returnBy: item?.returnBy ?? '',
    serialNumber: item?.serialNumber ?? '',
    details: item?.details ?? '',
    weight: item?.weight == null ? '' : String(item.weight.grams),
    weightFrom: item?.weight?.from ?? 'SCALE',
    about: item?.about ?? '',
    officialLink: item?.officialLink?.url ?? '',
  };
}

const text = (value: string): string | null => (value.trim() === '' ? null : value.trim());

/** The form as the API's input (empty fields as null). */
export function inputOf(form: ItemForm): Record<string, unknown> {
  const price = text(form.price);
  const grams = typedGrams(form.weight);
  return {
    name: form.name.trim(),
    brand: text(form.brand),
    model: text(form.model),
    category: text(form.category),
    location: text(form.location),
    quantity: Number(form.quantity) || 1,
    acquiredOn: text(form.acquiredOn),
    price: price === null ? null : { amount: price.replace(/\s/g, '').replace(',', '.'), currency: text(form.currency) ?? 'HUF' },
    warrantyUntil: text(form.warrantyUntil),
    returnBy: text(form.returnBy),
    serialNumber: text(form.serialNumber),
    details: text(form.details),
    weight: grams === null ? null : { grams, from: form.weightFrom },
    about: text(form.about),
    officialLink: text(form.officialLink),
  };
}

/** Only what changed, for `updateItem`. */
export function changesOf(before: ItemForm, after: ItemForm): Record<string, unknown> {
  const old = inputOf(before);
  const now = inputOf(after);
  return Object.fromEntries(Object.entries(now).filter(([field, value]) => JSON.stringify(value) !== JSON.stringify(old[field])));
}

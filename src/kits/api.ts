import { graphql, type UserError } from '../api.ts';
import type { ItemStatus } from '../inventory/api.ts';
import type { Weight } from '../inventory/weights.ts';
import { KIT_SITE, type KitOnSite } from '../site/api.ts';
import { inWords } from './photos.ts';

/** Whether an item has photos (its first one), and the one chosen for visitors of the owner's site. */
type ItemPhotos = { picture: { id: string } | null; sitePhoto: { id: string } | null };
/** An item as a kit names it. */
export type KitItem = ItemPhotos & { id: string; name: string; brand: string | null; model: string | null; status: ItemStatus; weight: Weight | null };

/** What the things of a kit, a group or a bag weigh together, for one variant (null: the kit has none). */
export type KitSum = { variant: string | null; things: number; carriedGrams: number; wornGrams: number; carriedNotWeighed: number; wornNotWeighed: number };

/** One thing: an item of the inventory, or a thing in words. `isTaken`: false for an item that is gone. */
export type KitLine = {
  item: ({ id: string } & ItemPhotos) | null;
  name: string;
  brand: string | null;
  model: string | null;
  weight: Weight | null;
  quantity: number;
  bag: string | null;
  part: string | null;
  variant: string | null;
  isWorn: boolean;
  isPrivate: boolean;
  isTaken: boolean;
  note: string | null;
};
export type KitGroup = { name: string; sums: KitSum[]; lines: KitLine[] };
export type KitBag = { name: string; liters: number | null; item: KitItem | null; sums: KitSum[] };
/** Where a bag is on a photo: a closed path of absolute points, as SVG writes one. */
export type KitOutline = { bag: string; path: string };
/** A photo of it all packed, in the hub's files. `width` and `height` are what its outlines are measured in. */
export type KitPhoto = { fileId: string; path: string; name: string; mediaType: string | null; size: number | null; title: string | null; width: number; height: number; outlines: KitOutline[] };
export type Kit = {
  id: string;
  version: number;
  name: string;
  text: string | null;
  describes: KitItem | null;
  facts: { name: string; value: string }[];
  variants: string[];
  sums: KitSum[];
  groups: KitGroup[];
  bags: KitBag[];
};
/** A kit as its page needs it. `privateElsewhere`: what visitors can see in it, though another line or kit says it is only for the owner. */
export type WholeKit = Kit & KitOnSite & { photos: KitPhoto[]; privateElsewhere: { id: string; name: string }[] };

export type KitLineInput = {
  itemId: string | null;
  name?: string;
  brand?: string | null;
  model?: string | null;
  weight?: Weight | null;
  quantity: number;
  bag: string | null;
  part: string | null;
  variant: string | null;
  isWorn: boolean;
  isPrivate: boolean;
  note: string | null;
};
/** A kit whole, as it is saved: what is left out is not in it, but for the photos, which then stay as they are. */
export type KitInput = {
  name: string;
  text: string | null;
  describesItemId: string | null;
  facts: { name: string; value: string }[];
  variants: string[];
  bags: { name: string; liters: number | null; itemId: string | null }[];
  groups: { name: string; lines: KitLineInput[] }[];
  photos?: KitPhoto[];
};
export type KitPayload = { kit: WholeKit | null; userErrors: UserError[] };

const SUMS = 'sums { variant things carriedGrams wornGrams carriedNotWeighed wornNotWeighed }';
const ITEM_PHOTOS = 'picture { id } sitePhoto { id }';
const ITEM = `{ id name brand model status weight { grams from } ${ITEM_PHOTOS} }`;
const LINE = `item { id ${ITEM_PHOTOS} } name brand model weight { grams from } quantity bag part variant isWorn isPrivate isTaken note`;
const KIT = `id version name text describes ${ITEM} facts { name value } variants ${SUMS} groups { name ${SUMS} lines { ${LINE} } } bags { name liters item ${ITEM} ${SUMS} }`;
const WHOLE = `${KIT} photos { fileId path name mediaType size title width height outlines { bag path } } privateElsewhere { id name } ${KIT_SITE}`;
const PAYLOAD = `{ kit { ${WHOLE} } userErrors { path code message } }`;

export async function listKits(token: string): Promise<Kit[]> {
  return (await graphql<{ inventoryKits: Kit[] }>(token, `query InventoryKits { inventoryKits { ${KIT} } }`)).inventoryKits;
}

export async function getKit(token: string, id: string): Promise<WholeKit | null> {
  return (await graphql<{ inventoryKit: WholeKit | null }>(token, `query InventoryKit($id: ID!) { inventoryKit(id: $id) { ${WHOLE} } }`, { id })).inventoryKit;
}

export async function createKit(token: string, input: KitInput): Promise<KitPayload> {
  return (await graphql<{ saveKit: KitPayload }>(token, `mutation CreateKit($input: InventoryKitInput!) { saveKit(input: $input) ${PAYLOAD} }`, { input })).saveKit;
}

/** Writes the kit whole over the one that was read; refused when it was changed since (`KIT_CHANGED`). */
export async function saveKit(token: string, { id, version }: Kit, input: KitInput): Promise<KitPayload> {
  const query = `mutation SaveKit($id: ID!, $version: Int!, $input: InventoryKitInput!) { saveKit(id: $id, version: $version, input: $input) ${PAYLOAD} }`;
  return (await graphql<{ saveKit: KitPayload }>(token, query, { id, version, input })).saveKit;
}

export async function addToKit(token: string, input: { kitId: string; group: string; line: KitLineInput }): Promise<KitPayload> {
  return (await graphql<{ addToKit: KitPayload }>(token, `mutation AddToKit($input: AddToKitInput!) { addToKit(input: $input) ${PAYLOAD} }`, { input })).addToKit;
}

/** Puts these photos in place of those the kit has; refused when it was changed since it was read (`KIT_CHANGED`). */
export async function setKitPhotos(token: string, { id, version }: Kit, photos: KitPhoto[]): Promise<KitPayload> {
  const query = `mutation SetKitPhotos($id: ID!, $version: Int!, $photos: [InventoryKitPhotoInput!]!) { setKitPhotos(id: $id, version: $version, photos: $photos) ${PAYLOAD} }`;
  const { setKitPhotos: answer } = await graphql<{ setKitPhotos: KitPayload }>(token, query, { id, version, photos });
  return { ...answer, userErrors: answer.userErrors.map(inWords) };
}

export async function deleteKit(token: string, id: string): Promise<{ deletedKitId: string | null; userErrors: UserError[] }> {
  const query = 'mutation DeleteKit($id: ID!) { deleteKit(id: $id) { deletedKitId userErrors { path code message } } }';
  return (await graphql<{ deleteKit: { deletedKitId: string | null; userErrors: UserError[] } }>(token, query, { id })).deleteKit;
}

import { move } from '../ui/list.ts';
import { typedNumber } from '../food/words.ts';
import type { KitInput, KitLineInput, KitOutline, KitPhoto, WholeKit } from './api.ts';
import { inputOf, lineName } from './kits.ts';

/**
 * A kit while its frame is being changed: its name, variants, bags, groups and the order of its things. Everything here is
 * pure. Things point at their bag and variant by key, so one that gets another name keeps its things.
 */
export type Named = { key: string; name: string };
export type DraftFact = Named & { value: string };
/** `liters` as it is typed; `itemName` for the page. */
export type DraftBag = Named & { liters: string; itemId: string | null; itemName: string | null };
/** The groups and their things in one list, as they are dragged: a thing belongs to the group above it. */
type DraftGroup = { key: string; group: string };
type DraftLine = { key: string; line: KitLineInput; label: string; bag: string | null; variant: string | null };
export type DraftRow = DraftGroup | DraftLine;
/** A photo whose outlines point at their bag by key, too. */
type DraftPhoto = Omit<KitPhoto, 'outlines'> & { outlines: { bag: string | null; path: string }[] };
type Block = { group: DraftGroup; lines: DraftLine[] };
export type KitDraft = { name: string; text: string; describes: { id: string; name: string } | null; facts: DraftFact[]; variants: Named[]; bags: DraftBag[]; photos: DraftPhoto[]; rows: DraftRow[] };

let keys = 0;
export const newKey = (): string => `new-${++keys}`;
export const isGroup = (row: DraftRow): row is DraftGroup => 'group' in row;

export function draftOf(kit: WholeKit): KitDraft {
  const { groups } = inputOf(kit);
  const keyed = (kind: string, names: string[]): Named[] => names.map((name, i) => ({ key: `${kind}-${i}`, name }));
  const variants = keyed('variant', kit.variants);
  const bags = kit.bags.map(({ name, liters, item }, i) => ({ key: `bag-${i}`, name, liters: liters === null ? '' : String(liters), itemId: item?.id ?? null, itemName: item?.name ?? null }));
  const keyOf = (all: Named[], name: string | null) => all.find((one) => one.name === name)?.key ?? null;
  return {
    name: kit.name,
    text: kit.text ?? '',
    describes: kit.describes === null ? null : { id: kit.describes.id, name: kit.describes.name },
    facts: kit.facts.map(({ name, value }, i) => ({ key: `fact-${i}`, name, value })),
    variants,
    bags,
    photos: kit.photos.map((photo) => ({ ...photo, outlines: photo.outlines.map(({ bag, path }) => ({ bag: keyOf(bags, bag), path })) })),
    rows: groups.flatMap((group, g): DraftRow[] => [
      { key: `group-${g}`, group: group.name },
      ...group.lines.map((line, l) => ({ key: `line-${g}-${l}`, line, label: lineName(kit.groups[g].lines[l]), bag: keyOf(bags, line.bag), variant: keyOf(variants, line.variant) })),
    ]),
  };
}

/** The rows in blocks, each a group with its things. What was dragged above the first group belongs to it. */
function blocksOf(rows: DraftRow[]): Block[] {
  const blocks: Block[] = [];
  const above: DraftLine[] = [];
  for (const row of rows) {
    if (isGroup(row)) blocks.push({ group: row, lines: blocks.length === 0 ? [...above] : [] });
    else (blocks.at(-1)?.lines ?? above).push(row);
  }
  return blocks.length === 0 && above.length > 0 ? [{ group: { key: 'group-of-the-rest', group: 'Things' }, lines: above }] : blocks;
}

/** A group with all its things one place up (-1) or down (1). */
export function moveGroup(rows: DraftRow[], key: string, by: -1 | 1): DraftRow[] {
  const blocks = blocksOf(rows);
  const from = blocks.findIndex(({ group }) => group.key === key);
  return move(blocks, from, from + by).flatMap(({ group, lines }) => [group, ...lines]);
}

/** The photos with each outline under the name its bag has now; that of a bag that was removed goes with it. */
function photosOf(photos: DraftPhoto[], nameNow: (bag: string | null) => string | null): KitPhoto[] {
  const outlineOf = ({ bag, path }: DraftPhoto['outlines'][number]): KitOutline[] => {
    const name = nameNow(bag);
    return name === null ? [] : [{ bag: name, path }];
  };
  return photos.map((photo) => ({ ...photo, outlines: photo.outlines.flatMap(outlineOf) }));
}

/** The draft as it is saved. A fact, variant, bag or group without a name is left out, the things of such a group join the one above. */
export function inputOfDraft(draft: KitDraft): KitInput {
  const named = <T extends Named>(all: T[]): T[] => all.map((one) => ({ ...one, name: one.name.trim() })).filter(({ name }) => name !== '');
  const [variants, bags] = [named(draft.variants), named(draft.bags)];
  const nameOf = (all: Named[], key: string | null) => all.find((one) => one.key === key)?.name ?? null;
  return {
    name: draft.name.trim(),
    text: draft.text.trim() === '' ? null : draft.text.trim(),
    describesItemId: draft.describes?.id ?? null,
    facts: named(draft.facts).filter(({ value }) => value.trim() !== '').map(({ name, value }) => ({ name, value: value.trim() })),
    variants: variants.map(({ name }) => name),
    bags: bags.map(({ name, liters, itemId }) => ({ name, liters: typedNumber(liters), itemId })),
    groups: blocksOf(draft.rows.filter((row) => !isGroup(row) || row.group.trim() !== '')).map(({ group, lines }) => ({
      name: group.group.trim(),
      lines: lines.map(({ line, bag, variant }) => ({ ...line, bag: nameOf(bags, bag), variant: nameOf(variants, variant) })),
    })),
    ...(draft.photos.length > 0 && { photos: photosOf(draft.photos, (bag) => nameOf(bags, bag)) }),
  };
}

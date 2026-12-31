import { makeOf } from '../inventory/api.ts';
import { gramsText, typedGrams, type Weight, type WeightSource } from '../inventory/weights.ts';
import type { Kit, KitGroup, KitInput, KitLine, KitLineInput, KitSum } from './api.ts';

/** What the pages of the kits say, and what their forms send. Everything here is pure. */

export const kitPath = (id: string): string => `/inventory/kits/${encodeURIComponent(id)}`;

/** A weight with how much of it is known: `1.25 kg`, `1.25 kg +` when something is not weighed yet, or that nothing is. */
export function sumText(grams: number, notWeighed: number): string {
  if (grams === 0) return notWeighed === 0 ? gramsText(0) : 'not weighed';
  return notWeighed === 0 ? gramsText(grams) : `${gramsText(grams)} +`;
}

/** The sum of a variant. A kit that describes an item has one sum, whatever its variants. */
export const sumOf = (sums: KitSum[], variant: string | null): KitSum => sums.find((sum) => sum.variant === variant) ?? sums[0];

export const isNotWorn = (sum: KitSum): boolean => sum.carriedGrams > 0 || sum.carriedNotWeighed > 0;
export const isWorn = (sum: KitSum): boolean => sum.wornGrams > 0 || sum.wornNotWeighed > 0;

/** `1.25 kg +`, with what is worn apart: `1.25 kg, 210 g worn`; empty when nothing counts. */
export function sumWords(sum: KitSum): string {
  return [
    ...(isNotWorn(sum) ? [sumText(sum.carriedGrams, sum.carriedNotWeighed)] : []),
    ...(isWorn(sum) ? [sum.wornGrams > 0 ? `${sumText(sum.wornGrams, sum.wornNotWeighed)} worn` : 'worn, not weighed'] : []),
  ].join(', ');
}

/** What a kit weighs, in a line: for each of its variants when it has some. */
export function weighsText(kit: Pick<Kit, 'sums'>): string {
  if (kit.sums.every((sum) => sum.things === 0)) return 'nothing in it yet';
  return kit.sums.map((sum) => `${sum.variant === null ? '' : `${sum.variant} `}${sumText(sum.carriedGrams, sum.carriedNotWeighed)}`).join(' · ');
}

export const things = (n: number): string => `${n} ${n === 1 ? 'thing' : 'things'}`;

/** What is said under the weight: how many things, what is worn, and how many are not weighed. */
export function aboutSum(sum: KitSum): string {
  const notWeighed = sum.carriedNotWeighed + sum.wornNotWeighed;
  return [things(sum.things), ...(sum.wornGrams > 0 ? [`${sumText(sum.wornGrams, sum.wornNotWeighed)} worn`] : []), ...(notWeighed > 0 ? [`${notWeighed} not weighed`] : [])].join(' · ');
}

export type Part = { name: string; grams: number; notWeighed: number };

/** The parts of a kit (its groups, or its bags) by what is carried in them, the heaviest first; those with nothing carried are left out. */
export function partsOf(all: { name: string; sums: KitSum[] }[], variant: string | null): Part[] {
  return all
    .map(({ name, sums }) => ({ name, sum: sumOf(sums, variant) }))
    .filter(({ sum }) => isNotWorn(sum))
    .map(({ name, sum }) => ({ name, grams: sum.carriedGrams, notWeighed: sum.carriedNotWeighed }))
    .sort((a, b) => b.grams - a.grams);
}

/** Where a line is in its kit: the numbers of its group and in it. */
export type Place = { group: number; line: number };
export type Placed = { line: KitLine; place: Place };
export type Section = { name: string; about: string | null; lines: Placed[]; sum: KitSum | null };

const isIn = (line: KitLine, variant: string | null): boolean => line.variant === null || variant === null || line.variant === variant;
const placedIn = (group: KitGroup, index: number): Placed[] => group.lines.map((line, i) => ({ line, place: { group: index, line: i } }));

export const NO_BAG = 'In no bag';

/** The things a variant takes, by kind or by bag. A bag without anything is shown, a group without anything too: it can be filled. */
export function sectionsOf(kit: Kit, by: 'kind' | 'bag', variant: string | null): Section[] {
  const all = kit.groups.map(placedIn).map((lines) => lines.filter(({ line }) => isIn(line, variant)));
  if (by === 'kind') return kit.groups.map((group, i) => ({ name: group.name, about: null, lines: all[i], sum: sumOf(group.sums, variant) }));
  const lines = all.flat();
  const loose = lines.filter(({ line }) => line.bag === null);
  return [
    ...kit.bags.map((bag) => ({
      name: bag.name,
      about: [bag.liters === null ? '' : `${bag.liters} L`, bag.item === null ? '' : makeOf(bag.item), bag.item?.weight == null ? '' : `the bag ${gramsText(bag.item.weight.grams)}`].filter((part) => part !== '').join(' · ') || null,
      lines: lines.filter(({ line }) => line.bag === bag.name),
      sum: sumOf(bag.sums, variant),
    })),
    ...(loose.length === 0 ? [] : [{ name: NO_BAG, about: null, lines: loose, sum: null }]),
  ];
}

/** `Tent (poles)`, `Spare tube ×3` */
export const lineName = ({ name, part, quantity }: Pick<KitLine, 'name' | 'part' | 'quantity'>): string => `${name}${part === null ? '' : ` (${part})`}${quantity > 1 ? ` ×${quantity}` : ''}`;

/** What stands under a line's name; `where` is its bag, or its group in a list of bags. */
export const lineAbout = (line: KitLine, where: string | null): string => [makeOf(line), where, line.variant === null ? null : `only ${line.variant}`, line.note].filter((part) => part !== null && part !== '').join(' · ');

export const isWeighable = (line: Pick<KitLine, 'item' | 'part'>): boolean => line.item === null || line.part !== null;

function lineInput(line: KitLine): KitLineInput {
  const { quantity, bag, part, variant, isWorn: worn, isPrivate, note } = line;
  const more = { quantity, bag, part, variant, isWorn: worn, isPrivate, note };
  if (line.item !== null) return { itemId: line.item.id, ...(part === null ? {} : { weight: line.weight }), ...more };
  return { itemId: null, name: line.name, brand: line.brand, model: line.model, weight: line.weight, ...more };
}

/** The kit as it is saved. */
export function inputOf(kit: Kit): KitInput {
  return {
    name: kit.name,
    text: kit.text,
    describesItemId: kit.describes?.id ?? null,
    facts: kit.facts.map(({ name, value }) => ({ name, value })),
    variants: kit.variants,
    bags: kit.bags.map(({ name, liters, item }) => ({ name, liters, itemId: item?.id ?? null })),
    groups: kit.groups.map(({ name, lines }) => ({ name, lines: lines.map(lineInput) })),
  };
}

export const emptyKit = (name: string): KitInput => ({ name, text: null, describesItemId: null, facts: [], variants: [], bags: [], groups: [] });

const simple = (text: string): string => text.normalize('NFD').replace(/\p{Mn}/gu, '').replace(/\s+/g, ' ').trim().toLowerCase();
/** Whether the service takes two names for one: case, accents and spaces make no difference. */
export const isSameName = (a: string, b: string): boolean => simple(a) === simple(b);

/**
 * Where a line of a kit is now that the kit was changed elsewhere: in its group, or, when no other line was like it, wherever it
 * went. Null when it was changed or taken out.
 */
export function placeNow(now: Kit, before: Kit, place: Place): Place | null {
  const asSaved = (line: KitLine) => JSON.stringify(lineInput(line));
  const was = asSaved(before.groups[place.group].lines[place.line]);
  const placesIn = (kit: Kit) => kit.groups.flatMap(placedIn).filter(({ line }) => asSaved(line) === was).map((placed) => placed.place);
  const [places, only] = [placesIn(now), placesIn(before).length === 1];
  const inGroup = places.find(({ group }) => isSameName(now.groups[group].name, before.groups[place.group].name));
  return inGroup ?? (only && places.length === 1 ? places[0] : null);
}

export function withoutLine(input: KitInput, { group, line }: Place): KitInput {
  return { ...input, groups: input.groups.map((g, i) => (i === group ? { ...g, lines: g.lines.filter((_, j) => j !== line) } : g)) };
}

/** With a line changed: in its place, or at the end of another group (a new one when the kit has none of that name). */
export function withLine(input: KitInput, place: Place, groupName: string, line: KitLineInput): KitInput {
  if (isSameName(input.groups[place.group].name, groupName)) {
    return { ...input, groups: input.groups.map((g, i) => (i === place.group ? { ...g, lines: g.lines.map((l, j) => (j === place.line ? line : l)) } : g)) };
  }
  const { groups, ...rest } = withoutLine(input, place);
  if (!groups.some((g) => isSameName(g.name, groupName))) return { ...rest, groups: [...groups, { name: groupName, lines: [line] }] };
  return { ...rest, groups: groups.map((g) => (isSameName(g.name, groupName) ? { ...g, lines: [...g.lines, line] } : g)) };
}

/** A line's form, as the inputs hold it (text; empty = none). */
export type LineForm = {
  name: string; brand: string; model: string; weight: string; from: WeightSource; quantity: string; group: string; bag: string; part: string; variant: string; isWorn: boolean; isPrivate: boolean; note: string;
};

export const newLine = (group: string, bag: string): LineForm => ({
  name: '', brand: '', model: '', weight: '', from: 'SCALE', quantity: '1', group, bag, part: '', variant: '', isWorn: false, isPrivate: false, note: '',
});

export function formOf(line: KitLine, group: string): LineForm {
  return {
    name: line.name,
    brand: line.brand ?? '',
    model: line.model ?? '',
    weight: isWeighable(line) && line.weight !== null ? String(line.weight.grams) : '',
    from: isWeighable(line) ? (line.weight?.from ?? 'SCALE') : 'SCALE',
    quantity: String(line.quantity),
    group,
    bag: line.bag ?? '',
    part: line.part ?? '',
    variant: line.variant ?? '',
    isWorn: line.isWorn,
    isPrivate: line.isPrivate,
    note: line.note ?? '',
  };
}

const given = (text: string): string | null => (text.trim() === '' ? null : text.trim());

/** The form as it is sent, for an item or (null) a thing in words. An item has its own weight, only a part of one has another. */
export function lineOf(form: LineForm, itemId: string | null): KitLineInput {
  const grams = typedGrams(form.weight);
  const weight = grams === null ? null : { grams, from: form.from };
  const part = itemId === null ? null : given(form.part);
  const more = { quantity: Number(form.quantity) || 1, bag: given(form.bag), part, variant: given(form.variant), isWorn: form.isWorn, isPrivate: form.isPrivate, note: given(form.note) };
  if (itemId === null) return { itemId, name: form.name.trim(), brand: given(form.brand), model: given(form.model), weight, ...more };
  return { itemId, ...(part === null ? {} : { weight }), ...more };
}

/** What keeps a weight: an item, wherever it is, or one line of a kit (a part of an item, a thing in words). */
type WeightOf = { itemId: string } | { itemId: null; kitId: string; place: Place };
/** A thing to put on the scale. */
export type ToWeigh = { key: string; name: string; about: string; kits: string[]; quantity: number; weight: Weight | null } & WeightOf;

/**
 * What was never weighed at home, each item once: what has no weight at all, or (`maker`) what has only its maker's. What a kit
 * describes (a whole bike) comes after its parts.
 */
export function toWeigh(kits: Kit[], which: 'none' | 'maker'): ToWeigh[] {
  const found = new Map<string, ToWeigh>();
  const add = (kit: Kit, thing: Omit<ToWeigh, 'key' | 'kits'> & WeightOf) => {
    if (which === 'none' ? thing.weight !== null : thing.weight?.from !== 'MAKER') return;
    const key = thing.itemId ?? `${kit.id}/${thing.place.group}/${thing.place.line}`;
    const there = found.get(key);
    if (there === undefined) found.set(key, { ...thing, key, kits: [kit.name] });
    else if (!there.kits.includes(kit.name)) there.kits.push(kit.name);
  };
  for (const kit of kits) {
    for (const { line, place } of kit.groups.flatMap(placedIn)) {
      if (!line.isTaken) continue;
      const about = [makeOf(line), line.note].filter((part) => part !== null && part !== '').join(' · ');
      const of: WeightOf = line.item === null || line.part !== null ? { itemId: null, kitId: kit.id, place } : { itemId: line.item.id };
      add(kit, { name: lineName({ ...line, quantity: 1 }), about, quantity: line.quantity, weight: line.weight, ...of });
    }
    if (kit.describes?.status === 'IN_USE') add(kit, { name: kit.describes.name, about: makeOf(kit.describes), quantity: 1, weight: kit.describes.weight, itemId: kit.describes.id });
  }
  return [...found.values()];
}

/** The kits once an item was weighed; their sums are the service's, and wait for the next look. */
export function withItemWeight(kits: Kit[], itemId: string, weight: Weight): Kit[] {
  const weighed = (line: KitLine): KitLine => (line.item?.id === itemId && line.part === null ? { ...line, weight } : line);
  return kits.map((kit) => ({ ...kit, describes: kit.describes?.id === itemId ? { ...kit.describes, weight } : kit.describes, groups: kit.groups.map((group) => ({ ...group, lines: group.lines.map(weighed) })) }));
}

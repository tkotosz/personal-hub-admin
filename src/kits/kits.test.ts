import { describe, expect, it } from 'vitest';
import type { Kit, KitItem, KitLine, KitPhoto, KitSum, WholeKit } from './api.ts';
import { draftOf, inputOfDraft, isGroup, moveGroup, type DraftRow } from './draft.ts';
import { aboutSum, formOf, inputOf, lineAbout, lineName, lineOf, newLine, partsOf, placeNow, sectionsOf, sumText, sumWords, toWeigh, weighsText, withItemWeight, withLine, withoutLine } from './kits.ts';

const line = (name: string, more: Partial<KitLine> = {}): KitLine => ({
  item: { id: name.toLowerCase(), picture: null, sitePhoto: null }, name, brand: null, model: null, weight: null, quantity: 1, bag: null, part: null, variant: null, isWorn: false, isPrivate: false, isTaken: true, note: null, ...more,
});
const sum = (more: Partial<KitSum> = {}): KitSum => ({ variant: null, things: 1, carriedGrams: 0, wornGrams: 0, carriedNotWeighed: 0, wornNotWeighed: 0, ...more });
const SCALE = { grams: 500, from: 'SCALE' } as const;
const MAKER = { grams: 300, from: 'MAKER' } as const;

const kit: Kit = {
  id: 'k', version: 4, name: 'Camping', text: null, describes: null, facts: [{ name: 'Nights', value: '2' }], variants: ['Summer', 'Winter'],
  sums: [sum({ variant: 'Summer', carriedGrams: 800, carriedNotWeighed: 1 }), sum({ variant: 'Winter', carriedGrams: 1100 })],
  bags: [{ name: 'Roll', liters: 14, item: null, sums: [sum({ variant: 'Summer', carriedGrams: 500 }), sum({ variant: 'Winter' })] }, { name: 'Side', liters: null, item: null, sums: [sum({ variant: 'Summer' })] }],
  groups: [
    { name: 'Sleeping', sums: [sum({ variant: 'Summer', carriedGrams: 500 })], lines: [line('Tent', { weight: SCALE, bag: 'Roll' }), line('Blanket', { variant: 'Winter', bag: 'Side', weight: MAKER })] },
    { name: 'Kitchen', sums: [sum({ variant: 'Summer', carriedGrams: 900, carriedNotWeighed: 1 })], lines: [line('Coffee', { item: null, note: 'ground' }), line('Lamp', { isTaken: false })] },
  ],
};

describe('what is said of a weight', () => {
  it('shows with a + that not all of it is known', () => {
    expect([sumText(500, 0), sumText(1250, 2), sumText(0, 3), sumText(0, 0)]).toEqual(['500 g', '1.25 kg +', 'not weighed', '0 g']);
  });
  it('tells what is worn apart from what is carried', () => {
    expect(sumWords(sum({ carriedGrams: 120, wornGrams: 210, wornNotWeighed: 1 }))).toBe('120 g, 210 g + worn');
    expect(sumWords(sum({ wornNotWeighed: 1 }))).toBe('worn, not weighed');
    expect(sumWords(sum())).toBe('');
    expect(aboutSum(sum({ things: 1 }))).toBe('1 thing');
    expect(aboutSum(sum({ things: 12, wornGrams: 210, carriedNotWeighed: 3, wornNotWeighed: 1 }))).toBe('12 things · 210 g + worn · 4 not weighed');
  });
  it('gives a kit one weight for each variant', () => {
    expect(weighsText(kit)).toBe('Summer 800 g + · Winter 1.10 kg');
    expect(weighsText({ sums: [sum({ things: 0 })] })).toBe('nothing in it yet');
  });
  it('puts the heaviest part first and leaves out those with nothing carried', () => {
    expect(partsOf(kit.groups, 'Summer').map(({ name }) => name)).toEqual(['Kitchen', 'Sleeping']);
    expect(partsOf(kit.bags, 'Summer')).toEqual([{ name: 'Roll', grams: 500, notWeighed: 0 }]);
  });
});

describe('the lists of a kit', () => {
  const names = (by: 'kind' | 'bag', variant: string) => sectionsOf(kit, by, variant).map(({ name, lines }) => [name, ...lines.map((placed) => placed.line.name)]);
  it('has the things of the variant by kind', () => {
    expect(names('kind', 'Summer')).toEqual([['Sleeping', 'Tent'], ['Kitchen', 'Coffee', 'Lamp']]);
    expect(names('kind', 'Winter')[0]).toEqual(['Sleeping', 'Tent', 'Blanket']);
  });
  it('has them by bag, an empty one too, and what is in none at the end', () => {
    expect(names('bag', 'Summer')).toEqual([['Roll', 'Tent'], ['Side'], ['In no bag', 'Coffee', 'Lamp']]);
  });
  it('keeps where a line is in its kit, whatever is shown', () => {
    expect(sectionsOf(kit, 'bag', 'Winter')[1].lines[0].place).toEqual({ group: 0, line: 1 });
  });
  it('names a thing with its part and how many', () => {
    expect(lineName(line('Tent', { part: 'poles', quantity: 2 }))).toBe('Tent (poles) ×2');
    expect(lineAbout(line('Tent', { brand: 'Example', model: 'Dome', variant: 'Winter', note: 'dry it' }), 'Roll')).toBe('Example Dome · Roll · only Winter · dry it');
  });
});

describe('what is saved', () => {
  it('leaves the weight of an item to the item, and keeps that of a part and of a thing in words', () => {
    const lines = [line('Tent', { weight: SCALE }), line('Tent', { part: 'poles', weight: SCALE }), line('Coffee', { item: null, weight: MAKER })];
    const [whole, part, words] = inputOf({ ...kit, groups: [{ name: 'All', sums: [], lines }] }).groups[0].lines;
    expect(whole).not.toHaveProperty('weight');
    expect(part).toMatchObject({ itemId: 'tent', part: 'poles', weight: SCALE });
    expect(part).not.toHaveProperty('name');
    expect(words).toMatchObject({ itemId: null, name: 'Coffee', weight: MAKER });
  });
  it('changes one line in its place, moves it to another group, or takes it out', () => {
    const input = inputOf(kit);
    const more = { ...input.groups[0].lines[0], quantity: 3 };
    const itemsOf = (next: typeof input) => next.groups.map((group) => [group.name, ...group.lines.map((l) => l.itemId ?? l.name)]);
    expect(withLine(input, { group: 0, line: 0 }, 'Sleeping', more).groups[0].lines.map((l) => l.quantity)).toEqual([3, 1]);
    expect(itemsOf(withLine(input, { group: 0, line: 0 }, 'Kitchen', more))).toEqual([['Sleeping', 'blanket'], ['Kitchen', 'Coffee', 'lamp', 'tent']]);
    expect(itemsOf(withLine(input, { group: 0, line: 0 }, 'Tools', more)).at(-1)).toEqual(['Tools', 'tent']);
    expect(itemsOf(withLine(input, { group: 0, line: 0 }, ' kítchen', more))).toEqual([['Sleeping', 'blanket'], ['Kitchen', 'Coffee', 'lamp', 'tent']]);
    expect(itemsOf(withLine(input, { group: 0, line: 0 }, 'sleeping', more))[0]).toEqual(['Sleeping', 'tent', 'blanket']);
    expect(itemsOf(withoutLine(input, { group: 1, line: 0 }))[1]).toEqual(['Kitchen', 'lamp']);
  });
  it('finds a line again in the kit that was changed elsewhere, as long as the line is as it was', () => {
    const [sleeping, kitchen] = kit.groups;
    const coffee = { group: 1, line: 0 };
    const now = (...groups: Kit['groups']): Kit => ({ ...kit, version: 5, groups });
    expect(placeNow(now(sleeping, kitchen), kit, coffee)).toEqual(coffee);
    expect(placeNow(now(kitchen, sleeping), kit, coffee)).toEqual({ group: 0, line: 0 });
    expect(placeNow(now(sleeping, { ...kitchen, lines: [line('Tea'), ...kitchen.lines] }), kit, coffee)).toEqual({ group: 1, line: 1 });
    expect(placeNow(now(sleeping, { ...kitchen, lines: [{ ...kitchen.lines[0], quantity: 2 }] }), kit, coffee)).toBeNull();
    expect(placeNow(now(sleeping), kit, coffee)).toBeNull();
    expect(placeNow(now(sleeping, { ...kitchen, name: 'Food' }), kit, coffee)).toEqual(coffee);
  });
  it('never takes one of two equal lines for the other', () => {
    const group = (name: string, ...lines: KitLine[]) => ({ name, sums: [], lines });
    const spare = line('Batteries', { item: null, quantity: 2 });
    const before: Kit = { ...kit, groups: [group('Lamp', spare), group('Radio', spare)] };
    const radio = { group: 1, line: 0 };
    expect(placeNow({ ...before, groups: [group('Papers', line('Map')), ...before.groups] }, before, radio)).toEqual({ group: 2, line: 0 });
    expect(placeNow({ ...before, groups: [group('Lamp', spare), group('Radio')] }, before, radio)).toBeNull();
  });
  it('comes back from its form as it was', () => {
    for (const { name, lines } of kit.groups) for (const [i, l] of lines.entries()) expect(lineOf(formOf(l, name), l.item?.id ?? null)).toEqual(inputOf(kit).groups.find((g) => g.name === name)!.lines[i]);
  });
  it('has no part for a thing in words, and no weight that nobody typed', () => {
    expect(lineOf({ ...newLine('Kitchen', 'Side'), name: ' Tea ', part: 'x' }, null)).toEqual({ itemId: null, name: 'Tea', brand: null, model: null, weight: null, quantity: 1, bag: 'Side', part: null, variant: null, isWorn: false, isPrivate: false, note: null });
  });
});

describe('what goes on the scale', () => {
  const other: Kit = { ...kit, id: 'o', name: 'Hiking', groups: [{ name: 'All', sums: [], lines: [line('Mug'), line('Blanket', { weight: MAKER }), line('Tent', { part: 'poles' })] }] };
  const again: Kit = { ...other, id: 'p', name: 'Picnic', groups: [{ name: 'All', sums: [], lines: [line('Mug', { quantity: 2 })] }] };
  it('is each item once, with its kits, and each part and thing in words; not what is gone', () => {
    expect(toWeigh([kit, other, again], 'none').map(({ name, kits, itemId }) => [name, kits, itemId])).toEqual([['Coffee', ['Camping'], null], ['Mug', ['Hiking', 'Picnic'], 'mug'], ['Tent (poles)', ['Hiking'], null]]);
    expect(toWeigh([kit, other], 'maker').map(({ name, kits }) => [name, kits])).toEqual([['Blanket', ['Camping', 'Hiking']]]);
  });
  it('is what a kit describes too, after its parts, unless it is gone', () => {
    const bike: KitItem = { id: 'bike', name: 'Bike', brand: 'Example Bikes', model: 'Pebble', status: 'IN_USE', weight: null, picture: null, sitePhoto: null };
    const parts: Kit = { ...other, id: 'b', name: 'The bike', describes: bike, groups: [{ name: 'All', sums: [], lines: [line('Mug')] }] };
    expect(toWeigh([parts], 'none').map(({ name, about, itemId }) => [name, about, itemId])).toEqual([['Mug', '', 'mug'], ['Bike', 'Example Bikes Pebble', 'bike']]);
    expect(toWeigh([{ ...parts, describes: { ...bike, status: 'SOLD' } }], 'none')).toHaveLength(1);
    expect(toWeigh([{ ...parts, describes: { ...bike, weight: MAKER } }], 'maker').map(({ name }) => name)).toEqual(['Bike']);
    expect(toWeigh(withItemWeight([parts], 'bike', SCALE), 'none').map(({ name }) => name)).toEqual(['Mug']);
  });
  it('is over for an item in every kit once it is weighed', () => {
    const weighed = withItemWeight([kit, other, again], 'mug', SCALE);
    expect(toWeigh(weighed, 'none').map(({ name }) => name)).toEqual(['Coffee', 'Tent (poles)']);
  });
});

describe('a kit while it is edited', () => {
  const photo = (fileId: string, ...bags: string[]): KitPhoto => ({ fileId, path: `inventory/kits/k/${fileId}.jpg`, name: `${fileId}.jpg`, mediaType: 'image/jpeg', size: 900, title: null, width: 300, height: 200, outlines: bags.map((bag) => ({ bag, path: 'M1 1L9 9Z' })) });
  const whole: WholeKit = { ...kit, site: null, siteSlug: 'camping', privateElsewhere: [], photos: [] };
  const outline = (rows: DraftRow[]) => rows.map((row) => (isGroup(row) ? row.group.toUpperCase() : row.label)).join(' ');
  it('is saved as it was when nothing is changed', () => {
    expect(inputOfDraft(draftOf(whole))).toEqual(inputOf(kit));
    const photos = [photo('left', 'Roll', 'Side'), photo('front')];
    expect(inputOfDraft(draftOf({ ...whole, photos }))).toEqual({ ...inputOf(kit), photos });
  });
  it('gives the outline of a bag its new name, and lets go of it with the bag', () => {
    const draft = draftOf({ ...whole, photos: [photo('left', 'Roll', 'Side'), photo('right', 'Side')] });
    // another bag may take the name of the one that goes
    const bags = draft.bags.filter(({ name }) => name !== 'Roll').map((bag) => ({ ...bag, name: 'Roll' }));
    expect(inputOfDraft({ ...draft, bags }).photos).toEqual([photo('left', 'Roll'), photo('right', 'Roll')]);
    expect(inputOfDraft({ ...draft, bags: [] }).photos).toEqual([photo('left'), photo('right')]);
  });
  it('keeps the things of a bag and a variant that get another name, and lets go of those that are removed', () => {
    const draft = draftOf(whole);
    const { bags, variants, groups } = inputOfDraft({ ...draft, bags: draft.bags.map((bag) => (bag.name === 'Roll' ? { ...bag, name: 'Front', liters: '9,5' } : bag)), variants: draft.variants.filter(({ name }) => name !== 'Winter') });
    expect(bags[0]).toEqual({ name: 'Front', liters: 9.5, itemId: null });
    expect(variants).toEqual(['Summer']);
    expect(groups[0].lines.map((l) => [l.bag, l.variant])).toEqual([['Front', null], ['Side', null]]);
  });
  it('moves a group with its things', () => {
    const { rows } = draftOf(whole);
    expect(outline(moveGroup(rows, 'group-1', -1))).toBe('KITCHEN Coffee Lamp SLEEPING Tent Blanket');
    expect(outline(moveGroup(rows, 'group-0', -1))).toBe(outline(rows));
  });
  it('has every thing in a group: the one above it, the first, or a new one', () => {
    const draft = draftOf(whole);
    const [sleeping, tent, blanket, kitchen, ...rest] = draft.rows;
    const groupsOf = (rows: DraftRow[]) => inputOfDraft({ ...draft, rows }).groups.map(({ name, lines }) => [name, lines.length]);
    expect(groupsOf([tent, sleeping, blanket, kitchen, ...rest])).toEqual([['Sleeping', 2], ['Kitchen', 2]]);
    expect(groupsOf([sleeping, tent, blanket, ...rest])).toEqual([['Sleeping', 4]]);
    expect(groupsOf([sleeping, tent, { key: 'new', group: ' ' }, blanket])).toEqual([['Sleeping', 2]]);
    expect(groupsOf([tent, blanket])).toEqual([['Things', 2]]);
    expect(groupsOf([])).toEqual([]);
  });
});

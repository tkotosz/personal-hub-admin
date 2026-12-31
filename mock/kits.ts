/**
 * Made-up things and kits: one with bags and two variants, some of whose things have no weight, are private or are gone; the parts
 * of a bike; and an empty one. The sums are made as the service makes them. What is changed is kept per session; the session
 * `kits-none` has none.
 */
type Context = { session: string };
type Weight = { grams: number; from: string };
type Item = { id: string; name: string; brand: string | null; model: string | null; status: string; weight: Weight | null; quantity: number; category: { id: string; name: string } };
type LineInput = {
  itemId?: string | null; name?: string | null; brand?: string | null; model?: string | null; weight?: Weight | null; quantity?: number | null; bag?: string | null; part?: string | null; variant?: string | null;
  isWorn?: boolean | null; isPrivate?: boolean | null; note?: string | null;
};
type KitInput = {
  name: string; text?: string | null; describesItemId?: string | null; facts?: { name: string; value: string }[]; variants?: string[]; bags?: { name: string; liters?: number | null; itemId?: string | null }[];
  groups?: { name: string; lines?: LineInput[] }[];
};
type Kit = { id: string; version: number; input: KitInput };
type State = { items: Item[]; kits: Kit[] };

const item = (id: string, name: string, make: [string, string] | null, category: string, grams: number | null, more: Partial<Item> = {}): Item => ({
  id, name, brand: make?.[0] ?? null, model: make?.[1] ?? null, status: 'IN_USE', quantity: 1, category: { id: category, name: category }, weight: grams === null ? null : { grams, from: 'MAKER' }, ...more,
});
const made = (): State => ({
  items: [
    item('tent', 'Tent', ['Example Outdoor', 'Ridge 2'], 'Camping', 1180),
    item('bag', 'Sleeping bag', ['Example Outdoor', 'Down 5'], 'Camping', 720, { weight: { grams: 743, from: 'SCALE' } }),
    item('mat', 'Sleeping mat', ['Cloud Nine', 'Air'], 'Camping', null),
    item('stove', 'Stove', ['Lantern & Kettle', 'Pocket'], 'Camping', 295),
    item('mug', 'Enamel mug', ['Lantern & Kettle', 'Classic'], 'Kitchen', 130, { quantity: 2 }),
    item('gloves', 'Warm gloves', null, 'Clothes', null),
    item('jacket', 'Rain jacket', ['Example Outdoor', 'Drizzle'], 'Clothes', 210),
    item('lamp', 'Head lamp', ['Nut & Bolt', 'N1'], 'Tools', 85, { status: 'LOST' }),
    item('lamp2', 'Head lamp', ['Nut & Bolt', 'N2'], 'Tools', 64),
    item('pump', 'Hand pump', ['Example Bikes', 'Mini'], 'Tools', 95),
    item('roll', 'Handlebar roll', ['Example Bikes', 'Roll 12'], 'Bags', 410),
    item('bike', 'Gravel bike', ['Example Bikes', 'Pebble 3'], 'Bikes', 9800),
  ],
  kits: [
    { id: 'camp', version: 1, input: {
      name: 'Camping by bike', text: 'Two nights in a tent, with coffee in the morning.', facts: [{ name: 'Nights', value: '2' }], variants: ['Summer', 'Winter'],
      bags: [{ name: 'Handlebar', liters: 14, itemId: 'roll' }, { name: 'Left side', liters: 6 }, { name: 'Pockets' }],
      groups: [
        { name: 'Sleeping', lines: [
          { itemId: 'tent', part: 'poles', weight: { grams: 290, from: 'MAKER' }, bag: 'Left side' }, { itemId: 'tent', part: 'fly and inner', weight: { grams: 890, from: 'MAKER' }, bag: 'Handlebar' },
          { itemId: 'bag', bag: 'Handlebar' }, { itemId: 'mat', bag: 'Left side' },
        ] },
        { name: 'Kitchen', lines: [{ itemId: 'stove', bag: 'Left side' }, { itemId: 'mug', quantity: 2, bag: 'Left side' }, { name: 'Coffee and sugar' }] },
        { name: 'Clothes', lines: [{ itemId: 'jacket', isWorn: true }, { itemId: 'gloves', variant: 'Winter', isWorn: true }, { name: 'Spare socks', quantity: 2, weight: { grams: 60, from: 'SCALE' }, bag: 'Handlebar', variant: 'Winter' }] },
        { name: 'Tools', lines: [{ itemId: 'lamp', bag: 'Pockets' }, { itemId: 'pump', bag: 'Pockets' }, { name: 'Cash', isPrivate: true, bag: 'Pockets', note: 'for the campsite' }] },
      ],
    } },
    { id: 'gravel', version: 1, input: {
      name: 'The gravel bike', describesItemId: 'bike', facts: [{ name: 'Gears', value: '2x10' }, { name: 'Frame', value: 'Steel' }],
      groups: [{ name: 'Wheels', lines: [{ name: 'Tires', brand: 'Example Bikes', model: 'Dust 40', quantity: 2, weight: { grams: 480, from: 'MAKER' } }] }],
    } },
    { id: 'empty', version: 1, input: { name: 'Hiking' } },
  ],
});

const kept = new Map<string, State>();
function stateOf(session: string): State {
  const own = kept.get(session) ?? { ...made(), ...(session === 'kits-none' ? { kits: [] } : {}) };
  kept.set(session, own);
  return own;
}

const itemOf = (state: State, id?: string | null) => state.items.find((i) => i.id === id) ?? null;
function lineOf(state: State, input: LineInput) {
  const thing = itemOf(state, input.itemId);
  const isWhole = thing !== null && (input.part ?? null) === null;
  return {
    item: thing, name: thing?.name ?? input.name!, brand: thing === null ? (input.brand ?? null) : thing.brand, model: thing === null ? (input.model ?? null) : thing.model, weight: isWhole ? thing.weight : (input.weight ?? null),
    quantity: input.quantity ?? 1, bag: input.bag ?? null, part: input.part ?? null, variant: input.variant ?? null, isWorn: input.isWorn ?? false, isPrivate: input.isPrivate ?? false,
    isTaken: thing === null || thing.status === 'IN_USE', note: input.note ?? null,
  };
}
function sumsOf(lines: ReturnType<typeof lineOf>[], variants: string[]) {
  return (variants.length === 0 ? [null] : variants).map((variant) => {
    const taken = lines.filter((l) => l.isTaken && (l.variant === null || variant === null || l.variant === variant));
    const grams = (isWorn: boolean) => taken.filter((l) => l.isWorn === isWorn).reduce((sum, l) => sum + (l.weight?.grams ?? 0) * l.quantity, 0);
    const missing = (isWorn: boolean) => taken.filter((l) => l.isWorn === isWorn && l.weight === null).length;
    return { variant, things: taken.length, carriedGrams: grams(false), wornGrams: grams(true), carriedNotWeighed: missing(false), wornNotWeighed: missing(true) };
  });
}
function shown(state: State, { id, version, input }: Kit): object {
  const variants = input.variants ?? [];
  const groups = (input.groups ?? []).map((group) => ({ name: group.name, lines: (group.lines ?? []).map((line) => lineOf(state, line)) }));
  const lines = groups.flatMap((group) => group.lines);
  const describes = itemOf(state, input.describesItemId);
  return {
    id, version, name: input.name, text: input.text ?? null, describes, facts: input.facts ?? [], variants,
    sums: describes === null ? sumsOf(lines, variants) : [{ variant: null, things: 1, carriedGrams: describes.weight?.grams ?? 0, wornGrams: 0, carriedNotWeighed: describes.weight === null ? 1 : 0, wornNotWeighed: 0 }],
    groups: groups.map((group) => ({ ...group, sums: sumsOf(group.lines, variants) })),
    bags: (input.bags ?? []).map((bag) => ({ name: bag.name, liters: bag.liters ?? null, item: itemOf(state, bag.itemId), sums: sumsOf(lines.filter((l) => l.bag === bag.name), variants) })),
  };
}
const ofItem = (state: State, thing: Item) => ({ ...thing, about: null, officialLink: thing.id === 'stove' ? { url: 'https://www.example.com/pocket-stove' } : null, kits: state.kits.filter((kit) => (kit.input.groups ?? []).some((g) => (g.lines ?? []).some((l) => l.itemId === thing.id))).map((kit) => shown(state, kit)) });

const refused = (path: string[], code: string, message: string) => ({ kit: null, userErrors: [{ path, code, message }] });
/** Keeps a kit, or says what is wrong with it as the service does. */
function keep(session: string, kit: Kit): object {
  const state = stateOf(session);
  const names = (kit.input.groups ?? []).map((g) => g.name.toLowerCase());
  if (new Set(names).size < names.length) return refused(['input', 'groups'], 'NAME_USED_TWICE', 'A name of a group is there already.');
  const lines = (kit.input.groups ?? []).flatMap((g) => g.lines ?? []);
  const isTwice = (a: LineInput, b: LineInput) => a.itemId != null && a.itemId === b.itemId && (a.part == null || b.part == null || a.part === b.part) && (a.variant == null || b.variant == null || a.variant === b.variant);
  if (lines.some((line, i) => lines.slice(0, i).some((before) => isTwice(line, before)))) return refused(['input'], 'ALREADY_IN_KIT', 'The item is in the kit already: more of it is the quantity, a part of it needs a name.');
  const next = { ...state, kits: [...state.kits.filter(({ id }) => id !== kit.id), kit] };
  kept.set(session, next);
  return { kit: shown(next, kit), userErrors: [] };
}

export const kitQueries = {
  inventoryKits: (_: unknown, _arguments: unknown, { session }: Context) => {
    const state = stateOf(session);
    return state.kits.toSorted((a, b) => a.input.name.localeCompare(b.input.name)).map((kit) => shown(state, kit));
  },
  inventoryKit: (_: unknown, { id }: { id: string }, { session }: Context) => {
    const state = stateOf(session);
    const found = state.kits.find((kit) => kit.id === id);
    return found === undefined ? null : shown(state, found);
  },
  /** An item that is none of these is made up by the mock. */
  item: (_: unknown, { id }: { id: string }, { session }: Context) => {
    const found = itemOf(stateOf(session), id);
    return found === null ? { id, kits: [], officialLink: null } : { ...ofItem(stateOf(session), found), deletedAt: null };
  },
  items: (_: unknown, { filter }: { filter?: { query?: string | null; status?: string | null } }, { session }: Context) => {
    const words = (filter?.query ?? '').toLowerCase().split(/\s+/);
    const isAsked = (thing: Item) => filter?.status === 'ANY' || (thing.status === 'IN_USE') === (filter?.status !== 'GONE');
    const nodes = stateOf(session).items.filter((thing) => isAsked(thing) && words.every((word) => [thing.name, thing.brand, thing.model, thing.category.name].join(' ').toLowerCase().includes(word)));
    return { nodes, totalCount: nodes.length, pageInfo: { hasNextPage: false, endCursor: null } };
  },
};

export const kitMutations = {
  saveKit: (_: unknown, { id, version, input }: { id?: string; version?: number; input: KitInput }, { session }: Context) => {
    if (id === undefined) return keep(session, { id: crypto.randomUUID(), version: 1, input });
    const before = stateOf(session).kits.find((kit) => kit.id === id);
    if (before === undefined) return refused(['id'], 'NOT_FOUND', 'There is no such kit.');
    if (before.version !== version) return refused(['version'], 'KIT_CHANGED', 'The kit was changed since it was read: read it again.');
    return keep(session, { id, version: version + 1, input });
  },
  addToKit: (_: unknown, { input: { kitId, group, line } }: { input: { kitId: string; group: string; line: LineInput } }, { session }: Context) => {
    const kit = stateOf(session).kits.find(({ id }) => id === kitId)!;
    const groups = kit.input.groups ?? [];
    const next = groups.some((g) => g.name === group) ? groups.map((g) => (g.name === group ? { ...g, lines: [...(g.lines ?? []), line] } : g)) : [...groups, { name: group, lines: [line] }];
    return keep(session, { ...kit, version: kit.version + 1, input: { ...kit.input, groups: next } });
  },
  deleteKit: (_: unknown, { id }: { id: string }, { session }: Context) => {
    const state = stateOf(session);
    kept.set(session, { ...state, kits: state.kits.filter((kit) => kit.id !== id) });
    return { deletedKitId: id, userErrors: [] };
  },
  updateItem: (_: unknown, { id, input }: { id: string; input: { weight?: Weight | null } }, { session }: Context) => {
    const state = stateOf(session);
    const next = { ...state, items: state.items.map((thing) => (thing.id === id && input.weight !== undefined ? { ...thing, weight: input.weight } : thing)) };
    kept.set(session, next);
    const found = itemOf(next, id);
    return { item: found === null ? { id, kits: [], officialLink: null } : ofItem(next, found), userErrors: [] };
  },
};

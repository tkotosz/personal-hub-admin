/**
 * Made-up things and kits: one with bags and two variants, some of whose things have no weight, are private or are gone; the parts
 * of a bike; and an empty one. The first has a drawn photo with outlines of three of its bags, two of which touch. The tent has two
 * photos and the stove one, none chosen for the owner's site. The sums are made as the service makes them, and so is what it says of
 * that site. What is changed is kept per session; the session `kits-none` has none, and `site-none` is a hub without a site.
 */
import { SITE_HOST } from './site.ts';

type Context = { session: string };
type Weight = { grams: number; from: string };
type Item = { id: string; name: string; brand: string | null; model: string | null; status: string; weight: Weight | null; quantity: number; category: { id: string; name: string }; entries: Entry[]; sitePhotoId: string | null };
type Entry = { id: string; kind: string; createdAt: string; text: string | null; url: string | null; title: string | null; file: object | null };
type LineInput = {
  itemId?: string | null; name?: string | null; brand?: string | null; model?: string | null; weight?: Weight | null; quantity?: number | null; bag?: string | null; part?: string | null; variant?: string | null;
  isWorn?: boolean | null; isPrivate?: boolean | null; note?: string | null;
};
type Photo = { fileId: string; path: string; name: string; mediaType?: string | null; size?: number | null; title?: string | null; width: number; height: number; outlines?: { bag: string; path: string }[] | null };
type KitInput = {
  name: string; text?: string | null; describesItemId?: string | null; facts?: { name: string; value: string }[]; variants?: string[]; bags?: { name: string; liters?: number | null; itemId?: string | null }[];
  groups?: { name: string; lines?: LineInput[] }[]; photos?: Photo[] | null;
};
/** `slug`: of its page on the site, also once it was taken off. */
type Kit = { id: string; version: number; input: KitInput; photos: Photo[]; slug?: string; publishedAt?: string | null };
/** `slugs`: every address a kit ever had, and whose it is. */
type State = { items: Item[]; kits: Kit[]; slugs: Record<string, string> };

/** What is on the drawn photo, in its own pixels. */
const ROLL = 'M1010 318C1010 292 1030 276 1060 276L1180 276C1212 276 1230 294 1230 322L1230 380C1230 408 1212 424 1180 424L1060 424C1030 424 1010 408 1010 380Z';
const SIDE = 'M250 520C250 500 264 488 284 488L420 488C442 488 456 500 456 522L446 742C445 764 430 778 408 778L296 778C274 778 260 764 259 742Z';
const TOP = 'M880 346C880 338 886 332 894 332L996 332C1004 332 1010 338 1010 346L1010 388L880 388Z';
const KIT_PHOTO = `<svg xmlns="http://www.w3.org/2000/svg" width="1500" height="1000" viewBox="0 0 1500 1000"><rect width="1500" height="1000" fill="#cfd8d3"/><path d="M0 760H1500V1000H0Z" fill="#8fa08c"/><g fill="none" stroke="#2b3138" stroke-width="18"><circle cx="390" cy="720" r="190"/><circle cx="1110" cy="720" r="190"/></g><g fill="none" stroke="#b4532a" stroke-width="24" stroke-linejoin="round"><path d="M390 720 560 400 980 400 700 720ZM700 720 540 340M1110 720 970 340"/></g><path d="M480 336H610M960 336H1060" stroke="#2b3138" stroke-width="22" stroke-linecap="round"/><path d="${ROLL}" fill="#35586c"/><path d="${SIDE}" fill="#d1a23c"/><path d="${TOP}" fill="#7a4b6a"/></svg>`;
/** Photos of things, by file: each a drawing. */
const ITEM_PHOTOS: Record<string, string> = {
  'item-photo-tent-pitched': '<rect width="800" height="600" fill="#bcd0dc"/><path d="M0 430H800V600H0Z" fill="#7d9468"/><path d="M120 470 400 170 680 470Z" fill="#c8642f"/><path d="M400 170 340 470H460Z" fill="#5b2c16"/>',
  'item-photo-tent-packed': '<rect width="800" height="600" fill="#d9d2c5"/><rect x="170" y="230" width="460" height="150" rx="75" fill="#c8642f"/><path d="M290 230V380M510 230V380" stroke="#5b2c16" stroke-width="22"/>',
  'item-photo-stove': '<rect width="800" height="600" fill="#cfd8d3"/><path d="M300 330H500L470 500H330Z" fill="#8a9198"/><path d="M260 300H540" stroke="#2b3138" stroke-width="26" stroke-linecap="round"/>',
};
/** The picture at an address of the file route: a drawn one, else null. */
export function kitPicture(path: string): string | null {
  const drawn = ITEM_PHOTOS[path.slice('/ids/'.length)];
  if (drawn !== undefined) return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">${drawn}</svg>`;
  return path === '/ids/kit-photo-left' ? KIT_PHOTO : null;
}

const entry = (id: string, kind: string, day: string, more: Partial<Entry>): Entry => ({ id, kind, createdAt: `${day}T10:00:00.000Z`, text: null, url: null, title: null, file: null, ...more });
const photoEntry = (item: string, name: string, day: string): Entry => {
  const fileId = `item-photo-${name}`;
  return entry(`entry-${name}`, 'FILE', day, { file: { id: `entry-${name}`, fileId, path: `inventory/${item}/${name}.svg`, name: `${name}.svg`, mediaType: 'image/svg+xml', size: 900, role: 'PHOTO', createdAt: `${day}T10:00:00.000Z` } });
};

const item = (id: string, name: string, make: [string, string] | null, category: string, grams: number | null, more: Partial<Item> = {}): Item => ({
  id, name, brand: make?.[0] ?? null, model: make?.[1] ?? null, status: 'IN_USE', quantity: 1, category: { id: category, name: category }, weight: grams === null ? null : { grams, from: 'MAKER' }, entries: [], sitePhotoId: null, ...more,
});
const made = (): State => ({
  items: [
    item('tent', 'Tent', ['Example Outdoor', 'Ridge 2'], 'Camping', 1180, { entries: [photoEntry('tent', 'tent-packed', '2026-05-09'), entry('entry-tent-note', 'NOTE', '2026-05-03', { text: 'The zip wants a little wax.' }), photoEntry('tent', 'tent-pitched', '2026-05-02')] }),
    item('bag', 'Sleeping bag', ['Example Outdoor', 'Down 5'], 'Camping', 720, { weight: { grams: 743, from: 'SCALE' } }),
    item('mat', 'Sleeping mat', ['Cloud Nine', 'Air'], 'Camping', null),
    item('stove', 'Stove', ['Lantern & Kettle', 'Pocket'], 'Camping', 295, { entries: [photoEntry('stove', 'stove', '2026-04-11')] }),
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
    { id: 'camp', version: 1, photos: [
      { fileId: 'kit-photo-left', path: 'inventory/kits/camp/left.svg', name: 'left.svg', mediaType: 'image/svg+xml', size: 1200, title: 'From the left', width: 1500, height: 1000, outlines: [{ bag: 'Handlebar', path: ROLL }, { bag: 'Left side', path: SIDE }, { bag: 'Top tube bag', path: TOP }] },
    ], input: {
      name: 'Camping by bike', text: 'Two nights in a tent, with coffee in the morning.', facts: [{ name: 'Nights', value: '2' }], variants: ['Summer', 'Winter'],
      bags: [{ name: 'Handlebar', liters: 14, itemId: 'roll' }, { name: 'Left side', liters: 6 }, { name: 'Pockets' }, { name: 'Top tube bag', liters: 1 }],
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
    { id: 'gravel', version: 1, photos: [], input: {
      name: 'The gravel bike', describesItemId: 'bike', facts: [{ name: 'Gears', value: '2x10' }, { name: 'Frame', value: 'Steel' }],
      groups: [{ name: 'Wheels', lines: [{ name: 'Tires', brand: 'Example Bikes', model: 'Dust 40', quantity: 2, weight: { grams: 480, from: 'MAKER' } }] }],
    } },
    { id: 'empty', version: 1, photos: [], input: { name: 'Hiking' } },
  ],
  slugs: {},
});

const kept = new Map<string, State>();
function stateOf(session: string): State {
  const own = kept.get(session) ?? { ...made(), ...(session === 'kits-none' ? { kits: [] } : {}) };
  kept.set(session, own);
  return own;
}

const itemOf = (state: State, id?: string | null) => state.items.find((i) => i.id === id) ?? null;
const isPhoto = ({ file }: Entry) => file !== null && 'role' in file && file.role === 'PHOTO';
/** An item as a kit and its own page have it; its entries are the newest first. */
const shownItem = (thing: Item | null) => thing && { ...thing, sitePhoto: thing.entries.find(({ id }) => id === thing.sitePhotoId) ?? null, picture: thing.entries.findLast(isPhoto)?.file ?? null };
function lineOf(state: State, input: LineInput) {
  const thing = itemOf(state, input.itemId);
  const isWhole = thing !== null && (input.part ?? null) === null;
  return {
    item: shownItem(thing), name: thing?.name ?? input.name!, brand: thing === null ? (input.brand ?? null) : thing.brand, model: thing === null ? (input.model ?? null) : thing.model, weight: isWhole ? thing.weight : (input.weight ?? null),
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
const suggested = (name: string) => name.normalize('NFD').replace(/[\p{Mn}'’]/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 74).replace(/^-|-$/g, '');
/** Whether there is anything of it that visitors may see. */
function hasAny(state: State, { input }: Kit): boolean {
  if (input.describesItemId != null) return itemOf(state, input.describesItemId)?.status === 'IN_USE';
  return (input.groups ?? []).flatMap((group) => group.lines ?? []).map((line) => lineOf(state, line)).some((line) => line.isTaken && !line.isPrivate);
}
function shown(state: State, kit: Kit): object {
  const { id, version, input, photos, slug, publishedAt = null } = kit;
  const variants = input.variants ?? [];
  const groups = (input.groups ?? []).map((group) => ({ name: group.name, lines: (group.lines ?? []).map((line) => lineOf(state, line)) }));
  const lines = groups.flatMap((group) => group.lines);
  const describes = shownItem(itemOf(state, input.describesItemId));
  const visible = hasAny(state, kit) ? [describes, ...(input.bags ?? []).map((bag) => itemOf(state, bag.itemId)), ...lines.filter((line) => line.isTaken && !line.isPrivate).map((line) => line.item)] : [];
  const isPrivateSomewhere = (thing: Item) => state.kits.some((one) => (one.input.groups ?? []).some((group) => (group.lines ?? []).some((line) => line.isPrivate === true && line.itemId === thing.id)));
  return {
    id, version, photos: photos.map((photo) => ({ mediaType: null, size: null, title: null, ...photo, outlines: photo.outlines ?? [] })),
    site: publishedAt === null ? null : { url: `https://${SITE_HOST}/gear/${slug}`, slug, publishedAt, isShown: hasAny(state, kit) }, siteSlug: slug ?? suggested(input.name),
    privateElsewhere: state.items.filter((thing) => visible.some((one) => one?.id === thing.id) && isPrivateSomewhere(thing)),
    name: input.name, text: input.text ?? null, describes, facts: input.facts ?? [], variants,
    sums: describes === null ? sumsOf(lines, variants) : [{ variant: null, things: 1, carriedGrams: describes.weight?.grams ?? 0, wornGrams: 0, carriedNotWeighed: describes.weight === null ? 1 : 0, wornNotWeighed: 0 }],
    groups: groups.map((group) => ({ ...group, sums: sumsOf(group.lines, variants) })),
    bags: (input.bags ?? []).map((bag) => ({ name: bag.name, liters: bag.liters ?? null, item: shownItem(itemOf(state, bag.itemId)), sums: sumsOf(lines.filter((l) => l.bag === bag.name), variants) })),
  };
}
const ofItem = (state: State, thing: Item) => ({ ...shownItem(thing), about: null, officialLink: thing.id === 'stove' ? { url: 'https://www.example.com/pocket-stove' } : null, kits: state.kits.filter((kit) => (kit.input.groups ?? []).some((g) => (g.lines ?? []).some((l) => l.itemId === thing.id))).map((kit) => shown(state, kit)) });

const refused = (path: string[], code: string, message: string) => ({ kit: null, userErrors: [{ path, code, message }] });
/** Keeps a kit, or says what is wrong with it as the service does. */
function keep(session: string, kit: Kit): object {
  const state = stateOf(session);
  const names = (kit.input.groups ?? []).map((g) => g.name.toLowerCase());
  if (new Set(names).size < names.length) return refused(['input', 'groups'], 'NAME_USED_TWICE', 'A name of a group is there already.');
  const lines = (kit.input.groups ?? []).flatMap((g) => g.lines ?? []);
  const isTwice = (a: LineInput, b: LineInput) => a.itemId != null && a.itemId === b.itemId && (a.part == null || b.part == null || a.part === b.part) && (a.variant == null || b.variant == null || a.variant === b.variant);
  if (lines.some((line, i) => lines.slice(0, i).some((before) => isTwice(line, before)))) return refused(['input'], 'ALREADY_IN_KIT', 'The item is in the kit already: more of it is the quantity, a part of it needs a name.');
  const outlined = (kit.input.photos ?? kit.photos).flatMap((photo) => photo.outlines ?? []);
  if (outlined.some(({ bag }) => !(kit.input.bags ?? []).some(({ name }) => name === bag))) return refused(['input', 'bags'], kit.input.photos == null ? 'BAG_ON_PHOTO' : 'NO_SUCH_BAG', 'An outline is of a bag that is not in the kit.');
  const { photos, ...input } = kit.input;
  return put(session, { ...kit, input, photos: photos ?? kit.photos });
}
function put(session: string, kit: Kit, slugs: State['slugs'] = {}): object {
  const state = stateOf(session);
  const next = { ...state, kits: [...state.kits.filter(({ id }) => id !== kit.id), kit], slugs: { ...state.slugs, ...slugs } };
  kept.set(session, next);
  return { kit: shown(next, kit), userErrors: [] };
}
function keepItem(session: string, item: Item) {
  const state = stateOf(session);
  const next = { ...state, items: state.items.map((thing) => (thing.id === item.id ? item : thing)) };
  kept.set(session, next);
  return { item: { ...ofItem(next, item), deletedAt: null }, userErrors: [] };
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
    return found === null ? { id, kits: [], officialLink: null, sitePhoto: null } : { ...ofItem(stateOf(session), found), deletedAt: null };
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
    if (id === undefined) return keep(session, { id: crypto.randomUUID(), version: 1, photos: [], input });
    const before = stateOf(session).kits.find((kit) => kit.id === id);
    if (before === undefined) return refused(['id'], 'NOT_FOUND', 'There is no such kit.');
    if (before.version !== version) return refused(['version'], 'KIT_CHANGED', 'The kit was changed since it was read: read it again.');
    return keep(session, { ...before, version: version + 1, input });
  },
  setKitPhotos: (_: unknown, { id, version, photos }: { id: string; version: number; photos: Photo[] }, { session }: Context) => {
    const before = stateOf(session).kits.find((kit) => kit.id === id);
    if (before === undefined) return refused(['id'], 'NOT_FOUND', 'There is no such kit.');
    if (before.version !== version) return refused(['version'], 'KIT_CHANGED', 'Made-up KIT_CHANGED');
    if (photos.length > 2) return refused(['photos'], 'TOO_MANY', 'Made-up TOO_MANY');
    const wrong = photos.findIndex(({ path }) => !path.startsWith(`inventory/kits/${id}/`));
    if (wrong >= 0) return refused(['photos', String(wrong), 'path'], 'INVALID_FILE', 'Made-up INVALID_FILE');
    return put(session, { ...before, version: version + 1, photos });
  },
  showKitOnSite: (_: unknown, { input: { kitId, slug: given } }: { input: { kitId: string; slug?: string } }, { session }: Context) => {
    const state = stateOf(session);
    const kit = state.kits.find(({ id }) => id === kitId);
    const no = (code: string, path = 'slug') => refused(['input', path], code, `Made-up ${code}`);
    if (session === 'site-none') return no('NO_SITE', 'kitId');
    if (kit === undefined) return no('NOT_FOUND', 'kitId');
    const slug = given ?? kit.slug ?? suggested(kit.input.name);
    if (slug.length > 80 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return no('INVALID_SLUG');
    if (!hasAny(state, kit)) return no('NOTHING_TO_SHOW', 'kitId');
    if ((state.slugs[slug] ?? kitId) !== kitId) return no('SLUG_TAKEN');
    return put(session, { ...kit, slug, publishedAt: kit.publishedAt ?? new Date().toISOString() }, { [slug]: kitId });
  },
  takeKitOffSite: (_: unknown, { id }: { id: string }, { session }: Context) => {
    const kit = stateOf(session).kits.find((one) => one.id === id);
    return kit === undefined ? refused(['id'], 'NOT_FOUND', 'Made-up NOT_FOUND') : put(session, { ...kit, publishedAt: null });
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
  chooseSitePhoto: (_: unknown, { itemId, entryId = null }: { itemId: string; entryId?: string | null }, { session }: Context) => {
    const state = stateOf(session);
    const found = itemOf(state, itemId);
    const entry = found?.entries.find(({ id }) => id === entryId);
    const no = (code: string) => ({ item: null, userErrors: [{ path: ['entryId'], code, message: `Made-up ${code}` }] });
    if (found === null || (entryId !== null && entry === undefined)) return no('NOT_FOUND');
    if (entry !== undefined && !isPhoto(entry)) return no('NOT_A_PHOTO');
    return keepItem(session, { ...found, sitePhotoId: entryId });
  },
  removeItemEntry: (_: unknown, { id }: { id: string }, { session }: Context) => {
    const found = stateOf(session).items.find((thing) => thing.entries.some((entry) => entry.id === id));
    if (found === undefined) return { removedEntryId: id, userErrors: [] };
    return { removedEntryId: id, ...keepItem(session, { ...found, entries: found.entries.filter((entry) => entry.id !== id), sitePhotoId: found.sitePhotoId === id ? null : found.sitePhotoId }) };
  },
  updateItem: (_: unknown, { id, input }: { id: string; input: { weight?: Weight | null } }, { session }: Context) => {
    const found = itemOf(stateOf(session), id);
    if (found === null) return { item: { id, kits: [], officialLink: null, sitePhoto: null }, userErrors: [] };
    return keepItem(session, input.weight === undefined ? found : { ...found, weight: input.weight });
  },
};

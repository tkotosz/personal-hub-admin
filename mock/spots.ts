/**
 * Made-up places to visit, in the invented world of Explore: names that exist nowhere, in real countries. One was seen in two
 * videos, one has a long name, one was visited, one has no note, one is at sea and so in no country, one has no link. What
 * is changed is kept per session; the session `spots-none` has none.
 */
type Reference = { id: string; url: string; title: string | null; site: string; addedAt: string };
type Spot = {
  id: string; name: string; kind: string; latitude: number; longitude: number; countryCode: string | null; countryName: string | null;
  note: string | null; been: boolean; references: Reference[]; savedAt: string; mapId: string | null;
};
type Context = { session: string };
type Change = { id: string; name?: string; kind?: string; note?: string; been?: boolean; removeReferences: string[] };

const link = (id: string, site: string, title: string | null, day: string): Reference => ({
  id, site, title, addedAt: `${day}T18:30:00Z`,
  url: { youtube: `https://www.youtube.com/watch?v=made-up-${id}`, tiktok: `https://www.tiktok.com/@example/video/${id}`, instagram: `https://www.instagram.com/reel/made-up-${id}/` }[site] ?? `https://${site}/${id}`,
});

const spot = (id: string, name: string, kind: string, [latitude, longitude]: [number, number], country: [string, string] | null, note: string | null, references: Reference[], savedOn: string, been = false): Spot => ({
  id, name, kind, latitude, longitude, countryCode: country?.[0] ?? null, countryName: country?.[1] ?? null, note, been, references, savedAt: `${savedOn}T18:30:00Z`, mapId: null,
});

const SPOTS: Spot[] = [
  spot('silverthread', 'Silverthread Falls', 'WATERFALL', [45.1, 5.9], ['FR', 'France'], 'The path goes behind the water. Best in May, when the snow melts.', [
    link('r2', 'youtube', 'Ten waterfalls you can walk behind, and the one nobody told us about', '2026-12-20'), link('r1', 'tiktok', 'POV: you found it', '2026-12-18'),
  ], '2026-12-18'),
  spot('lanterns', "The Old Lighthouse Keeper's Footpath above the Bay of a Thousand Lanterns", 'VIEWPOINT', [34.3, 135.2], ['JP', 'Japan'], 'At dusk, when the boats light their lamps.', [link('r3', 'instagram', null, '2026-12-14')], '2026-12-14'),
  spot('kettle', 'Kettle Gorge', 'GORGE', [44.2, 6.4], ['FR', 'France'], null, [link('r4', 'youtube', 'A day in Kettle Gorge', '2026-12-11')], '2026-12-11'),
  spot('bell', 'Sunken Bell Reef', 'ACTIVITY', [38.5, -31.5], null, 'Diving, only from a boat.', [link('r5', 'travel.example.com', 'The reef with the bell', '2026-12-02')], '2026-12-02'),
  spot('steam', 'Gufudalur Hot River', 'WATER', [64.6, -18.9], ['IS', 'Iceland'], 'Warm all year. The upper pools are quieter.', [link('r6', 'tiktok', 'Free hot river!!', '2026-06-01')], '2026-06-01', true),
  spot('moss', 'Moss Cathedral', 'CAVE', [-41.2, 172.8], ['NZ', 'New Zealand'], 'Take a lamp.', [link('r7', 'youtube', 'Inside Moss Cathedral', '2026-05-20')], '2026-05-20'),
  spot('soup', 'The Soup Stairs', 'FOOD', [35.1, 135.9], ['JP', 'Japan'], 'Twelve seats, no booking.', [], '2026-05-02'),
  spot('fog', 'Château du Brouillard', 'CASTLE', [47.4, 0.8], ['FR', 'France'], 'Open from April.', [link('r8', 'www.example.com', null, '2026-04-11')], '2026-04-11'),
];

const kept = new Map<string, Spot[]>();
function spotsOf(session: string): Spot[] {
  const own = kept.get(session) ?? (session === 'spots-none' ? [] : SPOTS);
  kept.set(session, own);
  return own;
}
const notFound = [{ path: ['id'], code: 'NOT_FOUND', message: 'There is no such place.' }];

export const spotQueries = {
  spots: (_: unknown, { been, countryCode, kind }: { been?: boolean; countryCode?: string; kind?: string }, { session }: Context) =>
    spotsOf(session).filter((s) => (been === undefined || s.been === been) && (!countryCode || s.countryCode === countryCode) && (!kind || s.kind === kind)),
  spot: (_: unknown, { id }: { id: string }, { session }: Context) => spotsOf(session).find((s) => s.id === id) ?? null,
};

export const spotMutations = {
  changeSpot: (_: unknown, { input: { id, removeReferences, ...changes } }: { input: Change }, { session }: Context) => {
    const before = spotsOf(session).find((s) => s.id === id);
    if (before === undefined) return { spot: null, userErrors: notFound };
    if (changes.name?.trim() === '') return { spot: null, userErrors: [{ path: ['input', 'name'], code: 'INVALID_NAME', message: 'Give the place a name.' }] };
    const spot = { ...before, ...changes, note: (changes.note ?? before.note) || null, references: before.references.filter((r) => !removeReferences.includes(r.id)) };
    kept.set(session, spotsOf(session).map((s) => (s.id === id ? spot : s)));
    return { spot, userErrors: [] };
  },
  removeSpot: (_: unknown, { id }: { id: string }, { session }: Context) => {
    if (!spotsOf(session).some((s) => s.id === id)) return { removedId: null, userErrors: notFound };
    kept.set(session, spotsOf(session).filter((s) => s.id !== id));
    return { removedId: id, userErrors: [] };
  },
};

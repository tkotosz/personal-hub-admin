// Made-up seasons and a made-up deck for /anime. What a session passes on, plans or deletes is kept in memory.
const cover = (color: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="250" height="350"><rect width="250" height="350" fill="${color}"/><circle cx="125" cy="140" r="60" fill="#fff" opacity=".35"/></svg>`)}`;

const anime = (malId: string, title: string, fields: object = {}) => ({
  malId, title, originalTitle: title, format: 'tv', startsOn: '2027-01-08', episodes: 12, score: null, members: 1000, source: 'manga',
  synopsis: `${title} is about a small town and the people who come back to it.`, studios: ['Studio Pier'], genres: ['Drama'], cover: cover('#48639c'),
  url: `https://myanimelist.net/anime/${malId}`, ...fields,
});

const NEXT = [
  anime('911', 'Harbor Stars', {
    originalTitle: 'Hoshi no Minato', members: 48210, source: 'light_novel', genres: ['Adventure', 'Drama', 'Mystery'],
    synopsis: 'Every winter the lamps of an old harbor go out one by one, and nobody in town remembers who used to light them. '
      + 'Mio, who has just moved into the lighthouse with her grandfather, finds a map of the lamps with her own name on it.\n\n'
      + 'With a ferry pilot who is afraid of the sea and a cat that is not, she sets out to light them again before the last ship of the year '
      + 'arrives. But each lamp shows a night that somebody in town would rather forget, and the last one shows her own.',
  }),
  anime('912', 'Crystal Bloom', { format: 'movie', episodes: 1, startsOn: '2027-02', members: 30500, score: 7.81, cover: cover('#9c4868') }),
  anime('913', 'Night Tram', { startsOn: null, episodes: null, studios: [], genres: [], synopsis: null, source: null, cover: null, members: 90 }),
];
const THIS = [anime('921', 'Autumn Kites', { startsOn: '2026-10-04', cover: cover('#b07a35') })];
const DECK = {
  id: 'deck-1', name: 'Top 2 of the winter', source: 'https://video.example/watch?v=top2', madeAt: '2026-12-20T18:00:00.000Z',
  anime: [anime('931', 'Lantern Harbor', { cover: cover('#3f7f6b') }), anime('932', 'Paper Comet', { cover: cover('#7a5fa8') })],
};

const deletedBy = new Set<string>();
const passedBy = new Map<string, string[]>();
const plannedBy = new Map<string, Set<string>>();
const passed = (session: string) => passedBy.get(session) ?? [];
type Context = { session: string };

const deckOf = (session: string) => {
  const all = DECK.anime.filter((one) => !plannedBy.get(session)?.has(one.malId));
  const toDecide = all.filter((one) => !passed(session).includes(one.malId));
  return {
    deck: { id: DECK.id, name: DECK.name, source: DECK.source, madeAt: DECK.madeAt, left: toDecide.length },
    toDecide,
    passed: passed(session).flatMap((id) => all.filter((one) => one.malId === id)),
    userErrors: [],
  };
};
const noDeck = { path: ['id'], code: 'NOT_FOUND', message: 'There is no such deck.' };

export const animeQueries = {
  animeDecks: (_: unknown, __: unknown, { session }: Context) => {
    const { deck } = deckOf(session);
    return deletedBy.has(session) || deck.left === 0 ? [] : [deck];
  },
  animeDeck: (_: unknown, { id }: { id: string }, { session }: Context) =>
    id !== DECK.id || deletedBy.has(session) ? { deck: null, toDecide: [], passed: [], userErrors: [noDeck] } : deckOf(session),
  animeSeason: (_: unknown, { season }: { season: string }, { session }: Context) => {
    const all = (season === 'THIS' ? THIS : NEXT).filter((one) => !plannedBy.get(session)?.has(one.malId));
    return {
      season: season === 'THIS' ? { year: 2026, name: 'FALL' } : { year: 2027, name: 'WINTER' },
      toDecide: all.filter((one) => !passed(session).includes(one.malId)),
      passed: passed(session).flatMap((id) => all.filter((one) => one.malId === id)),
      userErrors: [],
    };
  },
};

export const animeMutations = {
  deleteAnimeDeck: (_: unknown, { id }: { id: string }, { session }: Context) => {
    if (id !== DECK.id || deletedBy.has(session)) return { id: null, userErrors: [noDeck] };
    deletedBy.add(session);
    return { id, userErrors: [] };
  },
  // Snow Town (903) was watched long ago, which the upcoming anime don't tell
  planAnime: (_: unknown, { malId }: { malId: string }, { session }: Context) => {
    if (malId === '903') return { entry: { malId, status: 'COMPLETED' }, added: false, userErrors: [] };
    if (malId === '904' || malId === '912') {
      return { entry: null, added: false, userErrors: [{ path: ['malId'], code: 'UNAVAILABLE', message: 'MyAnimeList did not answer. Try again later.' }] };
    }
    plannedBy.set(session, (plannedBy.get(session) ?? new Set()).add(malId));
    return { entry: { malId, status: 'PLAN_TO_WATCH' }, added: true, userErrors: [] };
  },
  passAnime: (_: unknown, { malId }: { malId: string }, { session }: Context) => {
    passedBy.set(session, [malId, ...passed(session)]);
    return { malId, userErrors: [] };
  },
  bringBackAnime: (_: unknown, { malId }: { malId: string }, { session }: Context) => {
    passedBy.set(session, passed(session).filter((id) => id !== malId));
    return { malId, userErrors: [] };
  },
};

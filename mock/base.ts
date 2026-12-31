// The hub as Base (src/base/) sees it: an invented afternoon that goes on for as long as somebody looks. Its operations are named
// `Base…` and answered here, so the fixed events the other pages are tested with stay as they are (mock/journal.ts).
//
// The journal begins with a history. Whoever asks for what comes after its newest event gets the next moment of the story, one to
// three events that happen now, and so on around. Everything an event is about can be looked up by its id.
import { readFileSync } from 'node:fs';
import { addMocksToSchema } from '@graphql-tools/mock';
import { makeExecutableSchema } from '@graphql-tools/schema';
import type { GraphQLSchema } from 'graphql';
import { edition } from './morning.ts';

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const inHours = (hours: number) => ago(-hours * 60);

/** `about` is what its id leads to, under the name of the hub's question for it. */
type Told = { type: string; to?: string[]; actor?: string | null; failed?: boolean; subject?: string; about?: Record<string, unknown> };
const quiet = (service: string): Told => ({ type: `${service}.searchDocument.updated`, to: ['search'] });
const item = (source: string, title: string): Told => ({ type: 'sync.item.received', to: ['automations'], about: { syncItem: { source, title } } });
const tool = (actor: string, subject: string): Told => ({ type: 'admin-mcp.tool.called', actor, subject });
const memory = (id: string, what: string, title: string, actor: string): Told => ({ type: `brain.memory.${what}`, to: ['automations'], actor, subject: id, about: { brainMemory: { title } } });

type Step = { kind: string; call?: string };
const run = (ruleName: string, trigger: object, steps: Step[], status = 'SUCCEEDED', error: string | null = null): Told => ({
  type: 'automations.run.finished', actor: 'automations', failed: status === 'FAILED',
  about: { automationRun: {
    ruleName, trigger, status, error, startedAt: ago(0),
    snapshot: { steps: steps.map(({ call }, i) => ({ id: `s${i}`, ...(call ? { call } : {}) })) },
    steps: steps.map(({ kind }, i) => ({ stepId: `s${i}`, kind, status: status === 'FAILED' && i === steps.length - 1 ? 'FAILED' : 'DONE' })),
  } },
});
const on = (type: string) => ({ kind: 'event', type });
const notify: Step = { kind: 'notify' };
const mail = (subject: string, ...labels: string[]): Told => ({ type: 'mail.message.received', to: ['automations'], about: { mailMessage: { subject, labels: ['INBOX', ...labels] } } });
const asked: Told = { type: 'automations.notification.requested', to: ['notifier'], actor: 'automations' };
const sent = (title: string): Told => ({ type: 'notifier.notification.sent', about: { notification: { title } } });
const entry = (kind: string, title: string): Told => ({ type: 'media.entry.created', actor: 'owner', about: { mediaEntry: { kind, title } } });

const STORY: Told[][] = [
  [item('City Journal', 'A footbridge opens over the old canal'), quiet('sync')],
  [mail('Your electricity bill for December', 'IMPORTANT'), quiet('mail')],
  [run('Tell me about utility bills', on('mail.message.received'), [{ kind: 'check' }, notify]), asked],
  [sent('A new utility bill has come')],
  [{ type: 'activities.activity.imported', to: ['wornways', 'automations'], about: { activity: { name: 'Evening ride along the river', distanceMeters: 31_400 } } }, quiet('activities')],
  [tool('claude', 'search_memories'), quiet('brain')],
  [memory('claude/rivets', 'created', 'Rivets hold better than screws here', 'claude'), quiet('brain')],
  [{ type: 'files.file.created', to: ['bills', 'automations'], actor: 'owner', about: { file: { name: 'gas-december.pdf' } } }, { type: 'bills.bill.imported', about: { bill: { provider: 'Example Gas', propertyId: 'oak', propertyName: 'Oak Street' } } }],
  [item('youtube', 'How a clock tower is restored'), item('youtube', 'Sketching trains'), item('youtube', 'A walk through the harbor')],
  [run('Newsletters to the archive', on('mail.message.received'), [{ kind: 'check' }, { kind: 'call', call: 'mail_archive' }]), { type: 'mail.message.archived', about: { mailMessage: { subject: 'Weekly garden letter', labels: [] } } }],
  [entry('MOVIE', 'The Glass Observatory'), quiet('media')],
  [{ type: 'shares.share.created', actor: 'owner', about: { share: { fileName: 'December statement.pdf' } } }],
  [item('steam', 'Winter sale: Paper Harbor is 60% off')],
  [run('Lunch reminder', { kind: 'schedule' }, [notify]), asked],
  [sent('Time to choose tomorrow’s lunch')],
  [{ type: 'inventory.purchase.created', actor: 'owner', about: { purchase: { shop: 'Example Tools' } } }, quiet('inventory')],
  [item('nyaa', 'Harbor Stars - 07 [1080p]')],
  [tool('chatgpt', 'browse_files')],
  [memory('owner/boat', 'changed', 'The model boat', 'owner'), quiet('brain')],
  [run('Weather for the weekend', { kind: 'schedule' }, [{ kind: 'call', call: 'weather_get' }, { kind: 'check' }], 'STOPPED')],
  [item('hucinema', 'River Song moved to 4 February')],
  [entry('MANGA', 'Star Sea'), quiet('media')],
  [tool('gemini', 'activity_statistics')],
  [run('Copy new videos', on('wornways.video.rendered'), [{ kind: 'call', call: 'files_copy' }], 'FAILED', 'files_copy: there is no folder of that name.')],
  [{ type: 'bills.statement.sent', actor: 'owner', about: { statement: { month: '2026-12', propertyId: 'mill', propertyName: 'Mill Lane' } } }],
  [item('goodreads', 'The Lighthouse Atlas'), { type: 'food.menu.published' }],
  [entry('GAME', 'Paper Harbor'), quiet('media')],
  [{ type: 'wornways.video.rendered', to: ['automations'], about: { video: { title: 'Evening ride along the river' } } }],
];
/** What happened before anybody looked, oldest first. */
const HISTORY: Told[] = [
  { type: 'backup.run.finished', subject: 'databases' },
  ...STORY.slice(1, 8).flat(), ...STORY.slice(9, 16).flat(),
  { type: 'notifier.notification.failed', failed: true, about: { notification: { title: 'A share link ends tomorrow' } } },
  ...STORY.slice(17, 19).flat(), memory('gemini/tides', 'created', 'When the harbor is deepest', 'gemini'), memory('chatgpt/knots', 'created', 'How the knots are drawn', 'chatgpt'),
];
const MOMENTS = STORY.map((_, i) => STORY.slice(0, i + 1).flat().length);
const ALL = STORY.flat();

/** The event at a place in the journal: the history first, then the story again and again. */
const toldAt = (place: number): Told => HISTORY[place] ?? ALL[(place - HISTORY.length) % ALL.length];
function eventAt(place: number) {
  const { type, to = [], actor = 'system', failed = false, subject = `story-${place}` } = toldAt(place);
  const time = place < HISTORY.length ? ago((HISTORY.length - place) * 7) : ago(0);
  return { id: `event-${place}`, cursor: String(place), source: type.split('.')[0], type, subject, time, recordedAt: time, outcome: failed ? 'FAILED' : 'OK',
    actor, receivedBy: to, traceId: `trace-${place}`, correlationId: null };
}
/** Where the moment after this place ends. */
function momentAfter(place: number): number {
  const next = place + 1 - HISTORY.length;
  if (next < 0) return HISTORY.length - 1;
  const round = Math.floor(next / ALL.length);
  return HISTORY.length + round * ALL.length + MOMENTS.find((end) => end > next % ALL.length)! - 1;
}
const matches = (pattern: string, type: string) => new RegExp(`^${pattern.split('.').map((word) => (word === '*' ? '[^.]+' : word)).join('\\.')}$`).test(type);

type Filter = { sources?: string[]; types?: string[]; exceptTypes?: string[]; actors?: string[] };
function journalEvents(_: unknown, { first, after, order, filter = {} }: { first: number; after?: string; order: string; filter?: Filter }) {
  if (order === 'OLDEST_FIRST' && after) {
    const last = momentAfter(Number(after));
    const nodes = Array.from({ length: last - Number(after) }, (_, i) => eventAt(Number(after) + 1 + i));
    return { nodes, totalCount: nodes.length, pageInfo: { hasNextPage: false, endCursor: nodes.at(-1)?.cursor ?? after } };
  }
  const all = HISTORY.map((_, i) => eventAt(i)).reverse().filter((e) =>
    (filter.sources?.includes(e.source) ?? true) && (filter.types?.some((p) => matches(p, e.type)) ?? true) &&
    !(filter.exceptTypes?.some((p) => matches(p, e.type)) ?? false) && (filter.actors?.includes(e.actor ?? '') ?? true));
  const nodes = all.slice(0, first);
  return { nodes, totalCount: all.length, pageInfo: { hasNextPage: all.length > first, endCursor: nodes.at(-1)?.cursor ?? null } };
}

/** What an event was about, by the hub's question for such a thing. */
const thing = (query: string) => (_: unknown, { id, messageId }: { id?: string; messageId?: string }) => {
  const subject = (id ?? messageId)!;
  const told = subject.startsWith('story-') ? toldAt(Number(subject.slice(6))) : [...ALL, ...HISTORY].find((one) => one.subject === subject);
  const about = told?.about?.[query];
  return about === undefined ? null : { id: subject, messageId: subject, ...(about as object) };
};

const connection = <T>(nodes: T[], totalCount = nodes.length) => ({ nodes, totalCount, pageInfo: { hasNextPage: false, endCursor: null } });
const uuid = (n: number) => `01a28000-0000-7000-8000-${String(n).padStart(12, '0')}`;

/** Three messages wait in a queue whose service is long gone; the others breathe. */
function brokerQueues() {
  const seconds = Date.now() / 1000;
  const names = ['activities', 'admin-mcp', 'automations', 'bills', 'brain', 'connections', 'files', 'inventory', 'notifier', 'rentals', 'search', 'shares', 'sync', 'wornways'];
  return { readAt: ago(0), queues: names.map((name, i) => {
    const wave = Math.max(0, Math.sin(seconds / 23 + i * 2.1));
    const waiting = name === 'rentals' ? 3 : name === 'search' ? Math.round(64 * wave) : name === 'automations' ? Math.round(14 * wave) : wave > 0.93 ? 1 : 0;
    const handled = name === 'rentals' ? 0 : Math.floor(seconds * (name === 'search' ? 0.9 : name === 'automations' ? 0.5 : i % 3 === 0 ? 0.05 : 0));
    return { name, waiting, inProgress: waiting > 5 ? 1 : 0, handled, isRead: name !== 'rentals' };
  }) };
}

const rule = (n: number, name: string, triggerKind: string, more: object = {}) => ({ id: uuid(n), name, triggerKind, enabled: true, nextStart: null, pausedReason: null, runs: connection([{ id: uuid(100 + n), status: 'SUCCEEDED', error: null, startedAt: ago(30) }]), ...more });
const rules = () => [
  rule(1, 'Tell me about utility bills', 'EVENT'),
  rule(2, 'Newsletters to the archive', 'EVENT'),
  rule(3, 'Lunch reminder', 'SCHEDULE', { nextStart: inHours(3) }),
  rule(4, 'Weather for the weekend', 'SCHEDULE', { nextStart: inHours(20) }),
  rule(5, 'Copy new videos', 'EVENT', { runs: connection([{ id: uuid(105), status: 'FAILED', error: 'files_copy: there is no folder of that name.', startedAt: ago(90) }]) }),
  rule(6, 'Old garden reminder', 'SCHEDULE', { enabled: false }),
];
const runs = () => HISTORY.concat(ALL.slice(-4)).filter(({ type }) => type === 'automations.run.finished').reverse()
  .map(({ about }, i) => ({ id: uuid(200 + i), ...(about!.automationRun as object), startedAt: ago(20 + i * 45) }));

const KINDS: [string, string][] = [['City Journal', 'FEED'], ['Science Weekly', 'FEED'], ['The Workshop', 'FEED'], ['nyaa', 'FEED'], ['youtube', 'YOUTUBE'], ['tmdb', 'TMDB'], ['hucinema', 'HUCINEMA'],
  ['movies', 'MOVIES'], ['anime', 'ANIME'], ['manga', 'MANGA'], ['myanimelist', 'MYANIMELIST'], ['goodreads', 'GOODREADS'], ['steam', 'STEAM'], ['ncore', 'NCORE'], ['imdb', 'IMDB']];
const sources = () => KINDS.map(([name, kind], i) => ({ id: uuid(300 + i), name, kind, enabled: name !== 'imdb', itemCount: 20 + i,
  status: name === 'goodreads'
    ? { failingSince: ago(600), lastProblem: { at: ago(10), message: 'The feed answered 503.', whatToDo: 'Nothing yet: it is asked again every hour.' } }
    : { failingSince: null, lastProblem: null } }));
const ARRIVED: [string, string][] = [['City Journal', 'A new night train will link the capital and the coast'], ['youtube', 'Along the river'], ['Science Weekly', 'A tiny telescope maps the dark side of the Moon'], ['steam', 'Paper Harbor has an update'],
  ['The Workshop', 'Letterpress comes back to life'], ['nyaa', 'Harbor Stars - 06 [1080p]'], ['City Journal', 'The old warehouses find a new purpose'], ['Science Weekly', 'How starlings find their place in a moving flock']];
const syncItems = (_: unknown, { first }: { first: number }) =>
  connection(ARRIVED.map(([source, title], i) => ({ id: uuid(400 + i), source, title, firstSeenAt: ago(40 + i * 55) })).slice(0, first));

const NOTICES: [string, string, string][] = [['A new utility bill has come', 'automations', 'SENT'], ['Time to choose tomorrow’s lunch', 'automations', 'SENT'], ['A share link ends tomorrow', 'shares', 'FAILED'], ['The video is ready', 'wornways', 'SENT'], ['A key expires in ten days', 'connections', 'SENT']];
const notifications = () => connection(NOTICES.map(([title, source, status], i) => ({ id: uuid(500 + i), title, source, status, requestedAt: ago(5 + i * 9), sentAt: status === 'SENT' ? ago(5 + i * 9) : null, reason: status === 'SENT' ? null : 'The phone did not answer.' })));

/** A ride around an invented lake. */
const points = () => Array.from({ length: 120 }, (_, i) => {
  const turn = (i / 119) * 2 * Math.PI;
  return { time: ago(120 - i), latitude: 10 + 0.05 * Math.sin(turn) + 0.012 * Math.sin(5 * turn), longitude: 20 + 0.11 * Math.cos(turn) + 0.02 * Math.cos(3 * turn), power: 150 + Math.round(60 * Math.sin(i / 6)) };
});
const OUTINGS: [string, string, number, number, number | null][] = [['Around the lake', 'gravel_cycling', 46_200, 7_860, 512], ['Hills before breakfast', 'trail_running', 8_900, 3_300, 240], ['Easy lengths', 'lap_swimming', 1_600, 2_400, null],
  ['Forest loop', 'hiking', 12_300, 13_100, 610], ['Winter miles', 'indoor_cycling', 25_000, 3_600, null]];
const activities = () => connection(OUTINGS.map(([name, sport, distanceMeters, durationSeconds, elevationGainMeters], i) => ({ id: uuid(600 + i), name, sport, distanceMeters, durationSeconds, elevationGainMeters, startedAt: ago(200 + i * 1500) })), 412);

const SHELVES: Record<string, [number, string, string, string]> = {
  BOOK: [86, 'The Lighthouse Atlas', 'A History of Bridges', 'page 120 of 340'], MOVIE: [540, 'The Winter Ferry', 'After the Tide', 'season 2, episode 4'],
  ANIME: [148, 'Harbor Stars', 'Glass Comet', 'episode 6 of 12'], GAME: [73, 'Paper Harbor', 'Midnight Trains', '14 hours'],
};
function mediaEntries(_: unknown, { first, kinds, statuses }: { first: number; kinds: string[]; statuses?: string[] }) {
  const [total, now, done, progress] = SHELVES[kinds[0]];
  const one = (n: number, title: string, more: object) => ({ id: uuid(700 + n), kind: kinds[0], title, progress: null, finishedOn: null, rating: null, createdAt: ago(3000), ...more });
  const reading = one(1, now, { progress }), finished = one(2, done, { finishedOn: '2026-12-12', rating: { score: 8, scale: 10, outOfTen: 8 } });
  const list = statuses?.includes('IN_PROGRESS') ? [reading] : statuses?.includes('FINISHED') ? [finished] : [reading, finished];
  return connection(list.slice(0, first), statuses ? list.length : total);
}

const FLATS = [{ id: 'oak', name: 'Oak Street', count: 3 }, { id: 'mill', name: 'Mill Lane', count: 2 }];
const bill = (n: number, provider: string, propertyName: string) => ({ id: uuid(800 + n), provider, propertyName, reason: null, createdAt: ago(500 * (n + 1)) });
function bills(_: unknown, { filter = {} }: { filter?: { propertyId?: string; state?: string } }) {
  if (filter.state) return connection([]);
  if (filter.propertyId) return connection([], FLATS.find(({ id }) => id === filter.propertyId)?.count ?? 0);
  return connection([bill(0, 'Example Gas', 'Oak Street'), bill(1, 'Example Power', 'Mill Lane'), { ...bill(2, 'Example Water', 'Oak Street'), provider: null, label: 'Phone and internet' }]);
}
const letters = ['Your electricity bill for December', 'Weekly garden letter', 'The photos from the harbor'];

const queries = {
  journalEvents, brokerQueues, syncItems, notifications, activities, mediaEntries, bills,
  ...Object.fromEntries(['syncItem', 'notification', 'mediaEntry', 'brainMemory', 'bill', 'statement', 'item', 'purchase', 'file', 'share', 'automationRun', 'video'].map((query) => [query, thing(query)])),
  activity: (_: unknown, { id }: { id: string }) => (id.startsWith('story-') ? thing('activity')(_, { id }) : { id, track: { points: points() } }),
  mailMessage: (_: unknown, { messageId }: { messageId: string }) =>
    messageId.startsWith('letter-')
      ? { messageId, subject: letters[Number(messageId.slice(7))], receivedAt: ago(60), from: { name: 'Example Sender', address: 'sender@example.com' }, labels: [] }
      : thing('mailMessage')(_, { messageId }),
  journalActivity: () => ({ since: ago(1440), services: [['automations', 9210], ['search', 8400], ['mail', 312], ['sync', 187], ['brain', 64]].map(([service, count]) => ({ service, sent: count, received: 0, failed: service === 'automations' ? 1 : 0, lastSentAt: ago(1) })) }),
  automationRules: () => connection(rules()),
  automationRuns: () => connection(runs()),
  syncSources: () => connection(sources()),
  syncEdition: () => edition('base'),
  files: () => connection(['gas-december.pdf', 'December statement.pdf', 'harbor.jpg'].map((name, i) => ({ id: uuid(900 + i), name, folder: 'documents', createdAt: ago(80 * (i + 1)) })), 1204),
  drive: () => ({ storage: 'google-drive', connected: true, lastError: null }),
  shares: () => connection([{ id: uuid(950), fileName: 'December statement.pdf', views: 3, expiresAt: inHours(200) }, { id: uuid(951), fileName: 'harbor.jpg', views: 0, expiresAt: null }]),
  searchStatus: () => ({ documentCount: 15_230, services: [['files', 1204], ['mail', 9400], ['brain', 1310], ['media', 990], ['activities', 412], ['bills', 640], ['inventory', 380]].map(([service, documentCount]) => ({ service, documentCount })) }),
  activityTotals: () => [{ key: 'all', count: 412, distanceMeters: 1, durationSeconds: 1, elevationGainMeters: 1 }],
  brainMemories: (_: unknown, { mind }: { mind: string }) => connection([], { OWNER: 731, CLAUDE: 402, CHATGPT: 38, GEMINI: 12, MUSE: 7 }[mind]),
  brainReviewPile: () => connection([{ proposalId: 'p1', title: 'The boat is in the workshop', service: 'inventory', sender: 'Claude', arrivedAt: ago(70) }, { proposalId: 'p2', title: 'The gas meter is read in January', service: 'mail', sender: null, arrivedAt: ago(400) }]),
  mailLabelCount: () => ({ conversations: 7, unread: 2 }),
  mailStatus: () => ({ problem: null, lastNotificationAt: ago(4), recentMessages: letters.map((_, i) => ({ messageId: `letter-${i}` })) }),
  properties: () => FLATS.map(({ id, name }) => ({ id, name })),
  statements: () => connection([{ id: uuid(850), propertyName: 'Oak Street', month: '2026-12' }]),
  items: () => connection([], 380),
  warrantiesEnding: () => [{ kind: 'WARRANTY', date: '2027-01-04', daysLeft: 12, item: { id: uuid(860), name: 'Cordless drill' } }],
  purchases: () => connection([{ id: uuid(870), shop: 'Example Tools', orderedOn: '2026-12-18', total: { amount: '24990', currency: 'HUF' }, items: [{ name: 'Cordless drill' }] }]),
};

export const isBaseOperation = (operation: string) => operation.startsWith('Base') && operation !== 'BaseRooms';

/** The admin API with Base's answers. A field nobody wrote here is made up by its type. */
export function baseSchema(): GraphQLSchema {
  const schema = makeExecutableSchema({ typeDefs: readFileSync(new URL('../schema/admin.graphql', import.meta.url), 'utf8') });
  return addMocksToSchema({ schema, preserveResolvers: true, mocks: { DateTime: () => ago(0), JSON: () => ({}) }, resolvers: () => ({ Query: queries }) as object });
}

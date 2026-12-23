import type { RoomDefinition } from './room.ts';
import { ROOMS } from './rooms.ts';

// The tower's data, all of it made up. The drawings take everything they say from here, so real data only has to replace this file.

export type Lamp = 'ok' | 'warn' | 'fail' | 'off';
export const STATES: Record<Lamp, string> = { ok: 'Running fine', warn: 'Needs you', fail: 'Something broke', off: 'Not connected' };

export type Room = {
  name: string;
  lamp: Lamp;
  /** What the lamp means, when it is not simply fine. */
  why?: string;
  /** The line beside the room's name. */
  sign: string;
  about: string;
  /** The page of the admin app the room stands for. */
  page?: string;
};
/** A part of the building (`parts` below) or one of the rooms (rooms.ts). */
export type RoomKey = string;

/** An outside service: a mast on the roof. */
export type Outside = {
  key: string;
  name: string;
  short: string;
  lamp: Lamp;
  kind: 'dish' | 'whip';
  /** The rooms that use it. */
  for: RoomKey[];
  seen: string;
  why?: string;
};

export type MindKey = 'owner' | 'claude' | 'chatgpt' | 'gemini';
export type Mind = { name: string; count: string };

export type Queue = { key: string; code: string; name: string; pending: number; rate: number };

/** The rules the workshop can act out. */
export const examples = {
  mail: 'Match · notify',
  skip: 'No match',
  multi: 'Archive + notify',
  wait: 'Wait, then notify',
  fail: 'Failed action',
  clock: 'Scheduled reminder',
  manual: 'Manual button',
};
export type ExampleKind = keyof typeof examples;

export type HubEvent = {
  type: string;
  from: RoomKey;
  to: RoomKey[];
  text: string;
  /** The outside service it came through. */
  via?: string;
  /** The mind it is about. */
  tank?: MindKey;
  read?: boolean;
  /** Handed over directly, not through the broker. */
  direct?: boolean;
  signIn?: boolean;
  /** Stays inside its room. */
  local?: boolean;
  /** Sent by the workshop. */
  output?: boolean;
  kind?: ExampleKind;
  followUp?: boolean;
  channel?: string;
  /** From a service's own log, not an event. */
  diagnostic?: boolean;
  /** The replay it belongs to, and how much faster than usual it travels. */
  revision?: number;
  previewSpeed?: number;
};
export type Entry = HubEvent & { time: string };

export type TowerData = {
  /** The parts of the building, and every room there is: also those that are not in the tower. */
  rooms: Record<RoomKey, Room>;
  outside: Outside[];
  minds: Record<MindKey, Mind>;
  queues: Queue[];
  /** What happens in turn while the tower is open. */
  events: HubEvent[];
  /** What happened before it was opened. */
  earlier: Entry[];
  coreDown: boolean;
  automationsDown: boolean;
};

/** The parts of the building. They are always there. */
const parts = (): Record<RoomKey, Room> => ({
  admin: {
    name: 'Admin',
    lamp: 'ok',
    sign: '',
    page: '/',
    about: 'The hub’s admin interface. Dex handles sign-in. Enter here to open Home and manage your services.',
  },
  agents: {
    name: 'Agents',
    lamp: 'ok',
    sign: 'Admin MCP',
    about: 'Claude, ChatGPT, Gemini and other authorized agents can use the same MCP endpoint to call registered hub tools.',
  },
  core: {
    name: 'Broker',
    lamp: 'ok',
    sign: 'RabbitMQ',
    about: 'The orb pulses as messages pass through. The rings move faster and shine brighter as traffic increases.',
  },
  journal: { name: 'Journal', lamp: 'ok', sign: 'Event log', page: '/journal', about: 'Recent events across the Hub.' },
  automations: {
    name: 'Automations',
    lamp: 'ok',
    sign: '19 rules · next 08:30',
    page: '/automations',
    about:
      'The dispenser turns signals from the broker, clock or button into capsules. The lens checks the rules. A match can launch several actions. Unmatched capsules drop into the chute. The receiver turns stamped capsules back into signals. Gold pulses return to the broker. Teal pulses go directly to a service.',
  },
  sync: {
    name: 'Sync',
    lamp: 'ok',
    sign: '31 sources',
    page: '/sources',
    about: 'Outside sources followed on a schedule: feeds, YouTube, IMDb, the calendar.',
  },
  notifier: {
    name: 'Notifier',
    lamp: 'ok',
    sign: '5 today',
    page: '/notifications',
    about: 'Notification delivery by push or email. The bell above the right lift rings when a request arrives. The engraved counter shows today’s deliveries.',
  },
  files: { name: 'Files', lamp: 'ok', sign: '12 GB', page: '/browse', about: "The hub's files, in your Google Drive." },
  search: { name: 'Search', lamp: 'ok', sign: '14k', page: '/search', about: 'One search across every service.' },
  connections: {
    name: 'Connections',
    lamp: 'warn',
    why: 'Two outside connections need you: Garmin expires in 5 days, Ride with GPS was refused.',
    sign: '12 providers',
    page: '/connections',
    about: 'Connections: the logins and keys for outside services, granted to the services that use them. The masts on the roof are what they reach.',
  },
  preferences: {
    name: 'Preferences',
    lamp: 'ok',
    sign: 'Home layouts',
    about: 'Stores settings for the admin app, including the layout of your Home widgets.',
  },
  shares: { name: 'Shares', lamp: 'ok', sign: '3 links', page: '/shares', about: 'Public links to private files.' },
  backups: {
    name: 'Backups',
    lamp: 'ok',
    sign: '03:00',
    why: 'Last backup 03:00, encrypted, in the bucket. Restore test passed.',
    about: 'Every database backed up nightly, encrypted, to Cloudflare R2.',
  },
});

/** How the rooms are doing; what they are is in their definitions. */
const states: Record<RoomKey, Partial<Pick<Room, 'lamp' | 'why' | 'sign'>>> = {
  brain: { sign: '3 to review' },
  mail: { sign: '3 unread' },
  activities: { lamp: 'warn', why: 'Ride with GPS is disconnected: names are not kept in step there.', sign: '612 activities' },
  anime: { sign: '740 titles' },
  gaming: { sign: '216 games' },
  cinema: { sign: '846 titles' },
  library: { sign: '128 books' },
  inventory: { sign: '540 items' },
  morning: { sign: '9 stories' },
};

const outside: Outside[] = [
  { key: 'drive', name: 'Google Drive', short: 'Drive', lamp: 'ok', kind: 'dish', for: ['files'], seen: '2 min ago' },
  { key: 'gmail', name: 'Gmail', short: 'Gmail', lamp: 'ok', kind: 'dish', for: ['mail', 'notifier'], seen: 'just now' },
  {
    key: 'garmin',
    name: 'Garmin',
    short: 'Garmin',
    lamp: 'warn',
    kind: 'whip',
    for: ['activities'],
    seen: '6 min ago',
    why: 'The key expires in 5 days: renew it.',
  },
  { key: 'strava', name: 'Strava', short: 'Strava', lamp: 'ok', kind: 'whip', for: ['activities'], seen: '6 min ago' },
  {
    key: 'rwgps',
    name: 'Ride with GPS',
    short: 'RWGPS',
    lamp: 'fail',
    kind: 'whip',
    for: ['activities'],
    seen: '06:10',
    why: 'Refused at 06:10: sign in again.',
  },
  { key: 'youtube', name: 'YouTube', short: 'YouTube', lamp: 'ok', kind: 'dish', for: ['sync'], seen: '12 min ago' },
  { key: 'imdb', name: 'IMDb', short: 'IMDb', lamp: 'ok', kind: 'whip', for: ['sync'], seen: 'today 05:00' },
  { key: 'mal', name: 'MyAnimeList', short: 'MAL', lamp: 'ok', kind: 'whip', for: ['sync'], seen: 'today 05:00' },
  { key: 'steam', name: 'Steam', short: 'Steam', lamp: 'ok', kind: 'whip', for: ['sync'], seen: 'today 05:00' },
  { key: 'tmdb', name: 'TMDB', short: 'TMDB', lamp: 'ok', kind: 'dish', for: ['sync'], seen: 'today' },
  { key: 'ncore', name: 'nCore', short: 'nCore', lamp: 'ok', kind: 'whip', for: ['sync'], seen: 'today' },
  { key: 'goodreads', name: 'Goodreads', short: 'GR', lamp: 'off', kind: 'whip', for: ['sync'], seen: 'never', why: 'Not connected yet.' },
];

const minds: Record<MindKey, Mind> = {
  owner: { name: 'You', count: '1,248' },
  claude: { name: 'Claude', count: '87' },
  chatgpt: { name: 'ChatGPT', count: '12' },
  gemini: { name: 'Gemini', count: '8' },
};

const queue = (key: string, code: string, name: string, pending = 0, rate = 0): Queue => ({ key, code, name, pending, rate });
const queues: Queue[] = [
  queue('activities', 'ACT', 'Activities'),
  queue('automations', 'AUT', 'Automations', 62),
  queue('bills', 'BIL', 'Billing Department'),
  queue('brain', 'BRN', 'Brain lab'),
  queue('files', 'FIL', 'Files'),
  queue('inventory', 'INV', 'Inventory'),
  queue('journal', 'JRN', 'Journal'),
  queue('mail', 'ML', 'Mailroom', 3, 2),
  queue('media', 'MED', 'Media'),
  queue('notifier', 'NTF', 'Notifier'),
  queue('search', 'SRC', 'Search', 9, 1),
];

export function exampleEvent(kind: ExampleKind): HubEvent {
  if (kind === 'clock' || kind === 'manual') {
    return { type: 'demo.' + kind, from: 'automations', to: [], local: true, kind, text: kind === 'clock' ? 'Lunch reminder due' : 'Manual run requested' };
  }
  return {
    type: 'mail.message.received',
    from: 'mail',
    via: 'gmail',
    to: ['automations'],
    kind,
    text: kind === 'skip' ? 'A newsletter' : 'A mail from a utility company',
  };
}
export const signInEvent = (from: 'admin' | 'agents'): HubEvent => ({
  type: 'demo.signIn',
  from,
  to: [],
  signIn: true,
  text: from === 'admin' ? 'Admin sign-in' : 'Agent sign-in via MCP',
});

const events: HubEvent[] = [
  { type: 'activities.activity.imported', from: 'activities', via: 'garmin', to: [], text: 'Morning ride, 42.1 km, from Garmin' },
  signInEvent('agents'),
  { type: 'brain.memory.read', from: 'agents', to: ['brain'], tank: 'claude', read: true, direct: true, text: 'Claude searched memories' },
  exampleEvent('mail'),
  exampleEvent('clock'),
  { type: 'files.file.created', from: 'files', via: 'drive', to: ['bills'], text: 'A bill arrived in the import folder' },
  { type: 'brain.memory.created', from: 'agents', to: ['brain'], tank: 'chatgpt', direct: true, text: 'ChatGPT saved a design note' },
  signInEvent('admin'),
  { type: 'brain.memory.created', from: 'agents', to: ['brain'], tank: 'gemini', direct: true, text: 'Gemini saved a research note' },
  { type: 'inventory.searchDocument.updated', from: 'inventory', to: ['search'], text: 'Indexing a camera' },
  { type: 'brain.searchDocument.updated', from: 'brain', to: ['search'], tank: 'owner', text: 'Indexing a new memory' },
  { type: 'media.searchDocument.updated', from: 'cinema', to: ['search'], text: 'Indexing a newly logged movie' },
  { type: 'media.searchDocument.updated', from: 'library', to: ['search'], text: 'Indexing a book rating' },
  { type: 'brain.memory.created', from: 'admin', to: ['brain'], tank: 'owner', direct: true, text: 'You saved a note from the phone' },
  { type: 'connections.notification.requested', from: 'connections', via: 'garmin', to: ['notifier'], text: 'Garmin key expires in 5 days' },
];

const earlier: Entry[] = [
  { time: '05:00', type: 'media.searchDocument.updated', from: 'library', to: ['search'], text: 'Indexing a book from the library' },
  { time: '06:02', type: 'sync.item.received', from: 'sync', to: ['automations'], text: 'New video in a followed channel' },
  { time: '06:10', type: 'connections.notification.requested', from: 'connections', to: ['notifier'], text: 'Ride with GPS refused the key' },
  { time: '06:30', type: 'activities.activity.imported', from: 'activities', to: [], text: 'Evening ride, 18 km' },
  { time: '07:55', type: 'mail.message.received', from: 'mail', to: ['automations'], text: 'A newsletter' },
  { time: '08:00', type: 'automations.notification.requested', from: 'automations', to: ['notifier'], text: 'Reminder: dentist on Friday' },
];

type Options = { coreDown?: boolean; automationsDown?: boolean; catalog?: RoomDefinition[] };

/** A fresh copy each time: the rooms' signs and lamps change while the tower runs. */
export function demoData({ coreDown = false, automationsDown = false, catalog = ROOMS }: Options = {}): TowerData {
  const rooms = parts();
  for (const { key, name, about, page } of catalog) rooms[key] = { name, about, page, lamp: 'ok', sign: '', ...states[key] };
  const data: TowerData = { rooms, outside, minds, queues, events, earlier: [...earlier], coreDown, automationsDown };
  if (coreDown) Object.assign(data.rooms.core, { lamp: 'fail', why: 'Broker offline. Message routing has stopped.' });
  if (automationsDown) {
    Object.assign(data.rooms.automations, { lamp: 'fail', sign: '', why: 'Automations is offline. Rules and reminders are paused.' });
    for (const [type, text] of [
      ['worker.disconnected', 'Worker lost its connection to the service.'],
      ['health.failed', 'Three consecutive health checks timed out.'],
      ['service.offline', 'Automations marked offline.'],
    ])
      data.earlier.push({ time: '08:05', type, from: 'automations', to: [], text, local: true, diagnostic: true });
  }
  return data;
}

import type { ServiceState } from '../journal/api.ts';
import { connectionsRoom, notKnown, type Outside } from './outside.ts';
import type { RoomDefinition } from './room.ts';
import { ROOMS } from './rooms.ts';
import type { Run } from './runs.ts';

// What the tower knows. It starts with nothing: hub.ts asks the hub and fills it in. The drawings take everything they say from here.

export type Lamp = 'ok' | 'warn' | 'fail' | 'off' | 'unknown';
export const STATES: Record<Lamp, string> = { ok: 'Running fine', warn: 'Needs you', fail: 'Something broke', off: 'Not connected', unknown: 'Not known' };
const WORST: Lamp[] = ['fail', 'warn', 'unknown', 'off', 'ok'];

/** How something is, and why, when it is not simply fine. `why` is HTML. */
export type Health = { lamp: Lamp; why?: string };
/** The worst of them, with every reason there is. */
export function together(...all: Health[]): Health {
  const lamp = WORST.find((one) => all.some((health) => health.lamp === one)) ?? 'ok';
  const why = all.flatMap((health) => (health.why && health.lamp !== 'ok' ? [health.why] : [])).join(' ');
  return why ? { lamp, why } : { lamp };
}
export const NOT_SAID: Health = { lamp: 'unknown', why: 'The hub has not said how this one is.' };

export type Room = Health & {
  name: string;
  /** The line beside the room's name; empty while it is not known. */
  sign: string;
  about: string;
  /** The page of the admin app the room stands for. */
  page?: string;
  /** The service of the hub behind it, when that is called something else. */
  service?: string;
};
/** A part of the building (`parts` below) or one of the rooms (rooms.ts). An event may also name a service that has neither. */
export type RoomKey = string;

export type MindKey = 'owner' | 'claude' | 'chatgpt' | 'gemini' | 'muse';
/** `count` is null while it is not known. */
export type Mind = { name: string; count: number | null };

/** A queue of the message broker: the messages on their way to the service of its name. */
export type Queue = {
  name: string;
  waiting: number;
  inProgress: number;
  /** Messages handled per second since it was asked before; null the first time. */
  rate: number | null;
  /** Whether a running service reads it. */
  isRead: boolean;
};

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

/** Something that happened in the hub, or that is only acted out (`simulated`). Its text is plain text. */
export type HubEvent = {
  type: string;
  from: RoomKey;
  to: RoomKey[];
  text: string;
  /** Nobody but the tower knows of it: it is not written down. */
  simulated?: boolean;
  /** When it happened (ISO); now when left out. */
  at?: string;
  /** What it was about, and the chain it is part of. */
  subject?: string;
  trace?: string;
  /** Who did it: `owner`, `system`, `automations`, or an agent. */
  actor?: string;
  failed?: boolean;
  /** Services tell each other such things all day: the core glows, nothing more. */
  routine?: boolean;
  /** The outside service it came through. */
  via?: string;
  /** The mind it is about. */
  tank?: MindKey;
  /** Handed over directly, not through the broker. */
  direct?: boolean;
  signIn?: boolean;
  /** Stays inside its room. */
  local?: boolean;
  /** Sent by the workshop. */
  output?: boolean;
  /** The run of a rule it tells of. */
  run?: Run;
  /** The rule that is acted out. */
  kind?: ExampleKind;
  followUp?: boolean;
  /** Marked as important, for a letter. */
  important?: boolean;
  /** Where an item came from: its source's name. */
  source?: string;
  channel?: string;
  /** The flat a bill or statement is of. */
  property?: string;
  /** A light nobody writes down: a rule telling a service something directly. */
  unwritten?: boolean;
  /** How much faster than usual it travels. */
  previewSpeed?: number;
};
/** An event as it is written down, with its time of day. */
export type Entry = HubEvent & { time: string };

export type TowerData = {
  /** The parts of the building, and every room there is: also those that are not in the tower. */
  rooms: Record<RoomKey, Room>;
  outside: Outside[];
  minds: Record<MindKey, Mind>;
  /** The broker's queues by name; null while they are not known. */
  queues: Queue[] | null;
  /** How the hub's services are; null while it is not known. */
  services: ServiceState[] | null;
  /** What each room and part has learned from the hub (reading.ts). */
  known: Record<RoomKey, unknown>;
  coreDown: boolean;
  automationsDown: boolean;
};

/** The parts of the building. They are always there. */
const parts = (): Record<RoomKey, Omit<Room, 'lamp' | 'why' | 'sign'>> => ({
  admin: { name: 'Admin', page: '/', about: 'The door to the admin app: it lights up when you do something in the hub. Dex checks who comes in.' },
  agents: {
    name: 'Agents',
    service: 'admin-mcp',
    page: '/agents',
    about: 'Claude, ChatGPT, Gemini and Muse reach the hub’s tools through this dish. A beam from a cloud is an agent using one.',
  },
  core: {
    name: 'Broker',
    service: 'message-broker',
    page: '/journal',
    about: 'Every event passes through here on its way to who listens. The boards show the queues: a bar grows with the messages that wait in it.',
  },
  journal: { name: 'Journal', page: '/journal', about: 'Every event of the hub, kept for 30 days.' },
  automations: { name: 'Automations', page: '/automations', about: 'Acts out the runs of your rules as they happen: what started them, and what came of it.' },
  sync: { name: 'Sync', page: '/sources', about: 'Follows outside sources. The plane drops what is new in them.' },
  notifier: { name: 'Notifier', page: '/notifications', about: 'Rings when a notification goes out to you.' },
  files: { name: 'Files', page: '/browse', about: "The hub's files, in your Google Drive. The safe opens when one is stored." },
  search: { name: 'Search', page: '/search', about: 'One search across every service. It scans when something is indexed.' },
  connections: {
    name: 'Connections',
    page: '/connections',
    about: 'Connections: the logins and keys for outside services, granted to the services that use them. The masts on the roof are what they reach.',
  },
  preferences: { name: 'Preferences', about: 'Keeps your settings for the admin app, such as the layout of Home and which rooms are in this tower.' },
  shares: { name: 'Shares', page: '/shares', about: 'Public links to private files. It prints a ticket when one is made.' },
  backups: { name: 'Backups', service: 'backup', about: 'Every database is backed up nightly, encrypted, to Cloudflare R2.' },
});

const minds = (): Record<MindKey, Mind> => ({
  owner: { name: 'You', count: null },
  claude: { name: 'Claude', count: null },
  chatgpt: { name: 'ChatGPT', count: null },
  gemini: { name: 'Gemini', count: null },
  muse: { name: 'Muse', count: null },
});

export function exampleEvent(kind: ExampleKind): HubEvent {
  if (kind === 'clock' || kind === 'manual') {
    return {
      type: 'automations.run.finished',
      from: 'automations',
      to: [],
      local: true,
      simulated: true,
      kind,
      text: kind === 'clock' ? 'Lunch reminder due' : 'Manual run requested',
    };
  }
  return {
    type: 'mail.message.received',
    from: 'mail',
    via: 'gmail',
    to: ['automations'],
    simulated: true,
    important: kind !== 'skip',
    kind,
    text: kind === 'skip' ? 'A newsletter' : 'A mail from a utility company',
  };
}
export const signInEvent = (from: 'admin' | 'agents'): HubEvent => ({
  type: 'sign-in',
  from,
  to: [],
  signIn: true,
  simulated: true,
  text: from === 'admin' ? 'Admin sign-in' : 'Agent sign-in via MCP',
});

type Options = { coreDown?: boolean; automationsDown?: boolean; catalog?: RoomDefinition[] };

/** What is known before the hub has said anything. */
export function nothingKnown({ coreDown = false, automationsDown = false, catalog = ROOMS }: Options = {}): TowerData {
  const rooms: Record<RoomKey, Room> = {};
  for (const [key, part] of Object.entries(parts())) rooms[key] = { ...part, ...NOT_SAID, sign: '' };
  for (const { key, name, about, page, service } of catalog) rooms[key] = { name, about, page, service, ...NOT_SAID, sign: '' };
  Object.assign(rooms.connections, connectionsRoom(notKnown()));
  if (coreDown) Object.assign(rooms.core, { lamp: 'fail', why: 'The message broker does not answer. Messages have stopped.' });
  if (automationsDown) Object.assign(rooms.automations, { lamp: 'fail', why: 'Automations is not running. Rules and reminders wait.' });
  return { rooms, outside: notKnown(), minds: minds(), queues: null, services: null, known: {}, coreDown, automationsDown };
}

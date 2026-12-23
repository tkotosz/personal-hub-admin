import { type ConnectionsStatus, loadConnections } from '../connections/api.ts';
import { type Lamp, type Room, type RoomKey, STATES } from './demo.ts';
import { MASTS } from './logos.ts';
import { escaped } from './svg.ts';

// The roof's data: how the hub's connections to outside services are, one mast per service. Every text is HTML, ready to be drawn.

/** One login or key at an outside service. */
export type Login = { name: string; lamp: Lamp; why?: string; lastUsedAt: string | null; expiresAt: string | null };
/** An outside service: a mast on the roof. */
export type Outside = {
  /** The key of its provider in Connections. */
  key: string;
  name: string;
  /** How the worst of its logins is. */
  lamp: Lamp;
  /** What the lamp means, when it is not simply fine. */
  why?: string;
  /** The services of the hub that use it. */
  for: RoomKey[];
  logins: Login[];
  /** One of them was used in the last few minutes. */
  busy: boolean;
};

const DAY = 86_400_000;
/** Connections reminds the owner this long before a key expires. */
const EXPIRES_SOON = 14 * DAY;
/** A service asks for a login again after 5 minutes at most, so one in steady use is never longer ago than this. */
const JUST_USED = 6 * 60_000;

const WORST: Lamp[] = ['fail', 'warn', 'unknown', 'ok', 'off'];
const worst = (lamps: Lamp[]): Lamp => WORST.find((lamp) => lamps.includes(lamp)) ?? 'off';

/** What a mast's lamp means, in short. */
export const stateOf = ({ lamp }: Pick<Outside, 'lamp'>) => (lamp === 'ok' ? 'Connected' : STATES[lamp]);

/** The name of a service of the hub, for one that has no room in the tower too. */
export const serviceName = (key: RoomKey, rooms: Record<RoomKey, Room>) => rooms[key]?.name ?? escaped(key.charAt(0).toUpperCase() + key.slice(1));

type Credential = ConnectionsStatus['credentials'][number];
function loginOf({ name, status, lastError, expiresAt, lastUsedAt, grants }: Credential, now: number): Login {
  const login = { name: escaped(name), lastUsedAt, expiresAt };
  if (status === 'FAILING') return { ...login, lamp: 'fail', why: lastError ? `Refused: ${escaped(lastError)}` : 'Refused: sign in again.' };
  if (status === 'NOT_CONNECTED') return { ...login, lamp: 'off', why: 'Not connected yet.' };
  const left = expiresAt === null ? Infinity : Date.parse(expiresAt) - now;
  if (left <= 0) return { ...login, lamp: 'fail', why: 'The key has expired: renew it.' };
  const lacking = grants.filter(({ missingScopes }) => missingScopes.length > 0).map(({ service }) => escaped(service));
  const why = [
    left > EXPIRES_SOON ? '' : left <= DAY ? 'Expires within a day: renew it.' : `Expires in ${Math.ceil(left / DAY)} days: renew it.`,
    lacking.length === 0 ? '' : `A permission is missing for ${lacking.join(', ')}.`,
  ].filter(Boolean);
  return why.length > 0 ? { ...login, lamp: 'warn', why: why.join(' ') } : { ...login, lamp: 'ok' };
}

/** What is on the roof: every service the hub is connected to or could use. Those with a mast of their own come first, in their order. */
export function outsideOf({ providers, credentials }: ConnectionsStatus, now = Date.now()): Outside[] {
  const own = Object.keys(MASTS);
  const place = (key: string) => (own.includes(key) ? own.indexOf(key) : own.length);
  const keys = [...new Set([...providers.filter((p) => p.needs.length > 0).map((p) => p.key), ...credentials.map((c) => c.provider)])];
  keys.sort((a, b) => place(a) - place(b) || a.localeCompare(b));

  return keys.map((key): Outside => {
    const provider = providers.find((p) => p.key === key);
    const needs = provider?.needs ?? [];
    const mine = credentials.filter((c) => c.provider === key);
    const logins = mine.map((credential) => loginOf(credential, now));
    const outside = {
      key,
      name: MASTS[key]?.name ?? escaped(provider?.name ?? key),
      for: [...new Set([...needs.map((n) => n.service), ...mine.flatMap((c) => c.grants.map((g) => g.service))])],
      logins,
      busy: logins.some(({ lastUsedAt }) => lastUsedAt !== null && now - Date.parse(lastUsedAt) < JUST_USED),
    };
    if (logins.every(({ lamp }) => lamp === 'off')) return { ...outside, lamp: 'off', why: 'Not connected yet.' };

    // A login nothing uses may well wait to be connected. One a service was given may not.
    const waiting = (login: Login, i: number) => login.lamp === 'off' && mine[i].grants.length > 0;
    const troubles = logins.flatMap((login, i) => {
      if (login.why === undefined || (login.lamp === 'off' && !waiting(login, i))) return [];
      return [{ lamp: login.lamp === 'off' ? ('warn' as const) : login.lamp, why: logins.length > 1 ? `${login.name}: ${login.why}` : login.why }];
    });
    for (const { service, credentialId } of needs) {
      if (credentialId === null) troubles.push({ lamp: 'warn', why: `No login chosen yet for ${escaped(service)}.` });
    }
    if (provider !== undefined && provider.state !== 'READY') {
      troubles.push({ lamp: 'warn', why: provider.state === 'INVALID' ? 'Its definition is not valid.' : 'Its definition is waiting for your OK.' });
    }
    if (troubles.length === 0) return { ...outside, lamp: 'ok' };
    troubles.sort((a, b) => WORST.indexOf(a.lamp) - WORST.indexOf(b.lamp));
    return { ...outside, lamp: troubles[0].lamp, why: troubles.map(({ why }) => why).join(' ') };
  });
}

/** While the hub has not said how they are: the masts known before, or else those that have one of their own, with nothing claimed. */
export function notKnown(before: Outside[] = []): Outside[] {
  const masts = before.length > 0 ? before : Object.entries(MASTS).map(([key, { name }]) => ({ key, name, for: [] }));
  return masts.map(({ key, name, for: users }) => ({
    key,
    name,
    for: users,
    lamp: 'unknown',
    why: 'The hub has not said how this one is.',
    logins: [],
    busy: false,
  }));
}

/** How Connections itself is: like the worst of them. One that is not connected is no trouble. */
export function connectionsRoom(outside: Outside[]): Pick<Room, 'lamp' | 'why' | 'sign'> {
  const lamp =
    outside.length === 0
      ? 'ok'
      : worst(
          outside
            .map((o) => o.lamp)
            .filter((l) => l !== 'off')
            .concat('ok'),
        );
  if (lamp === 'unknown') return { lamp, why: 'The hub has not said how the connections are.', sign: '' };
  const connected = outside.filter((o) => o.lamp !== 'off').length;
  const sign = `${connected} of ${outside.length} connected`;
  const troubles = outside.filter((o) => o.lamp === 'fail' || o.lamp === 'warn');
  return troubles.length === 0 ? { lamp, sign } : { lamp, sign, why: `Needs you: ${troubles.map((o) => o.name).join(', ')}.` };
}

const EVERY = 60_000;
/** After no answer it asks again sooner. */
const AGAIN = 10_000;

/**
 * Asks how the connections are: at once, then every minute, and when the owner comes back to the page. `show` gets what the roof
 * looks like then. Gives the function that stops it.
 */
export function watchConnections(token: string, show: (outside: Outside[]) => void, failed: (error: unknown) => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let last: Outside[] = [];
  let stopped = false;
  let asking = false;
  async function ask() {
    clearTimeout(timer);
    if (stopped || asking || document.hidden) return; // coming back to the page asks again
    asking = true;
    let next = EVERY;
    try {
      last = outsideOf(await loadConnections(token));
      if (!stopped) show(last);
    } catch (error) {
      next = AGAIN;
      if (!stopped) {
        failed(error);
        show(notKnown(last));
      }
    }
    asking = false;
    if (!stopped) timer = setTimeout(() => void ask(), next);
  }
  const back = () => void ask();
  document.addEventListener('visibilitychange', back);
  void ask();
  return () => {
    stopped = true;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', back);
  };
}

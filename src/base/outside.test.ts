import { describe, expect, it } from 'vitest';
import type { ConnectionsStatus, Credential, Provider } from '../connections/api.ts';
import { nothingKnown } from './data.ts';
import { draw } from './draw.ts';
import { buildingOf } from './layout.ts';
import { MASTS } from './logos.ts';
import { connectionsRoom, notKnown, type Outside, outsideOf } from './outside.ts';
import { ROOMS } from './rooms.ts';
import { routesOf } from './routes.ts';

const now = Date.parse('2027-03-01T12:00:00Z');
const later = (days: number) => new Date(now + days * 86_400_000).toISOString();

const provider = (key: string, needs: Record<string, string | null>, more: Partial<Provider> = {}) =>
  ({
    key,
    name: key,
    state: 'READY',
    needs: Object.entries(needs).map(([service, credentialId]) => ({ service, scopes: [], credentialId })),
    ...more,
  }) as Provider;
const login = (id: string, key: string, services: string[], more: Partial<Credential> = {}) =>
  ({
    id,
    provider: key,
    name: id,
    status: 'CONNECTED',
    expiresAt: null,
    lastUsedAt: null,
    lastError: null,
    grants: services.map((service) => ({ service, missingScopes: [], extraScopes: [] })),
    ...more,
  }) as Credential;
const outside = (providers: Provider[], credentials: Credential[]) => outsideOf({ providers, credentials, problems: [] } satisfies ConnectionsStatus, now);
/** Strava with one login for activities. */
const strava = (more: Partial<Credential>, need: string | null = 'a') =>
  outside([provider('strava', { activities: need })], [login('a', 'strava', ['activities'], more)])[0];

describe('an outside service', () => {
  it('is fine when it is connected, and in use when that was minutes ago', () => {
    expect(strava({})).toMatchObject({ name: 'Strava', lamp: 'ok', for: ['activities'], busy: false });
    expect(strava({}).why).toBeUndefined();
    expect(strava({ lastUsedAt: later(-5 / 1440) }).busy).toBe(true);
    expect(strava({ lastUsedAt: later(-7 / 1440) }).busy).toBe(false);
  });

  it('needs the owner before its key expires, and is broken after', () => {
    expect(strava({ expiresAt: later(14.1) }).lamp).toBe('ok');
    expect(strava({ expiresAt: later(14) })).toMatchObject({ lamp: 'warn', why: 'Expires in 14 days: renew it.' });
    expect(strava({ expiresAt: later(0.5) })).toMatchObject({ lamp: 'warn', why: 'Expires within a day: renew it.' });
    expect(strava({ expiresAt: later(-1) })).toMatchObject({ lamp: 'fail', why: 'The key has expired: renew it.' });
  });

  it('needs the owner when something is missing', () => {
    expect(strava({ grants: [{ service: 'activities', missingScopes: ['read'], extraScopes: [] }] })).toMatchObject({
      lamp: 'warn',
      why: 'A permission is missing for activities.',
    });
    expect(strava({}, null)).toMatchObject({ lamp: 'warn', why: 'No login chosen yet for activities.' });
    const changed = provider('strava', { activities: 'a' }, { state: 'DEFINITION_CHANGED' });
    expect(outside([changed], [login('a', 'strava', ['activities'])])[0].lamp).toBe('warn');
  });

  it('says why it was refused, with a text from outside made safe', () => {
    expect(strava({ status: 'FAILING', lastError: '<b>no</b>' })).toMatchObject({ lamp: 'fail', why: 'Refused: &#60;b&#62;no&#60;/b&#62;' });
    expect(strava({ status: 'FAILING' }).lamp).toBe('fail');
  });

  it('is off when nothing is connected', () => {
    expect(strava({ status: 'NOT_CONNECTED' })).toMatchObject({ lamp: 'off', why: 'Not connected yet.' });
    expect(outside([provider('strava', { activities: null })], [])[0]).toMatchObject({ lamp: 'off', logins: [] });
  });

  it('is one mast with all its logins, as bad as the worst of them', () => {
    const gmail = (more: Partial<Credential>) =>
      outside([provider('gmail', { mail: 'in', notifier: 'out' })], [login('in', 'gmail', ['mail']), login('out', 'gmail', ['notifier'], more)]);
    expect(gmail({})).toHaveLength(1);
    expect(gmail({})[0]).toMatchObject({ lamp: 'ok', for: ['mail', 'notifier'] });
    expect(gmail({ status: 'FAILING' })[0]).toMatchObject({ lamp: 'fail', why: 'out: Refused: sign in again.' });
    expect(gmail({ status: 'NOT_CONNECTED' })[0]).toMatchObject({ lamp: 'warn', why: 'out: Not connected yet.' });
    expect(gmail({ status: 'NOT_CONNECTED', grants: [] })[0].lamp).toBe('ok');
  });
});

describe('the roof', () => {
  const many = (count: number): Outside[] =>
    outside(
      Array.from({ length: count }, (_, i) => provider(`service-${i}`, { sync: 'x' }, { name: i === 0 ? '<x>' : `Service ${i}` })),
      [],
    );
  const drawn = (list: Outside[]) => draw({ ...nothingKnown(), outside: list }, buildingOf(ROOMS));

  it('keeps the known services in their order, puts new ones after them, and leaves out what nobody needs', () => {
    const keys = outside(
      [
        provider('zeta', { sync: null }),
        provider('alpha', { sync: null }),
        provider('tmdb', { sync: null }),
        provider('idle', {}),
        provider('gmail', { mail: null }),
      ],
      [],
    );
    expect(keys.map((o) => o.key)).toEqual(['gmail', 'tmdb', 'alpha', 'zeta']);
  });

  it('claims nothing before the hub has answered, and keeps its masts when it stops answering', () => {
    expect(notKnown().map((o) => o.key)).toEqual(Object.keys(MASTS));
    expect(new Set(notKnown().map((o) => o.lamp))).toEqual(new Set(['unknown']));
    expect(notKnown([strava({ status: 'FAILING' })])).toMatchObject([{ key: 'strava', lamp: 'unknown', for: ['activities'], busy: false }]);
    expect(connectionsRoom(notKnown()).lamp).toBe('unknown');
  });

  it('gives any number of services a mast and a cable of their own', () => {
    for (const count of [0, 1, 2, 12, 13, 14, 20]) {
      const svg = drawn(many(count));
      expect(svg.match(/id="room-ext-/g) ?? []).toHaveLength(count);
      expect(svg.match(/id="lead-/g) ?? []).toHaveLength(count);
      expect(svg).not.toMatch(/undefined|NaN|<x>/);
    }
  });

  it('tells Connections about the worst, not about what is only not connected', () => {
    const [ok, off, warn, fail] = [strava({}), strava({ status: 'NOT_CONNECTED' }), strava({ expiresAt: later(2) }), strava({ status: 'FAILING' })];
    expect(connectionsRoom([ok, off])).toEqual({ lamp: 'ok', sign: '1 of 2 connected' });
    expect(connectionsRoom([ok, warn]).lamp).toBe('warn');
    expect(connectionsRoom([warn, fail, ok])).toMatchObject({ lamp: 'fail', why: 'Needs you: Strava, Strava.' });
  });

  it('has a route from a service only to those who have a gold wire', () => {
    const drive = outside([provider('google-drive', { files: 'd', health: 'd', bills: 'd' })], [login('d', 'google-drive', ['files'])]);
    const routes = routesOf({ ...nothingKnown(), outside: drive }, buildingOf(ROOMS)).filter((route) => route.kind === 'Credentials');
    expect(routes.map((route) => route.steps)).toEqual([['ext-google-drive', 'connections', 'files']]);
  });
});

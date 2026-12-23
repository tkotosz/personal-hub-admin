import type { Credential, Provider } from '../src/connections/api.ts';

// The outside services of the mock hub, all invented: most are fine, one key is about to expire, one login was refused and one service
// waits to be connected, so that every state can be seen.

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

type Login = Partial<Credential> & { name: string; services: string[] };
/** The key and name of each, the services that need it, and its logins: one for all of them unless said otherwise. */
type Service = [key: string, name: string, services: string[], logins?: Login[]];
const services = (): Service[] => [
  ['google-drive', 'Google Drive', ['files', 'sync'], [{ name: 'Drive', services: ['files', 'sync'], lastUsedAt: ago(1) }]],
  [
    'gmail',
    'Gmail',
    ['mail', 'notifier'],
    [
      { name: 'Reading mail', services: ['mail'], lastUsedAt: ago(2) },
      { name: 'Sending mail', services: ['notifier'], lastUsedAt: ago(190) },
    ],
  ],
  ['garmin', 'Garmin API key', ['activities', 'health'], [{ name: 'Watch', services: ['activities', 'health'], lastUsedAt: ago(14), expiresAt: inDays(4.5) }]],
  ['strava', 'Strava', ['activities']],
  [
    'ride-with-gps',
    'Ride with GPS',
    ['activities'],
    [{ name: 'Routes', services: ['activities'], lastUsedAt: ago(500), status: 'FAILING', lastError: 'invalid_grant: the token was revoked' }],
  ],
  ['youtube', 'YouTube', ['sync']],
  ['imdb', 'IMDb', ['sync']],
  ['myanimelist', 'MyAnimeList', ['sync']],
  ['steam', 'Steam', ['sync']],
  ['tmdb', 'TMDB', ['sync']],
  ['ncore', 'nCore', ['sync'], [{ name: 'nCore', services: ['sync'], lastUsedAt: ago(3) }]],
  ['goodreads', 'Goodreads', ['sync'], []],
  ['grafana', 'Grafana', ['journal']],
];
const loginsOf = ([key, name, users, logins]: Service) =>
  (logins ?? [{ name, services: users }]).map((login, i) => ({ id: `${key}-${i + 1}`, provider: key, ...login }));

const provider = (key: string, name: string, state: Provider['state'], needs: Provider['needs']): Provider => ({
  key, name, state, needs, kind: 'FIELDS', grant: null, problem: null, definition: null, offeredDefinition: null,
  definedBy: needs.map((n) => n.service), fields: [{ name: 'key', label: 'Key', secret: true }], expires: key === 'garmin',
});

export function connectionsStatus() {
  const outside = services();
  const credentials = outside.flatMap(loginsOf).map(({ services: users, ...login }): Credential => ({
    kind: 'FIELDS', clientId: null, status: 'CONNECTED', scopes: [], grantedScopes: [], account: null, fields: [], expiresAt: null,
    connectedAt: ago(100_000), lastUsedAt: ago(45), lastError: null, createdAt: ago(100_000), ...login,
    grants: users.map((service) => ({ service, missingScopes: [], extraScopes: [] })),
  }));
  const providers = outside.map(([key, name, users]) =>
    provider(key, name, 'READY', users.map((service) => ({
      service, scopes: [], credentialId: credentials.find((c) => c.provider === key && c.grants.some((g) => g.service === service))?.id ?? null,
    }))));
  return { providers: [...providers, provider('calendar', 'Calendar', 'DEFINITION_CHANGED', [])], credentials, problems: [] };
}

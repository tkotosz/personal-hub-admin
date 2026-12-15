import { graphql, type UserError } from '../api.ts';

/**
 * The connections service (personal-hub contract/connections.md): the owner's outside accounts
 * (a connection is a `Credential` in the API), the providers the services define, and what each
 * service needs. No secret ever comes back: the app sends a client secret or a key once, and
 * never sees a token.
 */
export type ProviderState = 'INVALID' | 'UNCONFIRMED' | 'DEFINITION_CHANGED' | 'READY';
export type CredentialStatus = 'NOT_CONNECTED' | 'CONNECTED' | 'FAILING';

export type Provider = {
  key: string;
  name: string | null;
  kind: 'OAUTH2' | 'FIELDS' | null;
  grant: 'AUTHORIZATION_CODE' | 'CLIENT_CREDENTIALS' | null;
  state: ProviderState;
  problem: string | null;
  definition: string | null;
  offeredDefinition: string | null;
  definedBy: string[];
  fields: { name: string; label: string; secret: boolean }[];
  expires: boolean;
  needs: { service: string; scopes: string[]; credentialId: string | null }[];
};

export type Credential = {
  id: string;
  provider: string;
  name: string;
  kind: 'OAUTH2' | 'FIELDS';
  /** The id of its client, the app at the provider (oauth2); the secret is never shown. */
  clientId: string | null;
  status: CredentialStatus;
  scopes: string[];
  grantedScopes: string[];
  account: string | null;
  fields: { name: string; value: string | null; secret: boolean; set: boolean }[];
  expiresAt: string | null;
  connectedAt: string | null;
  lastUsedAt: string | null;
  lastError: string | null;
  createdAt: string;
  grants: { service: string; missingScopes: string[]; extraScopes: string[] }[];
};

export type ConnectionsStatus = { providers: Provider[]; credentials: Credential[]; problems: string[] };

const PROVIDER =
  'key name kind grant state problem definition offeredDefinition definedBy fields { name label secret } expires needs { service scopes credentialId }';
const CREDENTIAL =
  'id provider name kind clientId status scopes grantedScopes account fields { name value secret set } expiresAt connectedAt lastUsedAt lastError createdAt grants { service missingScopes extraScopes }';
const ERRORS = 'userErrors { path code message }';

export async function loadConnections(token: string): Promise<ConnectionsStatus> {
  const data = await graphql<{ connectionsStatus: ConnectionsStatus }>(
    token,
    `query ConnectionsStatus { connectionsStatus { providers { ${PROVIDER} } credentials { ${CREDENTIAL} } problems } }`,
  );
  return data.connectionsStatus;
}

type ProviderPayload = { provider: Provider | null; userErrors: UserError[] };
type CredentialPayload = { credential: Credential | null; userErrors: UserError[] };

/** Replaces an oauth2 connection's client (the app at its provider); connect it again to use it. */
export async function setCredentialClient(token: string, id: string, clientId: string, clientSecret: string): Promise<CredentialPayload> {
  const data = await graphql<{ setCredentialClient: CredentialPayload }>(
    token,
    `mutation SetCredentialClient($input: SetCredentialClientInput!) { setCredentialClient(input: $input) { credential { ${CREDENTIAL} } ${ERRORS} } }`,
    { input: { id, clientId, clientSecret } },
  );
  return data.setCredentialClient;
}

export async function confirmProviderDefinition(token: string, provider: string): Promise<ProviderPayload> {
  const data = await graphql<{ confirmProviderDefinition: ProviderPayload }>(
    token,
    `mutation ConfirmProviderDefinition($input: ConfirmProviderDefinitionInput!) { confirmProviderDefinition(input: $input) { provider { ${PROVIDER} } ${ERRORS} } }`,
    { input: { provider } },
  );
  return data.confirmProviderDefinition;
}

/** A new connection; for oauth2 with its client (the app at the provider) and the scopes to ask for. */
export async function createCredential(
  token: string,
  provider: string,
  name: string,
  scopes: string[],
  client: { clientId: string; clientSecret: string } | null,
): Promise<CredentialPayload> {
  const data = await graphql<{ createCredential: CredentialPayload }>(
    token,
    `mutation CreateCredential($input: CreateCredentialInput!) { createCredential(input: $input) { credential { ${CREDENTIAL} } ${ERRORS} } }`,
    { input: { provider, name, scopes, ...(client ?? {}) } },
  );
  return data.createCredential;
}

type ConnectPayload = { credential: Credential | null; authorizeUrl: string | null; userErrors: UserError[] };

/** Starts a connect: the provider's login page to send the browser to, or connected already (client credentials). */
export async function connectCredential(token: string, id: string): Promise<ConnectPayload> {
  const data = await graphql<{ connectCredential: ConnectPayload }>(
    token,
    `mutation ConnectCredential($id: ID!) { connectCredential(id: $id) { credential { ${CREDENTIAL} } authorizeUrl ${ERRORS} } }`,
    { id },
  );
  return data.connectCredential;
}

export async function completeCredentialConnect(token: string, answer: ConnectAnswer): Promise<CredentialPayload> {
  const data = await graphql<{ completeCredentialConnect: CredentialPayload }>(
    token,
    `mutation CompleteCredentialConnect($input: CompleteCredentialConnectInput!) { completeCredentialConnect(input: $input) { credential { ${CREDENTIAL} } ${ERRORS} } }`,
    { input: answer },
  );
  return data.completeCredentialConnect;
}

export async function setCredentialFields(
  token: string,
  id: string,
  values: { name: string; value: string }[],
  expiresAt: string | null,
): Promise<CredentialPayload> {
  const data = await graphql<{ setCredentialFields: CredentialPayload }>(
    token,
    `mutation SetCredentialFields($input: SetCredentialFieldsInput!) { setCredentialFields(input: $input) { credential { ${CREDENTIAL} } ${ERRORS} } }`,
    { input: { id, values, expiresAt } },
  );
  return data.setCredentialFields;
}

export async function grantCredential(token: string, id: string, service: string): Promise<CredentialPayload> {
  const data = await graphql<{ grantCredential: CredentialPayload }>(
    token,
    `mutation GrantCredential($input: GrantCredentialInput!) { grantCredential(input: $input) { credential { ${CREDENTIAL} } ${ERRORS} } }`,
    { input: { id, service } },
  );
  return data.grantCredential;
}

export async function revokeCredentialGrant(token: string, id: string, service: string): Promise<CredentialPayload> {
  const data = await graphql<{ revokeCredentialGrant: CredentialPayload }>(
    token,
    `mutation RevokeCredentialGrant($input: RevokeCredentialGrantInput!) { revokeCredentialGrant(input: $input) { credential { ${CREDENTIAL} } ${ERRORS} } }`,
    { input: { id, service } },
  );
  return data.revokeCredentialGrant;
}

export async function disconnectCredential(token: string, id: string): Promise<CredentialPayload> {
  const data = await graphql<{ disconnectCredential: CredentialPayload }>(
    token,
    `mutation DisconnectCredential($id: ID!) { disconnectCredential(id: $id) { credential { ${CREDENTIAL} } ${ERRORS} } }`,
    { id },
  );
  return data.disconnectCredential;
}

export async function deleteCredential(token: string, id: string): Promise<{ deletedId: string | null; userErrors: UserError[] }> {
  const data = await graphql<{ deleteCredential: { deletedId: string | null; userErrors: UserError[] } }>(
    token,
    `mutation DeleteCredential($id: ID!) { deleteCredential(id: $id) { deletedId ${ERRORS} } }`,
    { id },
  );
  return data.deleteCredential;
}

/** What a provider sent the browser back with, for completeCredentialConnect. */
export type ConnectAnswer = { state: string; code: string; scope: string | null };

export const CONNECTIONS_CALLBACK_PATH = '/connections/callback';
const ANSWER = 'connections-connect-answer';

/**
 * Called first thing at start: on /connections/callback, keeps the provider's answer in this tab
 * and moves to the Connections screen, so a login that may happen first (a redirect to Dex) does
 * not lose it. connections checks the state itself (it keeps its hash); the app keeps nothing
 * between the connect and the callback.
 */
export function keepConnectionsCallback(): void {
  if (location.pathname !== CONNECTIONS_CALLBACK_PATH) return;
  sessionStorage.setItem(ANSWER, location.search);
  history.replaceState(null, '', '/connections');
}

/** The provider's answer, once; null when there is none. */
export function takeConnectionsCallback(): ConnectAnswer | { error: string } | null {
  const answer = sessionStorage.getItem(ANSWER);
  if (answer === null) return null;
  sessionStorage.removeItem(ANSWER);
  return readConnectAnswer(answer);
}

/** A callback's query string as the answer to complete the connect with, or the provider's refusal. */
export function readConnectAnswer(search: string): ConnectAnswer | { error: string } {
  const params = new URLSearchParams(search);
  const refused = params.get('error');
  if (refused !== null) {
    return { error: refused === 'access_denied' ? 'The connect was cancelled at the provider.' : `The provider answered: ${refused}` };
  }
  const state = params.get('state');
  const code = params.get('code');
  if (state === null || code === null) return { error: 'The provider sent no code back. Connect again.' };
  return { state, code, scope: params.get('scope') };
}

/**
 * A scope as Google Cloud's console shows it: one that is an address
 * (`https://www.googleapis.com/auth/drive`) without its scheme and host (`.../auth/drive`); any
 * other (`activity:write`) as it is. Only for showing: the API takes and gives the full scope.
 */
export function shortScope(scope: string): string {
  const match = /^https?:\/\/[^/]+\/(.+)$/.exec(scope);
  return match === null ? scope : `.../${match[1]}`;
}

/** Scopes as a short list to show, and the full ones for the hover text. */
export function scopeText(scopes: string[]): { text: string; title: string } {
  return { text: scopes.map(shortScope).join(', '), title: scopes.join(' ') };
}

/** The definition as the owner reads it: one `name: value` line per setting. */
export function definitionLines(json: string | null): string[] {
  if (json === null) return [];
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return [json];
  }
  if (typeof value !== 'object' || value === null) return [json];
  return Object.entries(value)
    .filter(([, v]) => v !== null && !(Array.isArray(v) && v.length === 0) && !(typeof v === 'object' && v !== null && Object.keys(v).length === 0))
    .map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
}

export const STATE_LABEL: Record<ProviderState, string> = {
  INVALID: 'Definition unusable',
  UNCONFIRMED: 'Not confirmed yet',
  DEFINITION_CHANGED: 'Definition changed',
  READY: 'Ready',
};

export const STATUS_LABEL: Record<CredentialStatus, string> = {
  NOT_CONNECTED: 'Not connected',
  CONNECTED: 'Connected',
  FAILING: 'Failing',
};

/**
 * Whether the connection holds every scope the service needs (connections refuses a grant that
 * lacks one): the scopes granted once connected, the ones asked for before.
 */
export function covers(credential: Pick<Credential, 'status' | 'scopes' | 'grantedScopes'>, needed: string[]): boolean {
  const held = credential.status === 'NOT_CONNECTED' ? credential.scopes : credential.grantedScopes;
  return needed.every((scope) => held.includes(scope));
}

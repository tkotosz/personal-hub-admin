import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useApi } from './useApi.ts';
import {
  completeCredentialConnect,
  confirmProviderDefinition,
  connectCredential,
  covers,
  createCredential,
  definitionLines,
  deleteCredential,
  disconnectCredential,
  grantCredential,
  loadConnections,
  revokeCredentialGrant,
  scopeText,
  setCredentialFields,
  setCredentialClient,
  STATE_LABEL,
  STATUS_LABEL,
  takeConnectionsCallback,
  type ConnectionsStatus,
  type Credential,
  type Provider,
} from './connections.ts';

type Props = { token: string; onSessionExpired: () => void };

const when = (iso: string | null) => (iso === null ? '' : new Date(iso).toLocaleString());
const day = (iso: string | null) => (iso === null ? '' : new Date(iso).toLocaleDateString());

/**
 * The owner's outside accounts (the connections service): what each service needs and which
 * connection it is granted; the connections (connect, enter a key, grant, disconnect, delete);
 * the providers (their client, their definition, a changed definition to confirm). Secrets go
 * in once and are never shown.
 */
export function ConnectionsScreen({ token, onSessionExpired }: Props) {
  const { busy, error, setError, run, succeeded } = useApi(onSessionExpired);
  const [status, setStatus] = useState<ConnectionsStatus | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const answered = useRef(false);

  const reload = useCallback(
    () =>
      run(async () => {
        setStatus(await loadConnections(token));
      }),
    [run, token],
  );

  useEffect(() => {
    // Back from a provider's login page: finish that connect first (once, even in StrictMode).
    if (answered.current) return;
    answered.current = true;
    const answer = takeConnectionsCallback();
    void (async () => {
      if (answer !== null && 'error' in answer) setError(answer.error);
      if (answer !== null && !('error' in answer)) {
        const result = await run(() => completeCredentialConnect(token, answer));
        if (succeeded(result) && result?.credential) setNotice(`${result.credential.name} is connected.`);
      }
      await reload();
    })();
  }, [reload, run, setError, succeeded, token]);

  const act = async (action: () => Promise<{ userErrors: { message: string; path: string[] | null; code: string }[] } | undefined>, done: string) => {
    setNotice(null);
    if (succeeded(await run(action))) {
      setNotice(done);
      await reload();
      return true;
    }
    return false;
  };

  const connect = async (credential: Credential) => {
    setNotice(null);
    const result = await run(() => connectCredential(token, credential.id));
    if (!succeeded(result) || result === undefined) return;
    if (result.authorizeUrl !== null) location.assign(result.authorizeUrl);
    else {
      setNotice(`${credential.name} is connected.`);
      await reload();
    }
  };

  const providers = status?.providers ?? [];
  const credentials = status?.credentials ?? [];
  const named = (id: string | null) => credentials.find((c) => c.id === id)?.name ?? null;
  // a provider whose definition is no use is a problem like the catalog's own
  const problems = [
    ...(status?.problems ?? []),
    ...providers.filter((p) => p.state === 'INVALID' && p.problem !== null).map((p) => `${p.key}: ${p.problem}`),
  ];
  const changed = providers.filter((p) => p.state === 'DEFINITION_CHANGED' && p.offeredDefinition !== null);

  return (
    <main className="content">
      <h1>Connections</h1>
      <p className="muted">
        Your outside accounts, granted to the services that need them. A secret goes in once and is never shown again; nothing is
        ever revoked at a provider from here (that would end every connection of the app there).
      </p>
      {notice !== null && <p className="ok" role="status">{notice}</p>}
      {error !== null && <p className="error" role="alert">{error}</p>}
      {status !== null && problems.length > 0 && (
        <section className="card" aria-label="Problems">
          <h2>Problems in the services' connections.yaml</h2>
          <ul>
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        </section>
      )}
      {changed.map((provider) => (
        <section key={provider.key} className="card" aria-label={`${provider.name ?? provider.key} definition changed`}>
          <h2>{provider.name ?? provider.key}: its definition changed</h2>
          <p className="muted">
            {provider.definedBy.join(', ') || 'A service'} now offers other settings for {provider.name ?? provider.key}. Until you confirm
            them, its connections keep using the ones you confirmed: check where the client secret and tokens would go.
          </p>
          <details open>
            <summary>In use</summary>
            <pre>{definitionLines(provider.definition).join('\n')}</pre>
          </details>
          <details open>
            <summary>Offered now</summary>
            <pre>{definitionLines(provider.offeredDefinition).join('\n')}</pre>
          </details>
          <div className="actions">
            <button
              className="primary"
              disabled={busy}
              onClick={() => void act(() => confirmProviderDefinition(token, provider.key), `The new definition of ${provider.name ?? provider.key} is in use.`)}
            >
              Confirm the new definition
            </button>
          </div>
        </section>
      ))}

      <section className="card" aria-label="Needs">
        <h2>What the services need</h2>
        {status === null ? (
          <p className="muted">Loading…</p>
        ) : providers.every((p) => p.needs.length === 0) ? (
          <p className="muted">No service needs an outside account.</p>
        ) : (
          <ul className="list">
            {providers.flatMap((provider) =>
              provider.needs.map((need) => (
                <li key={`${provider.key} ${need.service}`}>
                  <div className="message">
                    <strong>{need.service}</strong> needs <strong>{provider.name ?? provider.key}</strong>
                    {need.scopes.length > 0 && (
                      <span className="muted" title={scopeText(need.scopes).title}>
                        {' '}
                        ({scopeText(need.scopes).text})
                      </span>
                    )}
                    <span className={`badge ${need.credentialId === null ? 'connection-missing' : 'active'}`}>
                      {need.credentialId === null ? 'Nothing granted' : named(need.credentialId)}
                    </span>
                  </div>
                  <GrantPicker
                    provider={provider}
                    service={need.service}
                    credentials={credentials.filter((c) => c.provider === provider.key && covers(c, need.scopes))}
                    granted={need.credentialId}
                    busy={busy}
                    onGrant={(id) => void act(() => grantCredential(token, id, need.service), `Granted to ${need.service}.`)}
                  />
                </li>
              )),
            )}
          </ul>
        )}
      </section>

      <section className="card" aria-label="Connections">
        <h2>Connections</h2>
        {status !== null && credentials.length === 0 && <p className="muted">No connection yet.</p>}
        <ul className="list">
          {credentials.map((credential) => (
            <CredentialRow
              key={credential.id}
              credential={credential}
              provider={providers.find((p) => p.key === credential.provider)}
              busy={busy}
              onConnect={() => void connect(credential)}
              onFields={(values, expiresAt) =>
                act(() => setCredentialFields(token, credential.id, values, expiresAt), `${credential.name}: saved.`)
              }
              onClient={(clientId, secret) =>
                act(() => setCredentialClient(token, credential.id, clientId, secret), `${credential.name}: the client is replaced; connect it again to use it.`)
              }
              onRevoke={(service) => void act(() => revokeCredentialGrant(token, credential.id, service), `${service} no longer gets ${credential.name}.`)}
              onDisconnect={() => void act(() => disconnectCredential(token, credential.id), `${credential.name} is disconnected.`)}
              onDelete={() => void act(() => deleteCredential(token, credential.id), `${credential.name} is deleted.`)}
            />
          ))}
        </ul>
        {status !== null && (
          <NewCredential
            providers={providers.filter((p) => p.kind !== null && p.state !== 'INVALID')}
            busy={busy}
            onCreate={(provider, name, scopes, client) => act(() => createCredential(token, provider, name, scopes, client), `${name} is made: connect it next.`)}
          />
        )}
      </section>
    </main>
  );
}

/**
 * The connections a service could be granted: offered at once when it has none; behind "Change"
 * when it has one. Only connections with every scope it needs are listed.
 */
function GrantPicker(props: {
  provider: Provider;
  service: string;
  credentials: Credential[];
  granted: string | null;
  busy: boolean;
  onGrant: (id: string) => void;
}) {
  const others = props.credentials.filter((c) => c.id !== props.granted);
  const [choice, setChoice] = useState('');
  const [changing, setChanging] = useState(false);
  if (others.length === 0) return null;
  if (props.granted !== null && !changing) {
    return (
      <div className="actions">
        <button onClick={() => setChanging(true)}>Change</button>
      </div>
    );
  }
  return (
    <div className="actions">
      <select aria-label={`Connection for ${props.service}`} value={choice} onChange={(event) => setChoice(event.target.value)}>
        <option value="">Choose a connection…</option>
        {others.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      <button disabled={props.busy || choice === ''} onClick={() => props.onGrant(choice)}>
        Grant to {props.service}
      </button>
    </div>
  );
}

function CredentialRow(props: {
  credential: Credential;
  provider: Provider | undefined;
  busy: boolean;
  onConnect: () => void;
  onFields: (values: { name: string; value: string }[], expiresAt: string | null) => Promise<boolean>;
  onClient: (clientId: string, secret: string) => Promise<boolean>;
  onRevoke: (service: string) => void;
  onDisconnect: () => void;
  onDelete: () => void;
}) {
  const { credential, provider } = props;
  const [confirming, setConfirming] = useState<'disconnect' | 'delete' | null>(null);
  const [editing, setEditing] = useState(false);
  const [editingClient, setEditingClient] = useState(false);
  const scopes = credential.status === 'NOT_CONNECTED' ? credential.scopes : credential.grantedScopes;
  return (
    <li>
      <div className="message">
        <strong>{credential.name}</strong>
        <span className="muted"> {provider?.name ?? credential.provider}</span>
        <span className={`badge connection-${credential.status.toLowerCase().replace('_', '-')}`}>{STATUS_LABEL[credential.status]}</span>
        {credential.account !== null && <span className="muted"> as {credential.account}</span>}
        {credential.clientId !== null && <span className="muted"> · app {credential.clientId}</span>}
        {scopes.length > 0 && (
          <span className="muted" title={scopeText(scopes).title}>
            {' '}
            · {credential.status === 'NOT_CONNECTED' ? 'asks for' : 'scopes'}: {scopeText(scopes).text}
          </span>
        )}
        {credential.expiresAt !== null && <span className="muted"> · expires {day(credential.expiresAt)}</span>}
        {credential.lastUsedAt !== null && <span className="muted"> · last used {when(credential.lastUsedAt)}</span>}
        {credential.lastError !== null && <span className="error"> {credential.lastError}</span>}
        {provider?.state === 'DEFINITION_CHANGED' && <span className="badge provider-definition-changed">definition changed: confirm above</span>}
        {credential.fields.length > 0 && (
          <span className="muted">
            {' · '}
            {credential.fields.map((f) => `${f.name}: ${f.secret ? (f.set ? '••••' : 'not set') : (f.value ?? 'not set')}`).join(', ')}
          </span>
        )}
        {credential.grants.length > 0 && (
          <span className="grants">
            {credential.grants.map((grant) => (
              <span key={grant.service} className="badge">
                {grant.service}
                {grant.missingScopes.length > 0 && ` (lacks ${scopeText(grant.missingScopes).text})`}
                <button className="link" aria-label={`Revoke ${grant.service}`} disabled={props.busy} onClick={() => props.onRevoke(grant.service)}>
                  ×
                </button>
              </span>
            ))}
          </span>
        )}
      </div>
      <div className="actions">
        {credential.kind === 'OAUTH2' ? (
          <>
            <button className="primary" disabled={props.busy || credential.clientId === null} onClick={props.onConnect}>
              {credential.status === 'NOT_CONNECTED' ? 'Connect' : 'Reconnect'}
            </button>
            <button disabled={props.busy} onClick={() => setEditingClient(!editingClient)}>
              Replace the client
            </button>
          </>
        ) : (
          <button className="primary" disabled={props.busy} onClick={() => setEditing(!editing)}>
            {credential.status === 'NOT_CONNECTED' ? 'Enter values' : 'Replace values'}
          </button>
        )}
        {confirming === null ? (
          <>
            {credential.status !== 'NOT_CONNECTED' && (
              <button disabled={props.busy} onClick={() => setConfirming('disconnect')}>
                Disconnect
              </button>
            )}
            <button disabled={props.busy} onClick={() => setConfirming('delete')}>
              Delete
            </button>
          </>
        ) : (
          <>
            <button
              className="danger"
              disabled={props.busy}
              onClick={() => {
                setConfirming(null);
                if (confirming === 'delete') props.onDelete();
                else props.onDisconnect();
              }}
            >
              Really {confirming}
            </button>
            <button onClick={() => setConfirming(null)}>Keep</button>
          </>
        )}
      </div>
      {editingClient && (
        <ClientForm busy={props.busy} onSave={async (clientId, secret) => (await props.onClient(clientId, secret)) && setEditingClient(false)} />
      )}
      {editing && provider !== undefined && (
        <FieldsForm provider={provider} busy={props.busy} onSave={async (values, expiresAt) => (await props.onFields(values, expiresAt)) && setEditing(false)} />
      )}
    </li>
  );
}

function FieldsForm(props: {
  provider: Provider;
  busy: boolean;
  onSave: (values: { name: string; value: string }[], expiresAt: string | null) => Promise<unknown>;
}) {
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const values = props.provider.fields.map((f) => ({ name: f.name, value: String(form.get(f.name) ?? '') }));
    const expires = String(form.get('expiresAt') ?? '');
    void props.onSave(values, props.provider.expires && expires !== '' ? `${expires}T00:00:00.000Z` : null);
  };
  return (
    <form className="actions" onSubmit={submit}>
      {props.provider.fields.map((f) => (
        <label key={f.name}>
          {f.label} <input name={f.name} type={f.secret ? 'password' : 'text'} autoComplete="off" required />
        </label>
      ))}
      {props.provider.expires && (
        <label>
          Expires on <input name="expiresAt" type="date" required />
        </label>
      )}
      <button className="primary" disabled={props.busy}>
        Save
      </button>
    </form>
  );
}

function NewCredential(props: {
  providers: Provider[];
  busy: boolean;
  onCreate: (provider: string, name: string, scopes: string[], client: { clientId: string; clientSecret: string } | null) => Promise<boolean>;
}) {
  const [provider, setProvider] = useState('');
  const [name, setName] = useState('');
  const [scopes, setScopes] = useState('');
  const [client, setClient] = useState({ clientId: '', clientSecret: '' });
  const chosen = props.providers.find((p) => p.key === provider);
  const choose = (key: string) => {
    setProvider(key);
    const found = props.providers.find((p) => p.key === key);
    // offered: every scope the services ask of the provider (one connection can serve them all)
    setScopes([...new Set(found?.needs.flatMap((n) => n.scopes) ?? [])].join(' '));
    if (name === '' && found) setName(found.name ?? found.key);
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const list = chosen?.kind === 'OAUTH2' ? scopes.split(/[\s,]+/).filter((s) => s !== '') : [];
    if (await props.onCreate(provider, name.trim(), list, chosen?.kind === 'OAUTH2' ? client : null)) {
      setProvider('');
      setName('');
      setScopes('');
      setClient({ clientId: '', clientSecret: '' });
    }
  };
  if (props.providers.length === 0) return null;
  return (
    <form className="actions" aria-label="New connection" onSubmit={(event) => void submit(event)}>
      <select aria-label="Provider" value={provider} onChange={(event) => choose(event.target.value)} required>
        <option value="">New connection at…</option>
        {props.providers.map((p) => (
          <option key={p.key} value={p.key}>
            {p.name ?? p.key}
          </option>
        ))}
      </select>
      <input aria-label="Connection name" placeholder="Name" value={name} maxLength={80} onChange={(event) => setName(event.target.value)} required />
      {chosen?.kind === 'OAUTH2' && (
        <>
          <input aria-label="Scopes" placeholder="Scopes" value={scopes} onChange={(event) => setScopes(event.target.value)} />
          <input
            aria-label="Client id"
            placeholder="Client id (the app at the provider)"
            autoComplete="off"
            value={client.clientId}
            onChange={(event) => setClient({ ...client, clientId: event.target.value })}
            required
          />
          <input
            aria-label="Client secret"
            placeholder="Client secret"
            type="password"
            autoComplete="off"
            value={client.clientSecret}
            onChange={(event) => setClient({ ...client, clientSecret: event.target.value })}
            required
          />
        </>
      )}
      <button className="primary" disabled={props.busy || provider === '' || name.trim() === ''}>
        Make
      </button>
      {chosen !== undefined && chosen.definition !== null && (
        <details className="wide">
          <summary>{chosen.kind === 'OAUTH2' ? 'Where the client secret and tokens go' : 'What it asks for'}</summary>
          <pre>{definitionLines(chosen.definition).join('\n')}</pre>
        </details>
      )}
    </form>
  );
}

function ClientForm(props: { busy: boolean; onSave: (clientId: string, secret: string) => Promise<unknown> }) {
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void props.onSave(String(form.get('clientId') ?? ''), String(form.get('clientSecret') ?? ''));
  };
  return (
    <form className="actions" onSubmit={submit}>
      <label>
        Client id <input name="clientId" autoComplete="off" required />
      </label>
      <label>
        Client secret <input name="clientSecret" type="password" autoComplete="off" required />
      </label>
      <button className="primary" disabled={props.busy}>
        Save
      </button>
    </form>
  );
}

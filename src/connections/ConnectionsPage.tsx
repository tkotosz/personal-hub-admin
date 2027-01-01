import { when } from '@tkotosz/adventure-kit/words';
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { UserError } from '../api.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { Back, ErrorNote, Facts, PageHead, Pill, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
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
  setCredentialClient,
  setCredentialFields,
  STATUS_LABEL,
  takeConnectionsCallback,
  type ConnectionsStatus,
  type Credential,
  type CredentialStatus,
  type Provider,
} from './api.ts';

const TONE: Record<CredentialStatus, 'ok' | 'warn' | 'bad'> = { CONNECTED: 'ok', NOT_CONNECTED: 'warn', FAILING: 'bad' };
const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const providerName = (provider: Provider | undefined, key: string) => provider?.name ?? key;
const connectionLink = (id: string) => `/connections?connection=${encodeURIComponent(id)}`;

type Need = { provider: Provider; service: string; scopes: string[]; credentialId: string | null };
type Act = (action: () => Promise<{ userErrors: UserError[] } | undefined>, done: string) => Promise<boolean>;

/**
 * Connections: the owner's outside accounts, granted to the services that need them. The list
 * shows every connection and what each service needs (with the connection it is granted);
 * `?connection=<id>` opens one (connect, enter its values, its grants, disconnect, delete); `?new`
 * makes one. Secrets go in once and are never shown. A provider's login page answers at
 * /connections/callback, which the app keeps before anything else and finishes here.
 */
export function ConnectionsPage({ token, search, navigate, onSessionExpired }: PageProps) {
  const { busy, error, setError, run, succeeded } = useApi(onSessionExpired);
  const [status, setStatus] = useState<ConnectionsStatus | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [granting, setGranting] = useState<Need | null>(null);
  const answered = useRef(false);

  const reload = useCallback(() => run(async () => setStatus(await loadConnections(token))), [run, token]);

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

  const act: Act = async (action, done) => {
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

  const opened = search.get('connection');
  const providers = status?.providers ?? [];
  const credentials = status?.credentials ?? [];
  const messages = (
    <>
      <ErrorNote message={error} onRetry={status === null ? () => void reload() : undefined} />
      {notice !== null && (
        <p className="ok" role="status">
          {notice}
        </p>
      )}
    </>
  );

  if (opened !== null) {
    const credential = credentials.find((c) => c.id === opened);
    return (
      <>
        <Back to="/connections" label="Connections" navigate={navigate} />
        {status === null ? (
          <>{messages}{error === null && <p className="muted">Loading…</p>}</>
        ) : credential === undefined ? (
          <p className="muted">No connection with this id: it may have been deleted.</p>
        ) : (
          <ConnectionView
            credential={credential}
            provider={providers.find((p) => p.key === credential.provider)}
            token={token}
            busy={busy}
            act={act}
            messages={messages}
            onConnect={() => void connect(credential)}
            onDeleted={() => navigate('/connections')}
          />
        )}
      </>
    );
  }

  const needs: Need[] = providers.flatMap((provider) => provider.needs.map((n) => ({ provider, ...n })));
  // a provider whose definition is no use is a problem like the catalog's own
  const problems = [...(status?.problems ?? []), ...providers.filter((p) => p.state === 'INVALID' && p.problem !== null).map((p) => `${p.key}: ${p.problem}`)];
  const changed = providers.filter((p) => p.state === 'DEFINITION_CHANGED' && p.offeredDefinition !== null);
  const named = (id: string | null) => credentials.find((c) => c.id === id)?.name ?? null;

  return (
    <>
      <PageHead title="Connections" sub="Your outside accounts, granted to the services that need them.">
        <button className="btn primary" onClick={() => navigate('/connections?new')}>
          New connection
        </button>
      </PageHead>
      {messages}
      {problems.length > 0 && (
        <div className="card" aria-label="Problems">
          <b>Problems in the services' connections.yaml</b>
          <ul className="bad">
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        </div>
      )}
      {changed.map((provider) => (
        <div key={provider.key} className="card" aria-label={`${providerName(provider, provider.key)} definition changed`}>
          <b>{providerName(provider, provider.key)}: its definition changed</b>
          <p className="muted">
            {provider.definedBy.join(', ') || 'A service'} now offers other settings. Until you confirm them, its connections keep using the ones you confirmed: check
            where the client secret and tokens would go.
          </p>
          <details open>
            <summary>In use</summary>
            <pre className="code">{definitionLines(provider.definition).join('\n')}</pre>
          </details>
          <details open>
            <summary>Offered now</summary>
            <pre className="code">{definitionLines(provider.offeredDefinition).join('\n')}</pre>
          </details>
          <button
            className="btn primary"
            disabled={busy}
            onClick={() => void act(() => confirmProviderDefinition(token, provider.key), `The new definition of ${providerName(provider, provider.key)} is in use.`)}
          >
            Confirm the new definition
          </button>
        </div>
      ))}
      {status !== null && (
        <>
          <h2>Connections</h2>
          <div className="card list" aria-label="Connections">
            {credentials.length === 0 && <p className="muted empty">No connection yet.</p>}
            {credentials.map((c) => (
              <a
                key={c.id}
                className="r link"
                href={connectionLink(c.id)}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(connectionLink(c.id));
                }}
              >
                <div className="t">
                  <b>{c.name}</b>
                  <span className={c.lastError === null ? undefined : 'bad'}>
                    {c.lastError ??
                      [providerName(providers.find((p) => p.key === c.provider), c.provider), c.account, c.expiresAt === null ? null : `expires ${day(c.expiresAt)}`]
                        .filter(Boolean)
                        .join(' · ')}
                  </span>
                </div>
                <div className="end">
                  <Pill tone={TONE[c.status]}>{STATUS_LABEL[c.status].toLowerCase()}</Pill>
                </div>
              </a>
            ))}
          </div>
          <h2>What the services need</h2>
          <div className="card list" aria-label="Needs">
            {needs.length === 0 && <p className="muted empty">No service needs an outside account.</p>}
            {needs.map((need) => (
              <button key={`${need.provider.key} ${need.service}`} className="r link" onClick={() => setGranting(need)}>
                <div className="t">
                  <b>
                    {need.service} needs {providerName(need.provider, need.provider.key)}
                  </b>
                  {need.scopes.length > 0 && <span title={scopeText(need.scopes).title}>{scopeText(need.scopes).text}</span>}
                </div>
                <div className="end">{need.credentialId === null ? <Pill tone="bad">nothing granted</Pill> : named(need.credentialId)}</div>
              </button>
            ))}
          </div>
        </>
      )}
      {granting !== null && (
        <GrantSheet
          need={granting}
          credentials={credentials.filter((c) => c.provider === granting.provider.key && covers(c, granting.scopes))}
          busy={busy}
          onClose={() => setGranting(null)}
          onGrant={async (id) => {
            if (await act(() => grantCredential(token, id, granting.service), `Granted to ${granting.service}.`)) setGranting(null);
          }}
        />
      )}
      {search.has('new') && status !== null && (
        <NewConnection
          providers={providers.filter((p) => p.kind !== null && p.state !== 'INVALID')}
          busy={busy}
          error={error}
          onClose={() => navigate('/connections')}
          onCreate={async (provider, name, scopes, client) => {
            const result = await run(() => createCredential(token, provider, name, scopes, client));
            if (succeeded(result) && result?.credential) {
              await reload();
              navigate(connectionLink(result.credential.id));
              setNotice(`${name} is made: connect it next.`);
            }
          }}
        />
      )}
    </>
  );
}

/** Which connection a service gets: only those with every scope it needs are offered. */
function GrantSheet({ need, credentials, busy, onClose, onGrant }: { need: Need; credentials: Credential[]; busy: boolean; onClose: () => void; onGrant: (id: string) => void }) {
  const others = credentials.filter((c) => c.id !== need.credentialId);
  return (
    <Sheet title={`${need.service} needs ${providerName(need.provider, need.provider.key)}`} onClose={onClose}>
      {need.scopes.length > 0 && <p className="muted">With the scopes {scopeText(need.scopes).text}.</p>}
      <p>{need.credentialId === null ? 'Nothing is granted yet.' : `Granted now: ${credentials.find((c) => c.id === need.credentialId)?.name ?? 'a connection'}.`}</p>
      {others.length === 0 ? (
        <p className="muted">No other connection to {providerName(need.provider, need.provider.key)} has every scope it needs: make one with New connection.</p>
      ) : (
        <div className="list">
          {others.map((c) => (
            <div key={c.id} className="r">
              <div className="t">
                <b>{c.name}</b>
                <span>{c.account ?? STATUS_LABEL[c.status]}</span>
              </div>
              <div className="end">
                <button className="btn small primary" disabled={busy} onClick={() => onGrant(c.id)}>
                  Grant to {need.service}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Sheet>
  );
}

function ConnectionView(props: {
  credential: Credential;
  provider: Provider | undefined;
  token: string;
  busy: boolean;
  act: Act;
  messages: ReactNode;
  onConnect: () => void;
  onDeleted: () => void;
}) {
  const { credential, provider, token, busy, act } = props;
  const [sheet, setSheet] = useState<'fields' | 'client' | null>(null);
  const [confirming, setConfirming] = useState<'disconnect' | 'delete' | null>(null);
  const scopes = credential.status === 'NOT_CONNECTED' ? credential.scopes : credential.grantedScopes;

  return (
    <>
      <PageHead title={credential.name} sub={providerName(provider, credential.provider)}>
        {credential.kind === 'OAUTH2' ? (
          <button className="btn primary" disabled={busy || credential.clientId === null} onClick={props.onConnect}>
            {credential.status === 'NOT_CONNECTED' ? 'Connect' : 'Reconnect'}
          </button>
        ) : (
          <button className="btn primary" disabled={busy || provider === undefined} onClick={() => setSheet('fields')}>
            {credential.status === 'NOT_CONNECTED' ? 'Enter the values' : 'Replace the values'}
          </button>
        )}
      </PageHead>
      {props.messages}
      {provider?.state === 'DEFINITION_CHANGED' && (
        <p>
          <Pill tone="warn">definition changed</Pill> Confirm it on the Connections page.
        </p>
      )}
      <div className="card">
        <Facts
          facts={[
            ['Status', <Pill tone={TONE[credential.status]}>{STATUS_LABEL[credential.status].toLowerCase()}</Pill>],
            ['Last error', credential.lastError === null ? null : <span className="bad">{credential.lastError}</span>],
            ['Account', credential.account],
            ['App', credential.clientId],
            [credential.status === 'NOT_CONNECTED' ? 'Asks for' : 'Scopes', scopes.length === 0 ? null : <span title={scopeText(scopes).title}>{scopeText(scopes).text}</span>],
            ['Values', credential.fields.length === 0 ? null : credential.fields.map((f) => `${f.name}: ${f.secret ? (f.set ? '••••' : 'not set') : (f.value ?? 'not set')}`).join(', ')],
            ['Expires', credential.expiresAt === null ? null : day(credential.expiresAt)],
            ['Connected', credential.connectedAt === null ? null : when(credential.connectedAt)],
            ['Last used', credential.lastUsedAt === null ? null : when(credential.lastUsedAt)],
          ]}
        />
        {credential.kind === 'OAUTH2' && (
          <div className="opts">
            <button className="btn" disabled={busy} onClick={() => setSheet('client')}>
              Replace the client
            </button>
          </div>
        )}
      </div>
      <h2>Granted to</h2>
      <div className="card list" aria-label="Grants">
        {credential.grants.length === 0 && <p className="muted empty">No service gets this connection: grant it from what the services need.</p>}
        {credential.grants.map((grant) => (
          <div key={grant.service} className="r">
            <div className="t">
              <b>{grant.service}</b>
              {grant.missingScopes.length > 0 && <span className="bad">lacks {scopeText(grant.missingScopes).text}</span>}
            </div>
            <div className="end">
              <button
                className="btn small"
                disabled={busy}
                onClick={() => void act(() => revokeCredentialGrant(token, credential.id, grant.service), `${grant.service} no longer gets ${credential.name}.`)}
              >
                Revoke
              </button>
            </div>
          </div>
        ))}
      </div>
      <div className="opts">
        {credential.status !== 'NOT_CONNECTED' && (
          <button className="btn" onClick={() => setConfirming('disconnect')}>
            Disconnect
          </button>
        )}
        <button className="btn danger" onClick={() => setConfirming('delete')}>
          Delete
        </button>
      </div>
      {confirming !== null && (
        <div className="confirm" role="alert">
          {confirming === 'delete'
            ? `Delete ${credential.name}? The services it is granted to lose it.`
            : `Disconnect ${credential.name}? Its tokens are forgotten here; nothing is revoked at the provider.`}
          <button
            className="btn danger"
            disabled={busy}
            onClick={() => {
              setConfirming(null);
              if (confirming === 'delete') void act(() => deleteCredential(token, credential.id), `${credential.name} is deleted.`).then((ok) => ok && props.onDeleted());
              else void act(() => disconnectCredential(token, credential.id), `${credential.name} is disconnected.`);
            }}
          >
            Really {confirming}
          </button>
          <button className="btn quiet" onClick={() => setConfirming(null)}>
            Keep
          </button>
        </div>
      )}
      {sheet === 'fields' && provider !== undefined && (
        <Sheet title={`${credential.name}: its values`} onClose={() => setSheet(null)}>
          <FieldsForm
            provider={provider}
            busy={busy}
            onSave={async (values, expiresAt) => (await act(() => setCredentialFields(token, credential.id, values, expiresAt), `${credential.name}: saved.`)) && setSheet(null)}
          />
        </Sheet>
      )}
      {sheet === 'client' && (
        <Sheet title={`${credential.name}: its client`} onClose={() => setSheet(null)}>
          <p className="muted">The app at the provider. Connect again afterwards to use it.</p>
          <ClientForm
            busy={busy}
            onSave={async (clientId, secret) =>
              (await act(() => setCredentialClient(token, credential.id, clientId, secret), `${credential.name}: the client is replaced; connect it again to use it.`)) &&
              setSheet(null)
            }
          />
        </Sheet>
      )}
    </>
  );
}

function FieldsForm({ provider, busy, onSave }: { provider: Provider; busy: boolean; onSave: (values: { name: string; value: string }[], expiresAt: string | null) => Promise<unknown> }) {
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const values = provider.fields.map((f) => ({ name: f.name, value: String(form.get(f.name) ?? '') }));
    const expires = String(form.get('expiresAt') ?? '');
    void onSave(values, provider.expires && expires !== '' ? `${expires}T00:00:00.000Z` : null);
  };
  return (
    <form className="form" onSubmit={submit}>
      {provider.fields.map((f) => (
        <label key={f.name}>
          {f.label}
          <input name={f.name} type={f.secret ? 'password' : 'text'} autoComplete="off" required />
        </label>
      ))}
      {provider.expires && (
        <label>
          Expires on
          <input name="expiresAt" type="date" required />
        </label>
      )}
      <button className="btn primary" disabled={busy}>
        Save
      </button>
    </form>
  );
}

function ClientForm({ busy, onSave }: { busy: boolean; onSave: (clientId: string, secret: string) => Promise<unknown> }) {
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    void onSave(String(form.get('clientId') ?? ''), String(form.get('clientSecret') ?? ''));
  };
  return (
    <form className="form" onSubmit={submit}>
      <label>
        Client id
        <input name="clientId" autoComplete="off" required />
      </label>
      <label>
        Client secret
        <input name="clientSecret" type="password" autoComplete="off" required />
      </label>
      <button className="btn primary" disabled={busy}>
        Save
      </button>
    </form>
  );
}

function NewConnection(props: {
  providers: Provider[];
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onCreate: (provider: string, name: string, scopes: string[], client: { clientId: string; clientSecret: string } | null) => Promise<void>;
}) {
  const [provider, setProvider] = useState('');
  const [name, setName] = useState('');
  const [scopes, setScopes] = useState('');
  const [client, setClient] = useState({ clientId: '', clientSecret: '' });
  const chosen = props.providers.find((p) => p.key === provider);
  const oauth = chosen?.kind === 'OAUTH2';

  const choose = (key: string) => {
    setProvider(key);
    const found = props.providers.find((p) => p.key === key);
    // offered: every scope the services ask of the provider (one connection can serve them all)
    setScopes([...new Set(found?.needs.flatMap((n) => n.scopes) ?? [])].join(' '));
    if (name === '' && found) setName(found.name ?? found.key);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void props.onCreate(provider, name.trim(), oauth ? scopes.split(/[\s,]+/).filter((s) => s !== '') : [], oauth ? client : null);
  };

  return (
    <Sheet title="New connection" onClose={props.onClose}>
      <ErrorNote message={props.error} />
      {props.providers.length === 0 ? (
        <p className="muted">No provider is ready: the services' connections.yaml define them.</p>
      ) : (
        <form className="form" onSubmit={submit}>
          <label>
            At
            <select value={provider} onChange={(e) => choose(e.target.value)} required>
              <option value="">Choose a provider…</option>
              {props.providers.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.name ?? p.key}
                </option>
              ))}
            </select>
          </label>
          <label>
            Name
            <input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} required />
          </label>
          {oauth && (
            <>
              <label>
                Scopes
                <input value={scopes} onChange={(e) => setScopes(e.target.value)} />
              </label>
              <label>
                Client id (the app at the provider)
                <input autoComplete="off" value={client.clientId} onChange={(e) => setClient({ ...client, clientId: e.target.value })} required />
              </label>
              <label>
                Client secret
                <input type="password" autoComplete="off" value={client.clientSecret} onChange={(e) => setClient({ ...client, clientSecret: e.target.value })} required />
              </label>
            </>
          )}
          {chosen?.definition != null && (
            <details>
              <summary>{oauth ? 'Where the client secret and tokens go' : 'What it asks for'}</summary>
              <pre className="code">{definitionLines(chosen.definition).join('\n')}</pre>
            </details>
          )}
          <button className="btn primary" disabled={props.busy || provider === '' || name.trim() === ''}>
            Make
          </button>
        </form>
      )}
    </Sheet>
  );
}

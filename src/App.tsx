import { useEffect, useState } from 'react';
import { ErrorResponse, type User, type UserManager } from 'oidc-client-ts';
import { createUserManager, isUsable, isUserKey, loadConfig } from './auth.ts';
import { keepConnectionsCallback } from './connections/api.ts';
import { keepThisDeviceCurrent } from './notifications/api.ts';
import { adminRoute } from './search/api.ts';
import { Shell } from './shell/Shell.tsx';
import { forgetEditor } from './wornways/api.ts';

type State =
  | { kind: 'loading' }
  | { kind: 'signed-out'; users: UserManager }
  | { kind: 'signed-in'; users: UserManager; user: User }
  | { kind: 'failed'; message: string };

/**
 * When this tab last tried a silent login (prompt=none). A tab tries at most once a minute,
 * so it can never loop between the app and Dex; otherwise it shows "Log in".
 */
const LAST_SILENT_LOGIN = 'last-silent-login';
const SILENT_LOGIN_PAUSE_MS = 60_000;

function silentLoginAllowed(): boolean {
  const last = Number(sessionStorage.getItem(LAST_SILENT_LOGIN) ?? 0);
  return Date.now() - last > SILENT_LOGIN_PAUSE_MS;
}

/** Where the tab was before a login sent it to Dex, so it comes back there instead of to Home. */
const RETURN_TO = 'return-to';

function rememberPlace() {
  if (location.pathname !== '/callback') sessionStorage.setItem(RETURN_TO, location.pathname + location.search);
}

function returnPlace(): string {
  const place = sessionStorage.getItem(RETURN_TO) ?? '/';
  sessionStorage.removeItem(RETURN_TO);
  return place.startsWith('/') && !place.startsWith('//') ? place : '/';
}

/** Asks Dex whether you are still logged in, without a screen; Dex answers at /callback. */
async function silentLogin(users: UserManager): Promise<void> {
  sessionStorage.setItem(LAST_SILENT_LOGIN, String(Date.now()));
  rememberPlace();
  await users.signinRedirect({ prompt: 'none' });
}

/**
 * Login gate. Tokens are shared by all tabs (localStorage), so a new tab is usually logged in at
 * once. Without usable tokens the tab asks Dex silently whether you are still logged in (Dex keeps
 * a login session); only when it says no does the "Log in" button appear.
 */
export function App() {
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    (async () => {
      // A provider's answer for a connection, kept before a login may send the tab to Dex.
      keepConnectionsCallback();
      // a link in the contract's short form (from a notification or a search hit) opens its page's own address
      const route = adminRoute(location.pathname);
      if (route !== location.pathname && location.search === '') history.replaceState(null, '', route);
      const users = createUserManager(await loadConfig());
      if (location.pathname === '/callback') {
        try {
          await users.signinRedirectCallback();
        } catch (error) {
          // Dex's answer to a silent login when it has no session: show "Log in".
          if (!(error instanceof ErrorResponse && error.error === 'login_required')) throw error;
        }
        history.replaceState(null, '', returnPlace());
      }

      /** Shows whatever tokens are stored now: a renewal or logout may come from another tab. */
      const showStoredUser = async () => {
        const user = await users.getUser();
        setState(isUsable(user) ? { kind: 'signed-in', users, user } : { kind: 'signed-out', users });
      };
      users.events.addUserLoaded((user) => setState({ kind: 'signed-in', users, user }));
      addEventListener('storage', (event) => {
        if (isUserKey(event.key)) void showStoredUser();
      });
      // Two tabs may renew at once and the refresh token changes on every use, so the slower tab's
      // renewal fails; it then uses the tokens the faster tab stored, if they are fine.
      users.events.addSilentRenewError(() => void showStoredUser());

      const user = await users.getUser();
      if (isUsable(user)) setState({ kind: 'signed-in', users, user });
      else if (silentLoginAllowed()) await silentLogin(users);
      else setState({ kind: 'signed-out', users });
    })().catch((error: unknown) => setState({ kind: 'failed', message: String(error) }));
  }, []);

  // This device's push subscription kept registered with the notifier (the service worker can't
  // call the API): a changed subscription or a reinstall registers again, quietly.
  const signedInToken = state.kind === 'signed-in' ? state.user.access_token : null;
  useEffect(() => {
    if (signedInToken !== null) void keepThisDeviceCurrent(signedInToken).catch(() => undefined);
  }, [signedInToken]);

  switch (state.kind) {
    case 'loading':
      return <main className="centered muted">Loading…</main>;
    case 'failed':
      return (
        <main className="centered">
          <p className="error">Could not start: {state.message}</p>
          <a href="/">Try again</a>
        </main>
      );
    case 'signed-out':
      return (
        <main className="centered">
          <h1>
            <span className="logo">◆</span> Personal Hub
          </h1>
          <button
            className="btn primary"
            onClick={() => {
              rememberPlace();
              void state.users.signinRedirect();
            }}
          >
            Log in
          </button>
        </main>
      );
    case 'signed-in': {
      const users = state.users;
      return (
        <Shell
          token={state.user.access_token}
          profile={state.user.profile}
          // Ends the Dex session and removes the shared tokens, so every tab is logged out. The tracks the
          // video editor kept go too.
          onSignOut={() => void forgetEditor().catch(() => undefined).then(() => users.signoutRedirect())}
          // The gateway no longer accepts the token (401): fresh tokens through Dex's session, or
          // "Log in" when a silent login was just tried.
          onSessionExpired={() =>
            void (async () => {
              await users.removeUser();
              if (silentLoginAllowed()) await silentLogin(users);
              else setState({ kind: 'signed-out', users });
            })()
          }
        />
      );
    }
  }
}

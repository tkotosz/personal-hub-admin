import { useEffect, useState } from 'react';
import { ErrorResponse, type User, type UserManager } from 'oidc-client-ts';
import { createUserManager, isUsable, isUserKey, loadConfig, type AppConfig } from './auth.ts';
import { ActivitiesScreen } from './ActivitiesScreen.tsx';
import { AutomationsScreen } from './AutomationsScreen.tsx';
import { keepConnectionsCallback } from './connections.ts';
import { ConnectionsScreen } from './ConnectionsScreen.tsx';
import { keepThisDeviceCurrent } from './notifications.ts';
import { MailScreen } from './MailScreen.tsx';
import { NotificationsScreen } from './NotificationsScreen.tsx';
import { MattersScreen } from './MattersScreen.tsx';
import { MediaScreen } from './MediaScreen.tsx';
import { FilesScreen } from './FilesScreen.tsx';
import { GreetingsScreen } from './GreetingsScreen.tsx';
import { adminRoute } from './search.ts';
import { SearchScreen } from './SearchScreen.tsx';
import { ShareScreen } from './ShareScreen.tsx';
import { SharesScreen } from './SharesScreen.tsx';
import { VideosScreen } from './VideosScreen.tsx';

type State =
  | { kind: 'loading' }
  | { kind: 'signed-out'; users: UserManager }
  | { kind: 'signed-in'; users: UserManager; user: User; config: AppConfig }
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

/**
 * Where the tab was before a login sent it to Dex (a link to a file, for example), so it comes
 * back there instead of to the start page.
 */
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
 * The screens, by address: `/matters…` the matters (life admin), `/activities` the activities,
 * `/videos` Wornways videos, `/media` what was watched, read and played, `/browse` files, `/shares` the public links, `/search` one search
 * across every service, `/notifications` the notifier, `/connections` the outside accounts
 * (connections), `/automations` the rules and their runs (automations), `/mail` the owner's Gmail
 * as the hub sees it (mail), `/share/<id>` something shared from
 * Android's share sheet, anything else the greetings. A link in the contract's short form
 * (`/activities/<id>`, from a search result or a notification) is first made into the screen's
 * own address (`adminRoute`).
 */
type Screen =
  | 'greetings'
  | 'matters'
  | 'activities'
  | 'videos'
  | 'media'
  | 'files'
  | 'shares'
  | 'search'
  | 'notifications'
  | 'connections'
  | 'automations'
  | 'mail'
  | 'share';
const SCREENS: { screen: Screen; path: string; label: string }[] = [
  { screen: 'greetings', path: '/', label: 'Greetings' },
  { screen: 'matters', path: '/matters', label: 'Matters' },
  { screen: 'activities', path: '/activities', label: 'Activities' },
  { screen: 'videos', path: '/videos', label: 'Videos' },
  { screen: 'media', path: '/media', label: 'Media' },
  { screen: 'files', path: '/browse', label: 'Files' },
  { screen: 'shares', path: '/shares', label: 'Shares' },
  { screen: 'search', path: '/search', label: 'Search' },
  { screen: 'notifications', path: '/notifications', label: 'Notifications' },
  { screen: 'connections', path: '/connections', label: 'Connections' },
  { screen: 'automations', path: '/automations', label: 'Automations' },
  { screen: 'mail', path: '/mail', label: 'Mail' },
];
const screenAt = (path: string): Screen =>
  path === '/matters' || path.startsWith('/matters/')
    ? 'matters'
    : path.startsWith('/share/')
      ? 'share'
      : (SCREENS.find((s) => s.path !== '/' && s.path === path)?.screen ?? 'greetings');

/**
 * Login gate. Tokens are shared by all tabs (localStorage), so a new tab is usually logged in
 * at once. Without usable tokens the tab asks Dex silently whether you are still logged in
 * (Dex keeps a login session); only when it says no does the "Log in" button appear.
 */
export function App() {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [screen, setScreen] = useState<Screen>(() => screenAt(location.pathname));
  // a new search from the top bar opens the search screen anew, with the words from the address
  const [searchKey, setSearchKey] = useState(0);
  const [path, setPath] = useState(location.pathname);
  // the query string, for the screens whose pages are in it (automations: ?rule=, ?run=)
  const [search, setSearch] = useState(location.search);
  /** Shows the screen of the address the tab is at now. */
  const showPlace = () => {
    setPath(location.pathname);
    setSearch(location.search);
    setScreen(screenAt(location.pathname));
  };
  /** Goes to another address of the app without loading it again. */
  const navigate = (to: string) => {
    history.pushState(null, '', to);
    showPlace();
    scrollTo(0, 0);
  };

  useEffect(() => {
    const onBack = () => showPlace();
    addEventListener('popstate', onBack);
    return () => removeEventListener('popstate', onBack);
  }, []);

  useEffect(() => {
    (async () => {
      // A provider's answer for a connection (connections), kept before a login may send the tab
      // to Dex.
      keepConnectionsCallback();
      // a link in the contract's short form opens its screen's own address
      const route = adminRoute(location.pathname);
      if (route !== location.pathname && location.search === '') history.replaceState(null, '', route);
      showPlace();
      const config = await loadConfig();
      const users = createUserManager(config);
      if (location.pathname === '/callback') {
        try {
          await users.signinRedirectCallback();
        } catch (error) {
          // Dex's answer to a silent login when it has no session: show "Log in".
          if (!(error instanceof ErrorResponse && error.error === 'login_required')) throw error;
        }
        history.replaceState(null, '', returnPlace());
        showPlace();
      }

      /** Shows whatever tokens are stored now: a renewal or logout may come from another tab. */
      const showStoredUser = async () => {
        const user = await users.getUser();
        setState(isUsable(user) ? { kind: 'signed-in', users, user, config } : { kind: 'signed-out', users });
      };
      // This tab renewed the tokens.
      users.events.addUserLoaded((user) => setState({ kind: 'signed-in', users, user, config }));
      // Another tab renewed the tokens, or logged out.
      addEventListener('storage', (event) => {
        if (isUserKey(event.key)) void showStoredUser();
      });
      // Two tabs may renew at once, and the refresh token changes on every use, so the slower
      // tab's renewal fails. It then uses the tokens the faster tab stored, if they are fine.
      users.events.addSilentRenewError(() => void showStoredUser());

      const user = await users.getUser();
      if (isUsable(user)) {
        setState({ kind: 'signed-in', users, user, config });
      } else if (silentLoginAllowed()) {
        await silentLogin(users);
      } else {
        setState({ kind: 'signed-out', users });
      }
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
      return <main className="centered">Loading…</main>;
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
          <h1>personal-hub</h1>
          <button
            className="primary"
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
      // Ends the Dex session and removes the shared tokens, so every tab is logged out;
      // Dex then sends the browser back to the app's start page.
      const signOut = () => void state.users.signoutRedirect();
      // The gateway no longer accepts the token (401): get fresh tokens through Dex's session,
      // or show "Log in" when a silent login was just tried.
      const sessionExpired = () =>
        void (async () => {
          await state.users.removeUser();
          if (silentLoginAllowed()) await silentLogin(state.users);
          else setState({ kind: 'signed-out', users: state.users });
        })();
      return (
        <>
          <header className="topbar">
            <strong>personal-hub</strong>
            <nav className="screens">
              {SCREENS.map((s) => (
                <a
                  key={s.screen}
                  href={s.path}
                  aria-current={screen === s.screen ? 'page' : undefined}
                  onClick={(event) => {
                    event.preventDefault();
                    navigate(s.path);
                  }}
                >
                  {s.label}
                </a>
              ))}
            </nav>
            <form
              className="search"
              role="search"
              onSubmit={(event) => {
                event.preventDefault();
                const words = new FormData(event.currentTarget).get('q');
                navigate(`/search?q=${encodeURIComponent(typeof words === 'string' ? words : '')}`);
                setSearchKey((n) => n + 1);
              }}
            >
              <input name="q" type="search" aria-label="Search everything" placeholder="Search…" />
            </form>
            <span className="muted">{state.user.profile.email}</span>
            <button onClick={signOut}>Log out</button>
          </header>
          {screen === 'matters' ? (
            <MattersScreen token={state.user.access_token} path={path} onSessionExpired={sessionExpired} navigate={navigate} />
          ) : screen === 'share' ? (
            <ShareScreen token={state.user.access_token} id={path.slice('/share/'.length)} onSessionExpired={sessionExpired} navigate={navigate} />
          ) : screen === 'activities' ? (
            <ActivitiesScreen token={state.user.access_token} onSessionExpired={sessionExpired} />
          ) : screen === 'videos' ? (
            <VideosScreen token={state.user.access_token} onSessionExpired={sessionExpired} />
          ) : screen === 'media' ? (
            <MediaScreen token={state.user.access_token} onSessionExpired={sessionExpired} />
          ) : screen === 'files' ? (
            <FilesScreen token={state.user.access_token} onSessionExpired={sessionExpired} />
          ) : screen === 'shares' ? (
            <SharesScreen token={state.user.access_token} onSessionExpired={sessionExpired} />
          ) : screen === 'search' ? (
            <SearchScreen key={searchKey} token={state.user.access_token} onSessionExpired={sessionExpired} />
          ) : screen === 'notifications' ? (
            <NotificationsScreen token={state.user.access_token} onSessionExpired={sessionExpired} />
          ) : screen === 'mail' ? (
            <MailScreen token={state.user.access_token} onSessionExpired={sessionExpired} />
          ) : screen === 'connections' ? (
            <ConnectionsScreen token={state.user.access_token} onSessionExpired={sessionExpired} />
          ) : screen === 'automations' ? (
            <AutomationsScreen token={state.user.access_token} search={search} onSessionExpired={sessionExpired} navigate={navigate} />
          ) : (
            <GreetingsScreen token={state.user.access_token} onSessionExpired={sessionExpired} />
          )}
        </>
      );
    }
  }
}

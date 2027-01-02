import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { decisionRoute } from '../decisions/api.ts';
import { DecisionPages } from '../decisions/DecisionPages.tsx';
import { graphql, SessionExpired } from '../api.ts';
import { AvailableContext, loadAvailable, type Available } from '../available.ts';
import { ActivitiesPage } from '../activities/ActivitiesPage.tsx';
import { AdventuresPage } from '../adventures/AdventuresPage.tsx';
import { AutomationsPage } from '../automations/AutomationsPage.tsx';
import { ReminderPages } from '../automations/ReminderPages.tsx';
import { RemindersPage } from '../automations/RemindersPage.tsx';
import { reminderRoute } from '../automations/reminders.ts';
import { MemoryPages } from '../brain/MemoryPages.tsx';
import { AgentsPage } from '../brain/AgentsPage.tsx';
import { firstName } from '../brain/makers.ts';
import { OwnerName } from '../brain/MindLabel.tsx';
import { BillsPage } from '../bills/BillsPage.tsx';
import { ConnectionsPage } from '../connections/ConnectionsPage.tsx';
import { SourcesPage } from '../sync/SourcesPage.tsx';
import { JournalPage } from '../journal/JournalPage.tsx';
import { FilesPage } from '../files/FilesPage.tsx';
import { FoodPage, isFoodPath } from '../food/FoodPage.tsx';
import { HealthPage, isHealthPath } from '../health/HealthPage.tsx';
import { Home } from '../home/Home.tsx';
import { IdeasPage } from '../ideas/IdeasPage.tsx';
import { InventoryPage } from '../inventory/InventoryPage.tsx';
import { KitsPage } from '../kits/KitsPage.tsx';
import { MailPage } from '../mail/MailPage.tsx';
import { isOnMap } from '../mapPage/addresses.ts';
import { MapPage } from '../mapPage/MapPage.tsx';
import { movedTo } from '../mapPage/moved.ts';
import { MediaPage } from '../media/MediaPage.tsx';
import { bell } from '../ui/bell.tsx';
import { NotificationsPage } from '../notifications/NotificationsPage.tsx';
import { OrdersPage } from '../orders/OrdersPage.tsx';
import { PhotosPage } from '../photos/PhotosPage.tsx';
import { SearchPage } from '../search/SearchPage.tsx';
import { ShareScreen } from '../share/ShareScreen.tsx';
import { SharesPage } from '../shares/SharesPage.tsx';
import { ErrorNote } from '../ui/parts.tsx';
import { VideosPage } from '../videos/VideosPage.tsx';
import { WeatherPage } from '../weather/WeatherPage.tsx';
import { AppsPage } from './AppsPage.tsx';
import { NotFound } from './NotFound.tsx';
import { QuickAdd } from './QuickAdd.tsx';

const MorningPage = lazy(() => import('../morning/MorningPage.tsx'));
const SortingPage = lazy(() => import('../mail/sort/SortingPage.tsx'));
const DecisionsPage = lazy(() => import('../decisions/DecisionsPage.tsx'));
const SeasonPage = lazy(() => import('../anime/SeasonPage.tsx'));
const LunchPage = lazy(() => import('../lunch/LunchPage.tsx'));
const BasePage = lazy(() => import('../base/BasePage.tsx'));
// they bring the pages' own styles
const TripPages = lazy(() => import('../plans/trip/TripPages.tsx'));
const TodayPage = lazy(() => import('../plans/road/TodayPage.tsx'));
const TrailPage = lazy(() => import('../trails/TrailPage.tsx'));
const LakesPage = lazy(() => import('../lakes/LakesPage.tsx'));
const LakePage = lazy(() => import('../lakes/LakePage.tsx'));
const WornwaysPage = lazy(() => import('../wornways/WornwaysPage.tsx'));
// on its own: it brings the barcode library
const CouponPages = lazy(() => import('../brain/CouponPages.tsx'));

type Props = {
  token: string;
  profile: { email?: string; name?: string; preferred_username?: string };
  onSignOut: () => void;
  onSessionExpired: () => void;
};

/** What every page gets: the token, its address, and how to go elsewhere. */
export type PageProps = {
  token: string;
  path: string;
  search: URLSearchParams;
  navigate: (to: string) => void;
  onSessionExpired: () => void;
};

/** Pages outside the shell, full screen, each with a close button that leads back to Home (Wornways: to where it was opened). */
const FULL_SCREEN = ['/morning', '/mail/sort', '/lunch', '/base', '/wornways'];

/** When the owner last opened Notifications: newer ones light the tab's dot. */
const SEEN = 'notifications.seen';

/** The address the browser is at; one that has moved is replaced there by the new one. */
function address(): Location {
  const moved = movedTo(location.pathname, new URLSearchParams(location.search));
  if (moved !== null) history.replaceState(history.state, '', moved);
  return location;
}

/**
 * The shell: a top bar (the app's name, the account menu), the page of the address, and five
 * places: Home, Search, + (Quick add), Notifications, Apps. Under 700 px wide they are a tab bar at
 * the bottom; wider, a rail on the left (styles.css). Page addresses are stable, so links
 * from notifications and search keep working.
 */
export function Shell({ token, profile, onSignOut, onSessionExpired }: Props) {
  const [available, setAvailable] = useState<Available | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [path, setPath] = useState(() => address().pathname);
  const [search, setSearch] = useState(() => address().search);
  const [adding, setAdding] = useState(false);
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const [unseen, setUnseen] = useState(false);

  // The pages and widgets keep this one function, whatever App renders.
  const expired = useRef(onSessionExpired);
  expired.current = onSessionExpired;
  const sessionExpired = useCallback(() => expired.current(), []);

  const navigate = useCallback((to: string) => {
    if (to === '/' && FULL_SCREEN.includes(location.pathname)) {
      if (history.state?.from === '/') return history.back();
      history.replaceState(null, '', to);
    } else if (history.state?.isOver) {
      // from what lies over a page (useOver): its step would lead back to the page without it
      history.replaceState({ from: location.pathname }, '', to);
    } else {
      history.pushState({ from: location.pathname }, '', to);
    }
    setPath(address().pathname);
    setSearch(location.search);
    setMenu(false);
    scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const onBack = () => {
      setPath(address().pathname);
      setSearch(location.search);
    };
    addEventListener('popstate', onBack);
    return () => removeEventListener('popstate', onBack);
  }, []);

  const loadFields = useCallback(() => {
    setFailure(null);
    loadAvailable(token)
      .then(setAvailable)
      .catch((error: unknown) => {
        if (error instanceof SessionExpired) sessionExpired();
        else setFailure(error instanceof Error ? error.message : String(error));
      });
  }, [token, sessionExpired]);
  useEffect(loadFields, [loadFields]);

  // The Notifications dot: a notification newer than the last visit to Notifications.
  const notifier = available?.queries.has('notifications') ?? false;
  useEffect(() => {
    if (path === '/notifications') {
      localStorage.setItem(SEEN, new Date().toISOString());
      setUnseen(false);
      return;
    }
    if (!notifier) return;
    const check = () =>
      void graphql<{ notifications: { nodes: { requestedAt: string }[] } }>(token, 'query LatestNotification { notifications(first: 1) { nodes { requestedAt } } }')
        .then(({ notifications }) => {
          const latest = notifications.nodes[0]?.requestedAt;
          setUnseen(latest !== undefined && latest > (localStorage.getItem(SEEN) ?? ''));
        })
        .catch(() => undefined);
    check();
    const onVisible = () => document.visibilityState === 'visible' && check();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [path, notifier, token]);

  // the same one until the address changes, so that a page can keep what it made of it
  const query = useMemo(() => new URLSearchParams(search), [search]);

  if (available === null) {
    return (
      <main className="centered">
        {failure === null ? <span className="muted">Loading…</span> : <ErrorNote message={`Could not reach the hub: ${failure}`} onRetry={loadFields} />}
      </main>
    );
  }

  const page: PageProps = { token, path, search: query, navigate, onSessionExpired: sessionExpired };
  if (path === '/morning') {
    return (
      <AvailableContext.Provider value={available}>
        <Suspense fallback={<p>Loading Daybreak…</p>}><MorningPage {...page} /></Suspense>
      </AvailableContext.Provider>
    );
  }
  if (path === '/mail/sort') {
    return (
      <AvailableContext.Provider value={available}>
        <Suspense fallback={<main className="centered muted">Loading nilmail…</main>}>
          <SortingPage {...page} email={profile.email ?? ''} />
        </Suspense>
      </AvailableContext.Provider>
    );
  }
  if (path === '/lunch') {
    return (
      <AvailableContext.Provider value={available}>
        <Suspense fallback={<main className="centered muted">Loading Tálválogató…</main>}><LunchPage {...page} /></Suspense>
      </AvailableContext.Provider>
    );
  }
  if (path === '/base') {
    return (
      <AvailableContext.Provider value={available}>
        <Suspense fallback={<main className="centered muted">Loading Base…</main>}><BasePage {...page} /></Suspense>
      </AvailableContext.Provider>
    );
  }
  if (path === '/wornways') {
    return (
      <AvailableContext.Provider value={available}>
        <Suspense fallback={<main className="centered muted">Loading Wornways…</main>}><WornwaysPage {...page} /></Suspense>
      </AvailableContext.Provider>
    );
  }
  const [, trip, planDay] = /^\/trips\/([^/]+)(?:\/day\/(\d+))?$/.exec(path) ?? [];
  if (trip !== undefined) {
    return (
      <AvailableContext.Provider value={available}>
        <Suspense fallback={<main className="centered muted">Loading the trip…</main>}><TripPages key={trip} {...page} id={decodeURIComponent(trip)} number={planDay === undefined ? null : Number(planDay)} /></Suspense>
      </AvailableContext.Provider>
    );
  }
  const onRoad = /^\/trips\/([^/]+)\/today$/.exec(path)?.[1];
  if (onRoad !== undefined) {
    return (
      <AvailableContext.Provider value={available}>
        <Suspense fallback={<main className="centered muted">Loading today…</main>}><TodayPage key={onRoad} {...page} id={decodeURIComponent(onRoad)} /></Suspense>
      </AvailableContext.Provider>
    );
  }
  const trail = /^\/trails\/([^/]+)$/.exec(path)?.[1];
  if (trail !== undefined) {
    return (
      <AvailableContext.Provider value={available}>
        <Suspense fallback={<main className="centered muted">Loading the trail…</main>}><TrailPage key={trail} {...page} id={decodeURIComponent(trail)} /></Suspense>
      </AvailableContext.Provider>
    );
  }
  if (path === '/lakes') {
    return (
      <AvailableContext.Provider value={available}>
        <Suspense fallback={<main className="centered muted">Loading the lakes…</main>}><LakesPage {...page} /></Suspense>
      </AvailableContext.Provider>
    );
  }
  const lake = /^\/lakes\/([^/]+)$/.exec(path)?.[1];
  if (lake !== undefined) {
    return (
      <AvailableContext.Provider value={available}>
        <Suspense fallback={<main className="centered muted">Loading the lake…</main>}><LakePage key={lake} {...page} id={decodeURIComponent(lake)} /></Suspense>
      </AvailableContext.Provider>
    );
  }
  const place = path === '/' ? 'home' : path === '/search' ? 'search' : path === '/notifications' ? 'notifications' : 'apps';
  const name = profile.name ?? null;
  const initials = (profile.name ?? profile.email ?? '?')
    .split(/[\s@.]+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');

  return (
    <AvailableContext.Provider value={available}>
      <div className={`shell${editing ? ' editing' : ''}`}>
        <header className="top">
          <a
            className="brand"
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate('/');
            }}
          >
            <span className="logo">◆</span>
            Personal Hub
          </a>
          <span className="spacer" />
          <button className="avatar" onClick={() => setMenu((open) => !open)} aria-label="Account" aria-expanded={menu}>
            {initials}
          </button>
          {menu && (
            <div className="menu" role="menu">
              <div className="muted">{profile.email}</div>
              <button className="btn" role="menuitem" onClick={onSignOut}>
                Log out
              </button>
            </div>
          )}
        </header>

        <main className={isOnMap(path) ? 'content of-map' : 'content'}>
          <OwnerName.Provider value={firstName(profile.name)}>
            <Page page={page} name={name} onEditing={setEditing} />
          </OwnerName.Provider>
        </main>

        <nav className="tabs" aria-label="Main">
          <Tab label="Home" sign="⌂" to="/" on={place === 'home'} navigate={navigate} />
          <Tab label="Search" sign="⌕" to="/search" on={place === 'search'} navigate={navigate} />
          <button className="plus" onClick={() => setAdding(true)} aria-label="Quick add">
            +
          </button>
          <Tab label="Notifications" sign={bell} to="/notifications" on={place === 'notifications'} navigate={navigate} dot={unseen} />
          <Tab label="Apps" sign="▦" to="/apps" on={place === 'apps'} navigate={navigate} />
        </nav>

        {adding && <QuickAdd navigate={navigate} onClose={() => setAdding(false)} />}
      </div>
    </AvailableContext.Provider>
  );
}

function Tab({ label, sign, to, on, navigate, dot = false }: { label: string; sign: ReactNode; to: string; on: boolean; navigate: (to: string) => void; dot?: boolean }) {
  return (
    <a
      href={to}
      className={on ? 'on' : undefined}
      aria-current={on ? 'page' : undefined}
      onClick={(e) => {
        e.preventDefault();
        navigate(to);
      }}
    >
      <span className="i" aria-hidden="true">
        {sign}
      </span>
      {label}
      {dot && <span className="dot" aria-label="new" />}
    </a>
  );
}

/** The page of the address. */
function Page({ page, name, onEditing }: { page: PageProps; name: string | null; onEditing: (editing: boolean) => void }) {
  const { path } = page;
  if (path === '/') return <Home token={page.token} name={name} navigate={page.navigate} onSessionExpired={page.onSessionExpired} onEditing={onEditing} />;
  if (path === '/apps') return <AppsPage navigate={page.navigate} />;
  if (path === '/search') return <SearchPage key={page.search.get('q') ?? ''} {...page} />;
  if (path === '/notifications') return <NotificationsPage {...page} />;
  if (path === '/activities') return <ActivitiesPage {...page} />;
  if (isOnMap(path)) return <MapPage {...page} />;
  if (path === '/adventures') return <AdventuresPage {...page} />;
  if (path === '/adventures/ideas') return <IdeasPage {...page} />;
  if (isHealthPath(path)) return <HealthPage {...page} />;
  if (isFoodPath(path)) return <FoodPage {...page} />;
  if (path === '/weather') return <WeatherPage {...page} />;
  if (path === '/browse') return <FilesPage {...page} />;
  // A link with a filter (`?status=`, `?kind=`, `?order=`) starts the list afresh with it.
  if (path === '/media') return <MediaPage key={['status', 'kind', 'order'].map((k) => page.search.get(k)).join('|')} {...page} />;
  if (path === '/inventory') return <InventoryPage {...page} />;
  if (path === '/inventory/kits' || path.startsWith('/inventory/kits/')) return <KitsPage {...page} />;
  if (path === '/orders' || path.startsWith('/orders/')) return <OrdersPage {...page} />;
  if (path === '/bills') return <BillsPage key={page.search.get('status') ?? ''} {...page} />;
  if (path === '/videos') return <VideosPage {...page} />;
  if (path === '/photos') return <PhotosPage {...page} />;
  if (path === '/mail') return <MailPage {...page} />;
  if (path === '/brain/memories' || path.startsWith('/brain/memories/')) return <MemoryPages {...page} />;
  // `/mind` is its earlier address: links in old notifications and the agents' connector still lead here.
  if (path === '/agents' || /^\/mind$/.test(path)) return <AgentsPage {...page} />;
  if (path === '/coupons' || path.startsWith('/coupons/'))
    return (
      <Suspense fallback={<p className="muted">Loading…</p>}>
        <CouponPages {...page} />
      </Suspense>
    );
  if (path === '/shares') return <SharesPage {...page} />;
  if (path === '/automations') return <AutomationsPage {...page} />;
  if (path === '/reminders') return <RemindersPage {...page} />;
  const reminder = reminderRoute(path);
  if (reminder !== null) return <ReminderPages key={path} {...page} route={reminder} />;
  if (path === '/decisions')
    return (
      <Suspense fallback={<p className="muted">Loading…</p>}>
        <DecisionsPage {...page} />
      </Suspense>
    );
  if (path === '/anime')
    return (
      <Suspense fallback={<p className="muted">Loading…</p>}>
        <SeasonPage {...page} />
      </Suspense>
    );
  const decision = decisionRoute(path);
  if (decision !== null) return <DecisionPages {...page} route={decision} />;
  if (path === '/connections') return <ConnectionsPage {...page} />;
  if (path === '/journal') return <JournalPage key={page.search.toString()} {...page} />;
  if (path === '/sources') return <SourcesPage {...page} />;
  // The service that was here is gone: an old notification still leads to what is due.
  if (/^\/matters(\/|$)/.test(path)) return <RemindersPage {...page} />;
  if (path.startsWith('/share/'))
    return <ShareScreen token={page.token} id={path.slice('/share/'.length)} onSessionExpired={page.onSessionExpired} navigate={page.navigate} />;
  return <NotFound navigate={page.navigate} />;
}

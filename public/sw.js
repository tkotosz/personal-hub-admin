// The admin app's service worker (personal-hub contract/notifications.md, "The admin app's part"):
// shows the notifier's Web Push messages (grouped, sticky, silent, with up to two action buttons),
// opens their link on a tap (a button's own link for a button), and shows a sticky one again when
// it is dismissed. A plain file, no build step; served at /sw.js with the scope /. It cannot call
// the API (no login here): keeping the device's registration current is the app's job, on every
// start.
//
// It is also the Android share target's end (the manifest's `share_target`): what is shared to the
// installed app arrives as a POST to /share-target, is kept in the browser's cache (`shared`, under
// /shared/<id>, one entry per file), and /share/<id> opens, where the owner keeps it in the brain.
// Nothing else is cached or intercepted: the app always loads fresh. Keep this file the one worker.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// The message: { id, title, text, link, urgency, requestedAt } and, when asked for, `group` (the
// sender's, prefixed with the sender), `sticky`, `silent`, `actions` ([{ title, link }], at most two).
// Absent means none/false. Every push is shown (userVisibleOnly); one that can't be read still says
// something arrived.
//
// Without a `group` the notification stands alone: tag = id. With one, it replaces what is still
// shown of the group: that is closed first (closing from code fires no `notificationclose`), and the
// new one gets a tag of its own, `<group>#<count>`, one more than the highest count among the
// group's shown notifications. The count is read from what is shown, never kept in this worker's
// memory (it restarts); a reused tag would lose the `notificationclose` Chrome on Android reports,
// which a sticky notification depends on. Everything needed to show a notification again is kept in
// its `data`.
self.addEventListener('push', (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch {
    message = {};
  }
  event.waitUntil(message !== null && typeof message === 'object' && message.kind === 'withdraw' ? withdraw(message) : showMessage(message));
});

// A withdraw message ({ kind: 'withdraw', id, group, title, text? }): what the group's notification
// was about is settled elsewhere. What is shown of the group is closed (from code: no
// `notificationclose`, so a sticky one does not come back). If then nothing else of the app is
// shown, a calm one takes its place: Chrome on Android adds "This site has been updated in the
// background" when a push ends with nothing shown. The calm one is silent and ordinary (not sticky,
// no buttons, no group), and a tap opens the notifications screen.
async function withdraw(message) {
  const group = typeof message.group === 'string' && message.group !== '' ? message.group : null;
  // One read of what is shown: a notification just closed may still be listed right after close().
  const shown = await self.registration.getNotifications();
  const others = [];
  for (const notification of shown) {
    if (group !== null && notification.data?.group === group) notification.close();
    else others.push(notification);
  }
  if (others.length > 0) return undefined;
  const title = typeof message.title === 'string' && message.title !== '' ? message.title : 'personal-hub';
  const data = { title, text: typeof message.text === 'string' ? message.text : '', link: '/notifications', group: null, sticky: false, silent: true, actions: [] };
  return self.registration.showNotification(title, options(data, `withdrawn:${group ?? (typeof message.id === 'string' ? message.id : '')}`));
}

async function showMessage(message) {
  const title = typeof message.title === 'string' && message.title !== '' ? message.title : 'personal-hub';
  const group = typeof message.group === 'string' && message.group !== '' ? message.group : null;
  const data = {
    title,
    text: typeof message.text === 'string' ? message.text : '',
    link: safeLink(message.link),
    group,
    // Stickiness needs a group: the tag it comes back under is the group's.
    sticky: group !== null && message.sticky === true,
    silent: message.silent === true,
    actions: cleanActions(message.actions),
  };
  if (group === null) {
    return self.registration.showNotification(title, options(data, typeof message.id === 'string' ? message.id : undefined));
  }
  const shown = await groupShown(group);
  const count = highestCount(shown, group) + 1;
  for (const notification of shown) notification.close();
  return self.registration.showNotification(title, options(data, `${group}#${count}`));
}

/** The notification's options from its data: what is shown now, and what is shown again on a dismissal. */
function options(data, tag) {
  return {
    body: data.text,
    tag,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    silent: data.silent,
    actions: data.actions.map((action, index) => ({ action: `a${index}`, title: action.title })),
    data,
  };
}

/** At most two actions with a title and a link in the admin app; anything else is dropped. */
function cleanActions(actions) {
  if (!Array.isArray(actions)) return [];
  return actions
    .filter((action) => action !== null && typeof action === 'object' && typeof action.title === 'string' && action.title !== '')
    .slice(0, 2)
    .map((action) => ({ title: action.title, link: safeLink(action.link) }));
}

/** What is still shown of the group. */
async function groupShown(group) {
  return (await self.registration.getNotifications()).filter((notification) => notification.data?.group === group);
}

/** The highest `<group>#<count>` count among the notifications, 0 for none. */
function highestCount(notifications, group) {
  let highest = 0;
  for (const notification of notifications) {
    const tag = typeof notification.tag === 'string' ? notification.tag : '';
    if (!tag.startsWith(`${group}#`)) continue;
    const count = Number(tag.slice(group.length + 1));
    if (Number.isInteger(count) && count > highest) highest = count;
  }
  return highest;
}

// A tap: an open admin window goes to the link (the chosen action's, else the notification's), else
// a new one opens there.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data ?? {};
  const chosen = /^a(\d+)$/.exec(event.action ?? '');
  const action = chosen === null || !Array.isArray(data.actions) ? undefined : data.actions[Number(chosen[1])];
  const link = safeLink(action !== undefined ? action.link : (data.link ?? undefined));
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windows) {
        if (new URL(client.url).origin === self.location.origin) {
          await client.focus();
          if ('navigate' in client) return client.navigate(link);
          return undefined;
        }
      }
      return self.clients.openWindow(link);
    })(),
  );
});

// A sticky notification dismissed (swiped away, cleared): shown again at once, silently, under the
// next tag, from the data it was shown with. Not fired for closes from code (a tap, a replacement).
self.addEventListener('notificationclose', (event) => {
  const data = event.notification.data;
  if (data === null || typeof data !== 'object' || data.sticky !== true || typeof data.group !== 'string') return;
  event.waitUntil(
    (async () => {
      const shown = await groupShown(data.group);
      // The dismissed one's own count counts too: it is no longer shown.
      const count = Math.max(highestCount(shown, data.group), highestCount([event.notification], data.group)) + 1;
      for (const notification of shown) notification.close();
      await self.registration.showNotification(data.title, options({ ...data, silent: true }, `${data.group}#${count}`));
    })(),
  );
});

/** A path in the admin app (one leading `/`, no scheme or host), else the notifications screen. */
function safeLink(link) {
  return typeof link === 'string' && /^\/(?![/\\])[^\s\\]*$/.test(link) ? link : '/notifications';
}

const SHARED = 'shared';

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method === 'POST' && url.pathname === '/share-target') {
    event.respondWith(keepShared(event.request));
  }
});

async function keepShared(request) {
  const form = await request.formData();
  const id = crypto.randomUUID();
  const cache = await caches.open(SHARED);
  const files = [];
  let index = 0;
  for (const file of form.getAll('files')) {
    if (typeof file === 'string' || file.size === 0) continue;
    const key = `/shared/${id}/file/${index++}`;
    await cache.put(key, new Response(file, { headers: { 'content-type': file.type || 'application/octet-stream' } }));
    files.push({ key, name: file.name || `shared-${index}`, type: file.type || 'application/octet-stream', size: file.size });
  }
  const text = (name) => (typeof form.get(name) === 'string' ? form.get(name) : '');
  const shared = { title: text('title'), text: text('text'), url: text('url'), files, at: Date.now() };
  await cache.put(`/shared/${id}`, new Response(JSON.stringify(shared), { headers: { 'content-type': 'application/json' } }));
  return Response.redirect(`/share/${id}`, 303);
}

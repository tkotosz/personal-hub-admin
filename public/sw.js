// The admin app's service worker (personal-hub contract/notifications.md, "The admin app's part"):
// shows the notifier's Web Push messages and opens their link on a tap. A plain file, no build
// step; served at /sw.js with the scope /. It cannot call the API (no login here): keeping the
// device's registration current is the app's job, on every start.
//
// It is also the Android share target's end (the manifest's `share_target`): what is shared to the
// installed app arrives as a POST to /share-target, is kept in the browser's cache (`shared`, under
// /shared/<id>, one entry per file), and /share/<id> opens, where the owner picks its matter.
// Nothing else is cached or intercepted: the app always loads fresh. Keep this file the one worker.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// The message: { id, title, text, link, urgency, requestedAt }. Every push is shown
// (userVisibleOnly); one that can't be read still says something arrived.
self.addEventListener('push', (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch {
    message = {};
  }
  const title = typeof message.title === 'string' && message.title !== '' ? message.title : 'personal-hub';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: typeof message.text === 'string' ? message.text : '',
      tag: typeof message.id === 'string' ? message.id : undefined,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      data: { link: safeLink(message.link) },
    }),
  );
});

// A tap: an open admin window goes to the link, else a new one opens there.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const link = event.notification.data?.link ?? '/notifications';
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

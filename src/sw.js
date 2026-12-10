// SPDX-License-Identifier: GPL-3.0-or-later
// Service Worker: hält das Spiel im Browser vor, damit es ohne Netz läuft.
// VERSION und FILES setzt der Build davor (vite.config.js).
const CACHE = `kleiki-town-${VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
});

// Eine neue Fassung übernimmt erst, wenn die alte nirgends mehr offen ist.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('kleiki-town-') && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

const stored = async (request) => (await caches.open(CACHE)).match(request, { ignoreSearch: true, ignoreVary: true });

async function answer(request) {
  // Dateien unter /assets/ tragen einen Hash im Namen und ändern sich nie.
  if (new URL(request.url).pathname.startsWith('/assets/')) {
    return (await stored(request)) ?? fetch(request);
  }
  // Alles andere zuerst aus dem Netz, damit eine neue Fassung sofort ankommt.
  try {
    const response = await fetch(request);
    // Hinter einem Passwortschutz: Nur ohne Service Worker zeigt der Browser die Anmeldung.
    if (response.status === 401 && request.mode === 'navigate') {
      await self.registration.unregister();
      return Response.redirect(request.url);
    }
    return response;
  } catch (error) {
    const fallback = (await stored(request)) ?? (request.mode === 'navigate' ? await stored('/') : undefined);
    if (fallback) return fallback;
    throw error;
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method === 'GET' && new URL(request.url).origin === location.origin) event.respondWith(answer(request));
});

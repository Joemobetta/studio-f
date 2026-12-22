/* Studio F service worker. Caches the app shell so the app works offline.
   When you add a new file to the app, add it to PRECACHE and bump CACHE_NAME. */

const CACHE_NAME = 'studio-f-v1';

const PRECACHE = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './js/main.js',
  './js/config.js',
  './js/state.js',
  './js/storage.js',
  './js/audio/events.js',
  './js/audio/instruments.js',
  './js/audio/mixer.js',
  './js/audio/engine.js',
  './js/audio/render.js',
  './js/ui/dom.js',
  './js/ui/transport.js',
  './js/ui/sequencer.js',
  './js/ui/pads.js',
  './js/ui/melody.js',
  './js/ui/mix.js',
  './js/ui/songs.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Pages: serve the cached app shell first, so the app opens offline with no network wait.
  // New versions of the app arrive by changing CACHE_NAME below.
  if (request.mode === 'navigate') {
    event.respondWith(
      caches.match('./index.html').then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy)).catch(() => {});
          }
          return response;
        }).catch(() => caches.match('./'));
      })
    );
    return;
  }

  // Static files: cache first, then network.
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return response;
      });
    })
  );
});

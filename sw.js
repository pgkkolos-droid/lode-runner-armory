// sw.js — service worker: игра работает офлайн после первого открытия.
// Стратегия network-first: в сети всегда свежие файлы, без сети — из кэша.
// Запросы /api/ (релей дуэли) всегда идут в сеть мимо кэша.
const CACHE = 'lr-armory-v6';
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './manifest.webmanifest',
  './js/rules.js',
  './js/levels.js',
  './js/arenas.js',
  './js/sprites.js',
  './js/engine.js',
  './js/save.js',
  './js/net.js',
  './js/main.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.pathname.indexOf('/api/') === 0) return;   // сеть — мимо кэша

  e.respondWith(
    fetch(e.request).then((resp) => {
      const copy = resp.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy));
      return resp;
    }).catch(() => caches.match(e.request).then((cached) => cached || caches.match('./index.html')))
  );
});

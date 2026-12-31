/* TOEIC Master — Service Worker (PWA & Offline Support) */
const SHELL_CACHE = 'toeic-master-shell-v37';
const PDF_CACHE = 'toeic-master-pdfs-v1';

const PRECACHE_URLS = [
  './',
  './index.html',
  './style.css?v=31',
  './js/config.js',
  './js/store.js',
  './js/utils.js',
  './js/charts.js',
  './js/dashboard.js',
  './js/flashcards.js',
  './js/grammar-booster.js',
  './js/exams.js',
  './js/ets.js',
  './js/cloud-ai.js',
  './js/main.js?v=1',
  './manifest.json',
  './icon.svg',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png',
  './data/vocabulary.json',
  './data/questions.json',
  './data/ets-answer-keys.json',
  './data/grammar.json',
  './data/booster.json',
  './data/part5-300.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((k) => k !== SHELL_CACHE && k !== PDF_CACHE)
          .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  // Let partial/range requests (e.g. PDF/Audio byte-range streaming) hit network directly
  if (req.headers.has('range')) return;

  const url = new URL(req.url);
  if (/\.(mp3|m4a|wav|ogg|aac)$/i.test(url.pathname)) return;
  const isSameOrigin = url.origin === self.location.origin;
  const isPdfJsCdn = url.hostname === 'cdnjs.cloudflare.com' && url.pathname.includes('/pdf.js/');
  const isSupabaseCdn = url.hostname === 'cdn.jsdelivr.net' && url.pathname.includes('/@supabase/supabase-js');

  // Never intercept Supabase API calls (*.supabase.co)
  if (!isSameOrigin && !isPdfJsCdn && !isSupabaseCdn) return;

  // 1. ETS PDF files: Cache-first (on-demand cache as user opens or prefetches each test)
  if (isSameOrigin && url.pathname.toLowerCase().endsWith('.pdf')) {
    event.respondWith(
      caches.open(PDF_CACHE).then(async (cache) => {
        const cached = await cache.match(req, { ignoreSearch: true });
        if (cached) return cached;
        const resp = await fetch(req);
        if (resp && resp.status === 200) {
          cache.put(req, resp.clone()).catch(() => {});
        }
        return resp;
      })
    );
    return;
  }

  // 2. PDF.js & Supabase CDN scripts & static icons: Cache-first
  if (isPdfJsCdn || isSupabaseCdn || /\.(png|svg|ico)$/i.test(url.pathname)) {
    event.respondWith(
      caches.open(SHELL_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        const resp = await fetch(req);
        if (resp && (resp.status === 200 || resp.type === 'opaque')) {
          cache.put(req, resp.clone()).catch(() => {});
        }
        return resp;
      })
    );
    return;
  }

  // 3. App shell (HTML/CSS/JS/JSON): Network-first, fallback to cache when offline
  event.respondWith(
    fetch(req)
      .then((resp) => {
        if (resp && resp.status === 200) {
          const clone = resp.clone();
          caches.open(SHELL_CACHE).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return resp;
      })
      .catch(async () => {
        const cached = await caches.match(req) || await caches.match(req, { ignoreSearch: true });
        if (cached) return cached;
        if (req.mode === 'navigate') {
          return caches.match('./index.html');
        }
        throw new Error('Offline and not cached');
      })
  );
});

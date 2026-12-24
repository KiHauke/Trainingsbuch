/* Offline-Cache: alle App-Dateien werden beim ersten Öffnen gespeichert. */
const CACHE = 'trainingsbuch-1.0.23';
const FILES = [
  './',
  'index.html',
  'styles.css',
  'anim.js',
  'app.js',
  'beispielplan.json',
  'manifest.webmanifest',
  'uebungen3d/three.min.js',
  'uebungen3d/koerper.js',
  'uebungen3d/uebungen3d.js',
  'uebungen3d/brustpresse.webp',
  'uebungen3d/latzug.webp',
  'uebungen3d/schraegbank.webp',
  'uebungen3d/trizeps.webp',
  'uebungen3d/rudern.webp',
  'uebungen3d/preacher.webp',
  'uebungen3d/seitheben.webp',
  'uebungen3d/fahrrad.webp',
  'uebungen3d/adduktoren.webp',
  'uebungen3d/beinbeuger.webp',
  'uebungen3d/beinstrecker.webp',
  'uebungen3d/wadenheben.webp',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/maskable-192.png',
  'icons/maskable-512.png'
];

self.addEventListener('install', (e) => {
  // cache: 'reload' holt jede Datei frisch vom Server, nicht aus dem Zwischenspeicher des Browsers
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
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
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request).then((res) => {
      if (res.ok && new URL(e.request.url).origin === location.origin) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
      }
      return res;
    }).catch(() => caches.match('index.html')))
  );
});

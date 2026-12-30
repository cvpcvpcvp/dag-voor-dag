/* Bewaart de app zelf op de telefoon, zodat hij zonder internet opent.
   Verhoog VERSIE bij elke wijziging, dan haalt de telefoon de nieuwe bestanden op. */
var VERSIE = 'dag-voor-dag-v1';
var BESTANDEN = ['./', 'index.html', 'style.css', 'rekenen.js', 'app.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSIE).then(function (c) {
    return c.addAll(BESTANDEN.map(function (b) { return new Request(b, { cache: 'reload' }); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (namen) {
    return Promise.all(namen.filter(function (n) { return n.indexOf('dag-voor-dag-') === 0 && n !== VERSIE; })
      .map(function (n) { return caches.delete(n); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || e.request.url.indexOf(self.registration.scope) !== 0) return;
  e.respondWith(caches.open(VERSIE).then(function (c) {
    return c.match(e.request, { ignoreSearch: true }).then(function (r) {
      if (r) return r;
      return fetch(e.request).catch(function (fout) {
        if (e.request.mode === 'navigate') return c.match('index.html');
        throw fout;
      });
    });
  }));
});

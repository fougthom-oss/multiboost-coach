/* Multi Boost, pages clients : s'ouvrent sans réseau.
   Page : réseau d'abord (dernière version), copie mémorisée si le réseau manque ou tarde plus de 5 s.
   Polices et moteur 3D : fichiers qui ne changent pas, copie d'abord. Le suivi (script.google.com) n'est jamais intercepté. */
var CACHE = 'multiboost-clients-v1';
var EXTERNE = /^(fonts\.googleapis\.com|fonts\.gstatic\.com|cdnjs\.cloudflare\.com)$/;
function cle(u) { return u.split(/[?#]/)[0]; }
function ranger(k, res) { return caches.open(CACHE).then(function (c) { return c.put(k, res); }).catch(function () {}); }
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return /^multiboost-clients-/.test(k) && k !== CACHE; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('message', function (e) {
  var l = (e.data && e.data.garder) || [];
  e.waitUntil(Promise.all(l.map(function (u) {
    var url = new URL(u, self.location.href), ici = url.origin === self.location.origin, k = ici ? cle(url.href) : url.href;
    if (!ici && !EXTERNE.test(url.hostname)) return null;
    return caches.match(k).then(function (hit) { if (hit) return null; return fetch(new Request(url.href, ici ? {} : { mode: 'no-cors' })).then(function (r) { if (r.ok || r.type === 'opaque') return ranger(k, r); }); }).catch(function () {});
  })));
});
self.addEventListener('fetch', function (e) {
  var req = e.request; if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (EXTERNE.test(url.hostname)) {
    e.respondWith(caches.match(url.href).then(function (hit) {
      /* une copie « opaque » ne convient qu'aux balises sans CORS */
      if (hit && !(hit.type === 'opaque' && req.mode === 'cors')) return hit;
      return fetch(req).then(function (r) { if (r.ok || r.type === 'opaque') ranger(url.href, r.clone()); return r; });
    }));
    return;
  }
  if (req.mode !== 'navigate' || url.origin !== self.location.origin) return;
  var k = cle(url.href);
  e.respondWith(new Promise(function (ok, ko) {
    var fini = false, rendre = function (r) { if (!fini && r) { fini = true; clearTimeout(t); ok(r); } };
    var t = setTimeout(function () { caches.match(k).then(rendre); }, 5000);
    var net = fetch(req).then(function (r) { if (r.ok) { var copie = r.clone(); rendre(r); return ranger(k, copie); } return caches.match(k).then(function (h) { rendre(r.status >= 500 && h ? h : r); }); })
      .catch(function (err) { return caches.match(k).then(function (h) { if (h) rendre(h); else if (!fini) { clearTimeout(t); ko(err); } }); });
    e.waitUntil(net);
  }));
});

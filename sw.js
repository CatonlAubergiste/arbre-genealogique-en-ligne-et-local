/* Garde l'outil disponible sans internet : réseau d'abord, copie locale sinon. Aucune donnée familiale ne passe ici. */
const C = 'arbre-de-famille-630e1d7c', F = ['./', 'manifest.webmanifest', 'icone-192.png', 'icone-512.png', 'app.js', 'dessin.js', 'logique.js', 'exemple.js', 'polices.js', 'jspdf.js', 'modele.txt'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(F)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('arbre-de-famille-') && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { if (e.request.method === 'GET' && new URL(e.request.url).origin === location.origin) e.respondWith(fetch(e.request).then(r => { if (r.ok) { const d = r.clone(); caches.open(C).then(c => c.put(e.request, d)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }))); });

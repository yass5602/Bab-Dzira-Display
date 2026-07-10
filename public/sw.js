/* ============================================================
   BAB DZIRA — Service Worker
   Requis pour que Chrome propose l'installation PWA.
   Ne met rien en cache (on est sur réseau local, pas besoin).
============================================================ */
 
self.addEventListener('install', function(e) {
    self.skipWaiting();
});
 
self.addEventListener('activate', function(e) {
    e.waitUntil(clients.claim());
});
 
/* Pas de cache — toujours requêter le serveur local */
self.addEventListener('fetch', function(e) {
    e.respondWith(fetch(e.request));
});

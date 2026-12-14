// La app de administración se mudó a /admin. Este archivo borra lo que había guardado la versión anterior
// y se da de baja, para que la página principal muestre el catálogo nuevo.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (!k.startsWith('maya-admin')) await caches.delete(k);
    await self.registration.unregister();
    for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url);
  })());
});

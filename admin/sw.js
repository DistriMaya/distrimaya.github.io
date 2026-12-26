// guarda la app en el equipo para que abra aunque no haya internet
const V = 'maya-admin-v16';
const ARCHIVOS = ['./', 'index.html', 'app.js', 'app.css', 'imprimir.js', 'vender.js', 'ventas.js', 'programa.js', 'listas.js', 'aviso.js', 'resumen.js', 'fotos.js', 'stock.js', 'precios.js', 'manifest.webmanifest', 'img/logo.jpg', 'img/icono-192.png', 'img/icono-512.png', 'img/logo_ticket.png', 'img/qr_resena.png', 'lib/supabase.js', 'lib/barcode.js', 'lib/zxing_reader.wasm'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;   // la base de datos va siempre por internet
  // primero internet (para tener la última versión), si no hay, lo guardado
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});

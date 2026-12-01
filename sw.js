/**
 * Service worker: código que el navegador guarda aparte de la página.
 * 1. Guarda los archivos de la app para que abra sin internet.
 * 2. Con Background Sync (Android + Chrome), reintenta los envíos cuando
 *    vuelve la conexión, aunque la app esté cerrada.
 */
importScripts('cola.js');

// Al cambiar cualquier archivo de la app, subir este número para que el
// celular baje la versión nueva.
const CACHE = 'app-v1';
const ARCHIVOS = ['./', 'index.html', 'cola.js', 'manifest.json', 'icono-192.png', 'icono-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)));
  self.skipWaiting();
});

// Borra cachés de versiones viejas.
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(nombres =>
    Promise.all(nombres.filter(n => n !== CACHE).map(n => caches.delete(n)))
  ).then(() => self.clients.claim()));
});

// Archivos de la app: primero la caché (abre sin internet). Lo demás (el
// envío a Apps Script) pasa directo a la red.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});

// El navegador lanza este evento cuando hay conexión. Si quedan pendientes,
// se lanza un error para que el navegador lo vuelva a intentar más tarde.
self.addEventListener('sync', e => {
  if (e.tag !== 'enviar') return;
  e.waitUntil(enviarPendientes().then(quedan => {
    avisarPaginas();
    if (quedan > 0) throw new Error(quedan + ' pendientes');
  }));
});

// Si la página está abierta, que refresque la lista.
function avisarPaginas() {
  self.clients.matchAll().then(cs => cs.forEach(c => c.postMessage('actualizar')));
}

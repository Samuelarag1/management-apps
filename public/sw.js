/*
 * Service worker mínimo de Administra.
 * - Permite instalar la app (PWA).
 * - NO guarda datos en caché: todo va a la red, así no quedan datos privados
 *   en el dispositivo después de cerrar sesión.
 * - Al activarse borra los cachés que dejó la versión anterior (next-pwa/workbox).
 */
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", () => {
  // Sin respondWith: el navegador resuelve la petición normalmente (red).
});

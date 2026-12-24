// Permite abrir la página sin internet. Siempre intenta primero la red para mostrar lo más reciente.
const CACHE = "ruta-ace-v9";
const BASICO = [
  "./", "manifest.webmanifest", "iconos/icono-192.png", "iconos/icono-512.png", "css/estilos.css", "fuentes/bricolage-latin.woff2", "js/app.js", "js/contenido.js", "js/cuenta.js", "js/ejercicios.js", "js/examen.js", "js/firebase-config.js",
  "js/lecciones.js", "js/nube.js", "js/panel.js", "js/plan.js", "js/progreso.js", "js/rapida.js", "js/tema.js", "js/util.js", "js/validador.js",
  "contenido/indice.json", "contenido/flags.json",
  ...["fichas", "tarjetas", "arboles", "autoevaluacion", "glosario", "cursos"].map((n) => `contenido/rapida/${n}.json`),
];
self.addEventListener("install", (e) => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await cache.addAll(BASICO);
  const { modulos } = await (await cache.match("contenido/indice.json")).json();
  await cache.addAll(modulos.filter((m) => m.disponible).flatMap((m) => [`contenido/${m.id}/lecciones.json`, `contenido/${m.id}/ejercicios.json`, `contenido/${m.id}/examen.json`]));
  await self.skipWaiting();
})()));
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith("ruta-ace-") && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    try {
      const r = await fetch(e.request);
      if (r.ok) { const copia = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copia))); }
      return r;
    } catch {
      return (await caches.match(e.request, { ignoreSearch: true })) ?? Response.error();
    }
  })());
});

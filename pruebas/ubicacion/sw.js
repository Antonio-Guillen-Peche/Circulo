// Solo se guarda el programa. Cada aplicación elige su propia versión.
const base = self.registration.scope;
const prefijo = 'circulo-ubicacion:' + base + ':';
const publicada = prefijo + 'c828946cdd8e0c90';
const archivos = ["index.html","acceso.js","manifest.webmanifest","simbolo.svg","icono-180.png","icono-512.png","app/circulo.js","apertura.js","apertura.css","actualizaciones.js","actualizaciones.css","zona.css","avisos.js","notificar.js","directorio.js","centros.js","zona.js","icono-192.png","app/borde-ios.css","app/borde-ios.js","app/manrope.woff2","app/signos.woff","app/style.css"].map(r => new URL(r, base).href);
const integridad = ["sha256-q4gt406aEHwdLXC2xqPL8XordrKCwpNSKl8zz5u7oYg=","sha256-wEpJ3e+C/R4HXUm5wJx86HWaP0T1yW70zz0BqR8hD1Y=","sha256-wetCmTLfwEuUeTKN5XFaPPXOYkQO0Mxow4Z7Yo5ol8s=","sha256-9FHoMyJzUM0l4AqCMIuDyBPGnuBaFGgPJJdrfVGn0jk=","sha256-7A9QwlF6LB9RmLN3pr9ZySdUa5Fec6RUlo0f7UydOS8=","sha256-GCv92P0bMnQELkxelwnLQB/5jRvvkFwOYt+yCsVP6hk=","sha256-iRr0mdMZIbw9HDs1rwdNLbPY4HnzDsw72nNienOTRJU=","sha256-7LLyKa42zsT6zdGfKx7vR6xoJ67xwwAZdNWufNAo96w=","sha256-bN+niBtIo+r32qPclCbRkrORZdsGls3LDiWHGIEe+FA=","sha256-wpOSrSPjZ9g4rl87FX2yzO8GsPPPnUQnq655QOMZfCE=","sha256-5xtCkNDt3sDkBrWMiCnH+BMLqgBNHX8g++fwJYwFxbI=","sha256-FtNWyKp+0GH2BxnyaF3ZreAPiSKrVUbCvCRLV7rW/TY=","sha256-6xZZWYnAoglqeeWUUO9v/FlslIxVHWTjzx1Qm38vqdc=","sha256-p/bzPJlOoNCpf5SSMZE2LOtmE4R4t6685nyYOLmHyaw=","sha256-QpbYTShvRVGiAdkScMtlVwiuKyAZxo0grKZUaoiqVb8=","sha256-OZSifwIM05TzEpJBdG9I2fZznTLg1UWY6Ms4+wtu8Yk=","sha256-2m2H4ppkrBmctOXWcIS8PBBQRZ78RcBQWbXJXF7xmv8=","sha256-nsndkL/FJHUUn527DWmeK1ZFCEini/Ikg3nExlkN58s=","sha256-sbH+7/0rusLqTP67GBdU5mNeXpuHRohQEPpjv3t9wW0=","sha256-7MuBNBBjX65qqyKcr87ruqHkzt7TePh/do6RTlFGoBI=","sha256-jC3vAkwb8xqs82JK48TXASabTsPcdlwEgwg58NNrLZ4=","sha256-B6pHnNEyii9Y3LcRhghvI3sX4wEguKT48ZoZSTN3U0E=","sha256-x2zZulHj0u16suMpxif9pA0ioqZikblRlYDiMFJfUYA="];
const registro = prefijo + 'seleccion';
const clave = base + '__version-local__';

async function elegir(nombre) {
  const cache = await caches.open(registro);
  await cache.put(clave, new Response(nombre));
  return nombre;
}
async function seleccionada() {
  const cache = await caches.open(registro);
  const respuesta = await cache.match(clave);
  const nombre = respuesta && await respuesta.text();
  if (nombre?.startsWith(prefijo) && nombre !== registro && await caches.has(nombre)) return nombre;
  // Primer uso o almacenamiento eliminado por el dispositivo.
  return elegir(publicada);
}

self.addEventListener('install', e => e.waitUntil((async () => {
  // Si el servidor mezcla dos publicaciones, se conserva la instalación anterior.
  const cache = await caches.open(publicada);
  await cache.addAll(archivos.map((url, i) => new Request(url, {
    cache: 'reload', credentials: 'omit', integrity: integridad[i],
  })));
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  // Activar el servicio no equivale a aceptar la actualización de la pantalla.
  const conservar = [registro, publicada, await seleccionada()];
  const viejas = (await caches.keys()).filter(n => n.startsWith(prefijo) && !conservar.includes(n));
  await Promise.all(viejas.map(n => caches.delete(n)));
  await self.clients.claim();
})()));

async function responder(datos) {
  const instalar = datos.tipo === 'instalar-version';
  if (!instalar && await seleccionada() === publicada) return {};
  if (instalar && datos.version !== publicada) return { ok: false };
  const cache = await caches.open(publicada);
  const disponibles = new Set((await cache.keys()).map(r => r.url));
  if (!archivos.every(url => disponibles.has(url))) return { ok: false };
  if (!instalar) return { version: publicada };
  await elegir(publicada);
  return { ok: true };
}

self.addEventListener('message', e => {
  if (!e.ports[0] || !['consultar-version', 'instalar-version'].includes(e.data?.tipo)) return;
  e.waitUntil(responder(e.data).catch(() => ({ ok: false })).then(r => e.ports[0].postMessage(r)));
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  url.hash = '';
  url.search = '';
  const recurso = url.href === base ? base + 'index.html' : url.href;
  if (!archivos.includes(recurso)) return;
  e.respondWith((async () => {
    // Hasta que se registre su propio servicio, el panel puede estar bajo el de Círculo.
    if (e.clientId && !base.endsWith('/admin/')) {
      const cliente = await self.clients.get(e.clientId);
      if (cliente?.url.startsWith(base + 'admin/')) return fetch(e.request);
    }
    const cache = await caches.open(await seleccionada());
    return await cache.match(recurso) || fetch(e.request);
  })());
});

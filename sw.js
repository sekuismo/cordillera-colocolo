// Guarda el juego en el equipo para que la visita siguiente casi no baje nada. Lo registra src/cache.js.
//
// Cómo evita dejar a alguien en una versión vieja:
//  1. La página (index.html) se pide siempre primero a la red; la copia guardada solo se usa sin conexión.
//  2. Cada publicación tiene su propia caché. Su nombre sale de version.json (pedido siempre a la red) más las marcas
//     ETag/Last-Modified de version.json e index.html: aunque alguien olvide cambiar la versión, publicar la cambia.
//     Si el servidor no diera ninguna marca, no se guarda nada.
//  3. Al llenar una caché cada archivo se revalida con el servidor (cache: 'no-cache'): no entra la copia de 10 minutos del navegador.
//  4. Un archivo que venga de antes que la página (una copia atrasada de la red de distribución) se usa, pero no se guarda.
//  5. Como último tope, una caché de más de un día se bota.
//  6. Para apagarlo: ?sw=0 (en ese equipo) o "sw": false en version.json (en todos).
const PREFIJO = 'santiago-pub-', META = 'santiago-meta', PLAZO = 24 * 3600 * 1000;
const RAIZ = new URL('./', self.location).href, INDICE = RAIZ + 'index.html';
const claves = new Map(); // id de pestaña o worker → promesa del nombre de su caché (o null: sin caché)

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

const fecha = (r) => Date.parse(r.headers.get('last-modified')) || 0;
// El nombre de la caché termina en la fecha de su página; los archivos de una publicación salen con segundos de diferencia.
const alDia = (r, nombre) => { const f = fecha(r), p = +nombre.slice(nombre.lastIndexOf('|') + 1); return !f || !p || f > p - 600000; };
const marca = (r) => r.headers.get('etag') || r.headers.get('last-modified') || '';
const metaURL = (n) => RAIZ + '__cache__/' + encodeURIComponent(n);
const lee = async (n) => { const r = await (await caches.open(META)).match(metaURL(n)); return r ? r.json() : null; };
const anota = async (n, v) => (await caches.open(META)).put(metaURL(n), new Response(JSON.stringify(v)));
const botaTodo = async () => { for (const n of await caches.keys()) if (n === META || n.startsWith(PREFIJO)) await caches.delete(n); };

// Nombre de la caché de lo que está publicado ahora. pagina: la respuesta de index.html recién pedida.
async function publicada(pagina) {
  const v = await fetch(RAIZ + 'version.json', { cache: 'no-store' });
  if (!v.ok) return null;
  const marcaV = marca(v), { version, sw } = await v.json();
  if (sw === false) { await botaTodo(); return null; }
  if (!marcaV || !marca(pagina)) return null;
  // GitHub Pages atiende desde varios servidores, y cada uno fecha la misma publicación con un segundo o dos de diferencia:
  // con la misma versión y a menos de 10 minutos es la misma, y sigue valiendo la caché que ya hay.
  const f = fecha(pagina), antes = await lee('actual'), misma = !!antes && !!f && antes.version === version && Math.abs(f - antes.fecha) < 600000;
  const nombre = misma ? antes.nombre : `${PREFIJO}${version}|${marcaV}|${marca(pagina)}|${f}`;
  if (!antes || antes.nombre !== nombre || Date.now() - antes.desde > PLAZO) {
    await caches.delete(nombre);
    await anota('actual', { nombre, version, fecha: f, desde: Date.now() });
  }
  return nombre;
}

// Borra las cachés de publicaciones anteriores que ya ninguna pestaña abierta está usando.
async function limpia(nombre) {
  const vivos = new Set((await self.clients.matchAll({ includeUncontrolled: true, type: 'all' })).map((c) => c.id));
  const enUso = new Set([nombre]), meta = await caches.open(META);
  for (const req of await meta.keys()) {
    const n = decodeURIComponent(req.url.slice(metaURL('').length));
    if (!n.startsWith('id:')) continue;
    if (vivos.has(n.slice(3))) enUso.add((await (await meta.match(req)).json())); else await meta.delete(req);
  }
  for (const n of await caches.keys()) if (n.startsWith(PREFIJO) && !enUso.has(n)) await caches.delete(n);
}

function asigna(id, promesa) {
  const p = promesa.catch(() => null);
  claves.set(id, p);
  return p.then(async (n) => { if (n) await anota('id:' + id, n); return n; });
}
const claveDe = (id) => claves.get(id) || lee('id:' + id).catch(() => null);

self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || !url.href.startsWith(RAIZ) || req.headers.has('range') || req.cache === 'no-store') return;
  if (req.mode === 'navigate') {
    const sinConsulta = url.origin + url.pathname;
    if (sinConsulta !== RAIZ && sinConsulta !== INDICE) return;
    if (url.searchParams.get('sw') === '0') { // esta visita va directa a la red y no vuelve a guardar nada
      if (e.resultingClientId) claves.set(e.resultingClientId, Promise.resolve(null));
      e.waitUntil(botaTodo()); return;
    }
    const red = fetch(req.url, { cache: 'no-cache' });
    const nombre = red.then((r) => (r.ok ? publicada(r.clone()) : null), async () => (await lee('actual'))?.nombre || null);
    if (e.resultingClientId) e.waitUntil(asigna(e.resultingClientId, nombre));
    e.waitUntil(red.then(async (r) => {
      const copia = r.ok ? r.clone() : null, n = await nombre;
      if (copia && n) { await (await caches.open(n)).put(INDICE, copia); await limpia(n); }
    }).catch(() => {}));
    e.respondWith(red.then((r) => (r.redirected ? Response.redirect(r.url) : r.clone()), async (error) => {
      const n = await nombre, copia = n && (await (await caches.open(n)).match(INDICE));
      if (copia) return copia; throw error;
    }));
    return;
  }
  // Un worker nuevo hereda la caché de la pestaña que lo crea.
  if (e.resultingClientId && e.clientId) e.waitUntil(asigna(e.resultingClientId, claveDe(e.clientId)));
  e.respondWith((async () => {
    const n = await claveDe(e.clientId);
    if (!n) return fetch(req);
    return sirve(e, n, req.url);
  })());
});

async function sirve(e, nombre, url) {
  const caja = await caches.open(nombre), hay = await caja.match(url, { ignoreVary: true });
  if (hay) return hay;
  const r = await fetch(url, { cache: 'no-cache' });
  if (r.status === 200 && alDia(r, nombre)) e.waitUntil(caja.put(url, r.clone()).catch(() => {})); // sin espacio: se sigue sin guardar
  return r;
}

// La primera visita baja casi todo antes de que este archivo mande: la página avisa qué pidió y se guarda aquí.
// Como el navegador lo acaba de bajar, revalidarlo cuesta respuestas 304 y casi ningún byte.
self.addEventListener('message', (e) => {
  if (e.data?.tipo !== 'guarda' || !e.source) return;
  e.waitUntil((async () => {
    let n = await claveDe(e.source.id);
    if (!n) n = await asigna(e.source.id, fetch(INDICE, { cache: 'no-cache' }).then(async (r) => {
      if (!r.ok) return null;
      const nueva = await publicada(r.clone());
      if (nueva) await (await caches.open(nueva)).put(INDICE, r);
      return nueva;
    }));
    if (!n) return;
    const caja = await caches.open(n), cola = e.data.urls.filter((u) => u.startsWith(RAIZ) && !u.endsWith('/version.json'));
    await Promise.all(Array.from({ length: 4 }, async () => {
      for (let u; (u = cola.pop());) {
        try {
          if (await caja.match(u, { ignoreVary: true })) continue;
          const r = await fetch(u, { cache: 'no-cache' });
          if (r.status === 200 && alDia(r, n)) await caja.put(u, r);
        } catch { /* sin red o sin espacio: se pedirá la próxima vez */ }
      }
    }));
    await limpia(n);
  })());
});

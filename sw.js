// Guarda el juego en el equipo para que la visita siguiente casi no baje nada. Lo registra src/cache.js.
//
// Con archivos.json (lo escribe tools/publica/archivos.mjs) al salir una versión nueva solo se baja lo que cambió:
// cada archivo se guarda bajo la huella de su contenido, comprobada al bajarlo, así que lo que no cambió ya está
// (no se copia nada) y nunca queda un contenido bajo la huella de otro. Cada pestaña usa la lista de su versión.
// Si la lista falta, está dañada o no calza con version.json o con la página, todo sigue como se explica abajo.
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
const LISTA = 'santiago-lista-'; // nombre de una publicación con archivos.json (no es una caché)
const OBJETOS = 'santiago-obj'; // caché única: cada archivo bajo la huella de su contenido
const listas = new Map(); // nombre → promesa de su lista {ruta: huella}
// barre() puede ir a medias cuando otra pestaña adopta una versión nueva: lo que ella anota aquí no se bota.
const adoptando = new Map(); // nombre → lista {ruta: huella}, mientras adopta() la escribe
const barridos = new Set(); // por cada barre() en curso, las adoptadas desde que partió: Map igual al de arriba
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
const botaTodo = async () => { listas.clear(); for (const n of await caches.keys()) if (n.startsWith('santiago-')) await caches.delete(n); };

// Los 12 primeros caracteres del SHA-1 que git le da a este contenido. Igual que en archivos.mjs.
async function huella(buf) {
  const cabeza = new TextEncoder().encode(`blob ${buf.byteLength}\0`), todo = new Uint8Array(cabeza.length + buf.byteLength);
  todo.set(cabeza); todo.set(new Uint8Array(buf), cabeza.length);
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1', todo)).slice(0, 6), (b) => b.toString(16).padStart(2, '0')).join('');
}
const objetoURL = (h) => RAIZ + '__h__/' + h;
// Sin el max-age de GitHub: con él, el navegador reusa de memoria los módulos al recargar, sin preguntar aquí, y puede
// mostrar los de la versión anterior.
// copiaDe no lleva dirección propia: así los import relativos parten de la dirección pedida, no de la guardada.
const copiaDe = (r, cuerpo) => new Response(cuerpo, { headers: { 'content-type': r.headers.get('content-type') || 'application/octet-stream', 'cache-control': 'no-cache' } });
const fresca = (r) => {
  if (r.status !== 200) return r;
  const h = new Headers(r.headers); h.set('cache-control', 'no-cache');
  return new Response(r.body, { headers: h });
};
const enLista = (lista, url) => {
  const ruta = url.slice(RAIZ.length).split(/[?#]/)[0];
  return url.startsWith(RAIZ) && Object.hasOwn(lista, ruta) ? lista[ruta] : null;
};
function listaDe(nombre) {
  if (!listas.has(nombre)) listas.set(nombre, lee('lista:' + nombre).catch(() => null));
  return listas.get(nombre);
}

// archivos.json de la versión publicada, o null. Si un servidor atrasado entrega el de otra versión, se insiste una vez.
async function pideLista(version, pedida) {
  for (let intento = 0; intento < 2; intento++) {
    try {
      const r = await (intento ? fetch(RAIZ + 'archivos.json?v=' + encodeURIComponent(version), { cache: 'no-cache' }) : pedida);
      if (!r?.ok) return null;
      const texto = await r.text(), l = JSON.parse(texto);
      if (l.formato !== 1 || !l.archivos || Object.values(l.archivos).some((h) => !/^[0-9a-f]{12}$/.test(h))) return null;
      if (l.version === version) return { texto, archivos: l.archivos };
    } catch { return null; }
  }
  return null;
}

// Si la lista calza con la versión y con la página, la anota y devuelve su nombre; si no, null.
async function adopta(version, l, pagina) {
  if (!l) return null;
  const h = l.archivos['index.html'];
  if (!h) return null;
  let r = pagina, buf = await pagina.clone().arrayBuffer();
  const recibida = await huella(buf);
  if (recibida !== h) { // un servidor atrasado entregó la página anterior: se busca la nueva
    r = await fetch(INDICE + '?h=' + h, { cache: 'reload' }).catch(() => null);
    buf = r?.ok ? await r.arrayBuffer() : null;
    if (!buf || (await huella(buf)) !== h) { // no hay caso: esta pestaña sigue entera en la versión de su página
      const antes = (await lee('actual'))?.nombre;
      return antes?.startsWith(LISTA) && (await listaDe(antes))?.['index.html'] === recibida ? antes : null;
    }
  }
  const nombre = LISTA + version + '|' + (await huella(new TextEncoder().encode(l.texto)));
  adoptando.set(nombre, l.archivos);
  for (const b of barridos) b.set(nombre, l.archivos);
  try {
    listas.set(nombre, Promise.resolve(l.archivos));
    await anota('lista:' + nombre, l.archivos);
    const antes = await lee('actual');
    // Hasta que la versión nueva termine de cargar, sin conexión se abre la anterior.
    if (antes && antes.nombre !== nombre && !(await lee('buena'))) await anota('buena', { nombre: antes.nombre });
    await anota('actual', { nombre, version });
    await (await caches.open(OBJETOS)).put(objetoURL(h), copiaDe(r, buf)).catch(() => {});
  } finally { adoptando.delete(nombre); }
  return nombre;
}

// La página guardada de una publicación, con o sin lista.
async function paginaDe(nombre) {
  if (!nombre.startsWith(LISTA)) return (await caches.open(nombre)).match(INDICE);
  const lista = await listaDe(nombre);
  return lista && (await caches.open(OBJETOS)).match(objetoURL(lista['index.html']));
}

async function sinRed() {
  const actual = (await lee('actual'))?.nombre;
  const buena = actual?.startsWith(LISTA) && (await lee('buena'))?.nombre;
  for (const n of [buena, actual]) if (n && (await paginaDe(n))) return n;
  return null;
}

// Lo mismo guardado en una caché de publicación (la de antes de archivos.json): sirve si el contenido calza.
async function deViejas(url, h) {
  for (const n of await caches.keys()) {
    if (!n.startsWith(PREFIJO)) continue;
    const r = await (await caches.open(n)).match(url, { ignoreVary: true });
    if (!r) continue;
    const buf = await r.arrayBuffer();
    if ((await huella(buf)) === h) return copiaDe(r, buf);
  }
  return null;
}

// Un archivo cuyo contenido tiene la huella h: guardado si ya está; si no, de la red, y solo se guarda si calza.
async function trae(url, h) {
  const caja = await caches.open(OBJETOS), hay = await caja.match(objetoURL(h));
  if (hay) return { r: copiaDe(hay, hay.body), guardado: true };
  let r = await deViejas(url, h), buf = null;
  if (!r) {
    r = await fetch(url, { cache: 'no-cache' });
    if (r.status !== 200) return { r, guardado: false };
    buf = await r.arrayBuffer();
    if ((await huella(buf)) !== h) { // servidor atrasado (o lista atrasada): otra vez, esquivando las copias intermedias
      const otra = await fetch(url + (url.includes('?') ? '&' : '?') + 'h=' + h, { cache: 'reload' }).catch(() => null);
      const nuevo = otra?.status === 200 ? await otra.arrayBuffer() : null;
      if (!nuevo || (await huella(nuevo)) !== h) return { r: copiaDe(r, buf), guardado: false }; // se usa, no se guarda
      r = otra; buf = nuevo;
    }
    r = copiaDe(r, buf);
  }
  const guardado = await caja.put(objetoURL(h), r.clone()).then(() => true, () => false); // sin espacio: se sigue sin guardar
  return { r, guardado };
}

// Con la versión nueva ya cargada: rescata lo que sirva de las cachés antiguas y bota lo que nadie usa.
async function barre(nombre) {
  const nuevas = new Map(adoptando);
  barridos.add(nuevas);
  try { await barreSalvo(nombre, nuevas); } finally { barridos.delete(nuevas); }
}
async function barreSalvo(nombre, nuevas) {
  const vivos = new Set((await self.clients.matchAll({ includeUncontrolled: true, type: 'all' })).map((c) => c.id));
  const meta = await caches.open(META), enUso = new Set([nombre]);
  const nombreDe = (req) => decodeURIComponent(req.url.slice(metaURL('').length));
  for (const k of ['actual', 'buena']) { const v = await lee(k); if (v) enUso.add(v.nombre); }
  for (const req of await meta.keys()) {
    const k = nombreDe(req);
    if (!k.startsWith('id:')) continue;
    if (vivos.has(k.slice(3))) enUso.add(await (await meta.match(req)).json()); else await meta.delete(req);
  }
  const enListas = (await Promise.all([...enUso].filter((n) => n.startsWith(LISTA)).map(listaDe))).filter(Boolean);
  const usadas = new Set(enListas.flatMap((l) => Object.values(l)));
  const objetos = await caches.open(OBJETOS);
  for (const n of await caches.keys()) {
    if (!n.startsWith(PREFIJO) || enUso.has(n)) continue;
    const vieja = await caches.open(n);
    for (const req of await vieja.keys()) {
      const faltan = [];
      for (const l of enListas) { const h = enLista(l, req.url); if (h && !(await objetos.match(objetoURL(h)))) faltan.push(h); }
      if (!faltan.length) continue;
      const r = await vieja.match(req), buf = r && (await r.arrayBuffer()), h = buf && (await huella(buf));
      if (faltan.includes(h)) await objetos.put(objetoURL(h), copiaDe(r, buf)).catch(() => {});
    }
    await caches.delete(n);
  }
  const esNueva = (h) => [...nuevas.values()].some((l) => Object.values(l).includes(h));
  for (const req of await objetos.keys()) { const h = req.url.slice(objetoURL('').length); if (!usadas.has(h) && !esNueva(h)) await objetos.delete(req); }
  for (const req of await meta.keys()) {
    const k = nombreDe(req);
    if (k.startsWith('lista:') && !enUso.has(k.slice(6)) && !nuevas.has(k.slice(6))) { listas.delete(k.slice(6)); await meta.delete(req); }
  }
}

// Nombre de la caché de lo que está publicado ahora. pagina: la respuesta de index.html recién pedida.
async function publicada(pagina) {
  const pedida = fetch(RAIZ + 'archivos.json', { cache: 'no-cache' }).catch(() => null); // a la vez que version.json
  const v = await fetch(RAIZ + 'version.json', { cache: 'no-store' });
  if (!v.ok) return null;
  const marcaV = marca(v), { version, sw } = await v.json();
  if (sw === false) { await botaTodo(); return null; }
  const conLista = await adopta(version, await pideLista(version, pedida), pagina).catch(() => null);
  if (conLista) return conLista;
  if (!marcaV || !marca(pagina)) return null;
  // GitHub Pages atiende desde varios servidores, y cada uno fecha la misma publicación con un segundo o dos de diferencia:
  // con la misma versión y a menos de 10 minutos es la misma, y sigue valiendo la caché que ya hay.
  const f = fecha(pagina), antes = await lee('actual'), misma = !!antes && antes.nombre.startsWith(PREFIJO) && !!f && antes.version === version && Math.abs(f - antes.fecha) < 600000;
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
    const nombre = red.then((r) => (r.ok ? publicada(r.clone()) : null), sinRed);
    if (e.resultingClientId) e.waitUntil(asigna(e.resultingClientId, nombre));
    e.waitUntil(red.then(async (r) => {
      const copia = r.ok ? r.clone() : null, n = await nombre;
      if (copia && n?.startsWith(PREFIJO)) { await (await caches.open(n)).put(INDICE, copia); await limpia(n); }
    }).catch(() => {}));
    e.respondWith(red.then(async (r) => {
      if (r.redirected) return Response.redirect(r.url);
      const n = r.ok && (await nombre.catch(() => null)); // con lista, la página es la que calza con ella
      return (n && n.startsWith(LISTA) && (await paginaDe(n))) || r.clone();
    }, async (error) => {
      const n = await nombre, copia = n && (await paginaDe(n));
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
  if (nombre.startsWith(LISTA)) {
    const lista = await listaDe(nombre), h = lista && enLista(lista, url);
    return h ? (await trae(url, h)).r : fetch(e.request);
  }
  const caja = await caches.open(nombre), hay = await caja.match(url, { ignoreVary: true });
  if (hay) return fresca(hay);
  const r = await fetch(url, { cache: 'no-cache' });
  if (r.status === 200 && alDia(r, nombre)) e.waitUntil(caja.put(url, r.clone()).catch(() => {})); // sin espacio: se sigue sin guardar
  return fresca(r);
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
      if (nueva?.startsWith(PREFIJO)) await (await caches.open(nueva)).put(INDICE, r);
      return nueva;
    }));
    if (!n) return;
    const lista = n.startsWith(LISTA) ? await listaDe(n) : null;
    if (n.startsWith(LISTA) && !lista) return;
    const caja = lista ? null : await caches.open(n);
    const cola = e.data.urls.filter((u) => u.startsWith(RAIZ) && !u.endsWith('/version.json'));
    let completa = true;
    await Promise.all(Array.from({ length: 4 }, async () => {
      for (let u; (u = cola.pop());) {
        try {
          if (lista) {
            const h = enLista(lista, u);
            if (h && !(await trae(u, h)).guardado) completa = false;
            continue;
          }
          if (await caja.match(u, { ignoreVary: true })) continue;
          const r = await fetch(u, { cache: 'no-cache' });
          if (r.status === 200 && alDia(r, n)) await caja.put(u, r);
        } catch { completa = false; /* sin red o sin espacio: se pedirá la próxima vez */ }
      }
    }));
    if (!lista) return limpia(n);
    if (completa) await anota('buena', { nombre: n }); // esta versión ya se puede abrir sin conexión
    await barre(n);
  })());
});

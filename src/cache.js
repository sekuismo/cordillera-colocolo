// Registra sw.js (la caché para la visita siguiente) con el juego ya cargado, para no competir con la primera descarga.
// En un servidor de desarrollo (localhost o red local) va apagado. ?sw=1 lo fuerza; ?sw=0 lo quita y borra lo guardado.
const LOCAL = /^(localhost|127\.|\[::1\]|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|\.local$/;

async function quita() {
  const r = await navigator.serviceWorker.getRegistration(new URL('../', import.meta.url));
  await r?.unregister();
  for (const n of await caches.keys()) if (n.startsWith('santiago-')) await caches.delete(n);
}

// deWorkers: URL que pidieron los workers, que la página no ve.
export async function activaCache(deWorkers) {
  if (!('serviceWorker' in navigator) || !window.caches) return;
  const q = new URLSearchParams(location.search).get('sw');
  try {
    if (q === '0') return await quita();
    if (q !== '1' && LOCAL.test(location.hostname)) return;
    const v = await fetch(new URL('../version.json', import.meta.url), { cache: 'no-store' }).catch(() => null);
    if (!v?.ok) return; // sin conexión: queda como está
    if ((await v.json()).sw === false) return await quita();
    await navigator.serviceWorker.register(new URL('../sw.js', import.meta.url), { updateViaCache: 'none' });
    const { active } = await navigator.serviceWorker.ready;
    const guarda = () => active.postMessage({ tipo: 'guarda', urls: [...new Set([
      ...performance.getEntriesByType('resource').map((r) => r.name), ...deWorkers,
      ...['worker.js', 'carve-worker.js', 'shadow-worker.js', 'zona-worker.js'].map((f) => new URL(f, import.meta.url).href),
    ])] });
    // Se espera a que la calle termine de llegar, para no competir con ella; la segunda pasada recoge lo que faltó.
    setTimeout(guarda, 15000); setTimeout(guarda, 60000);
  } catch (e) { console.warn('[cache]', e); }
}

// Carga común: servidor estático, Chromium por software como un teléfono y los 6 lugares de la medición.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { chromium } = createRequire(import.meta.url)('playwright');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.wasm': 'application/wasm' };

export function servir(carpeta = REPO) { // puerto libre cualquiera
  const raiz = path.resolve(carpeta);
  const s = http.createServer((q, r) => {
    const f = path.join(raiz, decodeURIComponent(q.url.split('?')[0]).slice(1) || 'index.html');
    let d; try { if (!f.startsWith(raiz)) throw 0; d = fs.readFileSync(f); } catch { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'Content-Type': TIPOS[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d);
  });
  return new Promise((ok) => s.listen(0, '127.0.0.1', () => ok(s)));
}

// Lugares: [nombre, x, z] en metros del juego, o [nombre, {lat, lon}].
export const LUGARES = [
  ['centro', { lat: -33.4378, lon: -70.6505 }], ['nunoa', 17655, 46742], ['maipu', 4323, 49622],
  ['puente_alto', 24060, 57705], ['san_cristobal', { lat: -33.4203, lon: -70.6298 }], ['cordillera', { lat: -33.3530, lon: -70.3130 }],
];

export async function abrir(raiz, { busqueda = '', ancho = 412, alto = 915, dpr = 2.625, movil = true, inicio = null } = {}) {
  const servidor = await servir(raiz);
  const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] });
  const pag = await nav.newPage({ viewport: { width: ancho, height: alto }, deviceScaleFactor: dpr, isMobile: movil, hasTouch: movil, serviceWorkers: 'block' });
  const avisos = [];
  pag.on('pageerror', (e) => avisos.push('PAGEERROR ' + e.message));
  pag.on('console', (m) => { if (m.type() === 'error') avisos.push(m.text()); });
  const red = { n: 0 };
  pag.on('request', () => red.n++); pag.on('requestfinished', () => red.n--); pag.on('requestfailed', () => red.n--);
  if (inicio) await pag.addInitScript(inicio);
  await pag.goto(`http://127.0.0.1:${servidor.address().port}/?q=lo&sw=0${busqueda}`);
  await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 600000, polling: 500 });
  const M = JSON.parse(fs.readFileSync(path.join(raiz, 'data/manifest.json')));
  const donde = (l) => (typeof l[1] === 'object' ? [(l[1].lon - M.core.west) * M.mPerDegLon, (M.core.north - l[1].lat) * M.mPerDegLat] : [l[1], l[2]]);
  return { nav, pag, avisos, red, donde, cerrar: async () => { await nav.close(); servidor.close(); } };
}

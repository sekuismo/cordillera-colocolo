// Primera visita con la caché vacía: cada archivo pedido, peso en la red, cuándo, quién lo pide y si llegó antes del botón.
//   node tools/arranque/mide.mjs <carpeta del juego> <salida.json> --q hi|lo --mbps 20 [--lat 80] [--veces 1] [--despues 8] [--real] (Chrome con la gráfica del equipo)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { servir } from './servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const [raiz, salida] = process.argv.slice(2), op = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const q = op('q', 'hi'), mbps = +op('mbps', 20), latencia = +op('lat', 80), veces = +op('veces', 1), despues = +op('despues', 0);
const pasadas = [];
for (let v = 0; v < veces; v++) {
  const s = await servir(path.resolve(raiz), { mbps, latencia });
  const nav = await chromium.launch(process.argv.includes('--real') ? { channel: 'chrome', headless: false, args: ['--ignore-certificate-errors'] } : { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--ignore-certificate-errors'] });
  const ctx = await nav.newContext({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1, serviceWorkers: 'block', ignoreHTTPSErrors: true });
  const pag = await ctx.newPage(), errores = [], quien = new Map();
  pag.on('pageerror', (e) => errores.push('PAGEERROR ' + e.message));
  pag.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
  const cdp = await ctx.newCDPSession(pag);
  await cdp.send('Network.enable');
  cdp.on('Network.requestWillBeSent', ({ request, initiator }) => {
    if (!request.url.startsWith(s.url)) return;
    const pila = initiator.stack?.callFrames?.[0]?.url || initiator.stack?.parent?.callFrames?.[0]?.url || initiator.url || initiator.type;
    quien.set(decodeURIComponent(request.url.slice(s.url.length).split('?')[0]) || 'index.html', pila.startsWith(s.url) ? pila.slice(s.url.length).split('?')[0] || 'index.html' : pila);
  });
  await pag.route(/^https?:\/\/(?!localhost)/, (r) => r.abort()); // nada de fuera: la foto en vivo no es parte del arranque
  // La hora del botón la toma la página al aparecer (el primer cuadro, por software, tapa el hilo varios segundos).
  await pag.addInitScript(() => {
    const o = new MutationObserver(() => { const b = document.querySelector('#start'); if (b && !b.hidden && !window.__tBoton) { window.__tBoton = performance.timeOrigin + performance.now(); o.disconnect(); } });
    o.observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden'] });
  });
  const t0 = performance.now(), reloj0 = performance.timeOrigin + t0;
  await pag.goto(`${s.url}?q=${q}&sw=0&sinrevisar`, { waitUntil: 'commit' });
  await pag.waitForFunction(() => { const b = document.querySelector('#start'); return b && !b.hidden && window.__juego; }, null, { timeout: 600000, polling: 100 });
  const boton = t0 + (await pag.evaluate(() => window.__tBoton)) - reloj0;
  if (despues) await pag.waitForTimeout(despues * 1000);
  const pedidos = s.log.map((e) => ({ archivo: e.p, KB: +(e.bytes / 1000).toFixed(1), estado: e.estado, desde: +((e.t0 - t0) / 1000).toFixed(2), hasta: e.t1 && +((e.t1 - t0) / 1000).toFixed(2), quien: quien.get(e.p) || 'worker', antes: e.t0 < boton }));
  pasadas.push({ boton: +((boton - t0) / 1000).toFixed(2), MBantes: +(pedidos.filter((p) => p.antes).reduce((a, p) => a + p.KB, 0) / 1000).toFixed(2), pedidosAntes: pedidos.filter((p) => p.antes).length, perdidos: pedidos.filter((p) => p.estado !== 200).map((p) => p.archivo), errores, pedidos });
  await nav.close(); s.cierra();
  const r = pasadas.at(-1);
  console.log(`q=${q} ${mbps} Mbps: botón ${r.boton} s, ${r.MBantes} MB antes (${r.pedidosAntes} pedidos), perdidos ${r.perdidos.length}, errores ${r.errores.length}`);
}
fs.writeFileSync(salida, JSON.stringify({ q, mbps, latencia, pasadas }, null, 1));

// Órdenes de dibujo, triángulos y tiempo de armado en el juego real (Chromium por software).
//   node tools/plazas/mide.mjs sitios.json [--q hi|lo]      sitios.json: de tools/plazas/sitios.mjs
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { servir } from '../pruebas_gpu/servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const [lista, ...r] = process.argv.slice(2), op = (n, d) => { const i = r.indexOf('--' + n); return i < 0 ? d : r[i + 1]; };
const q = op('q', 'hi'), PUERTO = q === 'hi' ? 8161 : 8162, sitios = JSON.parse(fs.readFileSync(lista, 'utf8'));
const servidor = await servir(PUERTO, 'HEAD');
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pag = await nav.newPage({ viewport: { width: 640, height: 360 }, serviceWorkers: 'block' });
const avisos = [], pedidos = [];
pag.on('pageerror', (e) => avisos.push('PAGEERROR ' + e.message));
pag.on('console', (m) => { if (m.type() === 'error') avisos.push(m.text()); });
let pendientes = 0;
pag.on('request', (p) => { pendientes++; pedidos.push(p.url()); }); pag.on('requestfinished', () => pendientes--); pag.on('requestfailed', () => pendientes--);
await pag.goto(`http://localhost:${PUERTO}/?q=${q}&sw=0`);
await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 1000 });
const antes = pedidos.filter((u) => /plazas/.test(u)).map((u) => u.replace(/^.*?\/(src|data)/, '$1'));
console.log('pedido antes de «jugar»:', antes);
await pag.evaluate(() => { const J = window.__juego; J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.(); J.env.auto = false; J.env.forceStorm = false; });
const asienta = async () => {
  let antes = '', iguales = 0;
  for (let i = 0; i < 80 && iguales < 4; i++) {
    const firma = await pag.evaluate(() => { const J = window.__juego; J.scene.visible = false; for (let k = 0; k < 8; k++) J.frame(); J.scene.visible = true; return J.plazas.stats.vertices + '/' + J.plazas.cola.length + '/' + J.plazas.porPreparar.length; });
    await pag.waitForTimeout(200);
    iguales = pendientes <= 0 && firma === antes && firma.endsWith('/0/0') ? iguales + 1 : 0; antes = firma;
  }
};
const filas = [];
for (const s of sitios) {
  await pag.evaluate((s) => { const J = window.__juego, a = (s.r * Math.PI) / 180; J.player.teleport(s.x, s.z, Math.atan2(-Math.sin(a), Math.cos(a))); J.env.setHour(s.hora ?? 15); }, s);
  await asienta();
  filas.push(await pag.evaluate((s) => {
    const J = window.__juego, c = J.camera, a = (s.r * Math.PI) / 180, y = J.hf.height(s.x, s.z, true) + 1.7, R = J.renderer;
    J.frame(); c.position.set(s.x, y, s.z); c.lookAt(s.x + Math.sin(a) * 10, y - 1, s.z - Math.cos(a) * 10); c.updateMatrixWorld();
    R.info.autoReset = false;
    const pinta = (si) => { J.plazas.group.visible = si; R.info.reset(); R.render(J.scene, c); return [R.info.render.calls, R.info.render.triangles]; };
    const sin = pinta(false), con = pinta(true); R.info.autoReset = true;
    return { vista: s.n, ordenes: [sin[0], con[0]], triangulos: [sin[1], con[1]], enMalla: J.plazas.trozos.tope / 3, sinLugar: J.plazas.stats.sinLugar };
  }, s));
}
console.table(filas.map((f) => ({ vista: f.vista, 'órdenes antes': f.ordenes[0], después: f.ordenes[1], 'triángulos antes': f.triangulos[0], 'después ': f.triangulos[1], nuevos: f.triangulos[1] - f.triangulos[0], 'en malla': f.enMalla, 'no cupo': f.sinLugar })));
// caminando: 1,4 m por cuadro (unos 80 m/s, más que corriendo) por varios parques; tiempo de update() en los cuadros en que arma
const ms = await pag.evaluate(async (sitios) => {
  const J = window.__juego, out = [];
  for (const s of sitios) {
    const a = (s.r * Math.PI) / 180;
    J.plazas.stats.ms.length = 0;
    for (let k = 0; k < 450; k++) { J.player.teleport(s.x + Math.sin(a) * (k - 100) * 1.4, s.z - Math.cos(a) * (k - 100) * 1.4, Math.atan2(-Math.sin(a), Math.cos(a))); J.scene.visible = false; J.frame(); J.scene.visible = true; if (k % 15 === 0) await new Promise((ok) => setTimeout(ok, 30)); }
    out.push(...J.plazas.stats.ms);
  }
  return out;
}, sitios.filter((_, i) => i % 4 === 1));
ms.sort((a, b) => a - b);
const p = (x) => +ms[Math.min(ms.length - 1, Math.floor(x * ms.length))].toFixed(2);
console.log(q, 'update() caminando:', { cuadros: ms.length, mediana: p(0.5), p95: p(0.95), p99: p(0.99), peor: p(1) });
console.log('avisos:', [...new Set(avisos)].slice(0, 8));
await nav.close(); servidor.close();

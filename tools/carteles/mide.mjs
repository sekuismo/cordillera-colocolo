// En el juego real: (1) de una muestra de instituciones que dependen de signs.js, cuántas muestran de verdad su cartel;
// (2) cuánto tarda por cuadro carteles.update al recorrerlas.   node tools/carteles/mide.mjs [cuántas]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { servir } from '../pruebas_gpu/servidor.mjs';
import { gz, zonasDe, dentro, RAIZ, ZONA, Rejilla } from './consultas.mjs';
import { universo } from './instituciones.mjs';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
registerHooks({ resolve: (q, c, n) => (q === 'three' ? { url: pathToFileURL(path.join(RAIZ, 'vendor/three.module.min.js')).href, shortCircuit: true } : n(q, c)) });
const { leerZona } = await import('../../src/equipamiento.js');
const { chromium } = createRequire(import.meta.url)('playwright');
const G = new Rejilla(64), equip = [];
for (const [f, i, k] of zonasDe('data/equip')) for (const o of leerZona(JSON.parse(gz(f)), i, k).obj) { equip.push(o); const xs = o.P.map((q) => q[0]), zs = o.P.map((q) => q[1]); G.pon(o, Math.min(...xs) - 2, Math.min(...zs) - 2, Math.max(...xs) + 2, Math.max(...zs) + 2); }
const U = universo({ equip, edificio: (x, z) => G.en(x, z).find((o) => dentro(o.P, x, z)) || null }).filter((u) => u.poi && u.ya).sort((a, b) => a.x - b.x);
const N = +process.argv[2] || 30, muestra = Array.from({ length: N }, (_, i) => U[Math.floor(((i + 0.5) / N) * U.length)]);
const servidor = await servir(8170, 'HEAD');
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pag = await nav.newPage({ viewport: { width: 640, height: 360 }, serviceWorkers: 'block' });
const errores = [];
pag.on('pageerror', (e) => errores.push(e.message));
let pendientes = 0;
pag.on('request', () => pendientes++); pag.on('requestfinished', () => pendientes--); pag.on('requestfailed', () => pendientes--);
await pag.goto('http://localhost:8170/?q=hi&sw=0');
await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 1000 });
await pag.evaluate(() => { const J = window.__juego; J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.(); });
let si = 0; const no = [];
for (const u of muestra) {
  await pag.evaluate((u) => window.__juego.player.teleport(u.x + 12, u.z + 12, 0), { x: u.x, z: u.z });
  let antes = '', iguales = 0;
  for (let i = 0; i < 60 && iguales < 4; i++) {
    const firma = await pag.evaluate(() => { const J = window.__juego; J.scene.visible = false; for (let k = 0; k < 40; k++) J.frame(); J.scene.visible = true; return J.signs.sig.length + ':' + J.signs.quien.length + ':' + !!J.signs.obra; });
    await pag.waitForTimeout(250); iguales = pendientes <= 0 && firma === antes ? iguales + 1 : 0; antes = firma;
  }
  const hay = await pag.evaluate((n) => window.__juego.signs.quien.some((q) => q.n === n), u.nombre);
  if (hay) si++; else no.push(u.nombre);
}
const ms = await pag.evaluate(() => { const t = [...window.__juego.carteles.stats.tiempos].sort((a, b) => a - b); return { n: t.length, p50: t[t.length >> 1], p95: t[Math.floor(t.length * 0.95)], p99: t[Math.floor(t.length * 0.99)], peor: window.__juego.carteles.stats.peor }; });
const R = { muestra: N, conCartel: si, sinCartel: no, ms, errores };
console.log(JSON.stringify(R));
await nav.close(); servidor.close();

// Cuánto demora campo.update caminando, en el juego real (CPU; Chromium por software).  node tools/campo/medir.mjs [--lo]
import { createRequire } from 'node:module';
import { servir } from '../pruebas_gpu/servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const Q = process.argv.includes('--lo') ? 'lo' : 'hi', PUERTO = 8143;
const servidor = await servir(PUERTO, 'HEAD');
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pag = await nav.newPage({ viewport: { width: 640, height: 360 }, serviceWorkers: 'block' });
pag.setDefaultTimeout(900000);
const errores = [];
pag.on('pageerror', (e) => errores.push(e.message));
pag.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errores.push(m.text()); });
const pedidos = [];
pag.on('request', (r) => { if (r.url().includes('/data/campo/')) pedidos.push(r.url().split('/data/campo/')[1]); });
await pag.goto(`http://localhost:${PUERTO}/?q=${Q}&sw=0`);
await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 1000 });
console.log('antes de jugar se pidió:', pedidos.join(' ') || 'nada');
await pag.evaluate(() => { const J = window.__juego; J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.(); });
// Tres caminatas: el Cementerio General, una subestación con su barrio y el Parque del Recuerdo.
for (const [nombre, x, z, dx, dz] of [['Cementerio General', 14100, 40750, -0.3, -1], ['Parque del Recuerdo', 15300, 37400, 0.3, -1], ['Maipú', 10700, 53300, 0.2, -1]]) {
  await pag.evaluate(({ x, z }) => window.__juego.player.teleport(x, z, 0), { x, z });
  for (let i = 0; i < 25; i++) { await pag.evaluate(() => { const J = window.__juego; J.scene.visible = false; for (let k = 0; k < 3; k++) J.frame(); J.scene.visible = true; }); await pag.waitForTimeout(250); }
  const r = await pag.evaluate(async ({ x, z, dx, dz }) => {
    const J = window.__juego, c = J.camera, T = [], l = Math.hypot(dx, dz);
    for (let i = 0; i < 2400; i++) {
      const s = i * 0.25, X = x + (dx / l) * s, Z = z + (dz / l) * s; // 600 m
      c.position.set(X, J.hf.height(X, Z, true) + 1.7, Z); c.updateMatrixWorld();
      const t = performance.now(); J.campo.update(c); T.push(performance.now() - t);
      if (i % 40 === 0) await new Promise((ok) => setTimeout(ok, 30));
    }
    T.sort((a, b) => a - b);
    const q = (p) => +T[Math.floor(p * (T.length - 1))].toFixed(2);
    return { mediana: q(0.5), p99: q(0.99), peor: q(1), sobre2: T.filter((t) => t > 2.05).length, cuadros: T.length, vertices: J.campo.cerca.tope, sinLugar: J.campo.stats.sinLugar };
  }, { x, z, dx, dz });
  console.log(nombre, JSON.stringify(r));
}
console.log('errores:', errores.slice(0, 5));
await nav.close(); servidor.close();

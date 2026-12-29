// Tiempo de armado caminando: en cada lugar se llega de golpe y se camina 300 m, un paso de 1,4 m por llamada, midiendo cada
// update() de monumentos (Chromium por software; es tiempo de procesador).
//   node tools/monumentos/mide.mjs [--calidad hi|lo] [salida.json]
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { servir } from '../pruebas_gpu/servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const r = process.argv.slice(2), i = r.indexOf('--calidad'), calidad = i < 0 ? 'hi' : r.splice(i, 2)[1], salida = r[0];
const LUGARES = [['Plaza de Armas', 13860, 42990], ['Alameda', 13550, 43700], ['Santa Lucía', 14450, 43340], ['Parque Forestal', 14900, 42650], ['Providencia', 16900, 41850], ['Ñuñoa', 18500, 44500], ['Maipú', 3400, 51100], ['Los Cerrillos', 9550, 48450]];
const servidor = await servir(8142, 'HEAD');
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pag = await nav.newPage({ viewport: { width: 640, height: 360 }, serviceWorkers: 'block' });
const errores = [];
pag.on('pageerror', (e) => errores.push(e.message));
pag.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errores.push(m.text()); });
await pag.goto(`http://localhost:8142/?q=${calidad}&sw=0`);
await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 1000 });
await pag.evaluate(() => { const J = window.__juego; J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.(); });
const todo = [], por = [];
for (const [n, x, z] of LUGARES) {
  await pag.evaluate(([x, z]) => { const J = window.__juego; J.player.teleport(x, z, 1.57); J.scene.visible = false; for (let k = 0; k < 4; k++) J.frame(); J.scene.visible = true; }, [x, z]);
  for (let k = 0; k < 8; k++) { await pag.evaluate(() => { const J = window.__juego; J.scene.visible = false; for (let q = 0; q < 5; q++) J.frame(); J.scene.visible = true; }); await pag.waitForTimeout(400); }
  const res = await pag.evaluate(async ([x, z]) => {
    const J = window.__juego, m = J.monumentos, c = J.camera, t = [];
    J.renderer.render(J.scene, c);
    const una = (px) => { c.position.set(px, m.cota(px, z) + 1.7, z); c.updateMatrixWorld(); const t0 = performance.now(); m.update(c); t.push(performance.now() - t0); };
    for (let k = 0; k < 215; k++) { una(x + k * 1.4); if (k % 10 === 9) await new Promise((ok) => setTimeout(ok, 30)); }
    return { t, cosas: m.hechos.size, vertices: m.stats.vertices, armadas: m.stats.armadas };
  }, [x, z]);
  const s = [...res.t].sort((a, b) => a - b), q = (f) => +s[Math.min(s.length - 1, Math.floor(f * s.length))].toFixed(2);
  por.push({ lugar: n, mediana: q(0.5), p95: q(0.95), max: q(1), cosas: res.cosas, vertices: res.vertices });
  todo.push(...res.t);
  console.log(JSON.stringify(por.at(-1)));
}
todo.sort((a, b) => a - b);
const q = (f) => +todo[Math.min(todo.length - 1, Math.floor(f * todo.length))].toFixed(2);
const R = { calidad, llamadas: todo.length, mediana: q(0.5), p95: q(0.95), p99: q(0.99), max: q(1), sobre10ms: todo.filter((v) => v > 10).length, errores: [...new Set(errores)], lugares: por };
console.log(JSON.stringify({ ...R, lugares: undefined }));
if (salida) fs.writeFileSync(salida, JSON.stringify(R, null, 1));
await nav.close(); servidor.close();

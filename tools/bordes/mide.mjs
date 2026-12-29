// Mide en el juego (Chromium por software): órdenes y triángulos que suman los bordes en 12 vistas, ms de cada paso de armado,
// que detengan, que ?bordes=0 no pida nada y que la consola no dé errores. node tools/bordes/mide.mjs [salida.json]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { servir } from '../pruebas_gpu/servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const sitios = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'sitios.json'), 'utf8')).filter((_, i) => i % 3 !== 2); // 12 vistas
const salida = process.argv[2], PUERTO = +process.env.PUERTO || 8151;
const servidor = await servir(PUERTO, 'HEAD');
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

async function abre(q) {
  const pag = await nav.newPage({ viewport: { width: 640, height: 360 }, serviceWorkers: 'block' }), avisos = [], pedidos = [];
  pag.on('pageerror', (e) => avisos.push('PAGEERROR ' + e.message));
  pag.on('console', (m) => { if (m.type() === 'error' || /\[bordes\]|Shader Error/.test(m.text())) avisos.push(m.text()); });
  pag.on('request', (r) => { if (/bordes/.test(new URL(r.url()).pathname)) pedidos.push(r.url().split('/').slice(-2).join('/')); });
  await pag.goto(`http://localhost:${PUERTO}/?sw=0&${q}`);
  await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 1000 });
  const antes = pedidos.length;
  await pag.evaluate(() => { const J = window.__juego; J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.(); J.env.auto = false; });
  return { pag, avisos, pedidos, antes };
}
const res = {};
for (const q of ['hi', 'lo']) {
  const { pag, avisos, pedidos, antes } = await abre('q=' + q), vistas = [], pasos = [];
  for (const s of sitios) {
    await pag.evaluate((s) => { const J = window.__juego, a = (s.rumbo * Math.PI) / 180; J.player.teleport(s.x, s.z, Math.atan2(Math.sin(a), -Math.cos(a))); J.env.setHour(15); }, s);
    for (let i = 0; i < 40; i++) {
      const listo = await pag.evaluate(() => { const J = window.__juego; J.scene.visible = false; for (let k = 0; k < 6; k++) J.frame(); J.scene.visible = true; const b = J.bordes; return !!(b && b.malla && !b.cola.length && !b.obra && b.stats.armadas); });
      await pag.waitForTimeout(150); if (listo && i > 6) break;
    }
    vistas.push(await pag.evaluate((s) => {
      const J = window.__juego, c = J.camera, b = J.bordes, a = (s.rumbo * Math.PI) / 180, fx = Math.sin(a), fz = -Math.cos(a), y = b.cota(s.x, s.z) + 1.65;
      c.position.set(s.x, y, s.z); c.lookAt(s.x + fx * 20, y - 2, s.z + fz * 20); c.updateMatrixWorld();
      // armado desde cero, midiendo cada paso como si fuera un cuadro
      for (const k of [...b.hechas]) b._suelta(k); b.obra = null; b.cola = []; b.cambio = true;
      const t = [];
      for (let k = 0; k < 3000; k++) { const t0 = performance.now(); b.update(c); t.push(performance.now() - t0); if (!b.cambio && !b.cola.length && !b.obra) break; }
      const m = b.malla.trozos.malla;
      const cuenta = (v) => { m.visible = v; J.renderer.info.autoReset = false; J.renderer.info.reset(); J.renderer.render(J.scene, c); const r = [J.renderer.info.render.calls, J.renderer.info.render.triangles]; J.renderer.info.autoReset = true; return r; };
      cuenta(false); const sin = cuenta(false), con = cuenta(true);
      return { nombre: s.nombre, ordenes: con[0] - sin[0], tris: con[1] - sin[1], trisSin: sin[1], ordenesSin: sin[0], vertices: b.stats.vertices, sinSitio: b.stats.sinSitio, t: t.map((x) => +x.toFixed(2)) };
    }, s));
    pasos.push(...vistas.at(-1).t); delete vistas.at(-1).t;
  }
  // detiene: caminando contra una baranda, el cuerpo queda afuera
  const choque = await pag.evaluate(() => {
    const J = window.__juego, b = J.bordes; let n = 0, para = 0;
    for (const c of b.celdas.values()) for (const it of c.l) {
      if (it.t !== 0 && (it.t < 3 || it.t > 7)) continue;
      const L = Math.hypot(it.dx, it.dz), mx = it.x + it.dx / L, mz = it.z + it.dz / L, y = b.cota(mx, mz); // al medio del primer módulo
      if (n >= 200) break; n++; const p = J.player.collide(mx - (it.dz / L) * 0.05, mz + (it.dx / L) * 0.05, y); if (Math.hypot(p[0] - mx, p[1] - mz) > 0.2) para++;
    }
    return { probadas: n, detienen: para };
  });
  pasos.sort((x, z) => x - z);
  const p = (k) => pasos[Math.min(pasos.length - 1, Math.floor(pasos.length * k))];
  res[q] = { vistas, armado: { pasos: pasos.length, mediana: p(0.5), p95: p(0.95), peor: pasos.at(-1) }, choque, pedidosAntesDeJugar: antes, avisos: [...new Set(avisos)].slice(0, 8) };
  await pag.close();
}
{
  const { pag, avisos, pedidos } = await abre('q=lo&bordes=0');
  await pag.evaluate(() => { const J = window.__juego; J.scene.visible = false; for (let k = 0; k < 20; k++) J.frame(); });
  await pag.waitForTimeout(2000);
  res.apagado = { pedidos: pedidos.length, cuales: pedidos.slice(0, 5), avisos: [...new Set(avisos)].slice(0, 4) };
}
console.log(JSON.stringify(res, (k, v) => (k === 'vistas' ? v.map((x) => `${x.nombre} +${x.ordenes} órdenes +${x.tris} tris (de ${x.ordenesSin}/${x.trisSin})`) : v), 1));
if (salida) fs.writeFileSync(salida, JSON.stringify(res));
await nav.close(); servidor.close();

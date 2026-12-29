// Qué hay a 150 m, 10 s después de partir, en 8 lugares, con la red frenada a 20 Mbps y la caché vacía. Los cuadros corren
// sin dibujar (por software cada uno tarda segundos y falsearía el plazo); al final se dibuja uno y se guarda la foto.
//   node tools/arranque/primer.mjs <carpeta del juego> <salida.json> <carpeta de fotos>
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { servir } from './servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const [raiz, salida, fotos] = process.argv.slice(2);
export const LUGARES = [ // [nombre, lat, lon, rumbo en radianes del animal]
  ['plaza_armas', -33.43773, -70.65081, -1.824], ['mahuida', -33.4546, -70.5176, 1.75], ['nunoa', -33.45565, -70.59395, 1.6], ['providencia', -33.42723, -70.61656, 0],
  ['maipu', -33.5102, -70.7572, 0], ['la_florida', -33.5195, -70.5995, 1.6], ['puente_alto', -33.6095, -70.5757, 3.14], ['san_jose', -33.64038, -70.3529, 0],
];
const M = JSON.parse(fs.readFileSync(path.join(raiz, 'data/manifest.json'), 'utf8'));
fs.mkdirSync(fotos, { recursive: true });
const solo = process.env.SOLO?.split(',');
const todo = {};
for (const [nombre, lat, lon, yaw] of LUGARES) {
  if (solo && !solo.includes(nombre)) continue;
  const x = (lon - M.core.west) * M.mPerDegLon, z = (M.core.north - lat) * M.mPerDegLat;
  const s = await servir(path.resolve(raiz), { mbps: 20, latencia: 80 });
  const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--ignore-certificate-errors'] });
  const ctx = await nav.newContext({ viewport: { width: 640, height: 360 }, serviceWorkers: 'block', ignoreHTTPSErrors: true });
  await ctx.addInitScript((p) => { localStorage.setItem('cordillera:recorrido:v1', JSON.stringify({ activo: false, etapa: 0, hechas: [], saltadas: [], completo: false, pos: p })); Math.random = (() => { let a = 7; return () => ((a = (a * 16807) % 2147483647) / 2147483647); })(); }, [x, z, yaw]);
  const pag = await ctx.newPage(), errores = [];
  pag.on('pageerror', (e) => errores.push('PAGEERROR ' + e.message));
  pag.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) errores.push(m.text()); });
  await pag.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  await pag.goto(`${s.url}?q=hi&sw=0&sinrevisar`, { waitUntil: 'commit' });
  await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 600000, polling: 50 });
  await pag.evaluate(() => { const J = window.__juego; J.scene.visible = false; J.env.auto = false; J.env.setHour(15); J.env.forceStorm = false; J.start(); });
  await pag.waitForTimeout(10000);
  const r = await pag.evaluate(() => {
    const J = window.__juego, p = J.player, R = 150, mallas = {};
    J.scene.visible = true; J.scene.updateMatrixWorld();
    let n = 0;
    const va = (o, ruta) => {
      if (!o.visible) return;
      if ((o.isMesh || o.isPoints) && o.geometry.attributes.position && !o.isSkinnedMesh) {
        const e = o.matrixWorld.elements, g = o.geometry; let c = 0;
        const cerca = (x, y, z) => Math.hypot(e[0] * x + e[4] * y + e[8] * z + e[12] - p.x, e[2] * x + e[6] * y + e[10] * z + e[14] - p.z) <= R;
        if (o.isInstancedMesh) { const a = o.instanceMatrix.array; for (let i = 0; i < o.count; i++) if (cerca(a[i * 16 + 12], a[i * 16 + 13], a[i * 16 + 14])) c++; }
        else if (g.isInstancedBufferGeometry) c = Number.isFinite(g.instanceCount) ? g.instanceCount : 0; // sin posición común: el total
        else { const q = g.attributes.position, fin = Math.min(q.count, g.drawRange.count === Infinity ? q.count : g.drawRange.start + g.drawRange.count); for (let i = g.drawRange.start; i < fin; i++) if (cerca(q.getX(i), q.getY(i), q.getZ(i))) c++; }
        if (c) { mallas[ruta] = (mallas[ruta] || 0) + c; n += c; }
      }
      o.children.forEach((h, i) => va(h, ruta + '/' + (h.name || i)));
    };
    va(J.scene, '');
    return { total: n, mallas, casas: J.props.zoneCells ? undefined : null };
  });
  await pag.evaluate(() => { const J = window.__juego; J.renderer.setAnimationLoop(null); J.ui.closeCard?.(); J.renderer.compile(J.scene, J.camera); J.frame(); J.frame(); });
  await pag.screenshot({ path: path.join(fotos, nombre + '.jpg'), type: 'jpeg', quality: 80, timeout: 120000 });
  todo[nombre] = { ...r, errores };
  console.log(nombre, r.total, errores.length ? errores.slice(0, 3) : '');
  await nav.close(); s.cierra();
  fs.writeFileSync(salida, JSON.stringify(todo, null, 1));
}

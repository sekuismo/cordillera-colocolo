// Camina en el juego real (choques y pisos del jugador): cruzar vías, subir a un andén y chocar con un cierro, un terminal y un avión.
//   node tools/rieles/camina.mjs
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { createRequire } from 'node:module';
import { servir, RAIZ } from '../pruebas_gpu/servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const lee = (f) => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(RAIZ, f))));
const aero = lee('data/aeropuerto/aero.bin');
const avion = aero.aviones.find((a) => a[3] === 0), [ax, az, ag] = [avion[0] / 10, avion[1] / 10, avion[2] / 1000];
const pruebas = [ // desde, rumbo (grados: 0 norte, 90 este), segundos
  { n: 'cruza las vías (dentro de la faja)', x: 10996, z: 48297, mira: 93, s: 6 },
  { n: 'contra el cierro de la faja', x: 10985, z: 48297, mira: 93, s: 2 },
  { n: 'sube al andén de San Bernardo por las gradas', x: 9476.1, z: 60396.1, mira: 177, s: 3 },
  { n: 'contra un avión quieto', x: ax - Math.sin(ag) * 16, z: az + Math.cos(ag) * 16, mira: (Math.atan2(Math.sin(ag), Math.cos(ag)) * 180) / Math.PI, s: 6, meta: [ax, az] },
];
const srv = await servir(8151, 'HEAD'), nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pag = await nav.newPage({ viewport: { width: 320, height: 200 }, serviceWorkers: 'block' }), avisos = [];
pag.on('pageerror', (e) => avisos.push(e.message));
await pag.goto('http://localhost:8151/?q=lo&sw=0');
await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 1000 });
await pag.evaluate(() => { const J = window.__juego; J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.(); J.env.auto = false; });
for (const p of pruebas) {
  await pag.evaluate((p) => { window.__juego.player.teleport(p.x, p.z, Math.PI - (p.mira * Math.PI) / 180); }, p);
  for (let i = 0; i < 25; i++) { await pag.evaluate(() => { const J = window.__juego; J.scene.visible = false; for (let k = 0; k < 10; k++) J.frame(); J.scene.visible = true; }); await pag.waitForTimeout(150); }
  await pag.evaluate((p) => { const J = window.__juego; J.player.teleport(p.x, p.z, Math.PI - (p.mira * Math.PI) / 180); }, p);
  // paso a paso con los mismos choques y pisos del jugador (player.collide y player.deck), a 3 m/s
  const { out: ruta, frena } = await pag.evaluate((p) => {
    const J = window.__juego, P = J.player, out = [], a = (p.mira * Math.PI) / 180, dx = Math.sin(a) * 0.1, dz = -Math.cos(a) * 0.1;
    let x = p.x, z = p.z, y = J.hf.height(x, z, true);
    for (let i = 0; i < p.s * 30; i++) {
      P.x = x; P.z = z; P.y = y;
      const q = P.collide(x + dx, z + dz, y); x = q[0]; z = q[1];
      const g = J.hf.height(x, z, true), d = P.deck(x, z); y = d > g && y > d - 1.3 ? d : g;
      out.push([x, z, y - g]);
    }
    const q = [x + dx, z + dz], prueba = (n, f) => { const r = f(); return Math.hypot(r[0] - q[0], r[1] - q[1]) > 0.01 ? n : null; };
    out.frena = [prueba('rieles', () => J.rieles.choca(q[0], q[1], y)), prueba('aeropuerto', () => J.aeropuerto.choca(q[0], q[1], y)), prueba('cierro', () => J.props.chocaCierro(q[0], q[1], y)), prueba('casa o árbol', () => J.props.collide(q[0], q[1])), prueba('gente o auto', () => J.vida.choca(q[0], q[1], y, 0.3))].filter(Boolean);
    return { out, frena: out.frena };
  }, p);
  const u = ruta[ruta.length - 1], avance = Math.hypot(u[0] - p.x, u[1] - p.z), alto = Math.max(...ruta.map((q) => q[2]));
  console.log(`${p.n}: avanzó ${avance.toFixed(1)} m de ${p.s * 3}; subió hasta ${alto.toFixed(2)} m sobre el terreno; quedó a ${u[2].toFixed(2)} m, en (${u[0].toFixed(1)}, ${u[1].toFixed(1)})${avance < p.s * 3 - 0.5 ? `; lo frena: ${frena.join(', ') || 'otra cosa'}` : ''}${p.meta ? `; a ${Math.hypot(u[0] - p.meta[0], u[1] - p.meta[1]).toFixed(1)} m del centro del avión` : ''}`);
}
console.log('errores:', avisos);
await nav.close(); srv.close();

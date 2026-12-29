// Mide en el juego (Chromium por software): órdenes y triángulos con y sin lo nuevo en las vistas de vistas.json, y cuánto tarda
// update() mientras arma, caminando. Q=lo: calidad liviana.
//   node tools/altura/mide.mjs salida.json [nombre,nombre]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abre } from './juego.mjs';

const aqui = path.dirname(fileURLToPath(import.meta.url)), V = JSON.parse(fs.readFileSync(path.join(aqui, 'vistas.json'), 'utf8'));
const [salida, solo] = process.argv.slice(2), nombres = solo ? solo.split(',') : Object.keys(V).slice(0, 12);
const J = await abre({ q: process.env.Q || 'hi', puerto: +process.env.PUERTO || 8160 }), out = { q: process.env.Q || 'hi', vistas: {}, camino: {} };
for (const n of nombres) {
  const v = V[n];
  await J.ve(v.desde[0], v.desde[2]);
  const r = await J.foto(v.desde, v.hacia, { fov: v.fov, conAntes: true }), m = r.medidas;
  out.vistas[n] = { ordenes: [m.callsAntes, m.calls], tris: [m.trisAntes, m.tris], cerca: m.altura.cerca, lejos: m.altura.lejos };
  console.log(n, JSON.stringify(out.vistas[n]));
  // caminando 300 m desde ahí, 1 m por cuadro (sin dibujar: se mide lo que hace update)
  out.camino[n] = await J.pag.evaluate(({ x, z }) => {
    const J = window.__juego, A = J.altura; J.scene.visible = false;
    A.stats.ms.length = 0;
    for (let i = 0; i < 300; i++) { J.player.teleport(x + i, z, 0); J.frame(); }
    J.scene.visible = true;
    const l = [...A.stats.ms].sort((a, b) => a - b);
    return l.length ? { n: l.length, p50: l[l.length >> 1], p95: l[Math.floor(l.length * 0.95)], max: l[l.length - 1] } : null;
  }, { x: v.desde[0], z: v.desde[2] });
  console.log(n, 'camino', JSON.stringify(out.camino[n]));
  fs.writeFileSync(salida, JSON.stringify(out, null, 1));
}
out.avisos = [...new Set(J.avisos.filter((a) => !/arcgis|ReadPixels|KHR_parallel/.test(a)))];
fs.writeFileSync(salida, JSON.stringify(out, null, 1));
console.log('avisos:', out.avisos.slice(0, 8));
await J.cierra();

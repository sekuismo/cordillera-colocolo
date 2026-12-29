// En todas las ferias, con el módulo del juego: el pasillo se camina de punta a punta, los mesones atajan y los autos que
// van por la calle de la feria no se dibujan (los que cruzan en las esquinas, sí).  node tools/ferias/camina.mjs
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { ferias } from './vistas.mjs';
import { ranura, punto, PASO, P_IZQ, CRUCE } from '../../src/ferias_datos.js';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: pathToFileURL(path.join(repo, 'vendor/three.module.min.js')).href, shortCircuit: true } : n(s, c)) });
globalThis.location = { search: '', href: 'http://localhost/' };
globalThis.fetch = async (u) => { const f = fileURLToPath(String(u).split('?')[0]); return fs.existsSync(f) ? new Response(fs.readFileSync(f)) : new Response(null, { status: 404 }); };
const { Ferias } = await import('../../src/ferias.js');
const env = { hour: 11.5, season: 0, uniforms: {} }, F = new Ferias({ hf: { height: () => 0 }, manifest: { core: { sizeX: 1, sizeZ: 1 } }, env, dia: 0 });
await F.listo;
const datos = new Map(ferias().map((q) => [q.id, q.f]));
const r = { ferias: 0, puntosPasillo: 0, pasilloTrabado: 0, puestos: 0, seAtraviesan: 0, pasilloConAutos: 0, esquinasConPaso: 0, esquinas: 0 };
for (const q of F.lista) {
  F._carga(q, datos.get(q.id)); F.dia = [0, 1, 2, 3, 4, 5, 6].find((d) => q.d & (1 << d)); env.hour = (q.h0 + q.h1) / 2; F.activas = [q]; F._calzadas(env.hour); r.ferias++;
  const f = q.f;
  for (let m = 0.5; m < f.ranuras.length * PASO; m += 0.5) { // un gato (radio 0,3 m) por el eje
    const p = punto(f, m), c = F.choca(p[0], p[1], 0.3, 0.3); r.puntosPasillo++;
    if (Math.hypot(c[0] - p[0], c[1] - p[1]) > 0.05) r.pasilloTrabado++;
  }
  for (let k = 0; k < f.ranuras.length; k++) {
    const a = punto(f, k * PASO + 1.5), b = punto(f, k * PASO + 2), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
    if (f.ranuras[k] & CRUCE) { r.esquinas++; if (!F.tapa(a[0], a[1], -uz, ux)) r.esquinasConPaso++; } else if (!F.tapa(a[0], a[1], ux, uz)) r.pasilloConAutos++;
    for (let lado = 0; lado < 2; lado++) {
      if (!(f.ranuras[k] & (P_IZQ << lado))) continue;
      const s = ranura(f, k, lado), c = F.choca(s.x, s.z, 0.3, 0.3); r.puestos++;
      if (Math.hypot(c[0] - s.x, c[1] - s.z) < 0.3) r.seAtraviesan++;
    }
  }
}
console.log(JSON.stringify(r));

// Revisa lo que quedó en data/canchas/ sin abrir el juego: 60 lugares al azar (semilla fija), sin nada sobre la calzada ni
// dentro de una casa. Lo que flota se mide en el juego (con su relieve).   node tools/lugares/revisa_canchas.mjs . <huella> [semilla]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { obstaculos } from './obstaculos.mjs';
import * as F from '../../src/canchas_datos.js';
import { solidos } from '../../src/canchas_formas.js';

const [repo, huella] = process.argv.slice(2, 4).map((p) => path.resolve(p));
let s = +(process.argv[4] || 2026) >>> 0;
const azar = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
const O = await obstaculos(repo, huella), dir = path.join(repo, 'data/canchas'), todo = [];
for (const k of JSON.parse(fs.readFileSync(path.join(dir, 'index.json')))) {
  const [i, j] = k.split('_').map(Number), b = zlib.gunzipSync(fs.readFileSync(path.join(dir, k + '.bin')));
  todo.push(...F.leer(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), i, j));
}
// puntos que ocupa cada cosa: su superficie y sus tramos sólidos
function puntos(o) {
  const out = [], co = Math.cos(o.a), si = Math.sin(o.a), m = (u, v) => out.push([o.x + u * co - v * si, o.z + u * si + v * co]);
  if (o.clase !== F.PIEZA) {
    const L = o.L + (o.clase === F.PISCINA ? 0.8 : 0), W = o.W + (o.clase === F.PISCINA ? 0.8 : 0), nu = Math.ceil(L / 0.5), nv = Math.ceil(W / 0.5);
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const u = (i / nu - 0.5) * (L - 0.1), v = (j / nv - 0.5) * (W - 0.1);
      if (o.p && !F.dentro(o, o.x + u * co - v * si, o.z + u * si + v * co)) continue;
      if (o.clase === F.PISCINA && o.forma && (u / (L / 2)) ** 2 + (v / (W / 2)) ** 2 > 1) continue;
      m(u, v);
    }
  }
  const t = []; if (o.clase === F.CANCHA || o.clase === F.PIEZA) solidos(o, t);
  for (let i = 0; i < t.length; i += 6) { const n = Math.max(1, Math.ceil(Math.hypot(t[i + 2] - t[i], t[i + 3] - t[i + 1]) / 0.4)); for (let k = 0; k <= n; k++) out.push([t[i] + ((t[i + 2] - t[i]) * k) / n, t[i + 1] + ((t[i + 3] - t[i + 1]) * k) / n]); }
  return out;
}
const mide = (l) => {
  let calzada = 0, casa = 0, vereda = 0;
  for (const o of l) { const p = puntos(o); if (p.some(([x, z]) => O.calzada(x, z, -0.05))) calzada++; if (p.some(([x, z]) => O.casa(x, z, -0.1))) casa++; if (p.some(([x, z]) => O.vereda(x, z))) vereda++; }
  return { revisadas: l.length, calzada, casa, vereda };
};
const lugares = []; const sacadas = new Set();
while (lugares.length < 60) { const i = Math.floor(azar() * todo.length); if (!sacadas.has(i)) { sacadas.add(i); lugares.push(todo[i]); } }
const n = {}; for (const o of lugares) n[o.clase] = (n[o.clase] || 0) + 1;
console.log('60 al azar (0 cancha, 1 piso, 2 pieza, 3 piscina):', n, mide(lugares));
if (process.argv.includes('--todo')) console.log('todo:', mide(todo));

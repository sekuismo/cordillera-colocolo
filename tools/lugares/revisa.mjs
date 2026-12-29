// Revisa por programa la malla que de verdad se dibuja (src/servicentros.js): nada sobre la calzada ni atravesando una casa que
// sigue en pie. El volcado de casas es el de la huella hecha CON data/servicentros/.
//   node tools/huella/dorada.mjs <repo> despues.json --datos casas && node tools/lugares/revisa.mjs <repo> casas [cuantos=40] [semilla=7]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { montar } from '../huella/arnes.mjs';
import { casaDe, enCasa } from './geom.mjs';

const [repo, huella] = process.argv.slice(2, 4).map((p) => path.resolve(p)), N = +(process.argv[4] || 40);
let semilla = +(process.argv[5] || 7);
const azar = () => (semilla = (Math.imul(semilla, 1664525) + 1013904223) >>> 0) / 4294967296;
const J = await montar({ repo }), { hf, urban, props } = J, calles = props.streets;
const { leerZona, molde } = await import(path.join(repo, 'src/servicentros.js'));
const dir = path.join(repo, 'data/servicentros'), obj = [];
for (const k of JSON.parse(fs.readFileSync(path.join(dir, 'index.json')))) {
  const [i, j] = k.split('_').map(Number); obj.push(...leerZona(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir, k + '.bin')))), i, j).obj);
}
const casas = new Map(), vistas = new Set();
function casasDe(x, z) {
  const out = [];
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const k = Math.floor((x + a * 80) / 4096) + '_' + Math.floor((z + b * 80) / 4096);
    let l = casas.get(k);
    if (!l) {
      casas.set(k, (l = [])); const f = path.join(huella, k + '.casas.f64');
      if (fs.existsSync(f)) { const d = fs.readFileSync(f), c = new Float64Array(d.buffer, d.byteOffset, d.length / 8); for (let i = 0; i < c.length; i += 5) { const h = casaDe(c, i); if (h) l.push(h); } }
    }
    if (!out.includes(l)) out.push(l);
  }
  return out.flat().filter((h) => Math.hypot(h.x - x, h.z - z) < 90);
}
const elegidos = N >= obj.length ? obj : (() => { const c = [...obj], s = []; while (s.length < N) s.push(c.splice(Math.floor(azar() * c.length), 1)[0]); return s; })();
const mal = { calzada: [], techoSobreCalzada: [], casa: [] };
for (const o of elegidos) {
  const M = molde(o, hf, calles, false), H = casasDe(o.x, o.z), dice = new Set();
  for (let t = 0; t < M.length; t += 30) {
    const P = [0, 10, 20].map((d) => [M[t + d] + o.x, M[t + d + 1], M[t + d + 2] + o.z]);
    const L = Math.max(Math.hypot(P[1][0] - P[0][0], P[1][2] - P[0][2]), Math.hypot(P[2][0] - P[0][0], P[2][2] - P[0][2]), Math.abs(P[2][1] - P[0][1])), n = Math.min(40, Math.max(2, Math.ceil(L / 0.6)));
    for (let a = 0; a <= n; a++) for (let b = 0; a + b <= n; b++) {
      const u = a / n, v = b / n, q = [0, 1, 2].map((i) => P[0][i] * (1 - u - v) + P[1][i] * u + P[2][i] * v), [x, y, z] = q, alto = y - hf.height(x, z, true);
      if (!dice.has('v') && (calles.pisa(x, z, -0.15) || (urban && urban.dentro(x, z) && urban.via(x, z)))) {
        const cual = alto < 3 ? 'calzada' : 'techoSobreCalzada';
        if (!dice.has(cual)) { dice.add(cual); mal[cual].push([o.k, Math.round(x), Math.round(z), +alto.toFixed(1)]); }
      }
      if (!dice.has('c')) for (const h of H) {
        // el alto de una casa: unos 2,7 m por piso más el techo
        if (enCasa(h, x, z, -0.15) && alto < Math.floor(h.alto) * 2.6 + 0.6 && alto > 0.3) { dice.add('c'); mal.casa.push([o.k, Math.round(x), Math.round(z), +alto.toFixed(1)]); break; }
      }
    }
  }
}
console.log('objetos revisados:', elegidos.length, 'de', obj.length);
for (const [k, l] of Object.entries(mal)) console.log(k + ':', l.length, JSON.stringify(l.slice(0, 8)));
process.exit(0);

// StreetIndex.pisa con las preguntas reales del juego: el del juego, JavaScript con la misma grilla plana que WASM, y Rust/WASM.
//   sh compilar.sh /ruta/nucleos.wasm && node medir_pisa.mjs <repo> /ruta/nucleos.wasm
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const [repo, wasm] = process.argv.slice(2);
const { montar } = await import(pathToFileURL(path.resolve(repo, 'tools/huella/arnes.mjs')).href);
const J = await montar({ repo }); const S = J.props.streets;
const Q = []; const original = S.pisa; S.pisa = function (x, z, m = 0) { Q.push(x, z, m); return original.call(this, x, z, m); };
for (const k of '4_10,4_11,4_12,5_10,5_9,0_12,1_10,4_13,3_11,5_11,3_10,5_12'.split(',')) await J.zona(k, { cierros: true });
S.pisa = original; const q = Float64Array.from(Q), n = q.length / 3;

// Las celdas de 2 km que se preguntaron, aplanadas: comienzos + índices por cuadro de 64 m.
const CELL = 2048, claves = new Set();
for (let i = 0; i < q.length; i += 3) for (let bz = Math.floor((q[i + 1] - 270) / CELL); bz <= Math.floor((q[i + 1] + 270) / CELL); bz++) for (let bx = Math.floor((q[i] - 270) / CELL); bx <= Math.floor((q[i] + 270) / CELL); bx++) claves.add(bx * 4096 + bz);
const grillas = new Map(); let tArma = 0;
const planas = [];
for (const k of claves) { S.cache.clear(); const bx = Math.floor(k / 4096), bz = k - bx * 4096, g = S._grid(bx, bz); if (g) grillas.set(k, g); }
let t0 = performance.now();
for (const [k, g] of grillas) {
  let i0 = 1e9, i1 = -1e9, j0 = 1e9, j1 = -1e9;
  for (const c of g.map.keys()) { const i = Math.floor(c / 65536), j = c - i * 65536; i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); }
  const ni = i1 - i0 + 1, nj = j1 - j0 + 1, ini = new Uint32Array(ni * nj + 1);
  for (const [c, l] of g.map) { const i = Math.floor(c / 65536); ini[(c - i * 65536 - j0) * ni + i - i0 + 1] = l.length; }
  for (let a = 1; a < ini.length; a++) ini[a] += ini[a - 1];
  const ids = new Uint32Array(ini[ni * nj]);
  for (const [c, l] of g.map) { const i = Math.floor(c / 65536); ids.set(l, ini[(c - i * 65536 - j0) * ni + i - i0]); }
  planas.push({ k, seg: g.seg, wc: g.wc, ini, ids, i0, j0, ni, nj });
}
tArma = performance.now() - t0;

const { instance } = await WebAssembly.instantiate(fs.readFileSync(wasm)); const E = instance.exports;
t0 = performance.now(); let bytes = 0;
const copia = (A) => { const p = E.reserva(A.byteLength || 8); new A.constructor(E.memory.buffer, p, A.length).set(A); bytes += A.byteLength; return p; };
for (const c of planas) { const bx = Math.floor(c.k / 4096); E.celda(bx, c.k - bx * 4096, copia(c.seg), copia(c.wc), copia(c.ini), copia(c.ids), c.i0, c.j0, c.ni, c.nj); }
const tCopia = performance.now() - t0;

const tabla = new Map(planas.map((c) => [c.k, c]));
function pisaPlana(x, z, margen) {
  const cx = Math.floor(x / 64), cz = Math.floor(z / 64);
  for (let bz = Math.floor((z - 270) / CELL); bz <= Math.floor((z + 270) / CELL); bz++) for (let bx = Math.floor((x - 270) / CELL); bx <= Math.floor((x + 270) / CELL); bx++) {
    const g = tabla.get(bx * 4096 + bz); if (!g) continue; const { seg, wc, ini, ids, i0, j0, ni, nj } = g;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const i = cx + dx - i0, j = cz + dz - j0; if (i < 0 || j < 0 || i >= ni || j >= nj) continue;
      for (let p = ini[j * ni + i], f = ini[j * ni + i + 1]; p < f; p++) {
        const s = ids[p], x0 = seg[s * 4], z0 = seg[s * 4 + 1], ex = seg[s * 4 + 2] - x0, ez = seg[s * 4 + 3] - z0, len2 = ex * ex + ez * ez || 1e-6;
        const t = Math.max(0, Math.min(1, ((x - x0) * ex + (z - z0) * ez) / len2)), px = x - x0 - ex * t, pz = z - z0 - ez * t, r = wc[s * 2] + margen;
        if (r > 0 && px * px + pz * pz < r * r) return true;
      }
    }
  }
  return false;
}
// Con todas las grillas ya armadas, para medir solo las preguntas.
S.cache = new Map(grillas); for (const k of claves) if (!S.cache.has(k)) S.cache.set(k, null);
const R = [new Uint8Array(n), new Uint8Array(n), new Uint8Array(n)];
const fs3 = [(x, z, m) => S.pisa(x, z, m), pisaPlana, (x, z, m) => E.pisa(x, z, m)];
const ms = fs3.map((f, a) => { const t = []; for (let v = 0; v < 7; v++) { const t0 = performance.now(); for (let i = 0; i < n; i++) R[a][i] = f(q[i * 3], q[i * 3 + 1], q[i * 3 + 2]) ? 1 : 0; if (v > 1) t.push(performance.now() - t0); } return t.sort((a, b) => a - b)[2]; });
let dif = 0; for (let i = 0; i < n; i++) if (R[0][i] !== R[1][i] || R[0][i] !== R[2][i]) dif++;
console.log(`${n} preguntas, ${grillas.size} celdas, ${R[0].reduce((a, b) => a + b, 0)} sobre calzada, respuestas distintas: ${dif}`);
console.log(`total (ms): juego ${ms[0].toFixed(1)} · JS plano ${ms[1].toFixed(1)} · WASM ${ms[2].toFixed(1)}  (ns por pregunta: ${ms.map((m) => (m * 1e6 / n).toFixed(0)).join(' / ')})`);
console.log(`aplanar las grillas ${tArma.toFixed(1)} ms · copiarlas a WASM ${tCopia.toFixed(1)} ms (${(bytes / 1e6).toFixed(1)} MB)`);
process.exit(0);

// Barrido de sombras: el del juego (src/shadow-worker.js), el mismo con variables locales, y Rust/WASM con sus copias.
//   sh compilar.sh /ruta/nucleos.wasm && node medir_sombra.mjs <repo> /ruta/nucleos.wasm
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
const [repo, wasm] = process.argv.slice(2);
const lee = (f) => fs.readFileSync(path.join(repo, f), 'utf8');
// El decodificador y el barrido se toman del texto de los workers: no hay copia a mano.
const W = new Function('self', 'postMessage', lee('src/worker.js') + '\nreturn decodeDem;')({}, () => {});
const M = JSON.parse(lee('data/manifest.json'));
const dem = W(new Uint8Array(zlib.gunzipSync(fs.readFileSync(path.join(repo, 'data', M.tiers.hi.dem)))));
let { q, w, h, step } = dem; if (step === 0.5) { step = 0.125; q = q.map((v) => v * 4); }
const tx = M.core.sizeX / w, tz = M.core.sizeZ / h;
const sw = { }; new Function('self', 'postMessage', lee('src/shadow-worker.js') + '\nself.sweep = sweep;')(sw, () => {});
sw.onmessage({ data: { init: { src: q, w, h, step, tx, tz } } });

function local(src, W, H, step, tx, tz, sun, data) { // el mismo barrido con todo en variables locales y sin Math.round
  const hor = Math.hypot(sun.x, sun.z), tan = sun.y / hor, cx = -sun.x / hor / tx, cz = -sun.z / hor / tz;
  const majorX = Math.abs(cx) >= Math.abs(cz), N = majorX ? W : H, M = majorX ? H : W, dir = (majorX ? cx : cz) > 0 ? 1 : -1;
  const m = majorX ? cz / Math.abs(cx) : cx / Math.abs(cz), drop = (tan * Math.hypot(majorX ? tx : tz, m * (majorX ? tz : tx))) / step;
  const soft = 28 / step, bias = 2 / step, span = m * (N - 1), da = dir * (majorX ? 1 : W), ea = majorX ? W : 1, a0 = (dir > 0 ? 0 : N - 1) * (majorX ? 1 : W);
  for (let o = Math.floor(Math.min(0, -span)) - 1, fin = M + Math.ceil(Math.max(0, -span)) + 1; o <= fin; o++) {
    let hs = -1e9;
    for (let k = 0, i = a0; k < N; k++, i += da) {
      const b = Math.floor(o + m * k + 0.5);
      if (b < 0 || b >= M) { hs = -1e9; continue; }
      const idx = i + b * ea, h = src[idx];
      hs -= drop;
      if (h >= hs - bias) { data[idx] = 255; if (h > hs) hs = h; } else { const d = hs - bias - h; data[idx] = d >= soft ? 0 : 255 * (1 - d / soft); }
    }
  }
}

const { instance } = await WebAssembly.instantiate(fs.readFileSync(wasm)); const E = instance.exports;
let t0 = performance.now(); const pSrc = E.reserva(q.byteLength), pOut = E.reserva(w * h); new Uint16Array(E.memory.buffer, pSrc, q.length).set(q); const copiaIni = performance.now() - t0;
let copiaSalida = 0;
function enWasm(sun, data) {
  const hor = Math.hypot(sun.x, sun.z), tan = sun.y / hor, cx = -sun.x / hor / tx, cz = -sun.z / hor / tz, majorX = Math.abs(cx) >= Math.abs(cz);
  const m = majorX ? cz / Math.abs(cx) : cx / Math.abs(cz), drop = (tan * Math.hypot(majorX ? tx : tz, m * (majorX ? tz : tx))) / step;
  E.barre(pSrc, pOut, w, h, step, majorX ? 1 : 0, (majorX ? cx : cz) > 0 ? 1 : -1, m, drop);
  const t = performance.now(); data.set(new Uint8Array(E.memory.buffer, pOut, w * h)); copiaSalida += performance.now() - t;
}
const soles = Array.from({ length: 24 }, (_, i) => { const a = i / 24 * 2 * Math.PI, y = 0.08 + 0.6 * ((i * 7) % 24) / 24, c = Math.sqrt(1 - y * y); return { x: Math.cos(a) * c, y, z: Math.sin(a) * c }; });
const A = new Uint8Array(w * h), B = new Uint8Array(w * h), C = new Uint8Array(w * h);
const mide = (f) => { const t = []; for (let v = 0; v < 4; v++) for (const s of soles) { const t0 = performance.now(); f(s); if (v) t.push(performance.now() - t0); } t.sort((a, b) => a - b); return t[t.length >> 1]; };
const js = mide((s) => sw.sweep(s, A)), jsl = mide((s) => local(q, w, h, step, tx, tz, s, B));
copiaSalida = 0; const rs = mide((s) => enWasm(s, C));
let dif = 0; for (const s of soles) { sw.sweep(s, A); local(q, w, h, step, tx, tz, s, B); enWasm(s, C); for (let i = 0; i < A.length; i++) if (A[i] !== B[i] || A[i] !== C[i]) dif++; }
console.log(`DEM ${w}×${h}. Mediana por barrido (ms): JS del juego ${js.toFixed(2)} · JS con locales ${jsl.toFixed(2)} · WASM con copia de salida ${rs.toFixed(2)}`);
console.log(`copia inicial del DEM ${copiaIni.toFixed(2)} ms · copia de salida ~${(copiaSalida / (soles.length * 5)).toFixed(2)} ms · bytes distintos: ${dif}`);

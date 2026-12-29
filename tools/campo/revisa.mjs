// Revisa data/campo/ sobre la geometría que de verdad se dibuja (nivel completo):
//   (a) nada a menos de 4 m del suelo sobre la calzada ni dentro de una casa; (b) a cada cementerio se entra desde afuera.
//   node tools/huella/dorada.mjs . despues.json --datos <carpeta>   (casas finales)
//   node tools/campo/revisa.mjs . <carpeta> [carpeta de campo.json]
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import zlib from 'node:zlib';
import { montar } from '../huella/arnes.mjs';
import { casaDe, enCasa, dentro } from '../lugares/geom.mjs';

const [repo, huella, meta = huella] = process.argv.slice(2).map((p) => path.resolve(p));
const J = await montar({ repo }), { hf, props } = J, calles = props.streets;
const F = await import(pathToFileURL(path.join(repo, 'src/campo_formas.js')).href), C = await import(pathToFileURL(path.join(repo, 'src/campo.js')).href);
const casas = new Map(), k32 = (x, z) => Math.floor(x / 32) * 100000 + Math.floor(z / 32);
for (const f of fs.readdirSync(huella)) if (f.endsWith('.casas.f64')) {
  const b = fs.readFileSync(path.join(huella, f)), c = new Float64Array(b.buffer, b.byteOffset, b.length / 8);
  for (let i = 0; i < c.length; i += 5) { const h = casaDe(c, i); if (!h) continue; const r = Math.hypot(h.hl, h.ha); for (let a = Math.floor((h.x - r) / 32); a <= Math.floor((h.x + r) / 32); a++) for (let d = Math.floor((h.z - r) / 32); d <= Math.floor((h.z + r) / 32); d++) { const k = a * 100000 + d; (casas.get(k) || casas.set(k, []).get(k)).push(h); } }
}
const casaEn = (x, z) => (casas.get(k32(x, z)) || []).some((h) => enCasa(h, x, z, -0.15));
const obj = [];
for (const k of JSON.parse(fs.readFileSync(path.join(repo, 'data/campo/index.json')))) { const [i, j] = k.split('_').map(Number); obj.push(...C.leerZona(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(repo, 'data/campo', k + '.bin')))), i, j).obj); }
const NOMBRE = { A: 'antena', M: 'muro o reja', P: 'portada', C: 'cementerio', S: 'subestación', F: 'paneles', N: 'invernadero', T: 'silo o estanque', B: 'estanque recto', H: 'chimenea', O: 'obra', Y: 'suelo', W: 'tranque', Z: 'canal' };
const R = {};
let n = 0;
for (const o of obj) {
  if (o.k === 'K' || (o.k === 'A' && o.y)) continue; // las antenas de azotea van sobre su techo a propósito
  const g = F.moldear(o, hf, calles, 0); let q; while (!(q = g.next()).done);
  const M = q.value, S = F.PASO_V, r = (R[NOMBRE[o.k]] ||= { piezas: 0, 'sobre calzada': 0, 'en una casa': 0 });
  let enCalle = false, enC = false;
  for (let i = 0; i < M.length && !(enCalle && enC); i += 3 * S) {
    // puntos de cada triángulo: vértices, medios de los lados y centro, algo encogidos
    const P = [0, 1, 2].map((v) => [M[i + v * S] + o.x, M[i + v * S + 1], M[i + v * S + 2] + o.z]);
    const c = [(P[0][0] + P[1][0] + P[2][0]) / 3, (P[0][1] + P[1][1] + P[2][1]) / 3, (P[0][2] + P[1][2] + P[2][2]) / 3];
    for (const p of [c, ...P.map((v) => [v[0] + (c[0] - v[0]) * 0.04, v[1], v[2] + (c[2] - v[2]) * 0.04])]) {
      if (p[1] - hf.height(p[0], p[2], true) > 3.4) continue;
      if (!enCalle && calles.pisa(p[0], p[2], -0.1)) { enCalle = true; r.ej ||= [Math.round(p[0]), Math.round(p[2])]; }
      if (!enC && casaEn(p[0], p[2])) { enC = true; r.ej2 ||= [Math.round(p[0]), Math.round(p[2])]; }
    }
  }
  r.piezas++; if (enCalle) r['sobre calzada']++; if (enC) r['en una casa']++;
  if (++n % 4000 === 0) process.stderr.write(n + ' ');
}
console.table(R);

// ¿Se entra a cada cementerio? Relleno desde adentro de la portada, en casillas de 0,5 m, con lo nuestro como paredes, hasta salir.
const L = JSON.parse(fs.readFileSync(path.join(meta, 'campo.json'))).LUGARES.filter((l) => l.clase.startsWith('cementerio'));
const S = [];
for (const o of obj) C.solidos(o, S, []);
const rejas = [];
for (const f of fs.readdirSync(huella)) if (f.endsWith('.cierros.f64')) { const b = fs.readFileSync(path.join(huella, f)), c = new Float64Array(b.buffer, b.byteOffset, b.length / 8); for (let i = 0; i < c.length; i += 5) { const x = c[i], z = c[i + 1], g = c[i + 2], l = c[i + 3]; rejas.push([x - (Math.cos(g) * l) / 2, z + (Math.sin(g) * l) / 2, x + (Math.cos(g) * l) / 2, z - (Math.sin(g) * l) / 2]); } }
let entran = 0; const no = [];
for (const l of L) {
  const p = l.portada; let nx = p.nx, nz = p.nz; if (!dentro(l.p, p.x + nx * 6, p.z + nz * 6)) { nx = -nx; nz = -nz; }
  const D = 40, P = 0.5, N = Math.round((2 * D) / P), x0 = p.x - D, z0 = p.z - D, G = new Uint8Array(N * N);
  const pared = (ax, az, bx, bz, r) => { if (Math.max(ax, bx) < x0 - 1 || Math.min(ax, bx) > x0 + 2 * D + 1 || Math.max(az, bz) < z0 - 1 || Math.min(az, bz) > z0 + 2 * D + 1) return; const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.25) + 1, m = Math.ceil(r / P); for (let k = 0; k <= n; k++) { const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n; for (let i = -m; i <= m; i++) for (let j = -m; j <= m; j++) { const u = Math.floor((x - x0) / P) + i, v = Math.floor((z - z0) / P) + j; if (u >= 0 && v >= 0 && u < N && v < N && Math.hypot(x0 + (u + 0.5) * P - x, z0 + (v + 0.5) * P - z) < r) G[u * N + v] = 1; } } };
  for (const s of S) pared(s[0], s[1], s[2], s[3], s[5] + 0.3);
  for (const s of rejas) pared(...s, 0.35);
  for (let u = 0; u < N; u++) for (let v = 0; v < N; v++) if (!G[u * N + v] && casaEn(x0 + (u + 0.5) * P, z0 + (v + 0.5) * P)) G[u * N + v] = 1;
  const pila = [], mete = (u, v) => { if (u >= 0 && v >= 0 && u < N && v < N && !G[u * N + v]) { G[u * N + v] = 2; pila.push(u * N + v); } };
  mete(Math.floor((p.x + nx * 4 - x0) / P), Math.floor((p.z + nz * 4 - z0) / P));
  while (pila.length) { const k = pila.pop(), u = (k / N) | 0, v = k % N; mete(u + 1, v); mete(u - 1, v); mete(u, v + 1); mete(u, v - 1); }
  // ¿se llega a un punto 6 m afuera de la portada?
  const X = Math.floor((p.x - nx * 6 - x0) / P), Z = Math.floor((p.z - nz * 6 - z0) / P);
  let si = false; for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) if (G[(X + i) * N + Z + j] === 2) si = true;
  if (si) entran++; else no.push(l.nombre || [Math.round(l.x), Math.round(l.z)].join(' '));
}
console.log('cementerios a los que se entra por la portada:', entran, 'de', L.length, no.length ? 'no: ' + no.join(', ') : '');
process.exit(0);

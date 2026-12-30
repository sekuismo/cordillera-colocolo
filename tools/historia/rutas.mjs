// Recorridos de las misiones del modo historia, por las calles reales de data/vida_region (OpenStreetMap, ODbL).
//   node tools/historia/rutas.mjs      escribe data/historia/m1.json
// Las distancias son las del mapa. Dónde están la casa y el contacto es inventado: son puntos en la vereda, no la casa de nadie.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), ZONA = 4096, PISTA = 3;
// Lo que se elige a mano (m, coordenadas del juego). El script lo lleva a la calle más cercana.
const M1 = { casa: [9917, 51487], tranza: [9560, 51930], sube: [10016, 51243], baja: [12075, 50737], colegio: [12129.5, 50574.5], esquina: [12171, 50478],
  llegaPlaza: [11868, 50108], plaza: [11927, 50112], robo: [13060, 50150], choque: [12182, 50478] };

function zona(i, j) { // el mismo formato que lee src/vida_region.js
  const b = zlib.gunzipSync(fs.readFileSync(path.join(RAIZ, `data/vida_region/${i}_${j}.bin`))), T = []; let o = 4;
  const u = () => { let v = 0, s = 1, c; do { c = b[o++]; v += (c & 127) * s; s *= 128; } while (c > 127); return v; }, z = () => { const v = u(); return v % 2 ? -(v + 1) / 2 : v / 2; };
  let px = i * ZONA * 10, pz = j * ZONA * 10;
  for (let n = u(), k = 0; k < n; k++) {
    const c = b[o++], l = b[o++], cls = c & 7, doble = c & 8, fw = l & 15, bw = l >> 4, rf = u(), rb = doble ? u() : 0, m = u(), P = []; let x = px, y = pz;
    for (let q = 0; q < m; q++) { x += z(); y += z(); P.push([x, y]); if (!q) { px = x; pz = y; } }
    const paradas = () => { const r = []; for (let k = u(), a = 0, j = 0; j < k; j++) r.push((a += u())); return r; }, par = paradas(), par2 = doble ? paradas() : [];
    for (const [n, Q, r, p] of [[fw, P, rf, par], [bw, doble ? [...P].reverse() : null, rb, par2]]) if (n && Q) T.push({ cls, n, total: fw + bw, r, k0: Q[0].join(), k1: Q.at(-1).join(), P: Q.map(([x, z]) => [x / 10, z / 10]), par: p });
  }
  return T;
}
const T = [[2, 12], [3, 12], [2, 11], [3, 11]].flatMap(([i, j]) => zona(i, j)), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), largo = (P) => P.reduce((s, p, k) => (k ? s + dist(p, P[k - 1]) : 0), 0);
const corta = (P, a, b) => { // el tramo entre dos medidas a lo largo
  const o = []; let s = 0;
  for (let k = 1; k < P.length; k++) { const l = dist(P[k], P[k - 1]), en = (t) => [P[k - 1][0] + ((P[k][0] - P[k - 1][0]) * t) / l, P[k - 1][1] + ((P[k][1] - P[k - 1][1]) * t) / l]; if (l && s + l > a && s < b) { if (!o.length) o.push(en(Math.max(0, a - s))); o.push(en(Math.min(l, b - s))); } s += l; }
  return o;
};
const sale = new Map(); for (const e of T) { e.L = largo(e.P); if (!sale.has(e.k0)) sale.set(e.k0, []); sale.get(e.k0).push(e); }
const cerca = (p, sirve) => { let m = null; for (const e of T) if (sirve(e)) { let s = 0; for (let k = 1; k < e.P.length; k++) { const a = e.P[k - 1], b = e.P[k], l = dist(a, b) || 1e-6, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (l * l))), q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], d = dist(p, q); if (!m || d < m.d) m = { e, s: s + l * t, d, p: q, u: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] }; s += l; } } return m; };
// Dijkstra entre dos puntos sobre la red. apie: también contra el sentido del tránsito.
// caro(e): cuántas veces más cuesta un tramo.
function ruta(a, b, sirve, apie, caro = () => 1) {
  if (apie && !T.pie) { T.pie = true; for (const e of [...T]) { const r = { ...e, P: [...e.P].reverse(), k0: e.k1, k1: e.k0, solopie: true }; T.push(r); if (!sale.has(r.k0)) sale.set(r.k0, []); sale.get(r.k0).push(r); } }
  const ok = (e) => sirve(e) && (apie || !e.solopie), dos = (h) => (apie ? [h, ...T.filter((r) => r.solopie !== h.e.solopie && r.k0 === h.e.k1 && r.k1 === h.e.k0 && Math.abs(r.L - h.e.L) < 0.01).slice(0, 1).map((e) => ({ e, s: e.L - h.s }))] : [h]);
  let mejor = null;
  for (const A of dos(a)) for (const B of dos(b)) {
    if (A.e === B.e && B.s >= A.s) { const l = B.s - A.s; if (!mejor || l < mejor.l) mejor = { l, E: [], A, B }; continue; }
    const d = new Map([[A.e.k1, A.e.L - A.s]]), de = new Map(), v = new Set();
    for (;;) {
      let k = null, m = Infinity; for (const [q, x] of d) if (!v.has(q) && x < m) { k = q; m = x; } if (k === null) break; v.add(k);
      if (k === B.e.k0) { const l = m + B.s; if (!mejor || l < mejor.l) { const E = []; for (let q = k; q !== A.e.k1; q = de.get(q).k0) E.unshift(de.get(q)); mejor = { l, E, A, B }; } break; }
      for (const e of sale.get(k) || []) if (ok(e) && m + e.L * caro(e) < (d.get(e.k1) ?? Infinity)) { d.set(e.k1, m + e.L * caro(e)); de.set(e.k1, e); }
    }
  }
  if (!mejor) throw new Error('sin ruta'); const { E, A, B } = mejor;
  return E.length || A.e !== B.e ? [{ e: A.e, P: corta(A.e.P, A.s, 1e9) }, ...E.map((e) => ({ e, P: e.P })), { e: B.e, P: corta(B.e.P, -1, B.s) }] : [{ e: A.e, P: corta(A.e.P, A.s, B.s) }];
}
const limpia = (P, m = 0.5) => P.filter((p, k) => !k || k === P.length - 1 || dist(p, P[k - 1]) > m);
// La micro va por la pista de la derecha y dobla en curva.
function pista(R) {
  let O = [];
  for (const { e, P } of R) { const d = (e.total / 2 - 0.5) * PISTA, Q = limpia(P); const l = Q.map((p, k) => { const a = Q[Math.max(0, k - 1)], b = Q[Math.min(Q.length - 1, k + 1)], h = dist(a, b) || 1; return [p[0] - ((b[1] - a[1]) / h) * d, p[1] + ((b[0] - a[0]) / h) * d]; }); const L = largo(l), r = Math.min(7, L * 0.3); O.push(...corta(l, O.length ? r : 0, L - r)); }
  for (let v = 0; v < 3; v++) { const N = [O[0]]; for (let k = 1; k < O.length; k++) { const a = O[k - 1], b = O[k], c = Math.min(0.25, 4 / (dist(a, b) || 1)); N.push([a[0] + (b[0] - a[0]) * c, a[1] + (b[1] - a[1]) * c], [b[0] - (b[0] - a[0]) * c, b[1] - (b[1] - a[1]) * c]); } N.push(O.at(-1)); O = N; }
  return limpia(O, 0.8);
}
const vereda = (h, lado, m) => { const w = (h.e.total * PISTA) / 2 + m, s = lado; return [h.p[0] - h.u[1] * w * s, h.p[1] + h.u[0] * w * s]; };
const red = (P) => P.map(([x, z]) => [+x.toFixed(1), +z.toFixed(1)]);
const micro = (e) => e.r > 0 && e.cls > 0, calle = (e) => e.cls > 1;

const S = cerca(M1.sube, micro), B = cerca(M1.baja, micro), C = cerca(M1.casa, calle), Z = cerca(M1.tranza, calle), G = cerca(M1.colegio, calle);
const rm = ruta(S, B, calle, false, (e) => (e.r ? 1 : 3)), via = pista(rm), previa = Math.min(S.s, 120); // la micro aparece un poco antes del paradero
const antes = pista([{ e: S.e, P: corta(S.e.P, S.s - previa, S.s) }]);
const pie = (a, b) => red(limpia(ruta(a, b, calle, true).flatMap((r) => r.P)));
const lado = (h, q) => Math.sign(-h.u[1] * (q[0] - h.p[0]) + h.u[0] * (q[1] - h.p[1])) || 1;
const sal = {
  casa: red([vereda(C, lado(C, M1.casa), 1.6)])[0], tranza: red([vereda(Z, lado(Z, M1.tranza), 1.6)])[0],
  sube: red([vereda(S, 1, 1.6)])[0], baja: red([vereda(B, 1, 1.6)])[0], colegio: M1.colegio,
  ida: pie(C, Z), alParadero: pie(C, S), micro: red([...antes.slice(0, -1), ...via]), parada: +largo(antes).toFixed(1), alColegio: pie(B, G),
};
// La huida del viejo: por la calle hasta el choque, y la misma ruta, por la pista, para la patrulla que llega al colegio.
const E = cerca(M1.esquina, calle), R0 = cerca(M1.robo, calle), X = cerca(M1.choque, calle), escapa = ruta(R0, X, calle, false), llegan = ruta(R0, G, calle, false);
// Al doblar hacia la caletera hay una reja en el bandejón: la guía pasa por fuera.
const abierta = (P) => { const i = P.findIndex((p) => p[0] < 12386 && p[1] < 49946), k = P.findIndex((p, q) => q > i && p[1] > 49957); return [...P.slice(0, i), [12384, 49942.6], [12381, 49947], [12377.5, 49952.5], ...P.slice(k)]; };
Object.assign(sal, { esquina: M1.esquina, hastaEsquina: pie(G, E), llegaPlaza: M1.llegaPlaza, plaza: M1.plaza, parte: red(pista(escapa).slice(0, 3)), huida: red(abierta(pista(escapa))), choque: red([vereda(X, 1, 1.2)])[0], patrulla: red(pista(llegan)) });
fs.mkdirSync(path.join(RAIZ, 'data/historia'), { recursive: true });
fs.writeFileSync(path.join(RAIZ, 'data/historia/m1.json'), JSON.stringify(sal) + '\n');
for (const k of ['ida', 'alParadero', 'micro', 'alColegio', 'hastaEsquina', 'huida', 'patrulla']) console.log(k, Math.round(largo(sal[k])), 'm,', sal[k].length, 'puntos');
for (const k of ['casa', 'tranza', 'sube', 'baja']) console.log(k, sal[k]); console.log('tramos de la micro', rm.map((r) => r.e.r).join(' '), 'peor quiebre', Math.max(...sal.micro.slice(1, -1).map((p, k) => { const a = sal.micro[k], b = sal.micro[k + 2]; const t = Math.atan2(p[0] - a[0], p[1] - a[1]) - Math.atan2(b[0] - p[0], b[1] - p[1]); return Math.abs(Math.atan2(Math.sin(t), Math.cos(t))); })).toFixed(2));

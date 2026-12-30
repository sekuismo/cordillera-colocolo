// Recorridos de las misiones del modo historia, por las calles reales de data/vida_region (OpenStreetMap, ODbL).
//   node tools/historia/rutas.mjs      escribe data/historia/m1.json a m4.json
// Las distancias son las del mapa. Dónde están la casa y el contacto es inventado: son puntos en la vereda, no la casa de nadie.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), ZONA = 4096, PISTA = 3;
// Lo que se elige a mano (m, coordenadas del juego). El script lo lleva a la calle más cercana.
const PORVEREDA = [[12071, 50735.3], [12076.5, 50705.3], [12088.5, 50675.3], [12102, 50645.3], [12116, 50613.8], [12133.5, 50582.3], [12138.5, 50578.3]]; // de la micro al colegio sin pisar la calzada
const M1 = { casa: [9917, 51487], tranza: [9560, 51930], sube: [10016, 51243], baja: [12075, 50737], colegio: [12129.5, 50574.5], esquina: [12171, 50478],
  llegaPlaza: [11904, 50083], plaza: [11939.5, 50112.3], robo: [13060, 50150], choque: [12182, 50478] };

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
const T = [[2, 12], [3, 12], [2, 11], [3, 11], [2, 10], [3, 10], [4, 10], [2, 9], [3, 9], [4, 9], [5, 9]].flatMap(([i, j]) => zona(i, j)), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), largo = (P) => P.reduce((s, p, k) => (k ? s + dist(p, P[k - 1]) : 0), 0);
const corta = (P, a, b) => { // el tramo entre dos medidas a lo largo
  const o = []; let s = 0;
  for (let k = 1; k < P.length; k++) { const l = dist(P[k], P[k - 1]), en = (t) => [P[k - 1][0] + ((P[k][0] - P[k - 1][0]) * t) / l, P[k - 1][1] + ((P[k][1] - P[k - 1][1]) * t) / l]; if (l && s + l > a && s < b) { if (!o.length) o.push(en(Math.max(0, a - s))); o.push(en(Math.min(l, b - s))); } s += l; }
  return o;
};
// El centro viene en otro archivo; se une por las mismas puntas (dm).
for (const [, , n, total, v, r, D] of JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/vida_vias.json'))).tramos) { const Q = [[D[0], D[1]]]; for (let k = 2; k < D.length; k += 2) Q.push([Q.at(-1)[0] + D[k], Q.at(-1)[1] + D[k + 1]]); T.push({ cls: v > 13 ? 1 : 3, n, total, r, k0: Q[0].join(), k1: Q.at(-1).join(), P: Q.map(([x, z]) => [x / 10, z / 10]), par: [] }); }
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
  ida: pie(C, Z), alParadero: pie(C, S), micro: red([...antes.slice(0, -1), ...via]), parada: +largo(antes).toFixed(1), alColegio: PORVEREDA,
};
// La huida del viejo: por la calle hasta el choque, y la misma ruta, por la pista, para la patrulla que llega al colegio.
const E = cerca(M1.esquina, calle), R0 = cerca(M1.robo, calle), X = cerca(M1.choque, calle), escapa = ruta(R0, X, calle, false), llegan = ruta(R0, G, calle, false);
// Pasos angostos, medidos adentro del juego con lo que choca: el cruce del bandejón, el portón del colegio, el paso a la bodega.
const CRUCE = [[12565, 50006], [12553.5, 50003.5], [12523.5, 50000.5], [12507.5, 49996], [12483.5, 49989], [12453.5, 49983], [12423.5, 49971], [12393.5, 49966.5], [12384, 49961], [12376, 49964.5], [12359.5, 49994.5], [12356.5, 50024.5], [12355, 50032.5]]; // por abajo del paso sobre nivel de Departamental
const cruza = (P) => { const cerca = (q) => P.reduce((m, p, k) => (dist(p, q) < dist(P[m], q) ? k : m), 0); return [...P.slice(0, cerca(CRUCE[0])), ...CRUCE, ...P.slice(cerca(CRUCE.at(-1)) + 1)]; };
const PASOS = { aPlaza: [M1.llegaPlaza, [11946, 50099], [11942.5, 50108], M1.plaza], cae: [12126.2, 50557.8], aCae: [M1.colegio, [12125.7, 50574.3], [12124.7, 50573.3], [12124.7, 50571.3], [12126.2, 50565.8], [12126.2, 50558.3]],
  bodega: [12073.8, 50600.2], aBodega: [[12126.1, 50557.8], [12108.6, 50587.8], [12107.1, 50589.3], [12101.1, 50589.3], [12081.6, 50601.3], [12078.6, 50601.3], [12073.8, 50600.2]] };
Object.assign(sal, { esquina: M1.esquina, hastaEsquina: pie(G, E), llegaPlaza: M1.llegaPlaza, plaza: M1.plaza, parte: red(pista(escapa).slice(0, 3)), huida: red(cruza(pista(escapa))), choque: red([vereda(X, 1, 1.2)])[0], patrulla: red(pista(llegan)), ...PASOS });

// Misiones 2 a 4. Los pasos a pie de adentro del colegio, del patio de la torre y de la población están medidos en el juego.
const M = { torre: [11947.1, 50754.9], calleTorre: [11925, 50762], nucleo: [12284, 49000], calleNucleo: [12250, 48991], mall: [17979.7, 40706.5], calleMall: [17986, 40694] };
// Quita los puntos que no cambian la forma (0,12 m): los viajes largos pesan menos.
const adelgaza = (P, m = 0.12) => { if (P.length < 3) return P; const a = P[0], b = P.at(-1), l = dist(a, b) || 1e-6; let k = 0, peor = 0; P.forEach((p, i) => { const d = Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / l; if (d > peor) { peor = d; k = i; } }); if (l < 1 && P.length > 3) k = P.length >> 1; else if (peor <= m) return [a, b]; return [...adelgaza(P.slice(0, k + 1), m), ...adelgaza(P.slice(k), m).slice(1)]; };
const largas = (P) => { const o = []; for (let i = 0; i < P.length - 1; i += 200) o.push(...adelgaza(P.slice(i, i + 201)).slice(o.length ? 1 : 0)); return red(o); };
const auto = (e) => !e.solopie;
const N = cerca(M.calleNucleo, calle), TT = cerca(M.calleTorre, auto), MM = cerca(M.calleMall, calle);
const m2 = { torre: M.torre, salir: [[12073.8, 50600.2], [12080.3, 50601.3], [12088.8, 50599.3], [12100.8, 50589.3], [12103.3, 50589.3], [12107.8, 50590.8], [12109.3, 50590.8], [12116.8, 50583.8], [12124.3, 50572.8], [12125.8, 50574.3], M1.colegio],
  alParaderoColegio: [M1.colegio, [12121.5, 50603.5], [12117.5, 50612.5], [12103, 50642.5], [12103, 50644.5], [12089, 50674], [12078, 50704], [12073, 50734], [12071, 50738.5]],
  aTorre: [[12071, 50738.5], [12061.7, 50768.5], [12055.7, 50775.5], [12043.2, 50771], [12013.2, 50757.5], [11983.2, 50739.5], [11953.2, 50721], [11943.7, 50720.5], [11941.7, 50723], [11924.2, 50753], [11925.7, 50760], [11943.7, 50759.2], M.torre], afuera: [11943.7, 50759.2] };
const m3 = { nucleo: M.nucleo, aNucleo: [M.torre, [11943.7, 50759.2], [11925.7, 50762.2], [11927.7, 50749.2], [11937.2, 50719.7], [11935.2, 50715.2], [11905.2, 50691.7], [11875.2, 50673.7], ...red(limpia(ruta(TT, N, auto, true).flatMap((r) => r.P))), [12280.2, 48998.1], M.nucleo], alaCasa: [[10014, 51256], [9996.5, 51275], [9989, 51293], [9982, 51308], [9971, 51336], [9963, 51368.5], [9958.5, 51378], [9950, 51386.5], [9946.5, 51395], [9942, 51412.5], [9927, 51428], [9920.5, 51446], [9920.5, 51476], [9920.5, 51488]] };
const ida4 = ruta(C, MM, auto, false), MV = cerca(M.calleMall, (e) => auto(e) && micro(e)), vuelta4 = ruta(MV, S, auto, false, (e) => (e.r ? 1 : e.cls ? 3 : 8)), antes4 = red(pista([{ e: MV.e, P: corta(MV.e.P, MV.s - Math.min(MV.s, 45), MV.s) }]));
const m4 = { mall: M.mall, bajaMall: red([vereda(MM, lado(MM, M.mall), 2)])[0], paradero: red([vereda(MV, 1, 1.6)])[0], baja: red([vereda(S, 1, 1.6)])[0], uber: largas(pista(ida4)), vuelta: [...antes4.slice(0, -1), ...largas(pista(vuelta4))], parada: +largo(antes4).toFixed(1) };
console.log('calles', TT.p, N.p, MM.p, MV.p, MV.e.cls);
for (const [k, o] of Object.entries({ m2, m3, m4 })) for (const [q, P] of Object.entries(o)) if (P.length > 2) console.log(k, q, Math.round(largo(P)), 'm,', P.length, 'puntos');
fs.mkdirSync(path.join(RAIZ, 'data/historia'), { recursive: true });
for (const [k, o] of Object.entries({ m1: sal, m2, m3, m4 })) fs.writeFileSync(path.join(RAIZ, `data/historia/${k}.json`), JSON.stringify(o) + '\n');
for (const k of ['ida', 'alParadero', 'micro', 'alColegio', 'hastaEsquina', 'huida', 'patrulla']) console.log(k, Math.round(largo(sal[k])), 'm,', sal[k].length, 'puntos');
for (const k of ['casa', 'tranza', 'sube', 'baja']) console.log(k, sal[k]); console.log('tramos de la micro', rm.map((r) => r.e.r).join(' '), 'peor quiebre', Math.max(...sal.micro.slice(1, -1).map((p, k) => { const a = sal.micro[k], b = sal.micro[k + 2]; const t = Math.atan2(p[0] - a[0], p[1] - a[1]) - Math.atan2(b[0] - p[0], b[1] - p[1]); return Math.abs(Math.atan2(Math.sin(t), Math.cos(t))); })).toFixed(2));

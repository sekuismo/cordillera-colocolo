// Pone cada feria libre del catastro en su calle y escribe data/ferias/ y tools/ferias/lista.csv.
//   node tools/ferias/huella.mjs <carpeta> && node tools/ferias/arma.mjs <carpeta>
// Lugar, días, horario y puestos son del catastro (Sercotec 2025); las calles, de OpenStreetMap. Dónde cae cada puesto dentro del
// tramo es calculado.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { suelo, chocan, repo } from './suelo.mjs';
import { ZONA, PASO, FRENTE, FONDO, ATRAS, P_IZQ, C_IZQ, CRUCE, IZQ, DER, recorrido, ranura, sorteo } from '../../src/ferias_datos.js';
import { dias, horas, norm, menciones, textos } from './texto.mjs';

const aqui = path.join(repo, 'tools/ferias'), D = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(aqui, 'ferias.json.gz'))));
const O = await suelo(process.argv[2]);
const LARGO_MAX = 1300;
const TODAS = Object.values(D.calles).filter((c) => c.n).map((c) => ({ ...c, k: norm(c.n).join(' ') })).filter((c) => c.k);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// punto de un tramo más cercano a p
function proy(p, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return { t, q: [a[0] + dx * t, a[1] + dz * t], d: Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t) };
}

// El grafo de una calle: nodos y vecinos, uniendo puntas sueltas cercanas (calles de dos calzadas, cortes del mapa).
function grafo(vias) {
  const N = [], idx = new Map();
  const nodo = (p) => { const k = Math.round(p[0]) + ',' + Math.round(p[1]); let i = idx.get(k); if (i === undefined) { i = N.length; idx.set(k, i); N.push({ p, v: new Set() }); } return i; };
  const E = [];
  for (const w of vias) for (let k = 1; k < w.p.length; k++) { const a = nodo(w.p[k - 1]), b = nodo(w.p[k]); if (a === b) continue; N[a].v.add(b); N[b].v.add(a); E.push([a, b]); }
  const puntas = N.map((n, i) => i).filter((i) => N[i].v.size === 1);
  for (const i of puntas) {
    let m = null, d = 30;
    for (const j of puntas) { if (i === j || N[i].v.has(j)) continue; const o = [...N[i].v][0], l = dist(N[i].p, N[j].p); if (o === j || l >= d) continue;
      const u = [N[i].p[0] - N[o].p[0], N[i].p[1] - N[o].p[1]], w = [N[j].p[0] - N[i].p[0], N[j].p[1] - N[i].p[1]];
      if (l < 6 || (u[0] * w[0] + u[1] * w[1]) / (Math.hypot(...u) * l || 1) > 0.7) { m = j; d = l; } }
    if (m !== null) { N[i].v.add(m); N[m].v.add(i); E.push([i, m]); }
  }
  return { N, E };
}
// punto de la calle más cercano a p: { d, q, a, b }
function enCalle(G, p) {
  let m = null;
  for (const [a, b] of G.E) { const r = proy(p, G.N[a].p, G.N[b].p); if (!m || r.d < m.d) m = { ...r, a, b }; }
  return m;
}
// Dónde cruza (o toca) la calle L a la calle G: puntos sobre G.
function cruces(G, L) {
  const out = [];
  const mira = (p) => { const r = enCalle(G, p); if (r && r.d < 25 && !out.some((o) => dist(o.q, r.q) < 40)) out.push(r); };
  for (const w of L) for (let k = 1; k < w.p.length; k++) {
    const a = w.p[k - 1], b = w.p[k], n = Math.max(1, Math.ceil(dist(a, b) / 12));
    for (let i = 0; i <= n; i++) mira([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
  }
  // el cruce exacto es el punto más cercano entre las dos
  return out.map((o) => { let m = o, d = 1e9; for (const w of L) for (let k = 1; k < w.p.length; k++) { const r = proy(o.q, w.p[k - 1], w.p[k]); if (r.d < d) { d = r.d; const s = enCalle(G, r.q); if (s && dist(s.q, o.q) < 30) m = s; } } return m; });
}
// Camino más corto por la calle entre dos puntos sobre ella (Dijkstra).
function camino(G, A, B) {
  if ((A.a === B.a && A.b === B.b) || (A.a === B.b && A.b === B.a)) return [A.q, B.q];
  const N = G.N, D = new Array(N.length).fill(Infinity), ant = new Array(N.length).fill(-1), vis = new Uint8Array(N.length);
  D[A.a] = dist(A.q, N[A.a].p); D[A.b] = dist(A.q, N[A.b].p);
  for (;;) {
    let i = -1, m = 2400; for (let k = 0; k < N.length; k++) if (!vis[k] && D[k] < m) { m = D[k]; i = k; }
    if (i < 0) break; vis[i] = 1;
    for (const j of N[i].v) { const d = m + dist(N[i].p, N[j].p); if (d < D[j]) { D[j] = d; ant[j] = i; } }
  }
  const fin = D[B.a] + dist(B.q, N[B.a].p) <= D[B.b] + dist(B.q, N[B.b].p) ? B.a : B.b;
  if (!isFinite(D[fin])) return null;
  const P = [B.q]; for (let i = fin; i >= 0; i = ant[i]) P.push(N[i].p); P.push(A.q);
  return P.reverse();
}
// Desde un punto de la calle, seguir derecho hacia un lado hasta `largo` metros.
function sigue(G, desde, hacia, largo) {
  const P = [desde.q]; let antes = hacia === desde.a ? desde.b : desde.a, i = hacia, l = dist(desde.q, G.N[hacia].p); const vistos = new Set([antes]);
  P.push(G.N[i].p);
  while (l < largo && !vistos.has(i)) {
    vistos.add(i);
    const p = P[P.length - 1], q = P[P.length - 2] || p, u = [p[0] - q[0], p[1] - q[1]], lu = Math.hypot(...u);
    let m = -1, c = 0.5;
    for (const j of G.N[i].v) { if (j === antes || vistos.has(j)) continue; const w = [G.N[j].p[0] - p[0], G.N[j].p[1] - p[1]], k = lu < 0.5 ? 1 : (u[0] * w[0] + u[1] * w[1]) / (lu * Math.hypot(...w) || 1); if (k > c) { c = k; m = j; } }
    if (m < 0) break;
    l += dist(p, G.N[m].p); P.push(G.N[m].p); antes = i; i = m;
  }
  return P;
}
const largoDe = (P) => P.reduce((s, p, i) => (i ? s + dist(p, P[i - 1]) : 0), 0);
const distA = (P, p) => { let d = 1e9; for (let i = 1; i < P.length; i++) d = Math.min(d, proy(p, P[i - 1], P[i]).d); return d; };
const sinDobles = (P) => P.filter((p, i) => !i || dist(p, P[i - 1]) > 0.4);

// ¿Cuál es la calle y entre cuáles? Devuelve el eje candidato y la confianza.
function eleccion(f) {
  const P0 = [f.x, f.z], porNombre = new Map();
  for (const id of f.calles) { const c = D.calles[id]; if (!c || !c.n) continue; const k = norm(c.n).join(' '); if (!k) continue; let l = porNombre.get(k); if (!l) porNombre.set(k, (l = [])); l.push(c); }
  const locales = new Set(porNombre.keys());
  // Un límite que el texto nombra puede no venir en la lista de la feria: se busca entre las demás calles de los datos, a 1,2 km.
  const T = textos(f), lejanas = new Map();
  for (const c of TODAS) { if (locales.has(c.k) || !c.p.some((p) => Math.hypot(p[0] - f.x, p[1] - f.z) < 1200)) continue; let l = lejanas.get(c.k); if (!l) lejanas.set(c.k, (l = [])); l.push(c); }
  const M = menciones(T, [...locales, ...lejanas.keys()]);
  for (const [k, l] of lejanas) if (M.has(k)) porNombre.set(k, l);
  if (!porNombre.size) return null;
  const G = new Map(), grafoDe = (k) => G.get(k) || G.set(k, grafo(porNombre.get(k))).get(k);
  const nombradas = [...M.keys()];
  // La calle es una de las que se nombran. Con "entre A y B" no se dice: vale la del nombre o, si no, una que cruce a las dos.
  const esLimite = (k) => M.entre && !M.get(k).nombre;
  const candidatas = (M.entre ? [...porNombre.keys()].filter((k) => !M.has(k) || !esLimite(k)) : nombradas).filter((k) => locales.has(k)); // la calle de la feria sí es de las de al lado
  let mejor = null;
  for (const k of candidatas) {
    const g = grafoDe(k), cerca = enCalle(g, P0); if (!cerca) continue;
    const m = M.get(k), limites = nombradas.filter((q) => q !== k).map((q) => ({ q, c: cruces(g, porNombre.get(q)) })).filter((l) => l.c.length);
    let puntaje = m ? 6 + (m.lugar ? 5 - 2 * m.lugarPos : 0) + (m.par ? 8 : 0) + (m.primera ? (m.desde ? 14 : 4) : 0) + (m.nombre ? 3 : 0) : 0;
    puntaje -= cerca.d / 60;
    // tramo entre dos límites
    let par = null;
    for (let i = 0; i < limites.length; i++) for (let j = i + 1; j < limites.length; j++) for (const a of limites[i].c) for (const b of limites[j].c) {
      const l = dist(a.q, b.q); if (l < 30 || l > 1800) continue;
      const P = camino(g, a, b); if (!P) continue;
      const L = largoDe(P); if (L < 30 || L > 2000 || L > l * 1.8 + 60) continue;
      const d = distA(P, P0); if (d > 300) continue;
      const nota = d / 40 + Math.abs(L - Math.min(LARGO_MAX, f.puestos * 1.7)) / 300;
      if (!par || nota < par.nota) par = { P, nota, d };
    }
    let r;
    if (!m && !(M.entre && limites.length >= 2)) continue;
    if (par) r = { eje: par.P, como: m ? 'limites' : 'dudosa', nota: puntaje + 14 - par.d / 80, d: par.d };
    else {
      if (!m) continue;
      let uno = null;
      for (const l of limites) for (const c of l.c) { const d = dist(c.q, P0); if (d < 450 && (!uno || d < uno.d)) uno = { c, d }; }
      if (uno) { // desde el cruce hacia el punto declarado
        const [A, B] = [sigue(g, uno.c, uno.c.a, LARGO_MAX), sigue(g, uno.c, uno.c.b, LARGO_MAX)];
        const E = distA(A, P0) < distA(B, P0) - 8 ? A : distA(B, P0) < distA(A, P0) - 8 ? B : largoDe(A) > largoDe(B) ? A : B;
        r = { eje: E, como: 'un_limite', nota: puntaje + 4 - cerca.d / 80, d: distA(E, P0) };
      } else {
        const A = sigue(g, cerca, cerca.a, LARGO_MAX * 0.6), B = sigue(g, cerca, cerca.b, LARGO_MAX * 0.6);
        r = { eje: [...A.reverse(), ...B.slice(1)], como: 'punto', nota: puntaje, d: cerca.d };
      }
    }
    if (r.d > 600) continue;
    if (!mejor || r.nota > mejor.nota) mejor = { ...r, calle: porNombre.get(k)[0].n, clave: k };
  }
  if (!mejor) return null;
  if (mejor.d > 180 && mejor.como !== 'limites') mejor.como = 'dudosa';
  mejor.eje = sinDobles(mejor.eje);
  return mejor.eje.length > 1 ? mejor : null;
}

// ---------- puestos ----------
const puestas = []; // rectángulos ya ocupados: { x, z, ux, uz, a, b, dias }
const rejilla = new Map(), clave = (x, z) => Math.floor(x / 16) * 100000 + Math.floor(z / 16);
const vecinos = (r) => { const o = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) o.push(...(rejilla.get(clave(r.x + i * 16, r.z + j * 16)) || [])); return o; };
const ocupa = (r) => { const k = clave(r.x, r.z); let l = rejilla.get(k); if (!l) rejilla.set(k, (l = [])); l.push(r); puestas.push(r); };

// Ancho de la calzada del juego bajo el eje: la mediana del semiancho de la calle paralela más cercana.
function ancho(f) {
  const h = [];
  for (let m = 5; m < f.largo; m += 12) {
    const p = ranura({ ...f, off: 0 }, (m - PASO / 2) / PASO, IZQ); let mejor = null, d = 9;
    for (const t of O.cerca(p.x, p.z)) { if (!t.calle) continue; const l = Math.hypot(t.bx - t.ax, t.bz - t.az) || 1; if (Math.abs(((t.bx - t.ax) * p.ux + (t.bz - t.az) * p.uz) / l) < 0.85) continue; const e = O.aTramo(p.x, p.z, t); if (e < d) { d = e; mejor = t; } }
    if (mejor) h.push(mejor.hw);
  }
  h.sort((a, b) => a - b);
  return h.length ? { hw: h[h.length >> 1], hay: h.length / Math.max(1, Math.floor((f.largo - 5) / 12) + 1) } : null;
}
// Cruce o esquina: otra calzada atraviesa el rectángulo.
function cruce(r) {
  for (const t of O.cerca(r.x, r.z)) {
    const l = Math.hypot(t.bx - t.ax, t.bz - t.az) || 1, tx = (t.bx - t.ax) / l, tz = (t.bz - t.az) / l;
    if (Math.abs(tx * r.ux + tz * r.uz) > 0.82 || !t.calle) continue;
    if (chocan(r, { x: (t.ax + t.bx) / 2, z: (t.az + t.bz) / 2, ux: tx, uz: tz, a: l / 2 + 0.8, b: t.hw + 1.0 })) return true;
  }
  return false;
}

function puestos(f, eje, d) {
  const F = recorrido(f.id, eje.flat(), 2.5, null), w = ancho(F);
  const hw = w ? w.hw : 3, frente = Math.max(1.0, Math.min(1.5, hw - 1.9));
  F.off = Math.round((frente + FONDO / 2) * 10) / 10;
  const n = Math.floor(F.largo / PASO), R = new Array(n);
  const cabe = (r, misDias) => {
    if (O.estorba(r.x, r.z, r.ux, r.uz, r.a, r.b)) return false;
    return !vecinos(r).some((q) => q.dias & misDias && chocan(r, q));
  };
  let camioneta = [-9, -9];
  for (let k = 0; k < n; k++) {
    const c = ranura({ ...F, off: 0 }, k, IZQ);
    const esq = cruce({ x: c.x, z: c.z, ux: c.ux, uz: c.uz, a: PASO / 2 - 0.05, b: F.off + FONDO / 2 });
    const s = (R[k] = { bits: esq ? CRUCE : 0, r: [] });
    if (esq) continue;
    for (const lado of [IZQ, DER]) {
      const p = ranura(F, k, lado), r = { x: p.x, z: p.z, ux: p.ux, uz: p.uz, a: FRENTE / 2, b: FONDO / 2 + 0.05, dias: d };
      if (cruce(r) || !cabe(r, d) || s.r.some((q) => chocan(r, q))) continue;
      const antes = [R[k - 1], R[k - 2]].flatMap((q) => (q ? q.r : []));
      if (antes.some((q) => chocan(r, q))) continue; // por dentro de una curva se montan
      s.bits |= P_IZQ << lado; s.r.push(r);
      if (k - camioneta[lado] >= 2 && sorteo(f.id, k, lado, 9) < 0.45) {
        const t = ranura(F, k, lado, ATRAS), v = { x: t.x, z: t.z, ux: t.ux, uz: t.uz, a: 2.35, b: 0.95, dias: d };
        const otros = [R[k - 1], R[k - 2], s].flatMap((q) => (q ? q.r : []));
        if (cabe(v, d) && !cruce(v) && !otros.some((q) => chocan(v, q))) { s.bits |= C_IZQ << lado; s.r.push(v); camioneta[lado] = k; }
      }
    }
  }
  // La ventana: alrededor del punto declarado, hasta juntar los puestos que dice el catastro, sin pasar de 1,3 km.
  const cuantos = (s) => !!(s.bits & 1) + !!(s.bits & 2);
  let k0 = 0, m = 1e9;
  for (let k = 0; k < n; k++) { const c = ranura({ ...F, off: 0 }, k, IZQ), e = Math.hypot(c.x - f.x, c.z - f.z); if (e < m) { m = e; k0 = k; } }
  if (!n) return null;
  let a = k0, b = k0, tot = cuantos(R[k0]); const max = Math.floor(LARGO_MAX / PASO);
  while (tot < f.puestos && b - a + 1 < max && (a > 0 || b < n - 1)) {
    const izq = a > 0 && (b >= n - 1 || k0 - a <= b - k0);
    tot += cuantos(R[izq ? --a : ++b]);
  }
  while (a < b && !cuantos(R[a])) a++;
  while (b > a && !cuantos(R[b])) b--;
  if (tot > f.puestos) for (const lado of [DER, IZQ]) if (tot > f.puestos && R[b].bits & (P_IZQ << lado)) { R[b].bits &= ~((P_IZQ | C_IZQ) << lado); tot--; }
  if (tot < Math.min(6, f.puestos)) return null;
  // el eje, recortado a la ventana
  const m0 = a * PASO, m1 = (b + 1) * PASO, P = [];
  const en = (mm) => { const c = ranura({ ...F, off: 0 }, (mm - PASO / 2) / PASO, IZQ); return [c.x, c.z]; };
  P.push(en(m0));
  for (let i = 0; i < F.s.length; i++) if (F.s[i] > m0 + 0.5 && F.s[i] < m1 - 0.5) P.push(eje[i]);
  P.push(en(m1));
  return { eje: P, off: F.off, R: R.slice(a, b + 1), tot, hw };
}

// Cuantiza el eje (decímetros) y repite el cálculo sobre él, para que el juego dé exactamente las mismas posiciones.
const cuant = (P) => { const q = P.map(([x, z]) => [Math.round(x * 10) / 10, Math.round(z * 10) / 10]); return sinDobles(q); };

const lista = [], listas = [];
const F = D.ferias.filter((f) => f.x >= 0).sort((a, b) => b.puestos - a.puestos || a.id - b.id);
for (const f of F) {
  const d = dias(f.dias), h = horas(f.horario);
  const fila = { id: f.id, comuna: f.comuna, nombre: f.nombre, dias: f.dias, horario: (f.horario || '').trim(), d, h, declarados: f.puestos, puestos: 0, confianza: 'no', calle: '', largo: 0, por: '' };
  listas.push(fila);
  if (!d || !h) { fila.por = !d ? 'sin días' : 'sin horario'; continue; }
  const e = eleccion(f);
  if (!e) { fila.por = 'ninguna calle calza'; continue; }
  // primera pasada para encontrar la ventana; segunda, sobre el eje ya cuantizado
  let r = puestos(f, e.eje, d);
  if (r) r = puestos({ ...f }, cuant(r.eje), d);
  if (!r) { fila.por = 'no cabe en la calle'; fila.calle = e.calle; continue; }
  // Se revisa de nuevo con las posiciones exactas que usará el juego (el eje ya recortado y cuantizado): lo que no quepa, sale.
  const eje = cuant(r.eje), G = recorrido(f.id, eje.flat(), Math.round(r.off * 10) / 10, null), bits = new Uint8Array(Math.min(r.R.length, Math.floor(G.largo / PASO + 0.01)));
  let tot = 0;
  for (let k = 0; k < bits.length; k++) {
    bits[k] = r.R[k].bits;
    for (const lado of [IZQ, DER]) for (const [bit, mas, a, b] of [[P_IZQ, 0, FRENTE / 2, FONDO / 2], [C_IZQ, ATRAS, 2.35, 0.95]]) {
      if (!(bits[k] & (bit << lado))) continue;
      const p = ranura(G, k, lado, mas), q = { x: p.x, z: p.z, ux: p.ux, uz: p.uz, a, b, dias: d };
      if (O.estorba(q.x, q.z, q.ux, q.uz, a, b) || vecinos(q).some((o) => o.dias & d && chocan(q, o))) { bits[k] &= ~((mas ? C_IZQ : P_IZQ | C_IZQ) << lado); continue; }
      ocupa(q); if (!mas) tot++;
    }
  }
  r.tot = tot;
  const L = largoDe(eje);
  Object.assign(fila, { puestos: r.tot, confianza: e.como, calle: e.calle, largo: Math.round(L) });
  lista.push({ f, d, h, eje, off: r.off, bits, fila });
}

// ---------- archivos ----------
const dir = path.join(repo, 'data/ferias');
fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
const zonas = new Map();
for (const q of lista) { const m = q.eje[q.eje.length >> 1], k = Math.floor(m[0] / ZONA) + '_' + Math.floor(m[1] / ZONA); let l = zonas.get(k); if (!l) zonas.set(k, (l = [])); l.push(q); q.zona = k; }
for (const [k, l] of zonas) {
  l.sort((a, b) => a.f.id - b.f.id);
  const B = [], u8 = (v) => B.push(v & 255), u16 = (v) => { u8(v); u8(v >> 8); }, u32 = (v) => { u16(v); u16(v >>> 16); };
  for (const c of 'FER1') u8(c.charCodeAt(0)); u16(l.length);
  for (const q of l) {
    const P = q.eje.map(([x, z]) => [Math.round(x * 10), Math.round(z * 10)]);
    u16(q.f.id); u32(P[0][0]); u32(P[0][1]); u16(P.length);
    for (let i = 1; i < P.length; i++) { u16(P[i][0] - P[i - 1][0]); u16(P[i][1] - P[i - 1][1]); }
    u8(Math.round(q.off * 10)); u16(q.bits.length); for (const v of q.bits) u8(v);
  }
  fs.writeFileSync(path.join(dir, k + '.bin'), zlib.gzipSync(Buffer.from(B), { level: 9 }));
}
// índice: [id, x, z, radio, días (bit 0 domingo), desde, hasta (en cuartos de hora), nombre, zona]
const titulo = (s) => (s || '').trim().replace(/\s+/g, ' ').toLowerCase().replace(/(^|[\s.(\-"])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/ (De|Del|La|Las|Los|El|Y|Con)(?=\s)/g, (m) => m.toLowerCase()).replace(/\b(Ii|Iii|Iv|Vi|Vii|Viii|Ix|Xi|Xii)\b/g, (m) => m.toUpperCase());
const indice = lista.map((q) => {
  const xs = q.eje.map((p) => p[0]), zs = q.eje.map((p) => p[1]), x = (Math.min(...xs) + Math.max(...xs)) / 2, z = (Math.min(...zs) + Math.max(...zs)) / 2;
  const R = Math.max(...q.eje.map((p) => Math.hypot(p[0] - x, p[1] - z))) + 8;
  return [q.f.id, Math.round(x), Math.round(z), Math.round(R), q.d, Math.round(q.h[0] * 4), Math.round(q.h[1] * 4), titulo(q.f.nombre), q.zona];
}).sort((a, b) => a[0] - b[0]);
fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(indice));

listas.sort((a, b) => a.id - b.id);
const csv = (v) => '"' + String(v).replace(/"/g, '""').replace(/\s+/g, ' ') + '"';
fs.writeFileSync(path.join(aqui, 'lista.csv'), 'id,comuna,nombre,calle,confianza,puestos,declarados,largo_m,dias,horario,dias_leidos,horas_leidas,motivo\n' + listas.map((q) => [q.id, csv(q.comuna), csv(q.nombre), csv(q.calle), q.confianza, q.puestos, q.declarados, q.largo, csv(q.dias), csv(q.horario), csv([...'DLMXJVS'].filter((_, i) => q.d & (1 << i)).join('')), q.h ? q.h.join('-') : '', csv(q.por)].join(',')).join('\n') + '\n');

const cuenta = {}; for (const q of listas) cuenta[q.confianza] = (cuenta[q.confianza] || 0) + 1;
const no = {}; for (const q of listas) if (q.por) no[q.por] = (no[q.por] || 0) + 1;
const tot = lista.reduce((s, q) => s + q.fila.puestos, 0), dec = lista.reduce((s, q) => s + q.f.puestos, 0);
console.log({ ferias: F.length, puestas: lista.length, confianza: cuenta, no_puestas: no, puestos: tot, declarados: dec, parte: +(tot / dec).toFixed(3), zonas: zonas.size });

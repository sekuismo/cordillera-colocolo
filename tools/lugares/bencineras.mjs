// Arma data/servicentros/: dónde va cada bencinera, techo abierto y copa de agua, con sus columnas, tienda, tótem y patio,
// y qué casas del juego hay que dejar de dibujar. Datos de OpenStreetMap (tools/lugares/bencineras.json.gz, ODbL).
//   node tools/huella/dorada.mjs <repo sin estos datos> antes.json --datos casas
//   node tools/lugares/bencineras.mjs <repo> casas
// Para medir contra las casas tal como son, el volcado se hace sin data/servicentros/ (bórrala antes de la huella).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { montar } from '../huella/arnes.mjs';
import { area, centro, dentro, aBorde, rect, caja, muestras, azar, casaDe, enCasa } from './geom.mjs';

const [repo, huella] = process.argv.slice(2).map((p) => path.resolve(p));
const Z = 4096, zonaDe = (x, z) => Math.floor(x / Z) + '_' + Math.floor(z / Z);
const D = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(repo, 'tools/lugares/bencineras.json.gz'))));
const J = await montar({ repo });
const { hf, urban, city, props } = J, calles = props.streets;
const { Veredas } = await import(path.join(repo, 'src/veredas.js'));
const VD = path.join(repo, 'data/veredas'), indice = JSON.parse(fs.readFileSync(path.join(VD, 'indice.json')));
const veredas = new Veredas({ base: null, indice, hf, env: {}, shadowTex: null, manifest: J.manifest });
const CUENTA = {}, cuenta = (k, n = 1) => { CUENTA[k] = (CUENTA[k] || 0) + n; };

// ---------- lo que ya hay ----------
const abierto = (p) => (p.length > 1 && p[0][0] === p[p.length - 1][0] && p[0][1] === p[p.length - 1][1] ? p.slice(0, -1) : p);
const todos = [...D.bencinera, ...D.techo, ...D.copa].map((o) => ({ ...o, p: abierto(o.p), t: o.t || {} }));
const zonas = new Set();
for (const o of todos) { const [x, z] = centro(o.p); for (const [a, b] of [[0, 0], [-120, -120], [120, -120], [-120, 120], [120, 120]]) zonas.add(zonaDe(x + a, z + b)); }
const casas = new Map(), REJ = 32, rejilla = new Map(), arboles = new Map();
function mete(m, o, p) {
  const x0 = Math.min(...p.map((q) => q[0])), x1 = Math.max(...p.map((q) => q[0])), z0 = Math.min(...p.map((q) => q[1])), z1 = Math.max(...p.map((q) => q[1]));
  for (let i = Math.floor(x0 / REJ); i <= Math.floor(x1 / REJ); i++) for (let j = Math.floor(z0 / REJ); j <= Math.floor(z1 / REJ); j++) { const k = i * 65536 + j; let l = m.get(k); if (!l) m.set(k, (l = [])); l.push(o); }
}
const cerca = (m, x, z, r = 0) => {
  const s = new Set();
  for (let i = Math.floor((x - r) / REJ); i <= Math.floor((x + r) / REJ); i++) for (let j = Math.floor((z - r) / REJ); j <= Math.floor((z + r) / REJ); j++) for (const o of m.get(i * 65536 + j) || []) s.add(o);
  return s;
};
for (const k of zonas) {
  const f = path.join(huella, k + '.casas.f64');
  if (fs.existsSync(f)) {
    const b = fs.readFileSync(f), c = new Float64Array(b.buffer, b.byteOffset, b.length / 8);
    for (let i = 0; i < c.length; i += 5) { const h = casaDe(c, i); if (h) { h.zona = k; mete(rejilla, h, h.p); } }
  }
  const t = path.join(repo, 'data/zones/bin', k + '.bin');
  if (fs.existsSync(t)) {
    const b = zlib.gunzipSync(fs.readFileSync(t)), [i, j] = k.split('_').map(Number);
    for (let n = 0, o = 8; n < b.readUInt32LE(0); n++, o += 6) { const x = i * Z + b.readUInt16LE(o) / 16, z = j * Z + b.readUInt16LE(o + 2) / 16; mete(arboles, [x, z, b[o + 4] / 4], [[x, z]]); }
  }
  if (J.conjuntos) await J.conjuntos.asegura(k);
  if (indice.zonas.includes(k)) await veredas._lee(zlib.gunzipSync(fs.readFileSync(path.join(VD, k + '.bin'))).buffer, k);
}
const conj = new Map();
for (const e of J.conjuntos?.ed || []) { const p = rect(e.x, e.z, Math.atan2(-Math.sin(e.rumbo), Math.cos(e.rumbo)), e.largo / 2, e.ancho / 2); mete(conj, p, p); }

// ¿Calzada, vereda, edificio grande? Las casas van aparte porque algunas se pueden quitar.
const enVia = (x, z) => !!urban && urban.dentro(x, z) && urban.via(x, z);
const calzada = (x, z, m = 0) => calles.pisa(x, z, m) || enVia(x, z) || (m > 0 && !!urban && urban.dentro(x, z) && (enVia(x + m, z) || enVia(x - m, z) || enVia(x, z + m) || enVia(x, z - m))); // en el centro, la calzada es la de urban.js
const vereda = (x, z) => !!veredas.en(x, z) || (!(urban && urban.dentro(x, z)) && calles.pisa(x, z, 1.6));
const grande = (x, z) => {
  if (urban && urban.dentro(x, z) && urban.edificioEn(x, z)) return true;
  if (city.solidos.techo(x, z, 1e5) > -1e9) return true;
  for (const p of cerca(conj, x, z)) if (dentro(p, x, z)) return true;
  return false;
};
const casaEn = (x, z, m = 0, salvo = null) => { for (const h of cerca(rejilla, x, z, m)) if (!salvo?.has(h) && enCasa(h, x, z, m)) return h; return null; };
const arbolEn = (p) => { const [cx, cz] = centro(p), r = Math.max(...p.map((q) => Math.hypot(q[0] - cx, q[1] - cz))); let n = 0; for (const t of cerca(arboles, cx, cz, r + 2)) if (t[2] >= 3 && dentro(p, t[0], t[1])) n++; return n; };

const quitadas = new Set(), porZona = new Map();
const Zo = (k) => { let z = porZona.get(k); if (!z) porZona.set(k, (z = { b: [], t: [], w: [], q: new Set(), a: [] })); return z; };
// Las casas que una planta tapa: su centro cae dentro, o la planta se come un quinto o más de ellas.
function tapadas(p) {
  const [cx, cz] = centro(p), r = Math.max(...p.map((q) => Math.hypot(q[0] - cx, q[1] - cz))), out = [];
  for (const h of cerca(rejilla, cx, cz, r + 12)) {
    if (Math.hypot(h.x - cx, h.z - cz) > r + Math.hypot(h.hl, h.ha)) continue;
    let en = 0, n = 0;
    for (let a = -0.9; a <= 0.91; a += 0.3) for (let b = -0.9; b <= 0.91; b += 0.3, n++) { const lx = a * h.hl, lz = b * h.ha; if (dentro(p, h.x + h.co * lx + h.si * lz, h.z - h.si * lx + h.co * lz)) en++; }
    if (dentro(p, h.x, h.z) || en / n >= 0.2) out.push(h);
  }
  return out;
}
const quita = (l) => { for (const h of l) quitadas.add(h); };
// Un punto para una columna o pilar: fuera de la calzada y de lo que queda en pie.
const paloLibre = (x, z, r) => !calzada(x, z, r + 0.2) && !grande(x, z) && !casaEn(x, z, r, quitadas);

// La calle más cercana a un punto: punto del eje, tangente, medio ancho y distancia.
function calle(x, z) {
  const s = calles.nearest(x, z, 64); if (!s) return null;
  return { d: s.d, px: x - s.px, pz: z - s.pz, tx: s.tx, tz: s.tz, hw: s.hw };
}

// ---------- columnas, islas y surtidores de un techo de bencinera ----------
function columnas(P) {
  const k = caja(P), u = [Math.cos(k.a), Math.sin(k.a)], v = [-u[1], u[0]];
  const largo = 2 * k.u, ancho = 2 * k.v;
  const nu = largo < 9 ? 1 : largo < 24 ? 2 : 3, nv = ancho < 11 ? 1 : 2;
  const cols = [], islas = [];
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = nu === 1 ? 0 : (i / (nu - 1) - 0.5) * (largo - Math.min(6, largo * 0.4)), b = nv === 1 ? 0 : (j - 0.5) * (ancho - Math.min(5.5, ancho * 0.45));
    let x = k.cx + u[0] * a + v[0] * b, z = k.cz + u[1] * a + v[1] * b;
    if (!dentro(P, x, z)) { const c = centro(P); for (let t = 0.1; t <= 0.9 && !dentro(P, x, z); t += 0.1) { x += (c[0] - x) * t; z += (c[1] - z) * t; } }
    if (!dentro(P, x, z) || !paloLibre(x, z, 0.35) || cols.some((q) => Math.hypot(q[0] - x, q[1] - z) < 3)) continue;
    cols.push([x, z]);
    const li = Math.min(5, Math.max(2.6, largo / nu - 2));
    if (rect(x, z, k.a, li / 2, 0.6).every(([X, Zz]) => !calzada(X, Zz, 0.1))) islas.push([x, z, k.a, li]);
  }
  // una sola columna no sostiene un techo que se vea firme: se suman las esquinas hacia adentro
  if (cols.length < 2) {
    for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) {
      const x = k.cx + u[0] * a * k.u * 0.7 + v[0] * b * k.v * 0.7, z = k.cz + u[1] * a * k.u * 0.7 + v[1] * b * k.v * 0.7;
      if (dentro(P, x, z) && paloLibre(x, z, 0.35) && !cols.some((q) => Math.hypot(q[0] - x, q[1] - z) < 2.5)) cols.push([x, z]);
      if (cols.length >= 2) break;
    }
  }
  return { cols, islas };
}

// ---------- bencineras ----------
const fuel = todos.slice(0, D.bencinera.length), techos = todos.slice(D.bencinera.length, D.bencinera.length + D.techo.length), copas = todos.slice(D.bencinera.length + D.techo.length);
const lotes = fuel.filter((o) => o.p.length > 2), puntos = fuel.filter((o) => o.p.length <= 2);
const est = [];
// las áreas primero; un techo de bencinera dentro de un recinto es la misma bencinera
lotes.sort((a, b) => Math.abs(area(b.p)) - Math.abs(area(a.p)));
for (const o of lotes) {
  const c = centro(o.p), ya = est.find((e) => e.lote && (dentro(e.lote, c[0], c[1]) || Math.hypot(e.c[0] - c[0], e.c[1] - c[1]) < 20));
  const techo = o.t.building === 'roof' || (o.t.building === 'yes' && Math.abs(area(o.p)) > 60);
  if (ya) { cuenta('bencinera repetida (otra área del mismo recinto)'); Object.assign(ya.t, { ...o.t, ...ya.t }); if (techo && o.t.layer !== '-1') ya.techos.push(o.p); continue; }
  est.push({ id: o.id, c, t: { ...o.t }, lote: techo ? null : o.p, techos: techo && o.t.layer !== '-1' ? [o.p] : [], sub: o.t.layer === '-1' });
}
for (const o of puntos) {
  const [x, z] = o.p[0];
  const ya = est.find((e) => (e.lote && (dentro(e.lote, x, z) || aBorde(e.lote, x, z) < 10)) || e.techos.some((p) => dentro(p, x, z) || aBorde(p, x, z) < 30) || Math.hypot(e.c[0] - x, e.c[1] - z) < 30);
  if (ya) { cuenta('bencinera repetida (nodo de un recinto)'); Object.assign(ya.t, { ...o.t, ...ya.t }); if (!ya.nodo) ya.nodo = [x, z]; continue; }
  est.push({ id: o.id, c: [x, z], nodo: [x, z], t: { ...o.t }, lote: null, techos: [] });
}
// techos abiertos que son de una bencinera: dentro de su contorno o a menos de 30 m
const usado = new Set();
for (const t of techos) {
  if (t.p.length < 3 || t.t.layer === '-1') continue;
  const c = centro(t.p);
  let mejor = null, md = 1e9;
  for (const e of est) {
    const q = e.nodo || e.c; if (Math.hypot(q[0] - c[0], q[1] - c[1]) > 250) continue;
    const d = e.lote && dentro(e.lote, c[0], c[1]) ? 0 : Math.min(Math.hypot(q[0] - c[0], q[1] - c[1]), aBorde(t.p, q[0], q[1]), dentro(t.p, q[0], q[1]) ? 0 : 1e9, ...e.techos.map((p) => aBorde(p, c[0], c[1])));
    if (d < 30 && d < md) { md = d; mejor = e; }
  }
  if (!mejor) continue;
  usado.add(t.id);
  if (!mejor.techos.some((p) => dentro(p, c[0], c[1]))) mejor.techos.push(t.p);
}
cuenta('techos de OSM que son de una bencinera', usado.size);

const MARCA = [[/shell/i, 1], [/copec/i, 2], [/aramco/i, 3], [/petrobras/i, 4], [/terpel/i, 5]];
const marcaDe = (t) => (MARCA.find(([r]) => r.test(t.brand || t.name || t.operator || '')) || [0, 0])[1];
const letrero = (t) => (t.brand || t.name || '').replace(/estaci[oó]n de servicios?|bencinera|gasolinera/gi, '').replace(/\s+/g, ' ').trim().slice(0, 14);

// Una planta que no pisa calzada, vereda, edificio grande ni casa ajena.
function cabe(p, propias, { veredaOk = false, sinArboles = false } = {}) {
  for (const [x, z] of muestras(p, 1)) {
    if (calzada(x, z, 0.3) || (!veredaOk && vereda(x, z)) || grande(x, z)) return false;
    const h = casaEn(x, z, 0.2, quitadas); if (h && !propias.has(h)) return false;
  }
  return !(sinArboles && arbolEn(p));
}
for (const e of est) {
  const ancla = e.nodo || e.c;
  if (e.sub) { cuenta('bencinera subterránea (no se dibuja)'); continue; }
  // casas que son de la propia bencinera: dentro del recinto, o la que contiene el punto (o está encima de él)
  const propias = new Set();
  for (const h of cerca(rejilla, ancla[0], ancla[1], 80)) {
    if (e.lote ? dentro(e.lote, h.x, h.z) : enCasa(h, ancla[0], ancla[1], 0.5) || Math.hypot(h.x - ancla[0], h.z - ancla[1]) < 9) propias.add(h);
  }
  let T = e.techos, sintetico = false, F = null;
  const k0 = calle(ancla[0], ancla[1]);
  if (!T.length) {
    // 10 x 16 m paralelo a la calle más cercana, lo más cerca posible del dato
    const ang = k0 ? Math.atan2(k0.tz, k0.tx) : 0, u = [Math.cos(ang), Math.sin(ang)], v = [-u[1], u[0]];
    const cand = [];
    for (let a = -24; a <= 24; a += 2) for (let b = -24; b <= 24; b += 2) cand.push([Math.hypot(a, b), a, b]);
    cand.sort((p, q) => p[0] - q[0]);
    for (const [, a, b] of cand) {
      const x = ancla[0] + u[0] * a + v[0] * b, z = ancla[1] + u[1] * a + v[1] * b, p = rect(x, z, ang, 8, 5);
      if (e.lote && (!dentro(e.lote, x, z) || p.filter(([X, Zz]) => dentro(e.lote, X, Zz) || aBorde(e.lote, X, Zz) < 2).length < 3)) continue;
      // no puede haber una calle entre el dato y el techo
      let cruza = false; for (let t = 0.1; t < 1 && !cruza; t += 0.1) cruza = !e.lote && calles.pisa(ancla[0] + (x - ancla[0]) * t, ancla[1] + (z - ancla[1]) * t, -0.5) && !calles.pisa(ancla[0], ancla[1], 0);
      if (cruza || !cabe(p, propias, { sinArboles: true })) continue;
      T = [p]; sintetico = true; break;
    }
  }
  const marca = marcaDe(e.t), texto = letrero(e.t);
  const o = { id: e.id, b: marca, n: texto, T: [], c: [], i: [], s: null, t: null, p: null, a: null, f: [] };
  for (const p of T) {
    const bajo = tapadas(p), nuevas = bajo.filter((h) => !quitadas.has(h)); quita(nuevas); // lo de abajo se quita antes de buscar apoyo
    const { cols, islas } = columnas(p);
    if (cols.length < 2 && Math.abs(area(p)) > 25) for (const h of nuevas) quitadas.delete(h);
    if (cols.length < 2 && Math.abs(area(p)) > 25) { cuenta('techo de bencinera sin apoyo posible (cae en la calle o en un edificio)'); continue; }
    if (!cols.length) { for (const h of nuevas) quitadas.delete(h); continue; }
    o.T.push(p); o.c.push(...cols); o.i.push(...islas);
    if (arbolEn(p)) cuenta('techos de bencinera con un árbol medido debajo');
  }
  if (o.T.length) {
    const k = caja(o.T[0]); F = calle(k.cx, k.cz);
    const hacia = F ? Math.atan2(F.pz - k.cz, F.px - k.cx) : k.a + Math.PI / 2;
    const f = [Math.cos(hacia), Math.sin(hacia)], l = [-f[1], f[0]];
    const fondo = Math.max(...o.T[0].map(([x, z]) => -((x - k.cx) * f[0] + (z - k.cz) * f[1])));
    const lado = Math.max(...o.T[0].map(([x, z]) => Math.abs((x - k.cx) * l[0] + (z - k.cz) * l[1])));
    // la tienda, detrás del techo
    tienda: for (const [w, d] of [[12, 6], [9, 5], [7, 4.5]]) for (const lejos of [3.5, 6, 9, 2]) for (const corre of [0, 5, -5, 9, -9]) {
      const s = fondo + lejos + d / 2, x = k.cx - f[0] * s + l[0] * corre, z = k.cz - f[1] * s + l[1] * corre, p = rect(x, z, hacia + Math.PI / 2, w / 2, d / 2);
      if (e.lote && !dentro(e.lote, x, z)) continue;
      if (o.T.some((q) => p.some(([X, Zz]) => dentro(q, X, Zz)) || q.some(([X, Zz]) => dentro(p, X, Zz)))) continue;
      if (!cabe(p, propias)) continue;
      o.s = [x, z, hacia, w, d]; quita(tapadas(p)); break tienda;
    }
    // el tótem de precios, en la esquina hacia la calle
    totem: for (const s of [lado + 1.5, lado + 3, lado - 1, -(lado + 1.5), -(lado + 3), 0]) {
      let ultimo = null;
      for (let t = 0; t <= 45; t += 0.5) {
        const x = k.cx + f[0] * t + l[0] * s, z = k.cz + f[1] * t + l[1] * s;
        if (calzada(x, z, 0.3) || vereda(x, z)) break;
        ultimo = [x, z, t];
      }
      if (!ultimo) continue;
      for (let atras = 0.8; atras <= 5; atras += 0.7) {
        const x = ultimo[0] - f[0] * atras, z = ultimo[1] - f[1] * atras, p = rect(x, z, hacia, 1, 0.35);
        if (o.T.some((q) => dentro(q, x, z) || aBorde(q, x, z) < 0.8) || (o.s && dentro(rect(o.s[0], o.s[1], hacia + Math.PI / 2, o.s[3] / 2 + 1, o.s[4] / 2 + 1), x, z))) continue;
        if (!cabe(p, propias)) continue;
        o.t = [x, z, hacia]; quita(tapadas(p)); break totem;
      }
    }
    // el patio: el recinto de OSM, o un rectángulo desde la solera hasta detrás de la tienda
    let hastaCalle = F ? Math.max(0, Math.hypot(F.px - k.cx, F.pz - k.cz) - F.hw) : 10; hastaCalle = Math.min(hastaCalle, 30);
    const atras = o.s ? (k.cx - o.s[0]) * f[0] + (k.cz - o.s[1]) * f[1] + o.s[4] / 2 + 1 : fondo + 3, ancho = lado + 5;
    const medio = (hastaCalle - atras) / 2, frente = rect(k.cx + f[0] * medio, k.cz + f[1] * medio, hacia, (hastaCalle + atras) / 2, ancho);
    if (e.lote && Math.abs(area(e.lote)) < 9000) { o.p = e.lote; o.a = [e.lote, frente]; } else { o.p = frente; o.a = [frente]; }
    // una o dos astas con bandera al borde
    const na = azar(k.cx, k.cz, 3) < 0.45 ? 0 : azar(k.cx, k.cz, 4) < 0.6 ? 1 : 2;
    for (let i = 0; i < 16 && o.f.length < na; i++) {
      const s = (i & 1 ? 1 : -1) * (lado + 3 + (i >> 2) * 1.2), t = Math.max(2, hastaCalle - 3 - (i >> 1 & 1) * 3);
      const x = k.cx + f[0] * t + l[0] * s, z = k.cz + f[1] * t + l[1] * s;
      if (cabe(rect(x, z, 0, 0.3, 0.3), propias) && !(o.t && Math.hypot(o.t[0] - x, o.t[1] - z) < 2) && !o.f.some((q) => Math.hypot(q[0] - x, q[1] - z) < 2)) o.f.push([x, z]);
    }
    o.h = 4.8 + Math.round(azar(k.cx, k.cz, 7) * 4) / 10;
    cuenta(sintetico ? 'bencineras con techo inventado de 10 x 16 m' : 'bencineras con techo de OSM');
    if (o.s) cuenta('con tienda'); if (o.t) cuenta('con tótem'); else cuenta('con techo pero sin lugar para el tótem');
  } else {
    // solo el tótem, en el borde
    let puesto = null;
    const cand = [];
    for (let a = -20; a <= 20; a += 1) for (let b = -20; b <= 20; b += 1) cand.push([Math.hypot(a, b), a, b]);
    cand.sort((p, q) => p[0] - q[0]);
    const ang = k0 ? Math.atan2(k0.pz - ancla[1], k0.px - ancla[0]) : 0;
    for (const [, a, b] of cand) {
      const x = ancla[0] + a, z = ancla[1] + b;
      if (!cabe(rect(x, z, ang, 1, 0.35), propias)) continue;
      puesto = [x, z, ang]; break;
    }
    if (!puesto) { cuenta('bencineras que no se ponen (ni el tótem cabe)'); continue; }
    o.t = puesto; o.h = 5; quita(tapadas(rect(puesto[0], puesto[1], ang, 1, 0.35)));
    cuenta('bencineras solo con tótem');
  }
  o.z = zonaDe(e.c[0], e.c[1]); Zo(o.z).b.push(o);
  for (const p of o.a || []) for (const [x, z] of p) Zo(zonaDe(x, z)).a.push(p);
}

// ---------- techos abiertos ----------
const alturaDe = (t, A, x, z) => {
  const h = parseFloat(t.height); if (h >= 2 && h <= 20) return h;
  return A < 60 ? 3 : A < 200 ? 3.4 + azar(x, z, 2) * 0.4 : A < 600 ? 4.3 : A < 2000 ? 5.5 : 6.5;
};
for (const t of techos) {
  if (usado.has(t.id)) continue;
  if (t.t.layer === '-1') { cuenta('techos bajo tierra (no se dibujan)'); continue; }
  if (t.p.length < 3) { cuenta('techos que son solo un punto (no se dibujan)'); continue; }
  const A = Math.abs(area(t.p)); if (A < 4) { cuenta('techos de menos de 4 m² (no se dibujan)'); continue; }
  const c = centro(t.p), m = muestras(t.p, A > 2000 ? 4 : 1.5);
  if (m.filter(([x, z]) => grande(x, z)).length > m.length * 0.3) { cuenta('techos sobre un edificio grande (no se dibujan)'); continue; }
  if (m.filter(([x, z]) => calzada(x, z, -0.5)).length > m.length * 0.5) { cuenta('techos sobre la calzada (no se dibujan)'); continue; }
  let h = alturaDe(t.t, A, c[0], c[1]);
  // los que vuelan sobre una calle (pórticos, pasarelas de acceso) van a lo menos a 4,2 m
  const borde = t.p.flatMap(([ax, az], i) => { const [bx, bz] = t.p[(i + 1) % t.p.length], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5) || 1; return Array.from({ length: n }, (_, k) => [ax + (bx - ax) * k / n, az + (bz - az) * k / n]); });
  if (h < 4.2 && [...borde, ...m].some(([x, z]) => calzada(x, z, -0.1))) { h = 4.2; cuenta('techos subidos a 4,2 m porque vuelan sobre una calle'); }
  // pilares en el borde, cada 6 m, hacia adentro si caen en la vereda
  const P = t.p, signo = area(P) > 0 ? 1 : -1, pal = [];
  const pon = (x, z) => { if (paloLibre(x, z, 0.2) && !pal.some((q) => Math.hypot(q[0] - x, q[1] - z) < 2.2)) pal.push([x, z]); };
  const nuevas = tapadas(P).filter((h) => !quitadas.has(h)); quita(nuevas);
  for (let i = 0; i < P.length; i++) {
    const [ax, az] = P[i], [bx, bz] = P[(i + 1) % P.length], L = Math.hypot(bx - ax, bz - az); if (L < 0.3) continue;
    const nx = (-(bz - az) / L) * signo, nz = ((bx - ax) / L) * signo, n = Math.max(1, Math.ceil(L / 7));
    for (let k = 0; k < n; k++) {
      const u = (k + (L < 3 ? 0.5 : 0.04)) / n;
      for (const adentro of [0.3, 1, 2]) {
        const x = ax + (bx - ax) * u + nx * adentro, z = az + (bz - az) * u + nz * adentro;
        if (!dentro(P, x, z) || vereda(x, z) || !paloLibre(x, z, 0.2)) continue;
        pon(x, z); break;
      }
    }
  }
  if (pal.length < 3) { // recinto entero sobre la vereda (paraderos, pasillos): los pilares van en su borde, nunca en la calzada
    for (let i = 0; i < P.length; i++) { const [ax, az] = P[i], [bx, bz] = P[(i + 1) % P.length], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 7)); for (let k = 0; k < n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n; pon(x + (c[0] - x) * 0.04, z + (c[1] - z) * 0.04); } }
  }
  if (pal.length < 2) { for (const h of nuevas) quitadas.delete(h); cuenta('techos sin lugar para sus pilares (no se dibujan)'); continue; }
  // los grandes llevan además pilares por dentro para que no quede un paño enorme en el aire
  if (A > 700) { const k = caja(P), u = [Math.cos(k.a), Math.sin(k.a)], paso = 12; for (let a = -k.u + paso / 2; a < k.u; a += paso) for (let b = -k.v + paso / 2; b < k.v; b += paso) { const x = k.cx + u[0] * a - u[1] * b, z = k.cz + u[1] * a + u[0] * b; if (dentro(P, x, z) && aBorde(P, x, z) > 6 && !vereda(x, z)) pon(x, z); } }
  const tipo = t.t.amenity === 'marketplace' || A > 1500 ? 1 : 0, r = azar(c[0], c[1], 5);
  const col = t.t['roof:material'] === 'wood' || t.t.material === 'wood' ? 5 : tipo ? (r < 0.5 ? 0 : r < 0.75 ? 1 : 2) : r < 0.45 ? 0 : r < 0.6 ? 1 : r < 0.72 ? 2 : r < 0.84 ? 3 : 4;
  Zo(zonaDe(c[0], c[1])).t.push({ id: t.id, P, h, c: pal, k: col });
  cuenta('techos abiertos puestos');
  if (arbolEn(P)) cuenta('techos abiertos con un árbol medido debajo');
}

// ---------- copas de agua ----------
for (const o of copas) {
  let [x, z] = centro(o.p);
  const r0 = o.p.length > 2 ? Math.sqrt(Math.abs(area(o.p)) / Math.PI) : 0;
  const op = `${o.t.operator || ''} ${o.t.name || ''}`;
  let casasCerca = 0; for (const h of cerca(rejilla, x, z, 150)) if (Math.hypot(h.x - x, h.z - z) < 150) casasCerca++;
  const metal = casasCerca < 25 && (r0 === 0 || r0 < 3) && !/andinas|cordillera|essbio|esval|smapa/i.test(op);
  const R = metal ? 1.6 + azar(x, z, 9) * 0.8 : Math.min(9, Math.max(2.6, r0 || 3.4 + azar(x, z, 9) * 1.6));
  const pie = metal ? R : Math.min(R * 0.55, Math.max(1.3, R * 0.5));
  const libre = (X, Zz) => { const p = rect(X, Zz, 0, pie, pie); return muestras(p, 1).every(([a, b]) => !calzada(a, b, 0.3) && !grande(a, b)); };
  if (!libre(x, z)) {
    let ok = null;
    for (let d = 2; d <= 10 && !ok; d += 2) for (let i = 0; i < 12 && !ok; i++) { const X = x + d * Math.cos(i * 0.5236), Zz = z + d * Math.sin(i * 0.5236); if (libre(X, Zz)) ok = [X, Zz]; }
    if (!ok) { cuenta('copas que no caben (calzada o edificio)'); continue; }
    [x, z] = ok; cuenta('copas corridas unos metros para salir de la calzada o un edificio');
  }
  const alto = parseFloat(o.t.height), H = alto >= 3 ? alto : metal ? 10 + azar(x, z, 11) * 5 : Math.min(35, 15 + azar(x, z, 11) * 14 + R);
  quita(tapadas(rect(x, z, 0, pie + 0.3, pie + 0.3)));
  const tipo = metal ? 2 : azar(x, z, 12) < 0.35 ? 1 : 0; // 0: fuste cilíndrico, 1: cono truncado, 2: estanque metálico en patas
  const franja = metal ? 0 : azar(x, z, 13) < 0.3 ? 1 : azar(x, z, 13) < 0.55 ? 2 : 0; // 1: franja roja y blanca, 2: damero
  Zo(zonaDe(x, z)).w.push({ id: o.id, x, z, h: H, r: R, k: tipo, f: franja, aa: /aguas andinas/i.test(o.t.operator || '') ? 1 : 0 });
  cuenta(metal ? 'copas metálicas de campo' : 'copas de hormigón');
}

// ---------- salida ----------
const { leerZona, molde } = await import(path.join(repo, 'src/servicentros.js'));
const dm = (v) => Math.round(v * 10);
const salida = path.join(repo, 'data/servicentros'); fs.rmSync(salida, { recursive: true, force: true }); fs.mkdirSync(salida, { recursive: true });
let total = 0, mayor = 0; const lista = [], casasQuitadas = {};
const hechas = new Map();
function zonaJSON(k, z) {
  const [i, j] = k.split('_').map(Number), x0 = i * Z, z0 = j * Z, P = (p) => p.flatMap(([x, y]) => [dm(x - x0), dm(y - z0)]), M = (a) => Math.round(a * 1000) / 1000;
  return {
    b: z.b.map((o) => ({ b: o.b, n: o.n || undefined, h: o.h, T: o.T.map(P), c: P(o.c), i: o.i.flatMap(([x, y, a, l]) => [dm(x - x0), dm(y - z0), M(a), dm(l)]), s: o.s && [dm(o.s[0] - x0), dm(o.s[1] - z0), M(o.s[2]), dm(o.s[3]), dm(o.s[4])], t: o.t && [dm(o.t[0] - x0), dm(o.t[1] - z0), M(o.t[2])], p: o.p && P(o.p), f: P(o.f) })),
    t: z.t.map((o) => ({ h: Math.round(o.h * 10) / 10, k: o.k, P: P(o.P), c: P(o.c) })),
    w: z.w.map((o) => [dm(o.x - x0), dm(o.z - z0), dm(o.h), dm(o.r), o.k, o.f, o.aa]),
    q: [],
    a: z.a.map(P), // donde se abren los cierros
  };
}
for (const [k, z] of porZona) if (z.b.length || z.t.length || z.w.length || z.a.length) hechas.set(k, zonaJSON(k, z));
// última pasada con la malla que de verdad se dibuja: la casa que todavía la atraviese tampoco se dibuja
const antes = quitadas.size;
for (const [k, j2] of hechas) {
  const [i, j] = k.split('_').map(Number);
  for (const o of leerZona(j2, i, j).obj) {
    const M = molde(o, hf, calles, false), r = o.k === 'w' ? 30 : 90, vecinas = [...cerca(rejilla, o.x, o.z, r)].filter((h) => !quitadas.has(h));
    if (!vecinas.length) continue;
    for (let t = 0; t < M.length; t += 30) {
      const P = [0, 10, 20].map((d) => [M[t + d] + o.x, M[t + d + 1], M[t + d + 2] + o.z]);
      const L = Math.max(Math.hypot(P[1][0] - P[0][0], P[1][2] - P[0][2]), Math.hypot(P[2][0] - P[0][0], P[2][2] - P[0][2]), Math.abs(P[2][1] - P[0][1])), n = Math.min(40, Math.max(2, Math.ceil(L / 0.6)));
      for (let a = 0; a <= n; a++) for (let b = 0; a + b <= n; b++) {
        const u = a / n, v = b / n, x = P[0][0] * (1 - u - v) + P[1][0] * u + P[2][0] * v, z = P[0][2] * (1 - u - v) + P[1][2] * u + P[2][2] * v;
        const h = casaEn(x, z, -0.1, quitadas); if (!h) continue;
        const alto = P[0][1] * (1 - u - v) + P[1][1] * u + P[2][1] * v - hf.height(x, z, true);
        if (alto > 0.3 && alto < Math.floor(h.alto) * 2.6 + 0.7) quitadas.add(h);
      }
    }
  }
}
cuenta('casas quitadas en la última pasada (rozaban un borde)', quitadas.size - antes);
for (const h of quitadas) Zo(h.zona).q.add(h);
for (const [k, z] of porZona) {
  const j2 = hechas.get(k) || (z.q.size ? zonaJSON(k, z) : null); if (!j2) continue;
  const [i, j] = k.split('_').map(Number), q = [...z.q]; casasQuitadas[k] = q.length;
  j2.q = q.flatMap((h) => [Math.round((h.x - i * Z) * 16), Math.round((h.z - j * Z) * 16)]); // casas que no se dibujan
  const c = zlib.gzipSync(Buffer.from(JSON.stringify(j2)), { level: 9 });
  fs.writeFileSync(path.join(salida, k + '.bin'), c); total += c.length; mayor = Math.max(mayor, c.length); lista.push(k);
}
fs.writeFileSync(path.join(salida, 'index.json'), JSON.stringify(lista.sort()));
const nq = Object.values(casasQuitadas).reduce((a, b) => a + b, 0);
console.log(CUENTA);
console.log('casas que se quitan:', nq, 'en', Object.values(casasQuitadas).filter(Boolean).length, 'zonas');
console.log('zonas:', lista.length, 'bytes comprimidos:', total, 'la mayor:', mayor);
fs.writeFileSync(path.join(huella, 'generado.json'), JSON.stringify({ CUENTA, casasQuitadas, total, mayor }));
process.exit(0);

// Arma data/campo/: cementerios, antenas, subestaciones, plantas solares, invernaderos, silos, estanques, chimeneas, obras,
// tranques y canales de OpenStreetMap (tools/campo/osm.json.gz, ODbL), ya en su lugar final, y qué casas dejan de dibujarse.
//   node tools/huella/dorada.mjs . antes.json --datos <carpeta>     (sin data/campo: casas tal como son hoy)
//   node tools/campo/campo.mjs . <carpeta>
// Deja <carpeta>/campo.json con las cuentas, los lugares (para las láminas y la revisión) y lo que no se puso y por qué.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import zlib from 'node:zlib';
import { montar } from '../huella/arnes.mjs';
import { area, centro, dentro, aBorde, rect, caja, azar, casaDe, enCasa } from '../lugares/geom.mjs';
import { URBANO } from '../lugares/obstaculos.mjs';

const [repo, huella] = process.argv.slice(2).map((p) => path.resolve(p));
const Z = 4096, zonaDe = (x, z) => Math.floor(x / Z) + '_' + Math.floor(z / Z);
const D = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(repo, 'tools/campo/osm.json.gz'))));
fs.rmSync(path.join(repo, 'data/campo'), { recursive: true, force: true });
const J = await montar({ repo });
const { hf, urban, city, props } = J, calles = props.streets;
const { Veredas } = await import(pathToFileURL(path.join(repo, 'src/veredas.js')).href);
const VD = path.join(repo, 'data/veredas'), indiceVeredas = JSON.parse(fs.readFileSync(path.join(VD, 'indice.json')));
const veredas = new Veredas({ base: null, indice: indiceVeredas, hf, env: {}, shadowTex: null, manifest: J.manifest });
const CUENTA = {}, cuenta = (k, n = 1) => { CUENTA[k] = (CUENTA[k] || 0) + n; };
const HAY = {}, PUESTOS = {}, hay = (k, n = 1) => { HAY[k] = (HAY[k] || 0) + n; }, puesto = (k, n = 1) => { PUESTOS[k] = (PUESTOS[k] || 0) + n; };
const LUGARES = [];

// ---------- rejillas ----------
const G = 32;
class Rejilla {
  constructor() { this.c = new Map(); }
  pon(o, x0, z0, x1, z1) { for (let i = Math.floor(x0 / G); i <= Math.floor(x1 / G); i++) for (let j = Math.floor(z0 / G); j <= Math.floor(z1 / G); j++) { const k = i * 100000 + j; let l = this.c.get(k); if (!l) this.c.set(k, (l = [])); l.push(o); } }
  en(x, z) { return this.c.get(Math.floor(x / G) * 100000 + Math.floor(z / G)) || []; }
  cerca(x, z, r) { const s = new Set(); for (let i = Math.floor((x - r) / G); i <= Math.floor((x + r) / G); i++) for (let j = Math.floor((z - r) / G); j <= Math.floor((z + r) / G); j++) for (const o of this.c.get(i * 100000 + j) || []) s.add(o); return s; }
}
const caj = (p) => { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const [x, z] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return [x0, z0, x1, z1]; };
const aTramo = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
const cruzan = (ax, az, bx, bz, cx, cz, dx, dz) => { const den = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx); if (Math.abs(den) < 1e-9) return false; const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / den, u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / den; return t >= 0 && t <= 1 && u >= 0 && u <= 1; };

// ---------- casas, cierros y vías interiores del juego ----------
const casas = new Rejilla(), cierros = new Rejilla(), vias = new Rejilla(), TODAS = [];
for (const f of fs.readdirSync(huella)) {
  if (!/\.(casas|cierros)\.f64$/.test(f)) continue;
  const b = fs.readFileSync(path.join(huella, f)), c = new Float64Array(b.buffer, b.byteOffset, b.length / 8), k = f.split('.')[0];
  if (f.endsWith('.casas.f64')) for (let i = 0; i < c.length; i += 5) { const h = casaDe(c, i); if (h) { h.zona = k; TODAS.push(h); casas.pon(h, ...caj(h.p)); } }
  else for (let i = 0; i < c.length; i += 5) { const x = c[i], z = c[i + 1], g = c[i + 2], l = c[i + 3], s = [x - (Math.cos(g) * l) / 2, z + (Math.sin(g) * l) / 2, x + (Math.cos(g) * l) / 2, z - (Math.sin(g) * l) / 2]; cierros.pon(s, Math.min(s[0], s[2]), Math.min(s[1], s[3]), Math.max(s[0], s[2]), Math.max(s[1], s[3])); }
}
if (!TODAS.length) throw new Error('falta la huella: node tools/huella/dorada.mjs . antes.json --datos <carpeta>');
{
  const b = zlib.gunzipSync(fs.readFileSync(path.join(repo, 'data/interiores.bin'))), n = b.readUInt32LE(4); let o = 8, X = 0, Y = 0;
  const u = () => { let r = 0, s = 0, q; do { q = b[o++]; r |= (q & 127) << s; s += 7; } while (q > 127); return r; }, zz = () => { const v = u(); return (v >>> 1) ^ -(v & 1); };
  for (let i = 0; i < n; i++) {
    const k = u(), hw = u() / 20, q = u();
    for (let j = 0; j < q; j++) { const x0 = X, y0 = Y; X += zz(); Y += zz(); if (!j) continue; const s = [x0 * 0.2, y0 * 0.2, X * 0.2, Y * 0.2, Math.max(0.6, hw), k]; vias.pon(s, Math.min(s[0], s[2]) - s[4] - 3, Math.min(s[1], s[3]) - s[4] - 3, Math.max(s[0], s[2]) + s[4] + 3, Math.max(s[1], s[3]) + s[4] + 3); }
  }
}
const zonasNecesarias = new Set();
for (const clase of Object.values(D)) for (const o of clase) { const [x, z] = o.p[0]; zonasNecesarias.add(zonaDe(x, z)); }
for (const k of zonasNecesarias) {
  if (J.conjuntos) await J.conjuntos.asegura(k);
  if (indiceVeredas.zonas.includes(k)) await veredas._lee(zlib.gunzipSync(fs.readFileSync(path.join(VD, k + '.bin'))).buffer, k);
}
const edificios = new Rejilla();
for (const e of J.conjuntos?.ed || []) { const p = rect(e.x, e.z, Math.atan2(-Math.sin(e.rumbo), Math.cos(e.rumbo)), e.largo / 2, e.ancho / 2); edificios.pon({ p, alto: e.alto }, ...caj(p)); }
const copas = [], techos = new Rejilla();
{
  const { leerZona } = await import(pathToFileURL(path.join(repo, 'src/servicentros.js')).href), dir = path.join(repo, 'data/servicentros');
  for (const k of JSON.parse(fs.readFileSync(path.join(dir, 'index.json')))) {
    const [i, j] = k.split('_').map(Number);
    for (const o of leerZona(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir, k + '.bin')))), i, j).obj) {
      if (o.k === 'w') copas.push(o); else for (const p of o.k === 't' ? [o.P] : o.T) techos.pon(p, ...caj(p));
    }
  }
}
const canchas = new Rejilla(), focos = [];
{
  const F = await import(pathToFileURL(path.join(repo, 'src/canchas_datos.js')).href), dir = path.join(repo, 'data/canchas');
  for (const k of JSON.parse(fs.readFileSync(path.join(dir, 'index.json')))) {
    const [i, j] = k.split('_').map(Number), b = zlib.gunzipSync(fs.readFileSync(path.join(dir, k + '.bin')));
    for (const o of F.leer(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), i, j)) {
      if (o.clase === F.PIEZA) continue;
      const r = Math.hypot(o.L, o.W) / 2 + 1; canchas.pon(o, o.x - r, o.z - r, o.x + r, o.z + r);
      if (o.postes) focos.push(o);
    }
  }
  var dentroCancha = (x, z) => canchas.en(x, z).some((o) => F.dentro(o, x, z, 0.3));
}

// ---------- preguntas ----------
const nucleo = (x, z) => x > 0 && z > 0 && x < J.manifest.core.sizeX && z < J.manifest.core.sizeZ;
const centrico = (x, z) => x > URBANO[0] - 5 && x < URBANO[2] + 5 && z > URBANO[1] - 5 && z < URBANO[3] + 5;
const calzada = (x, z, m = 0) => calles.pisa(x, z, m);
const vereda = (x, z) => !!veredas.en(x, z);
const via = (x, z, m = 0, autos = false) => vias.en(x, z).some((s) => (!autos || (s[5] <= 2 && s[4] >= 1.5)) && aTramo(x, z, s[0], s[1], s[2], s[3]) < s[4] + m);
const grande = (x, z) => city.solidos.techo(x, z, 1e5) > -1e9 || edificios.en(x, z).some((e) => dentro(e.p, x, z)) || techos.en(x, z).some((p) => dentro(p, x, z));
const quitadas = new Set();
const casaEn = (x, z, m = 0) => { for (const h of casas.cerca(x, z, m)) if (!quitadas.has(h) && enCasa(h, x, z, m)) return h; return null; };
// Libre para poner algo: ni calzada (tampoco calles interiores de auto), ni vereda, ni casa, ni edificio, ni cancha.
const libre = (x, z, m = 0.3) => !calzada(x, z, m) && !via(x, z, m * 0.5, true) && !vereda(x, z) && !casaEn(x, z, m) && !grande(x, z) && !dentroCancha(x, z);
function muestras(p, d) {
  const [x0, z0, x1, z1] = caj(p), out = [];
  for (let x = x0 + d / 2; x < x1; x += d) for (let z = z0 + d / 2; z < z1; z += d) if (dentro(p, x, z)) out.push([x, z]);
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / d)); for (let k = 0; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); }
  out.push(centro(p));
  return out;
}
const todoLibre = (p, m = 0.3, paso = 1) => muestras(p, paso).every(([x, z]) => libre(x, z, m));
// Casas que el contorno cubre en más de la mitad: son lo mismo que vamos a poner.
function cubiertas(p, parte = 0.5) {
  const [cx, cz] = centro(p), r = Math.max(...p.map((q) => Math.hypot(q[0] - cx, q[1] - cz))), out = [];
  for (const h of casas.cerca(cx, cz, r + 4)) {
    if (quitadas.has(h)) continue;
    let en = 0, n = 0;
    for (let a = -0.8; a <= 0.81; a += 0.4) for (let b = -0.8; b <= 0.81; b += 0.4, n++) { const lx = a * h.hl, lz = b * h.ha; if (dentro(p, h.x + h.co * lx + h.si * lz, h.z - h.si * lx + h.co * lz)) en++; }
    if (en / n > parte) out.push(h);
  }
  return out;
}

// ---------- datos de OSM ----------
const abierto = (p) => (p.length > 1 && p[0][0] === p[p.length - 1][0] && p[0][1] === p[p.length - 1][1] ? p.slice(0, -1) : p);
const lee = (k) => (D[k] || []).map((o) => ({ id: o.id, p: abierto(o.p), t: o.t || {}, cerrado: o.p.length > 3 && o.p[0][0] === o.p[o.p.length - 1][0] && o.p[0][1] === o.p[o.p.length - 1][1] })).filter((o) => nucleo(...o.p[0]));
const esContorno = (o) => o.cerrado && o.p.length >= 3;
// Junta el punto y el contorno de un mismo lugar.
function sinRepetidos(l, d = 6) {
  const c = l.filter(esContorno), out = [...c];
  for (const o of l.filter((q) => !esContorno(q))) {
    const [x, z] = o.p[0];
    const ya = out.find((e) => (esContorno(e) && (dentro(e.p, x, z) || aBorde(e.p, x, z) < d)) || Math.hypot(centro(e.p)[0] - x, centro(e.p)[1] - z) < d);
    if (ya) { ya.t = { ...o.t, ...ya.t }; continue; }
    out.push(o);
  }
  return out;
}
const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
const bajoTierra = (t) => t.location === 'underground' || t.tunnel === 'yes' || +t.layer < 0;

// ---------- salida por zona ----------
const zonas = new Map(), LEJOS = [];
const Zo = (k) => { let z = zonas.get(k); if (!z) zonas.set(k, (z = { o: [], q: [] })); return z; };
const ox = (o) => Zo(zonaDe(o.x, o.z)).o.push(o);
const quita = (l) => { for (const h of l) if (!quitadas.has(h)) { quitadas.add(h); Zo(h.zona).q.push(h); } };
// Si al final no se pone nada en su lugar, la casa vuelve.
const devuelve = (l) => { for (const h of l) if (quitadas.delete(h)) { const q = Zo(h.zona).q, i = q.indexOf(h); if (i >= 0) q.splice(i, 1); } };
const tomado = new Rejilla(); // lo nuestro: nada va dos veces en el mismo lugar
const toma = (p) => tomado.pon(p, ...caj(p));
const tomadoEn = (x, z, m = 0) => [...tomado.cerca(x, z, m)].some((p) => dentro(p, x, z) || (m > 0 && aBorde(p, x, z) < m));
const redondo = (x, z, r, n = 10) => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * 6.2832) * r, z + Math.sin((i / n) * 6.2832) * r]);

// Un cierre por el contorno p, en paños de hasta `paso` m, sin pisar calzada, vereda ni casas; corrido hacia adentro si hace falta.
function cierre(p, paso, { huecos = true, adentro = 0.2 } = {}) {
  const s = area(p) > 0 ? 1 : -1, out = [], fuera = [];
  for (let i = 0; i < p.length; i++) {
    const [ax, az] = p[i], [bx, bz] = p[(i + 1) % p.length], L = Math.hypot(bx - ax, bz - az); if (L < 0.5) continue;
    const nx = (-(bz - az) / L) * s, nz = ((bx - ax) / L) * s, n = Math.max(1, Math.ceil(L / paso));
    for (let k = 0; k < n; k++) {
      const u0 = k / n, u1 = (k + 1) / n;
      let listo = false, paso_via = false;
      for (const d of [adentro, 1.2, 2.4, 3.6, 5]) {
        const q = [ax + (bx - ax) * u0 + nx * d, az + (bz - az) * u0 + nz * d, ax + (bx - ax) * u1 + nx * d, az + (bz - az) * u1 + nz * d];
        const m = Math.ceil((L / n) / 0.7), pts = Array.from({ length: m + 1 }, (_, j) => [q[0] + ((q[2] - q[0]) * j) / m, q[1] + ((q[3] - q[1]) * j) / m]);
        if (huecos && d === adentro && pts.some(([x, z]) => via(x, z, 0.3))) { paso_via = true; break; }
        if (pts.every(([x, z]) => !calzada(x, z, 0.5) && !vereda(x, z) && !casaEn(x, z, 0.45) && !grande(x, z) && !dentroCancha(x, z) && !via(x, z, 0.3))) { out.push(q); listo = true; break; }
      }
      if (!listo) fuera.push({ x: ax + (bx - ax) * (u0 + u1) / 2, z: az + (bz - az) * (u0 + u1) / 2, nx, nz, via: paso_via, L: L / n });
    }
  }
  return { paños: out, fuera };
}
// Los paños se reparten por celdas para armarlos de a poco.
function emiteCierre(paños, estilo, celda = 96) {
  const m = new Map();
  for (const q of paños) { const k = Math.floor((q[0] + q[2]) / 2 / celda) + ',' + Math.floor((q[1] + q[3]) / 2 / celda); (m.get(k) || m.set(k, []).get(k)).push(q); }
  for (const l of m.values()) ox({ k: 'M', x: l[0][0], z: l[0][1], e: estilo, s: l.flat() });
}
// Parte un contorno en trozos cuadrados (para que ninguna pieza de suelo sea enorme).
function recorta(p, x0, z0, x1, z1) {
  for (const [eje, lim, s] of [[0, x0, 1], [0, x1, -1], [1, z0, 1], [1, z1, -1]]) {
    const o = [];
    for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], da = (a[eje] - lim) * s, db = (b[eje] - lim) * s; if (da >= 0) o.push(a); if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }
    p = o; if (p.length < 3) return null;
  }
  return p;
}
// Suelo (ripio, tierra): va el contorno; el juego pone los cuadros de `g` m que caen dentro y no pisan la calle.
function suelo(p, color, g = 4) {
  const [x, z] = centro(p), [x0, z0, x1, z1] = caj(p), no = [];
  for (let i = Math.floor(x0 / g); i * g < x1; i++) for (let j = Math.floor(z0 / g); j * g < z1; j++) if ((dentro(p, (i + 0.5) * g, (j + 0.5) * g) || aBorde(p, (i + 0.5) * g, (j + 0.5) * g) < 1) && Array.from({ length: 9 }, (_, a) => a / 8).some((a) => Array.from({ length: 9 }, (_, b) => b / 8).some((b) => casaEn((i + a) * g, (j + b) * g, 0.1)))) no.push(i, j);
  ox({ k: 'Y', x, z, c: color, g, P: p.flat(), no });
}
const giroDe = (p) => caja(p).a;

// ---------- subestaciones ----------
for (const o of sinRepetidos(lee('substation'), 15)) {
  const [cx, cz] = centro(o.p);
  if (centrico(cx, cz)) continue;
  if (!esContorno(o)) { cuenta('subestación: solo un punto (no se dibuja)'); continue; }
  const A = Math.abs(area(o.p)), t = o.t;
  if (bajoTierra(t) || t.location === 'indoor' || t.indoor === 'yes' || (t.building && t.building !== 'no') || t.gas_insulated === 'yes') { cuenta('subestación: cerrada o bajo techo (se deja el edificio)'); continue; }
  if (A < 150) { cuenta('subestación: muy chica (menos de 150 m²)'); continue; }
  const en = casas.cerca(cx, cz, Math.sqrt(A)), tapa = [...en].reduce((s, h) => s + (dentro(o.p, h.x, h.z) ? 4 * h.hl * h.ha : 0), 0);
  if (A < 900 && tapa > 0.5 * A) { cuenta('subestación: chica y techada (se deja la casa)'); continue; }
  hay('subestaciones');
  quita([...en].filter((h) => !quitadas.has(h) && dentro(o.p, h.x, h.z) && 4 * h.hl * h.ha < 70)); // los "techos" chicos de adentro son equipos
  const muro = t.barrier === 'wall', { paños } = cierre(o.p, 4, { huecos: false });
  if (paños.length < 4) { cuenta('subestación: sin lugar'); continue; }
  emiteCierre(paños, muro ? 5 : 3);
  suelo(o.p, 0);
  const k = caja(o.p), c = Math.cos(k.a), s = Math.sin(k.a), items = [];
  const pone = (tipo, u, v, L, W) => {
    const x = k.cx + u * c - v * s, z = k.cz + u * s + v * c, r = rect(x, z, k.a, L / 2, W / 2);
    if (!r.every(([X, Zz]) => dentro(o.p, X, Zz) && aBorde(o.p, X, Zz) > 1.5) || !todoLibre(r, 0.3, 1.5) || tomadoEn(x, z, 1)) return false;
    toma(r); items.push([tipo, x, z, k.a]); return true;
  };
  // una caseta en un rincón, y en franjas: pórticos, transformadores, pórticos, interruptores
  for (const [a, b] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) if (pone(2, a * (k.u - 5), b * (k.v - 4), 6, 4)) break;
  let fila = 0;
  for (let v = -k.v + 5; v <= k.v - 4; v += 9, fila++) {
    const tipo = fila % 4 === 1 ? 1 : fila % 4 === 3 ? 3 : 0, paso = tipo === 0 ? 9 : tipo === 1 ? 10 : 6;
    for (let u = -k.u + paso / 2 + 1; u <= k.u - paso / 2; u += paso) pone(tipo, u, v, tipo === 0 ? 8 : tipo === 1 ? 4.5 : 4, tipo === 1 ? 3.5 : 1.5);
    if (items.length > 160) break;
  }
  const m = new Map();
  for (const it of items) { const key = Math.floor(it[1] / 64) + ',' + Math.floor(it[2] / 64); (m.get(key) || m.set(key, []).get(key)).push(it); }
  for (const l of m.values()) ox({ k: 'S', x: l[0][1], z: l[0][2], i: l });
  toma(o.p); puesto('subestaciones'); LUGARES.push({ clase: 'subestacion', x: cx, z: cz, r: Math.sqrt(A) / 2, p: o.p, nombre: t.name || '' });
}

// ---------- plantas solares ----------
{
  const plantas = lee('plant').filter((o) => /photovoltaic/.test(o.t['plant:method'] || '') || o.t['plant:source'] === 'solar').filter(esContorno);
  const gen = lee('generator').filter((o) => (/photovoltaic/.test(o.t['generator:method'] || '') || o.t['generator:source'] === 'solar'));
  const suelos = [], techosSol = [];
  for (const g of gen) {
    if (!esContorno(g)) { if (g.t.location !== 'roof') cuenta('solar: generador que es solo un punto'); continue; }
    if (g.t.location === 'roof' || (g.t.building && g.t.location !== 'surface' && !g.t['generator:solar:tracking'])) { techosSol.push(g); continue; }
    suelos.push(g);
  }
  cuenta('solar: paneles de techo (no se dibujan)', techosSol.length);
  const filas = [];
  const pon = (x, z, a, L, W, sigue) => {
    // la fila se parte donde pisa calle, casa u otra cosa
    const c = Math.cos(a), s = Math.sin(a), n = Math.max(1, Math.ceil(L / 3)), l = L / n;
    let desde = -1;
    for (let i = 0; i <= n; i++) {
      const ok = i < n && muestras(rect(x + c * (-L / 2 + (i + 0.5) * l), z + s * (-L / 2 + (i + 0.5) * l), a, l / 2 + 0.2, W / 2 + 0.2), 1).every(([X, Zz]) => libre(X, Zz, 0.3) && !tomadoEn(X, Zz));
      if (ok && desde < 0) desde = i;
      if (!ok && desde >= 0) { const m = (desde + i) / 2 * l - L / 2, largo = (i - desde) * l; if (largo >= 3) filas.push([x + c * m, z + s * m, a, largo, W, sigue]); desde = -1; }
    }
  };
  let conFilas = new Set();
  for (const g of suelos) {
    const [cx, cz] = centro(g.p); if (centrico(cx, cz)) continue;
    const k = caja(g.p), sigue = g.t['generator:solar:tracking'] ? 1 : 0;
    hay('paneles de suelo (contornos)');
    const P = plantas.find((p) => dentro(p.p, cx, cz)); if (P) conFilas.add(P.id);
    const antes = filas.length;
    if (2 * k.v <= 7) pon(k.cx, k.cz, k.a, 2 * k.u, Math.max(2, Math.min(5, 2 * k.v)), sigue);
    else { // un paño ancho: filas este-oeste adentro
      const [x0, z0, x1, z1] = caj(g.p);
      for (let z = z0 + 2; z < z1 - 1; z += 5.5) for (const [a, b] of tramosDe(g.p, z)) if (b - a > 4) pon((a + b) / 2, z, 0, b - a - 0.6, 2.6, sigue);
    }
    if (filas.length > antes) puesto('paneles de suelo (contornos)');
  }
  for (const p of plantas) {
    const [cx, cz] = centro(p.p); if (centrico(cx, cz)) continue;
    hay('plantas solares de suelo');
    const antes = filas.length;
    if (!conFilas.has(p.id)) {
      const [x0, z0, x1, z1] = caj(p.p);
      for (let z = z0 + 3; z < z1 - 2; z += 6.5) for (const [a, b] of tramosDe(p.p, z)) if (b - a > 6) pon((a + b) / 2, z, 0, b - a - 2, 2.6, 0);
    }
    if (filas.length === antes && !conFilas.has(p.id)) { cuenta('solar: planta sin lugar'); continue; }
    puesto('plantas solares de suelo');
    const { paños } = cierre(p.p, 6, { huecos: true, adentro: 0.1 });
    emiteCierre(paños, 2, 128);
    LUGARES.push({ clase: 'solar', x: cx, z: cz, r: Math.sqrt(Math.abs(area(p.p))) / 2, p: p.p, nombre: p.t.name || '' });
  }
  const m = new Map();
  for (const f of filas) { const k = Math.floor(f[0] / 96) + ',' + Math.floor(f[1] / 96); (m.get(k) || m.set(k, []).get(k)).push(f); }
  for (const l of m.values()) { ox({ k: 'F', x: l[0][0], z: l[0][1], i: l }); for (const f of l) toma(rect(f[0], f[1], f[2], f[3] / 2, f[4] / 2)); }
  cuenta('filas de paneles', filas.length);
}
function tramosDe(p, z) { // los tramos [x0, x1] del contorno a la altura z
  const xs = [];
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z)) xs.push(p[j][0] + ((p[i][0] - p[j][0]) * (z - p[j][1])) / (p[i][1] - p[j][1]));
  xs.sort((a, b) => a - b); const out = []; for (let i = 0; i + 1 < xs.length; i += 2) out.push([xs[i], xs[i + 1]]); return out;
}

// ---------- invernaderos ----------
for (const o of lee('invernadero')) {
  if (!esContorno(o)) continue;
  const [cx, cz] = centro(o.p); if (centrico(cx, cz) || bajoTierra(o.t)) continue;
  hay('invernaderos');
  const bajo = cubiertas(o.p); quita(bajo);
  const k = caja(o.p), c = Math.cos(k.a), s = Math.sin(k.a), naves = [];
  const loc = o.p.map(([x, z]) => [(x - k.cx) * c + (z - k.cz) * s, -(x - k.cx) * s + (z - k.cz) * c]);
  const ancho = Math.min(9, Math.max(3, 2 * k.v / Math.max(1, Math.round(2 * k.v / 8)))), n = Math.max(1, Math.floor(2 * k.v / ancho + 0.2));
  for (let i = 0; i < n && naves.length < 80; i++) {
    const v = (i - (n - 1) / 2) * ancho;
    for (const [a, b] of tramosDe(loc, v)) {
      const L = b - a - 0.6; if (L < 4) continue;
      // se parte donde hay algo
      const trozos = Math.max(1, Math.ceil(L / 3)), l = L / trozos; let desde = -1;
      for (let j = 0; j <= trozos; j++) {
        const u = a + 0.3 + (j + 0.5) * l, ok = j < trozos && muestras(rect(k.cx + u * c - v * s, k.cz + u * s + v * c, k.a, l / 2 + 0.2, ancho * 0.48), 1).every(([X, Zz]) => libre(X, Zz, 0.3) && !tomadoEn(X, Zz));
        if (ok && desde < 0) desde = j;
        if (!ok && desde >= 0) { const m = a + 0.3 + ((desde + j) / 2) * l, largo = (j - desde) * l; if (largo >= 4) naves.push([k.cx + m * c - v * s, k.cz + m * s + v * c, k.a, largo, ancho * 0.86]); desde = -1; }
      }
    }
  }
  if (!naves.length) { devuelve(bajo); cuenta('invernadero: sin lugar'); continue; }
  const m = new Map();
  for (const f of naves) { const key = Math.floor(f[0] / 96) + ',' + Math.floor(f[1] / 96); (m.get(key) || m.set(key, []).get(key)).push(f); }
  for (const l of m.values()) ox({ k: 'N', x: l[0][0], z: l[0][1], i: l });
  for (const f of naves) toma(rect(f[0], f[1], f[2], f[3] / 2, f[4] / 2));
  puesto('invernaderos'); LUGARES.push({ clase: 'invernadero', x: cx, z: cz, r: k.u, p: o.p, nombre: o.t.name || '' });
}

// ---------- silos, estanques y chimeneas ----------
const enTrabajo = lee('works').filter(esContorno);
for (const [clase, lista] of [['silo', lee('silo')], ['estanque', lee('storage_tank').concat(lee('gasometer'))], ['chimenea', lee('chimney')]]) {
  for (const o of sinRepetidos(lista, 2.5)) {
    let [x, z] = centro(o.p); const t = o.t;
    if (centrico(x, z)) continue;
    if (bajoTierra(t)) { cuenta(clase + ': bajo tierra'); continue; }
    hay(clase + 's');
    if (clase !== 'chimenea' && copas.some((w) => Math.hypot(w.x - x, w.z - z) < w.r + 4)) { cuenta(clase + ': ya está como copa de agua'); puesto(clase + 's'); continue; }
    const cont = esContorno(o), A = cont ? Math.abs(area(o.p)) : 0;
    let r = cont ? Math.sqrt(A / Math.PI) : clase === 'silo' ? 2.6 : clase === 'estanque' ? 2.2 : 1.1;
    if (clase === 'chimenea') r = Math.min(3, Math.max(0.6, cont ? r : 1.1));
    const k = cont ? caja(o.p) : null, recto = clase !== 'chimenea' && cont && A / (4 * k.u * k.v) > 0.88 && k.u / k.v > 1.35; // un estanque o silo de planta rectangular
    if (!recto) r = Math.min(clase === 'silo' ? 12 : 22, Math.max(0.6, r));
    let h = num(t.height);
    const rnd = azar(x, z, 31);
    if (clase === 'silo') h = h || Math.min(22, Math.max(6, r * 3.2 + 3 + rnd * 4));
    else if (clase === 'estanque') h = h || Math.min(14, Math.max(2.2, r * (t.content === 'fuel' || t.content === 'oil' ? 1.1 : 0.9) + 1.5 + rnd * 2));
    else h = h || 22 + rnd * 22;
    const borde = clase === 'chimenea' ? 0.5 : 0.3, planta = recto ? rect(k.cx, k.cz, k.a, k.u + 0.2, k.v + 0.2) : redondo(x, z, r + borde);
    const bajo = cubiertas(planta); quita(bajo);
    let pie = planta;
    if (!todoLibre(pie, 0.2, 0.8)) {
      // chico y sin contorno exacto: se achica o se corre hasta 4 m
      let ok = false;
      for (const f of [0.75, 0.55]) if (!ok && !recto && r * f >= 0.6 && todoLibre(redondo(x, z, r * f + borde), 0.2, 0.8)) { r *= f; ok = true; }
      for (let d = 1; d <= 4 && !ok; d++) for (let i = 0; i < 8 && !ok; i++) { const X = x + d * Math.cos(i * 0.785), Zz = z + d * Math.sin(i * 0.785); if (!recto && todoLibre(redondo(X, Zz, Math.min(r, 3) + borde), 0.2, 0.8)) { x = X; z = Zz; r = Math.min(r, 3); ok = true; } }
      if (!ok) {
        devuelve(bajo);
        const m = muestras(pie, 1.2), por = (f) => m.filter(([a, b]) => f(a, b)).length / m.length;
        const causa = [['calzada', (a, b) => calzada(a, b, 0.2) || via(a, b, 0.1, true)], ['vereda', vereda], ['casa', (a, b) => !!casaEn(a, b, 0.2)], ['edificio', grande], ['cancha', dentroCancha]].map(([n, f]) => [n, por(f)]).sort((a, b) => b[1] - a[1])[0];
        const h = casaEn(x, z, 0.5); cuenta(clase + ': sin lugar, por ' + causa[0] + (h ? ' (la casa mide ' + (4 * h.hl * h.ha > 3 * 3.14 * r * r ? 'mucho más' : 'parecido') + ')' : '')); continue;
      }
      pie = recto ? planta : redondo(x, z, r + borde);
    }
    if (tomadoEn(x, z)) { if (tomadoEn(x, z, -0.1)) { cuenta(clase + ': encima de otra cosa nuestra'); } }
    toma(pie);
    if (clase === 'chimenea') {
      const activa = enTrabajo.some((w) => dentro(w.p, x, z) && w.t.disused !== 'yes') && t.disused !== 'yes';
      ox({ k: 'H', x, z, r, h, f: (h >= 30 ? 1 : 0) | (activa ? 2 : 0) });
      if (h >= 20) LEJOS.push([x, z, h, 4, 0]);
    } else if (recto) ox({ k: 'B', x, z, a: k.a, u: k.u, v: k.v, h, t: clase === 'silo' ? 0 : 1 });
    else ox({ k: 'T', x, z, r, h, t: clase === 'silo' ? 0 : 1, c: Math.floor(azar(x, z, 32) * 4) });
    puesto(clase + 's'); LUGARES.push({ clase, x, z, r, h, nombre: t.name || '' });
  }
}

// ---------- antenas ----------
{
  const torres = lee('mast').concat(lee('tower'));
  const tipoDe = (o) => o.t['tower:type'] || (o.t['communication:mobile_phone'] === 'yes' || o.t['communication:radio'] === 'yes' || o.t['communication:antenna'] === 'yes' ? 'communication' : '');
  const paisaje = JSON.parse(fs.readFileSync(path.join(repo, 'data/paisaje.json'))).antenas.map(([x, z]) => [x / 10, z / 10]);
  const pilones = J.data.infra ? J.data.infra.power.flatMap(([, f]) => { const l = []; for (let i = 0; i < f.length; i += 2) l.push([f[i] / 10, f[i + 1] / 10]); return l; }) : [];
  const hechas = new Rejilla();
  const altoTecho = (x, z) => { const s = city.solidos.techo(x, z, 1e5); if (s > -1e9) return s - hf.height(x, z, true); const e = edificios.en(x, z).find((q) => dentro(q.p, x, z)); if (e) return e.alto; const h = casaEn(x, z, 0); if (h) return Math.floor(h.alto) * 2.6 + 0.5; return null; };
  for (const o of sinRepetidos(torres, 8)) {
    const tipo = tipoDe(o), [x, z] = centro(o.p), t = o.t;
    if (tipo !== 'communication' && tipo !== 'lighting') { if (tipo !== 'bell_tower') cuenta('torre de otro tipo (no se dibuja): ' + (tipo || 'sin tipo')); continue; }
    if (centrico(x, z)) continue;
    const luz = tipo === 'lighting';
    hay('antenas y torres de luz');
    if (paisaje.some(([a, b]) => Math.hypot(a - x, b - z) < 20)) { cuenta('antena: ya la dibuja paisaje.js'); puesto('antenas y torres de luz'); continue; }
    if (luz && focos.some((c) => F_cerca(c, x, z, 6))) { cuenta('torre de luz: la cancha ya tiene sus focos'); puesto('antenas y torres de luz'); continue; }
    if (hechas.cerca(x, z, 8).size && [...hechas.cerca(x, z, 8)].some((q) => Math.hypot(q[0] - x, q[1] - z) < 5)) { cuenta('antena: a menos de 5 m de otra'); puesto('antenas y torres de luz'); continue; }
    if (pilones.some(([a, b]) => Math.abs(a - x) < 5 && Math.abs(b - z) < 5)) { cuenta('antena: es una torre de alta tensión'); puesto('antenas y torres de luz'); continue; }
    const rnd = azar(x, z, 41), mono = /monopole|pole/.test(t['tower:construction'] || t['mast:type'] || ''), celosia = /lattice|guyed/.test(t['tower:construction'] || '');
    let h = num(t.height), forma = luz ? 3 : mono ? 2 : celosia ? (rnd < 0.5 ? 0 : 1) : (h ? h >= 30 : rnd < 0.55) ? (azar(x, z, 42) < 0.55 ? 0 : 1) : 2;
    h = Math.max(6, Math.min(120, h || (luz ? 18 + azar(x, z, 43) * 9 : forma === 2 ? 18 + azar(x, z, 43) * 12 : 24 + azar(x, z, 43) * 21)));
    let X = x, Zz = z, y0 = 0, base = -1;
    const techo = altoTecho(x, z);
    if (techo !== null) { // en la azotea: un mástil chico sobre el techo
      y0 = techo; h = Math.min(num(t.height) || 6, 12); forma = 5;
    } else {
      const R = forma < 2 ? Math.max(0.75, h * 0.055) + 0.25 : 0.7;
      const sirve = (a, b) => !calzada(a, b, R) && !via(a, b, R * 0.5, true) && !vereda(a, b) && !casaEn(a, b, R) && !dentroCancha(a, b) && !tomadoEn(a, b);
      if (!sirve(X, Zz)) {
        let ok = null;
        for (let d = 1; d <= 6 && !ok; d++) for (let i = 0; i < 12 && !ok; i++) { const a = x + d * Math.cos(i * 0.5236), b = z + d * Math.sin(i * 0.5236); if (sirve(a, b)) ok = [a, b]; }
        if (!ok) { cuenta('antena: sin lugar (calzada o casa)'); continue; }
        [X, Zz] = ok; cuenta('antena corrida a lo más 6 m para salir de la calzada o una casa');
      }
      if (!luz) { // caseta y reja de malla al pie, si caben
        const k = calles.nearest(X, Zz, 64), a0 = k ? Math.atan2(k.tz, k.tx) : azar(x, z, 44) * 3.14;
        for (const da of [0, 1.5708, 3.1416, 4.7124]) { const p = rect(X, Zz, a0 + da, 3.6, 3.6); if (p.every(([a, b]) => libre(a, b, 0.3)) && todoLibre(p, 0.3, 1.5) && !p.some(([a, b]) => tomadoEn(a, b))) { base = a0 + da; toma(p); break; } }
      }
    }
    hechas.pon([X, Zz], X, Zz, X, Zz);
    ox({ k: 'A', x: X, z: Zz, h, f: forma, y: y0, b: base, r: rnd < 0.5 ? 1 : 0 });
    LEJOS.push([X, Zz, h, forma, y0]);
    puesto('antenas y torres de luz'); LUGARES.push({ clase: forma === 5 ? 'antena en azotea' : luz ? 'torre de luz' : forma === 2 ? 'antena monoposte' : 'antena de celosía', x: X, z: Zz, h: h + y0, r: 4, base: base >= 0, nombre: t.name || '' });
  }
  // antenas de azotea (man_made=antenna): solo si se sabe la altura del edificio
  for (const o of lee('antenna')) {
    const [x, z] = o.p[0]; if (centrico(x, z)) continue;
    const techo = altoTecho(x, z);
    if (techo === null) { cuenta('antena de azotea: sin edificio conocido (no se dibuja)'); continue; }
    if (hechas.cerca(x, z, 4).size && [...hechas.cerca(x, z, 4)].some((q) => Math.hypot(q[0] - x, q[1] - z) < 3)) continue;
    hechas.pon([x, z], x, z, x, z);
    ox({ k: 'A', x, z, h: Math.min(num(o.t.height) || 4, 10), f: 5, y: techo, b: -1, r: 0 }); cuenta('antenas de azotea puestas');
  }
}
function F_cerca(c, x, z, m) { const co = Math.cos(c.a), si = Math.sin(c.a), dx = x - c.x, dz = z - c.z; return Math.abs(dx * co + dz * si) <= c.L / 2 + m && Math.abs(dz * co - dx * si) <= c.W / 2 + m; }

// ---------- cementerios ----------
// Cada cuartel, pabellón o mausoleo va como [tipo, x, z, giro, largo, ancho]:
// 0 pabellón de nichos, 1 fila de mausoleos, 2 patio de tumbas en tierra, 3 cuartel de placas (parque), 4 mausoleo solo,
// 5 ciprés, 6 palmera, 7 árbol grande, 8 patio con lápidas (israelita)
{
  const todos = lee('cementerio').filter((o) => esContorno(o) && !(o.t.building && o.t.building !== 'no')).map((o) => ({ ...o, A: Math.abs(area(o.p)) })).sort((a, b) => b.A - a.A);
  const grandes = [], patios = [];
  for (const o of todos) { const c = centro(o.p); if (grandes.some((g) => dentro(g.p, ...c))) patios.push(o); else grandes.push(o); }
  const tumbas = lee('tumba').filter((o) => !bajoTierra(o.t));
  for (const o of patios) { hay('cementerios'); puesto('cementerios'); cuenta('cementerios dentro de otro (van como patio del grande)'); }
  for (const o of grandes) {
    const [cx, cz] = centro(o.p), t = o.t, nombre = t.name || '';
    if (centrico(cx, cz)) continue;
    hay('cementerios');
    const parque = /parque|jard[ií]n|sendero|prado|recuerdo|manantial|memory|cana[aá]n|mascota|ecoparque/i.test(nombre + ' ' + (t.old_name || ''));
    const israelita = t.religion === 'jewish' || /israelita|jud[ií]o/i.test(nombre);
    const tipo = parque ? 'parque' : israelita ? 'israelita' : 'tradicional';
    const R = Math.sqrt(o.A / Math.PI);
    // cierre y portada
    const { paños, fuera } = cierre(o.p, 4, { huecos: true, adentro: 0.15 });
    let portada = null;
    // la entrada principal: un camino que cruza el muro, frente a la calle más cercana y sin casas tapándola
    const tapada = (f) => { let n = 0; for (let e = 2; e <= 14; e += 2) for (const u of [-4, 0, 4]) if (casaEn(f.x - f.nx * e - f.nz * u, f.z - f.nz * e + f.nx * u, 0.3)) n++; return n; };
    const candidatas = fuera.filter((f) => f.via).map((f) => { const s = calles.nearest(f.x, f.z, 64); return { ...f, d: s ? s.d + 8 * tapada(f) : 100 + 8 * tapada(f) }; });
    candidatas.sort((a, b) => a.d - b.d);
    const sirvePortada = (x, z, nx, nz, W) => { // los dos pilares y las hojas de la reja, que abren hacia adentro
      const tx = -nz, tz = nx, P = (u, v) => [x + tx * u + nx * v, z + tz * u + nz * v];
      return [-1, 1].every((s) => [-0.65, 0, 0.65].every((a) => [-0.65, 0, 0.65].every((b) => { const [X, Zz] = P(s * (W / 2 + 0.45) + a, b); return !calzada(X, Zz, 0.1) && !vereda(X, Zz) && !casaEn(X, Zz, 0.2) && !via(X, Zz, -0.2); }))
        && [0.3, 0.6, 1].every((t) => { const [X, Zz] = P(s * (W / 2 - 0.05), t * W * 0.4); return !calzada(X, Zz, 0.1) && !casaEn(X, Zz, 0.1); }));
    };
    // si justo ahí los pilares caen en la vereda, la portada se retira unos metros hacia adentro
    for (const f of candidatas) { for (const e of [0, 1.5, 3, 4.5, 6]) { for (const W of [6, 5, 8, 4]) { const x = f.x + f.nx * e, z = f.z + f.nz * e; if (sirvePortada(x, z, f.nx, f.nz, W)) { portada = { x, z, nx: f.nx, nz: f.nz, W, atras: e }; break; } } if (portada) break; } if (portada) break; }
    if (!portada) { // se abre el muro frente a la calle más cercana
      const l = paños.map((q) => { const x = (q[0] + q[2]) / 2, z = (q[1] + q[3]) / 2, L = Math.hypot(q[2] - q[0], q[3] - q[1]) || 1; let nx = -(q[3] - q[1]) / L, nz = (q[2] - q[0]) / L; if (!dentro(o.p, x + nx * 2, z + nz * 2)) { nx = -nx; nz = -nz; } const s = calles.nearest(x, z, 64); const d = s ? s.d : 100; let pasa = true; for (let e = 1; e <= 6; e++) if (casaEn(x - nx * e, z - nz * e, 0.3) || casaEn(x + nx * e, z + nz * e, 0.3)) pasa = false; return { x, z, nx, nz, d: d + (pasa ? 0 : 500) }; }).sort((a, b) => a.d - b.d);
      for (const f of l) { if (sirvePortada(f.x, f.z, f.nx, f.nz, 5)) { portada = { ...f, W: 5 }; break; } }
      if (!portada && l.length) portada = { ...l[0], W: 4 };
    }
    if (!portada && fuera.length) portada = { ...fuera[0], W: 5 };
    if (!portada) { cuenta('cementerio sin lugar para muro ni portada'); continue; }
    // las casas de adentro: en un cementerio antiguo los techos largos son pabellones de nichos y los chicos, mausoleos
    const items = [], dentroDe = [...casas.cerca(cx, cz, R * 2.5 + 50)].filter((h) => !quitadas.has(h) && dentro(o.p, h.x, h.z));
    const tumbasAqui = tumbas.filter((q) => dentro(o.p, ...centro(q.p)));
    const bajoTumbas = tumbasAqui.filter(esContorno).map((q) => [q, cubiertas(q.p, 0.5)]); for (const [, l] of bajoTumbas) quita(l);
    const roofs = [];
    for (const h of dentroDe) {
      if (quitadas.has(h)) continue;
      const L = 2 * Math.max(h.hl, h.ha), W = 2 * Math.min(h.hl, h.ha), A = L * W;
      if (parque || (A >= 250 && L / W < 2.5)) continue; // capilla, administración: se queda como edificio
      quita([h]); roofs.push(h);
    }
    const tx = -portada.nz, tz = portada.nx;
    const muro = paños.filter((q) => { const u0 = (q[0] - portada.x) * tx + (q[1] - portada.z) * tz, u1 = (q[2] - portada.x) * tx + (q[3] - portada.z) * tz, v = Math.abs(((q[0] + q[2]) / 2 - portada.x) * portada.nx + ((q[1] + q[3]) / 2 - portada.z) * portada.nz); return !(v < 6 + (portada.atras || 0) && Math.min(u0, u1) < portada.W / 2 && Math.max(u0, u1) > -portada.W / 2); });
    // los paños cortados por la portada se completan hasta sus pilares
    for (const q of paños) if (!muro.includes(q)) { const u0 = (q[0] - portada.x) * tx + (q[1] - portada.z) * tz, u1 = (q[2] - portada.x) * tx + (q[3] - portada.z) * tz; const lim = portada.W / 2; const corta = (a, ua, b, ub) => { if (Math.abs(ua) <= lim + 0.3) return; const s = Math.sign(ua), f = (ua - s * lim) / (ua - ub); muro.push([a[0], a[1], a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); }; corta([q[0], q[1]], u0, [q[2], q[3]], u1); corta([q[2], q[3]], u1, [q[0], q[1]], u0); }
    emiteCierre(muro, parque || /metropolitano/i.test(nombre) ? 1 : 0, 96); // el Metropolitano lleva reja verde a la calle, no muro (foto de Mapillary)
    ox({ k: 'P', x: portada.x, z: portada.z, a: Math.atan2(tz, tx), w: portada.W, t: parque ? 1 : 0, n: nombre, i: israelita ? 1 : 0, c: sirvePortada(portada.x, portada.z, portada.nx, portada.nz, portada.W) ? 1 : 0 });
    toma(rect(portada.x, portada.z, Math.atan2(tz, tx), portada.W / 2 + 1, 4));
    // los pabellones y mausoleos que se ven en la imagen satelital y las tumbas de OSM
    const pon = (tipo, x, z, a, L, W, margen = 0.35, camino = 0.3, junto = 0.3) => {
      const r = rect(x, z, a, L / 2, W / 2);
      if (!r.every(([X, Zz]) => dentro(o.p, X, Zz) && aBorde(o.p, X, Zz) > 1) || !muestras(r, 0.9).every(([X, Zz]) => libre(X, Zz, margen) && !via(X, Zz, camino) && !tomadoEn(X, Zz, junto))) return false;
      items.push([tipo, x, z, a, L, W]); toma(r); return true;
    };
    for (const q of tumbasAqui) {
      if (esContorno(q)) { const k = caja(q.p), nicho = q.t.tomb === 'columbarium' || (k.u > 5 && k.u / k.v > 1.8); if (!pon(nicho ? 0 : 4, k.cx, k.cz, k.a, Math.max(2, 2 * k.u), Math.min(9, Math.max(1.8, 2 * k.v)), 0)) devuelve(bajoTumbas.find((b) => b[0] === q)[1]); }
      else pon(4, q.p[0][0], q.p[0][1], giroDe(o.p), 2.6, 2.4, 0);
    }
    for (const h of roofs) {
      const largoX = h.hl >= h.ha, a = Math.atan2(-h.si, h.co) + (largoX ? 0 : Math.PI / 2), L = 2 * Math.max(h.hl, h.ha), W = 2 * Math.min(h.hl, h.ha);
      const nicho = L >= 9 && L / W >= 1.8;
      // el techo puede pisar apenas un sendero o a su vecino: su reemplazo se achica hasta que quepa
      let ok = false;
      for (const [f, g] of [[1, 1], [0.85, 0.8], [0.65, 0.65], [0.5, 0.5]]) {
        const l = L * f, w = W * g;
        ok = nicho && l >= 5 ? pon(0, h.x, h.z, a, l, Math.min(8, Math.max(1.6, w)), 0, 0, 0) : l * w > 60 ? pon(1, h.x, h.z, a, l, Math.min(7, w), 0, 0, 0) : pon(4, h.x, h.z, a, Math.max(1.6, Math.min(4.5, l)), Math.max(1.6, Math.min(4, w)), 0, 0, 0);
        if (ok) break;
      }
      if (ok) items[items.length - 1].techo = h;
      else if (muestras(h.p, 0.8).filter(([X, Zz]) => tomadoEn(X, Zz) || via(X, Zz, 0)).length < 0.5 * muestras(h.p, 0.8).length) { devuelve([h]); cuenta('cementerio: techo que se queda como está (no cabe su pabellón o mausoleo)'); }
      else cuenta('cementerio: techo que ya queda cubierto por lo vecino');
    }
    // una casa que volvió puede quedar debajo de algo puesto antes: eso sale, y vuelve su techo
    for (let cambio = true; cambio;) {
      cambio = false;
      for (let i = items.length - 1; i >= 0; i--) {
        const [t, x, z, a2, L, W] = items[i];
        if (t > 4 || !muestras(rect(x, z, a2, L / 2 + 0.2, W / 2 + 0.2), 0.8).some(([X, Zz]) => casaEn(X, Zz, 0))) continue;
        if (items[i].techo) devuelve([items[i].techo]);
        items.splice(i, 1); cambio = true;
      }
    }
    // lo que queda libre, en damero alineado con el contorno
    const a = giroDe(o.p), co = Math.cos(a), si = Math.sin(a);
    const loc = o.p.map(([x, z]) => [(x - cx) * co + (z - cz) * si, -(x - cx) * si + (z - cz) * co]), [u0, v0, u1, v1] = caj(loc);
    const bu = parque ? 18 : 12, bv = parque ? 12 : 8, pu = bu + 3, pv = bv + 3;
    const patiosAqui = patios.filter((p) => dentro(o.p, ...centro(p.p)));
    // avenida de entrada despejada, con palmeras a los lados
    const avenida = rect(portada.x + portada.nx * 28, portada.z + portada.nz * 28, Math.atan2(portada.nz, portada.nx), 28, 3.2);
    toma(avenida);
    if (!parque) for (let e = 6; e <= 54; e += 8) for (const s of [-1, 1]) { const X = portada.x + portada.nx * e + tx * s * 4.2, Zz = portada.z + portada.nz * e + tz * s * 4.2; if (dentro(o.p, X, Zz) && libre(X, Zz, 0.5) && !via(X, Zz, 0.5)) items.push([6, X, Zz, 0, 0, 0]); }
    for (let i = Math.ceil((u0 + bu / 2) / pu); i * pu < u1 - bu / 2; i++) for (let j = Math.ceil((v0 + bv / 2) / pv); j * pv < v1 - bv / 2; j++) {
      const u = i * pu, v = j * pv, x = cx + u * co - v * si, z = cz + u * si + v * co;
      if (!dentro(o.p, x, z)) continue;
      const zona = azar(Math.floor(x / 55) * 55, Math.floor(z / 55) * 55, 51), h = azar(x, z, 52), patio = patiosAqui.some((p) => dentro(p.p, x, z));
      let tipo;
      if (parque) tipo = h < 0.9 ? 3 : -1;
      else if (israelita) tipo = h < 0.92 ? 8 : -1;
      else {
        const centroViejo = !patio && Math.hypot(x - portada.x, z - portada.z) < Math.max(90, R * 0.7);
        tipo = patio ? 2 : centroViejo ? (zona < 0.55 ? 1 : zona < 0.75 ? 0 : 2) : zona < 0.14 ? 1 : zona < 0.27 ? 0 : h < 0.93 ? 2 : -1;
      }
      if (tipo >= 0) {
        // entero, o las mitades que quepan
        const prueba = (du, L) => { const X = x + du * co, Zz = z + du * si; if (tipo === 0) { let n = 0; for (const dv of [-2.6, 2.6]) n += pon(0, X - dv * si, Zz + dv * co, a, L, 2.2) ? 1 : 0; return n > 0; } return pon(tipo, X, Zz, a, L, tipo === 1 ? 6.6 : bv); };
        if (!prueba(0, bu)) { prueba(-bu / 4, bu / 2 - 0.6); prueba(bu / 4, bu / 2 - 0.6); }
      }
      // cipreses en las esquinas de las calles; árboles grandes dispersos en los parques
      const X = x + (pu / 2) * co - (pv / 2) * si, Zz = z + (pu / 2) * si + (pv / 2) * co;
      if (dentro(o.p, X, Zz) && aBorde(o.p, X, Zz) > 3 && libre(X, Zz, 0.8) && !via(X, Zz, 0.8) && !tomadoEn(X, Zz)) {
        const q = azar(X, Zz, 53);
        if (!parque && (tipo === 1 || tipo === 0 ? q < 0.45 : q < 0.14)) items.push([5, X, Zz, 0, 0, 0]); // en los parques, los árboles son los que ya hay
      }
    }
    const m = new Map();
    for (const it of items) { const k = Math.floor(it[1] / 48) + ',' + Math.floor(it[2] / 48); (m.get(k) || m.set(k, []).get(k)).push(it); }
    for (const l of m.values()) ox({ k: 'C', x: l[0][1], z: l[0][2], i: l, j: israelita ? 1 : 0 });
    ox({ k: 'K', x: cx, z: cz, P: o.p.flat() });
    puesto('cementerios');
    const n = [0, 0, 0, 0, 0, 0, 0, 0, 0]; // por tipo for (const it of items) n[it[0]]++;
    LUGARES.push({ clase: 'cementerio ' + tipo, x: cx, z: cz, r: R, p: o.p, nombre, portada, piezas: n, techos: roofs.length });
  }
}

// ---------- tranques ----------
{
  const L = J.data.lines.lake, lagos = [];
  for (let k = 0; k < L.types.length; k++) { const p = []; for (let i = L.offsets[k]; i < L.offsets[k + 1]; i++) p.push([L.coords[2 * i], L.coords[2 * i + 1]]); lagos.push({ p, c: caj(p) }); }
  const yaEsLago = (p) => { const m = muestras(p, Math.max(2, Math.sqrt(Math.abs(area(p))) / 6)); let n = 0; for (const [x, z] of m) if (lagos.some((l) => x > l.c[0] && x < l.c[2] && z > l.c[1] && z < l.c[3] && dentro(l.p, x, z))) n++; return n > m.length * 0.35; };
  for (const o of lee('tranque')) {
    if (!esContorno(o)) continue;
    const [cx, cz] = centro(o.p); if (centrico(cx, cz) || bajoTierra(o.t)) continue;
    const A = Math.abs(area(o.p)); if (A < 30) continue;
    if (yaEsLago(o.p)) { cuenta('tranques que ya se dibujan como lago'); continue; }
    hay('tranques sin dibujar');
    const bajo = cubiertas(o.p); quita(bajo);
    let p = o.p;
    const malo = ([x, z]) => calzada(x, z, 2.4) || !!casaEn(x, z, 2.4) || vereda(x, z) || grande(x, z);
    // si el borde pisa algo, se achica hacia el centro
    let ok = false;
    for (const f of [1, 0.93, 0.85, 0.75]) { p = o.p.map(([x, z]) => [cx + (x - cx) * f, cz + (z - cz) * f]); if (!muestras(p, Math.max(2, Math.sqrt(A) / 25)).some(malo)) { ok = true; break; } }
    if (!ok || tomadoEn(cx, cz)) { devuelve(bajo); cuenta('tranque: pisa calle, casa o algo ya puesto'); continue; }
    toma(p);
    const tipo = o.t.water === 'wastewater' ? 1 : o.t.man_made === 'clarifier' ? 2 : 0;
    ox({ k: 'W', x: cx, z: cz, t: tipo, P: p.flat(), R: caj(p) });
    puesto('tranques sin dibujar'); LUGARES.push({ clase: 'tranque', x: cx, z: cz, r: Math.sqrt(A / 3.14), p, nombre: o.t.name || '' });
  }
}

// ---------- obras ----------
{
  const gruas = lee('crane').filter((o) => (o.t['crane:type'] || '') === 'tower_crane');
  const obras = lee('obra').filter(esContorno).sort((a, b) => Math.abs(area(b.p)) - Math.abs(area(a.p)));
  for (const o of obras) {
    const [cx, cz] = centro(o.p), t = o.t; if (centrico(cx, cz)) continue;
    const A = Math.abs(area(o.p));
    if (A < 200 || A > 150000 || /subway|highway|road|motorway|railway/.test(t.construction || '') || t.highway || bajoTierra(t)) { cuenta('obra: muy chica, muy grande o de calle o metro (no se dibuja)'); continue; }
    const m = muestras(o.p, Math.max(2.5, Math.sqrt(A) / 30));
    const ocupada = m.filter(([x, z]) => casaEn(x, z, 1) || grande(x, z)).length / m.length;
    if (ocupada > 0.06 || tomadoEn(cx, cz)) { cuenta('obra: el juego ya tiene algo construido ahí (no se hace nada)'); continue; }
    if (m.filter(([x, z]) => calzada(x, z, 0)).length > 0.12 * m.length) { cuenta('obra: el contorno está cruzado por calles'); continue; }
    hay('obras sin edificio');
    const { paños } = cierre(o.p, 2.44, { huecos: true, adentro: 0.3 });
    if (paños.length < 6) { cuenta('obra: sin lugar para el cierro'); continue; }
    // portón: se sacan dos paños frente a la calle
    let mejor = 0, md = 1e9; paños.forEach((q, i) => { const s = calles.nearest(q[0], q[1], 64); if (s && s.d < md) { md = s.d; mejor = i; } });
    paños.splice(mejor, 2);
    emiteCierre(paños, 4, 96);
    suelo(o.p, 1, A > 20000 ? 8 : 4);
    toma(o.p);
    const items = [], k = caja(o.p);
    const pon = (tipo, x, z, a, L, W, h) => { const r = rect(x, z, a, L / 2, W / 2); if (!r.every(([X, Zz]) => dentro(o.p, X, Zz) && aBorde(o.p, X, Zz) > 1.5 && libre(X, Zz, 0.5)) || items.some((q) => Math.hypot(q[1] - x, q[2] - z) < (L + 6) / 2)) return false; items.push([tipo, x, z, a, h]); return true; };
    const enAzar = (i) => [cx + (azar(cx, cz, 61 + i * 2) - 0.5) * k.u * 1.4, cz + (azar(cx, cz, 62 + i * 2) - 0.5) * k.v * 1.4];
    const conEdificio = t.building === 'construction' || /resident|apartments|commercial|building|yes|retail|office|school|hospital/.test(t.construction || '');
    const marcada = gruas.filter((g) => dentro(o.p, ...g.p[0]));
    for (const g of marcada) items.push([2, g.p[0][0], g.p[0][1], azar(...g.p[0], 63) * 6.28, 34]);
    if (!marcada.length && conEdificio && A > 4000) { for (let i = 0; i < 20; i++) if (pon(2, ...enAzar(i + 30), azar(cx, cz, 64) * 6.28, 6, 6, 28 + azar(cx, cz, 65) * 16)) break; }
    for (let i = 0; i < 20; i++) if (pon(1, ...enAzar(i), k.a, 6.1, 2.5, Math.floor(azar(cx, cz, 66) * 4))) break;
    const monticulos = Math.min(7, 1 + Math.floor(A / 1500));
    for (let i = 0, n = 0; i < 40 && n < monticulos; i++) { const r = 2 + azar(cx, cz, 120 + i) * 2.5; if (pon(0, ...enAzar(i + 60), azar(cx, cz, 67 + i) * 3, r * 2, r * 2, r)) n++; }
    if (items.length) ox({ k: 'O', x: cx, z: cz, i: items });
    puesto('obras sin edificio'); LUGARES.push({ clase: 'obra', x: cx, z: cz, r: Math.sqrt(A) / 2, p: o.p, grua: items.some((i) => i[0] === 2), nombre: t.name || '' });
  }
  cuenta('grúas de OSM que no son torre (pórtico o puerto, no se dibujan)', lee('crane').length - gruas.length);
}

// ---------- canales y acequias ----------
{
  const hechos = new Rejilla();
  for (const c of [J.data.lines.canal, J.data.lines.river]) if (c) for (let k = 0; k < c.types.length; k++) for (let i = c.offsets[k]; i < c.offsets[k + 1] - 1; i++) {
    const s = [c.coords[2 * i], c.coords[2 * i + 1], c.coords[2 * i + 2], c.coords[2 * i + 3], c.types[k] / 40];
    hechos.pon(s, Math.min(s[0], s[2]) - s[4] - 8, Math.min(s[1], s[3]) - s[4] - 8, Math.max(s[0], s[2]) + s[4] + 8, Math.max(s[1], s[3]) + s[4] + 8);
  }
  const L = J.data.lines.lake, lagos = [];
  for (let k = 0; k < L.types.length; k++) { const p = []; for (let i = L.offsets[k]; i < L.offsets[k + 1]; i++) p.push([L.coords[2 * i], L.coords[2 * i + 1]]); lagos.push({ p, c: caj(p) }); }
  const PASO = 5;
  let largo = 0, largoHay = 0, tubo = 0;
  for (const [clase, ancho0] of [['canal', 2.8], ['ditch', 1.4], ['drain', 1.6]]) for (const o of lee(clase)) {
    const t = o.t;
    if ((t.tunnel && t.tunnel !== 'no') || t.bridge || t.location === 'underground') continue;
    const w = Math.min(4, Math.max(1, num(t.width) || ancho0)), relave = /relave/i.test(t.name || '') ? 1 : 0;
    const P = o.cerrado ? [...o.p, o.p[0]] : o.p, pts = [];
    for (let i = 0; i + 1 < P.length; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / PASO)); for (let k = i ? 1 : 0; k <= n; k++) pts.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]); }
    const estado = pts.map(([x, z]) => {
      if (!nucleo(x, z) || centrico(x, z)) return 0; // no cuenta
      if (hechos.en(x, z).some((s) => aTramo(x, z, s[0], s[1], s[2], s[3]) < s[4] + 6) || lagos.some((l) => x > l.c[0] && x < l.c[2] && z > l.c[1] && z < l.c[3] && dentro(l.p, x, z))) return 0; // ya se dibuja
      const m = w / 2 + 1.8;
      if (calzada(x, z, m + 1) || vereda(x, z) || via(x, z, m, true) || casaEn(x, z, m) || grande(x, z) || dentroCancha(x, z) || tomadoEn(x, z, m)) return 1; // va entubado
      return 2;
    });
    for (let i = 0; i + 1 < pts.length; i++) if (estado[i] === 2 && estado[i + 1] === 2) { // una casa chica entre dos puntos
      const m = w / 2 + 1.8;
      if ([0.25, 0.5, 0.75].some((t) => { const x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, z = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t; return calzada(x, z, m) || !!casaEn(x, z, m); })) estado[i + 1] = 1;
    }
    let trozo = [];
    const corta = () => {
      if (trozo.length >= 3) {
        for (let i = 0; i + 1 < trozo.length; i += 40) { const q = trozo.slice(i, i + 41); ox({ k: 'Z', x: q[q.length >> 1][0], z: q[q.length >> 1][1], w, t: relave, p: simplifica(q, 0.8).flat() }); }
        for (let i = 1; i < trozo.length; i++) largo += Math.hypot(trozo[i][0] - trozo[i - 1][0], trozo[i][1] - trozo[i - 1][1]);
        LUGARES.push({ clase: 'canal', x: trozo[trozo.length >> 1][0], z: trozo[trozo.length >> 1][1], a: Math.atan2(trozo[trozo.length - 1][1] - trozo[0][1], trozo[trozo.length - 1][0] - trozo[0][0]), r: w, largo: trozo.length * PASO, nombre: t.name || '' });
      }
      trozo = [];
    };
    for (let i = 0; i < pts.length; i++) {
      if (i && estado[i] && estado[i - 1]) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); largoHay += d; if (estado[i] === 1) tubo += d; }
      if (estado[i] === 2) trozo.push(pts[i]); else corta();
    }
    corta();
  }
  HAY['canales y acequias (km)'] = +(largoHay / 1000).toFixed(1); PUESTOS['canales y acequias (km)'] = +(largo / 1000).toFixed(1); CUENTA['canales: km que pasan entubados (calle, casa o edificio)'] = +(tubo / 1000).toFixed(1);
}

// ---------- escribir ----------
// Paños seguidos -> polilíneas, sin los puntos intermedios de un tramo recto. Plano [x0, z0, x1, z1, ...] -> lista de [x, z, x, z, ...].
function lineas(s) {
  const out = [];
  for (let i = 0; i < s.length; i += 4) {
    const l = out[out.length - 1];
    if (l && Math.hypot(l[l.length - 2] - s[i], l[l.length - 1] - s[i + 1]) < 0.12) {
      const n = l.length, ax = l[n - 4], az = l[n - 3], bx = l[n - 2], bz = l[n - 1], cx = s[i + 2], cz = s[i + 3];
      if (Math.abs((bx - ax) * (cz - az) - (bz - az) * (cx - ax)) < 0.08 * Math.hypot(cx - ax, cz - az)) l.length = n - 2;
      l.push(cx, cz);
    } else out.push(s.slice(i, i + 4));
  }
  return out;
}
const delta = (a) => a.map((v, k) => (k < 2 ? v : v - a[k - 2]));
// Douglas-Peucker de una línea de puntos [x, z].
function simplifica(p, tol) {
  if (p.length < 3) return p;
  let m = 0, k = 0; const [ax, az] = p[0], [bx, bz] = p[p.length - 1];
  for (let i = 1; i + 1 < p.length; i++) { const d = aTramo(p[i][0], p[i][1], ax, az, bx, bz); if (d > m) { m = d; k = i; } }
  return m > tol ? [...simplifica(p.slice(0, k + 1), tol).slice(0, -1), ...simplifica(p.slice(k), tol)] : [p[0], p[p.length - 1]];
}
const dir = path.join(repo, 'data/campo'); fs.mkdirSync(dir, { recursive: true });
let total = 0, mayor = 0, nq = 0; const lista = [], conCasas = [];
for (const [key, z] of zonas) {
  if (!z.o.length && !z.q.length) continue;
  const [i, j] = key.split('_').map(Number), x0 = i * Z, z0 = j * Z, X = (v) => Math.round((v - x0) * 10), Y = (v) => Math.round((v - z0) * 10), A = (a) => Math.round(a * 1000) / 1000, m = (v) => Math.round(v * 10) / 10;
  const pares = (a) => a.map((v, k) => (k % 2 ? Y(v) : X(v)));
  const o = z.o.map((q) => {
    const b = { k: q.k, x: X(q.x), z: Y(q.z) };
    if (q.k === 'A') Object.assign(b, { h: m(q.h), f: q.f, y: m(q.y) || undefined, b: q.b < 0 ? undefined : A(q.b), r: q.r || undefined });
    else if (q.k === 'M') Object.assign(b, { e: q.e, s: lineas(q.s).map((l) => { const pts = []; for (let i = 0; i < l.length; i += 2) pts.push([l[i], l[i + 1]]); return delta(pares(simplifica(pts, 0.2).flat()).map((v) => Math.round(v / 5))); }) });
    else if (q.k === 'Y') { const i0 = Math.floor(x0 / q.g), j0 = Math.floor(z0 / q.g); Object.assign(b, { c: q.c, g: q.g, P: delta(pares(q.P)), no: q.no.length ? delta(q.no.map((v, k) => v - (k % 2 ? j0 : i0))) : undefined }); }
    else if (q.k === 'S') { let px = 0, pz = 0; b.a = A(q.i[0][3]); b.i = q.i.map(([t, x, y]) => { const u = X(x), v = Y(y), r = [t, u - px, v - pz]; px = u; pz = v; return r; }); } // todo va con el giro de la subestación
    else if (q.k === 'F') { let px = 0, pz = 0; b.i = q.i.map(([x, y, a, L, W, s]) => { const u = X(x), v = Y(y), r = [u - px, v - pz, Math.round(a * 100) / 100, Math.round(L), m(W), s]; px = u; pz = v; return r; }); }
    else if (q.k === 'N') b.i = q.i.map(([x, y, a, L, W]) => [X(x), Y(y), A(a), m(L), m(W)]);
    else if (q.k === 'H') Object.assign(b, { r: m(q.r), h: m(q.h), f: q.f });
    else if (q.k === 'T') Object.assign(b, { r: m(q.r), h: m(q.h), t: q.t, c: q.c });
    else if (q.k === 'B') Object.assign(b, { a: A(q.a), u: m(q.u), v: m(q.v), h: m(q.h), t: q.t });
    else if (q.k === 'P') Object.assign(b, { a: A(q.a), w: q.w, t: q.t, n: q.n || undefined, j: q.i || undefined, c: q.c });
    else if (q.k === 'C') { let px = 0, pz = 0; Object.assign(b, { j: q.j || undefined, i: q.i.map(([t, x, y, a, L, W]) => { const u = Math.round(X(x) / 2), v = Math.round(Y(y) / 2), r = t >= 5 && t <= 7 ? [t, u - px, v - pz] : [t, u - px, v - pz, Math.round(a * 57.3), Math.round(L * 2), Math.round(W * 2)]; px = u; pz = v; return r; }) }); }
    else if (q.k === 'W') Object.assign(b, { t: q.t, P: delta(pares(q.P)) });
    else if (q.k === 'K') b.P = delta(pares(q.P));
    else if (q.k === 'O') b.i = q.i.map(([t, x, y, a, h]) => [t, X(x), Y(y), A(a), m(h)]);
    else if (q.k === 'Z') Object.assign(b, { w: q.w, t: q.t || undefined, p: delta(pares(q.p).map((v) => Math.round(v / 10))) });
    return b;
  });
  const q = z.q.flatMap((h) => [Math.round((h.x - x0) * 16), Math.round((h.z - z0) * 16)]); nq += z.q.length;
  const c = zlib.gzipSync(Buffer.from(JSON.stringify({ o, q })), { level: 9 });
  fs.writeFileSync(path.join(dir, key + '.bin'), c); total += c.length; mayor = Math.max(mayor, c.length); lista.push(key); if (z.q.length) conCasas.push(key);
}
fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(lista.sort()));
// lo alto que se ve desde lejos: int32 x, z en decímetros; u16 alto y suelo (techo) en decímetros; u8 forma
const lejos = Buffer.alloc(8 + LEJOS.length * 13); lejos.write('LEJ1'); lejos.writeUInt32LE(LEJOS.length, 4);
LEJOS.forEach(([x, z, h, f, y], i) => { const o = 8 + i * 13; lejos.writeInt32LE(Math.round(x * 10), o); lejos.writeInt32LE(Math.round(z * 10), o + 4); lejos.writeUInt16LE(Math.round(h * 10), o + 8); lejos.writeUInt16LE(Math.round(y * 10), o + 10); lejos[o + 12] = f; });
const lz = zlib.gzipSync(lejos, { level: 9 }); fs.writeFileSync(path.join(dir, 'lejos.bin'), lz); total += lz.length;
const indice = fs.statSync(path.join(dir, 'index.json')).size;
console.log(Object.fromEntries(Object.entries(CUENTA).sort()));
console.table(Object.fromEntries(Object.keys(HAY).map((k) => [k, { hay: HAY[k], puestos: PUESTOS[k] || 0, '%': Math.round(100 * (PUESTOS[k] || 0) / HAY[k]) }])));
console.log('casas que salen:', nq, 'en', conCasas.length, 'zonas · zonas con datos:', lista.length, '· bytes:', total, '· la mayor:', mayor, '· índice:', indice, '· lejos:', lz.length, '(', LEJOS.length, ')');
fs.writeFileSync(path.join(huella, 'campo.json'), JSON.stringify({ HAY, PUESTOS, CUENTA, LUGARES, casas: nq, zonasCasas: conCasas, total, mayor, indice }));
process.exit(0);

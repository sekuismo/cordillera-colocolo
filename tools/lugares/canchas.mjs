// data/canchas/<zona>.bin: canchas, juegos infantiles, máquinas de ejercicio y piscinas de OpenStreetMap (ODbL), ya en su lugar final.
// Desde la raíz:
//   node tools/huella/dorada.mjs . antes.json --datos <carpeta>     (casas y cierros finales del juego)
//   node tools/lugares/canchas.mjs . <carpeta>
// El lugar, el contorno y el deporte son dato. Lo que falta se supone (por tamaño, por comuna o por sorteo fijo): ver INFORME_CANCHAS.md.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { obstaculos, Rejilla } from './obstaculos.mjs';
import * as F from '../../src/canchas_datos.js';

const [repo, huella] = process.argv.slice(2).map((p) => path.resolve(p));
const O = await obstaculos(repo, huella);
const datos = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(repo, 'tools/lugares/canchas.json.gz'))));
const CUENTA = {}, suma = (k) => (CUENTA[k] = (CUENTA[k] || 0) + 1);
const azar = (x, z, k) => { let h = Math.imul(Math.round(x * 4), 374761393) ^ Math.imul(Math.round(z * 4), 668265263) ^ Math.imul(k, 2246822519); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const SALE = [];

// ---------- formas ----------
const area = (p) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return Math.abs(a) / 2; };
function casco(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), mitad = (l) => { const h = []; for (const q of l) { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  return [...mitad(p), ...mitad(p.reverse())];
}
function caja(pts) { // rectángulo de menor área: { x, z, a, L, W }
  const h = casco(pts); let m = null;
  for (let i = 0; i < h.length; i++) {
    const [ax, az] = h[i], [bx, bz] = h[(i + 1) % h.length], l = Math.hypot(bx - ax, bz - az); if (!l) continue;
    const c = (bx - ax) / l, s = (bz - az) / l; let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, z] of h) { const u = x * c + z * s, v = z * c - x * s; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const A = (u1 - u0) * (v1 - v0);
    if (!m || A < m.A) { const u = (u0 + u1) / 2, v = (v0 + v1) / 2; m = { A, x: u * c - v * s, z: u * s + v * c, a: Math.atan2(s, c), L: u1 - u0, W: v1 - v0 }; }
  }
  if (m && m.W > m.L) { [m.L, m.W] = [m.W, m.L]; m.a += Math.PI / 2; }
  if (m) m.a = ((m.a % Math.PI) + Math.PI) % Math.PI;
  return m;
}
function simplifica(p, tol) { // Douglas-Peucker de un contorno cerrado
  if (p.length < 5) return p;
  const rec = (a, b) => {
    let m = 0, k = -1; const [ax, az] = p[a], [bx, bz] = p[b], l = Math.hypot(bx - ax, bz - az) || 1;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((p[i][0] - ax) * (bz - az) - (p[i][1] - az) * (bx - ax)) / l; if (d > m) { m = d; k = i; } }
    return m > tol ? [...rec(a, k), ...rec(k, b)] : [a];
  };
  let lejos = 1; for (let i = 1; i < p.length; i++) if (Math.hypot(p[i][0] - p[0][0], p[i][1] - p[0][1]) > Math.hypot(p[lejos][0] - p[0][0], p[lejos][1] - p[0][1])) lejos = i;
  p = [...p, p[0]];
  return [...rec(0, lejos), ...rec(lejos, p.length - 1)].map((i) => p[i]);
}
const enPoli = (p, x, z) => { let si = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) si = !si; return si; };
const mundo = (o, u, v) => { const c = Math.cos(o.a), s = Math.sin(o.a); return [o.x + u * c - v * s, o.z + u * s + v * c]; };
const local = (o, x, z) => { const c = Math.cos(o.a), s = Math.sin(o.a), dx = x - o.x, dz = z - o.z; return [dx * c + dz * s, dz * c - dx * s]; };
const muestras = (n, largo, paso) => Math.max(n, Math.ceil(largo / paso));
function puntos(o, paso = 0.6) { // rejilla dentro del rectángulo, con los bordes: [u, v]
  const n = muestras(2, o.L, paso), m = muestras(2, o.W, paso), out = [];
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) out.push([(i / n - 0.5) * o.L, (j / m - 0.5) * o.W]);
  return out;
}
const libreRect = (o, ocupado, paso) => puntos(o, paso).every(([u, v]) => !ocupado(...mundo(o, u, v)));
// Achica el rectángulo por el lado que más estorbo tiene hasta que quede libre. null si hay que achicarlo demasiado.
function achica(o, ocupado, minimo = 0.6, paso = 0.6, corte = 0.5) {
  let q = { ...o };
  for (let n = 0; n < 200; n++) {
    const malos = puntos(q, paso).filter(([u, v]) => ocupado(...mundo(q, u, v)));
    if (!malos.length) return q;
    const cuenta = [0, 0, 0, 0]; // −v, +u, +v, −u
    for (const [u, v] of malos) { // cada estorbo pesa en el lado que más barato lo saca
      const c = [(v + q.W / 2) / q.L, (q.L / 2 - u) / q.W, (q.W / 2 - v) / q.L, (u + q.L / 2) / q.W];
      cuenta[c.indexOf(Math.min(...c))]++;
    }
    const l = cuenta.indexOf(Math.max(...cuenta)), eje = l % 2 === 0 ? 'W' : 'L', d = [0, 1, 0, -1][l], e = [-1, 0, 1, 0][l];
    const [x, z] = mundo(q, (-d * corte) / 2, (-e * corte) / 2);
    q = { ...q, x, z, [eje]: q[eje] - corte };
    if (q.L * q.W < minimo * o.L * o.W || q.L < 1.5 || q.W < 1.2) return null;
  }
  return null;
}
function puntosPoli(p) {
  const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]), out = [];
  for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.7) for (let z = Math.min(...zs); z <= Math.max(...zs); z += 0.7) if (enPoli(p, x, z)) out.push([x, z]);
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], n = muestras(1, Math.hypot(b[0] - a[0], b[1] - a[1]), 0.6); for (let k = 0; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); }
  return out;
}
// Forma de un contorno de OSM: rectángulo, o polígono si no lo es; libre de estorbos o null.
function forma(p, ocupado) {
  if (p.length > 1 && p[0][0] === p[p.length - 1][0] && p[0][1] === p[p.length - 1][1]) p = p.slice(0, -1);
  if (p.length < 3) return null;
  const c = caja(p); if (!c || c.W < 1) return null;
  if (area(p) / (c.L * c.W) >= 0.86) return achica(c, ocupado);
  let q = simplifica(p, 0.5); while (q.length > 32) q = simplifica(q, 1 + (q.length - 32) * 0.05);
  const cx = q.reduce((s, v) => s + v[0], 0) / q.length, cz = q.reduce((s, v) => s + v[1], 0) / q.length;
  for (let k = 1; k >= 0.79; k -= 0.04) {
    const r = q.map(([x, z]) => [cx + (x - cx) * k, cz + (z - cz) * k]);
    if (puntosPoli(r).every(([x, z]) => !ocupado(x, z))) return { ...c, x: cx, z: cz, poli: r };
  }
  return null;
}
const dentroForma = (o, x, z, m = 0) => (o.poli ? enPoli(o.poli, x, z) : (([u, v]) => Math.abs(u) <= o.L / 2 + m && Math.abs(v) <= o.W / 2 + m)(local(o, x, z)));
const tomado = new Rejilla(); // canchas ya puestas: nada más va encima
const toma = (o) => { const r = Math.hypot(o.L, o.W) / 2 + 2; tomado.pon(o, o.x - r, o.z - r, o.x + r, o.z + r); };
const enCancha = (x, z, m = 0) => tomado.en(x, z).some((o) => dentroForma(o, x, z, m));
const medio = (p) => (p.length === 1 ? p[0] : (([x, z, n]) => [x / n, z / n])(p.slice(0, -1).reduce((s, q) => [s[0] + q[0], s[1] + q[1], s[2] + 1], [0, 0, 0])));

// ---------- canchas ----------
function juegoDe(t, L, W) {
  const s = (t.sport || '').split(';').map((x) => x.trim());
  if (s.includes('multi') || (s.includes('soccer') && (s.includes('basketball') || s.includes('volleyball')))) return F.MULTI;
  const T = { soccer: F.FUTBOL, futsal: F.MULTI, tennis: F.TENIS, padel: F.PADEL, paddle_tennis: F.PADEL, basketball: F.BASQUET, streetball: F.BASQUET, volleyball: F.VOLEY, beachvolleyball: F.VOLEY, skateboard: F.SKATE, bmx: F.SKATE, roller_skating: F.SKATE, equestrian: F.ECUESTRE, horse_racing: F.ECUESTRE, rodeo: F.ECUESTRE, table_tennis: F.PINGPONG, athletics: F.PISTA, running: F.PISTA, rugby: F.FUTBOL, rugby_union: F.FUTBOL, american_football: F.FUTBOL, field_hockey: F.FUTBOL, baseball: F.LOSA, golf: F.LOSA, petanque: F.LOSA, boules: F.LOSA, chess: F.LOSA };
  for (const x of s) if (T[x] !== undefined) return T[x];
  // sin deporte dicho: por el tamaño del contorno (supuesto)
  suma(t.sport ? 'deporte raro (por tamaño)' : 'sin deporte (por tamaño)');
  if (L >= 55 && W >= 30) return F.FUTBOL;
  if (L >= 17 && W >= 9) return F.MULTI;
  return F.LOSA;
}
function sueloDe(t, juego, x, z) {
  const s = t.surface || '', r = azar(x, z, 5);
  if (juego === F.PADEL) return r < 0.7 ? F.AZUL : F.VERDE;
  if (juego === F.SKATE) return F.HORMIGON;
  if (juego === F.PISTA) return F.TARTAN;
  if (/clay|arcilla/.test(s)) return F.ARCILLA;
  if (/grass$|^grass|cesped|pasto/.test(s) && !/artificial|paver/.test(s)) return F.PASTO;
  if (/artificial|turf/.test(s)) return F.SINTETICO;
  if (/sand|arena/.test(s)) return F.ARENA;
  if (/dirt|earth|ground|unpaved|gravel|compacted|mud|soil/.test(s)) return juego === F.ECUESTRE ? F.ARENA : F.TIERRA;
  if (/concrete|cement|hormig/.test(s) && juego !== F.MULTI && juego !== F.BASQUET && juego !== F.TENIS) return F.HORMIGON;
  const pavimento = /concrete|asphalt|paved|tartan|acrylic|wood/.test(s);
  if (juego === F.ECUESTRE) return F.ARENA;
  // En el sur y el poniente muchas canchas de fútbol son de tierra (supuesto, en esa proporción).
  if (juego === F.FUTBOL && !pavimento) return r < (x < 13000 || z > 52000 ? 0.45 : 0.15) ? F.TIERRA : F.SINTETICO;
  if (juego === F.TENIS) return r < 0.65 && !pavimento ? F.ARCILLA : r < 0.83 ? F.VERDE : F.AZUL;
  if (juego === F.MULTI || juego === F.BASQUET || juego === F.VOLEY) return r < 0.4 ? F.VERDE : r < 0.68 ? F.ROJO : r < 0.84 ? F.AZUL : F.HORMIGON;
  return juego === F.PINGPONG ? F.HORMIGON : r < 0.5 ? F.HORMIGON : F.TIERRA;
}

const canchas = [], TAPADAS = [];
{
  const L = datos.cancha.map((c) => ({ c, m: medio(c.p), A: c.p.length > 2 ? area(c.p) : 0 })).sort((a, b) => a.A - b.A); // primero las chicas
  for (const { c, m, A } of L) {
    const t = c.t || {};
    if (t.building && t.building !== 'no') { suma('cancha: es un edificio'); continue; }
    if (+t.layer > 0 || t.indoor === 'yes') { suma('cancha: en una azotea o bajo techo'); continue; }
    if (O.urbano(...m)) { suma('cancha: en el centro (urban.js)'); continue; }
    let f = null;
    if (c.p.length < 3) { // solo un punto: un conjunto chico donde quepa
      const k = O.calle(...m), a = k ? Math.atan2(k[2], k[1]) : 0;
      for (const [dx, dz] of espiral()) { const q = { x: m[0] + dx, z: m[1] + dz, a, L: 8, W: 8 }; if (libreRect(q, (x, z) => O.ocupado(x, z) || O.cierro(x, z, 0.3) || enCancha(x, z, 0.3))) { f = q; break; } }
      if (!f) { suma('cancha: punto sin lugar'); continue; }
    } else {
      // un contorno grande que ya trae dentro sus canchas (un complejo): no se pinta encima
      if (A > 400 && canchas.some((q) => enPoli(c.p, q.x, q.z))) { suma('cancha: contorno con canchas adentro'); continue; }
      if (A < 6) { suma('cancha: demasiado chica'); continue; }
      f = forma(c.p, (x, z) => O.ocupado(x, z) || enCancha(x, z, -0.3));
      if (!f) { suma('cancha: sobre calzada, vereda, casa u otra cancha'); const P = puntosPoli(c.p.slice(0, -1)); if (P.filter(([x, z]) => O.casa(x, z)).length >= 0.5 * P.length) { suma('cancha: tapada por una casa del juego (la mitad o más)'); TAPADAS.push([...medio(c.p).map(Math.round), Math.round(A), t.sport || '']); } continue; }
    }
    const juego = juegoDe(t, f.L, f.W), o = { ...f, clase: F.CANCHA, juego, t, punto: c.p.length < 3 };
    o.suelo = sueloDe(t, juego, o.x, o.z);
    canchas.push(o); toma(o); suma('canchas puestas');
  }
}
function* espiral() { yield [0, 0]; for (const r of [2, 4, 6]) for (let i = 0; i < 12; i++) yield [r * Math.cos((i * Math.PI) / 6), r * Math.sin((i * Math.PI) / 6)]; }

// ---------- cierres ----------
const rejas = new Rejilla(); // nuestros paños ya puestos (para no repetir el de la cancha de al lado)
function junto(x, z, ux, uz, R, d) { // ¿hay un paño o cierro paralelo a menos de d metros?
  return R.en(x, z).some((s) => {
    const dx = s.bx - s.ax, dz = s.bz - s.az, l = Math.hypot(dx, dz); if (l < 0.3 || Math.abs((dx * ux + dz * uz) / l) < 0.85) return false;
    const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / (l * l))); return Math.hypot(x - s.ax - dx * t, z - s.az - dz * t) < d;
  });
}
const pon = (R, ax, az, bx, bz, extra) => R.pon({ ax, az, bx, bz, ...extra }, Math.min(ax, bx) - 3, Math.min(az, bz) - 3, Math.max(ax, bx) + 3, Math.max(az, bz) + 3);
for (const o of canchas) {
  const { juego, L, W, x, z, t } = o, r = azar(x, z, 9);
  // postes de luz: dato si lo hay; si no, parte de las multicanchas (supuesto)
  const conLuz = t.lit === 'yes' || (t.lit !== 'no' && (juego === F.MULTI || juego === F.BASQUET) && azar(x, z, 11) < 0.6);
  o.marcas = 0; o.alto = 0; o.postes = 0;
  if (conLuz && !o.poli && !o.punto && L > 12) o.postes = L > 30 || t.lit === 'yes' ? 15 : azar(x, z, 12) < 0.5 ? 5 : 3;
  let tipo = null; // [marcas, alto]
  if (!o.poli && !o.punto && t.covered !== 'yes' && L > 10 && W > 6) {
    if (juego === F.MULTI || juego === F.BASQUET) tipo = [r < 0.5 ? F.MURETE : 0, 4 + 1.6 * azar(x, z, 10)];
    else if (juego === F.TENIS) tipo = [0, 3];
    else if (juego === F.PADEL) tipo = [0, 3];
    else if (juego === F.VOLEY && o.suelo !== F.ARENA) tipo = [0, 3];
    else if (juego === F.FUTBOL) tipo = L < 75 ? [r < 0.4 ? F.MURETE : 0, 3.6 + 1.6 * azar(x, z, 10)] : azar(x, z, 13) < 0.7 ? [0, 2.2] : null;
    else if (juego === F.ECUESTRE) tipo = [0, 1.1];
  }
  if (!tipo) continue;
  const [marcas, alto] = tipo, mask = [], cand = [];
  let van = 0;
  F.lados(L, W).forEach(([u0, v0, u1, v1], l) => {
    const n = F.panos(Math.hypot(u1 - u0, v1 - v0)), M = [];
    for (let k = 0; k < n; k++) {
      const [ax, az] = mundo(o, u0 + ((u1 - u0) * k) / n, v0 + ((v1 - v0) * k) / n), [bx, bz] = mundo(o, u0 + ((u1 - u0) * (k + 1)) / n, v0 + ((v1 - v0) * (k + 1)) / n);
      const mx = (ax + bx) / 2, mz = (az + bz) / 2, d = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / d, uz = (bz - az) / d;
      const ya = junto(mx, mz, ux, uz, O.cierros, 1.8) || junto(mx, mz, ux, uz, rejas, 1.2);
      M.push(ya ? 0 : 1);
      if (ya) { suma('paño omitido: ya hay un cierro ahí'); continue; }
      van++;
      // entrada: que afuera se pueda pasar y dé hacia la calle
      const nx = uz, nz = -ux, [ex, ez] = local(o, mx + nx, mz + nz), fuera = Math.abs(ex) > L / 2 || Math.abs(ez) > W / 2 ? 1 : -1;
      let libre = 0; for (const e of [0.5, 1, 1.6]) { const X = mx + nx * fuera * e, Z = mz + nz * fuera * e; if (!O.casa(X, Z, 0.3) && !O.cierro(X, Z, 0.35) && !enCancha(X, Z, -0.1)) libre++; }
      const k2 = O.calle(mx, mz);
      // en los fondos están el arco y el aro, y en las esquinas los focos: mejor un costado largo, lejos de la esquina
      cand.push({ l, k, p: -libre * 1000 + (l % 2 ? 600 : 0) + (k === 0 || k === n - 1 ? 300 : 0) + (l % 2 === 0 && (juego === F.TENIS || juego === F.PADEL) && Math.abs(local(o, mx, mz)[0]) < 2.5 ? 800 : 0) + (k2 ? k2[0] : 100) + azar(mx, mz, 3) });
    }
    mask.push(M);
  });
  if (!van || mask.some((M) => M.length > 250)) continue;
  cand.sort((a, b) => a.p - b.p);
  o.marcas = marcas | F.CERCA; o.alto = alto; o.cierre = { lado: cand[0].l, pano: cand[0].k, mask };
  for (const [u0, v0, u1, v1] of F.tramosCierre(o)) { const [ax, az] = mundo(o, u0, v0), [bx, bz] = mundo(o, u1, v1); pon(rejas, ax, az, bx, bz, { o }); }
  suma('canchas con cierre');
}

// ---------- nadie encerrado ----------
// Se rellena desde el borde de una ventana alrededor de cada cancha cerrada, con casas, cierros y nuestros paños como paredes.
// Si al centro no se llega y sin los paños nuestros sí se llegaba, se abren paños hasta que se llegue.
function alcanza(o, conRejas, PASO = 0.25, R = 0.3) {
  const c = Math.abs(Math.cos(o.a)), s = Math.abs(Math.sin(o.a)), hx = (o.L * c + o.W * s) / 2 + 5, hz = (o.L * s + o.W * c) / 2 + 5, x0 = o.x - hx, z0 = o.z - hz, n = Math.ceil((2 * hx) / PASO), m = Math.ceil((2 * hz) / PASO);
  const G = new Uint8Array(n * m), pared = (ax, az, bx, bz) => {
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - R - x0) / PASO)), i1 = Math.min(n - 1, Math.ceil((Math.max(ax, bx) + R - x0) / PASO)), j0 = Math.max(0, Math.floor((Math.min(az, bz) - R - z0) / PASO)), j1 = Math.min(m - 1, Math.ceil((Math.max(az, bz) + R - z0) / PASO));
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const x = x0 + i * PASO, z = z0 + j * PASO, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); if (Math.hypot(x - ax - dx * t, z - az - dz * t) < R) G[i * m + j] = 1; }
  };
  const vistos = new Set();
  for (let x = x0; x < o.x + hx + 32; x += 32) for (let z = z0; z < o.z + hz + 32; z += 32) {
    for (const q of O.cierros.en(x, z)) if (!vistos.has(q)) { vistos.add(q); pared(q.ax, q.az, q.bx, q.bz); }
    if (conRejas) for (const q of rejas.en(x, z)) if (!vistos.has(q) && !q.fuera) { vistos.add(q); pared(q.ax, q.az, q.bx, q.bz); }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) if (!G[i * m + j] && O.casa(x0 + i * PASO, z0 + j * PASO, R - 0.05)) G[i * m + j] = 1;
  const pila = [];
  const mete = (i, j) => { if (i >= 0 && j >= 0 && i < n && j < m && !G[i * m + j]) { G[i * m + j] = 2; pila.push(i * m + j); } };
  for (let i = 0; i < n; i++) { mete(i, 0); mete(i, m - 1); }
  for (let j = 0; j < m; j++) { mete(0, j); mete(n - 1, j); }
  while (pila.length) { const k = pila.pop(), i = (k / m) | 0, j = k % m; mete(i + 1, j); mete(i - 1, j); mete(i, j + 1); mete(i, j - 1); }
  // ¿se llegó a algún punto bien adentro?
  return [[0, 0], [0.25, 0.25], [-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25]].some(([a, b]) => { const [x, z] = mundo(o, a * o.L, b * o.W); return G[Math.round((x - x0) / PASO) * m + Math.round((z - z0) / PASO)] === 2; });
}
for (const o of canchas) {
  if (!(o.marcas & F.CERCA) || alcanza(o, true)) continue;
  if (!alcanza(o, false)) { suma('cancha ya cerrada por casas o cierros del juego'); continue; }
  // abrir paños propios, de a uno y después de a todos, hasta llegar
  const mios = []; for (let x = o.x - 40; x <= o.x + 40; x += 32) for (let z = o.z - 40; z <= o.z + 40; z += 32) for (const q of rejas.en(x, z)) if (!mios.includes(q) && Math.hypot((q.ax + q.bx) / 2 - o.x, (q.az + q.bz) / 2 - o.z) < Math.hypot(o.L, o.W) / 2 + 6) mios.push(q);
  const afectadas = new Set(mios.map((q) => q.o));
  let listo = false;
  for (const a of afectadas) {
    if (listo) break;
    const propios = mios.filter((q) => q.o === a);
    propios.forEach((q) => (q.fuera = true));
    if (alcanza(o, true)) { listo = true; a.marcas &= ~(F.CERCA | F.MURETE); suma('cierro quitado para no encerrar'); } else propios.forEach((q) => (q.fuera = false));
  }
  if (!listo) for (const a of afectadas) { a.marcas &= ~(F.CERCA | F.MURETE); mios.forEach((q) => (q.fuera = true)); suma('cierro quitado para no encerrar'); }
}
SALE.push(...canchas);
// canchas que no se dibujan porque el juego tiene una casa encima (casi siempre una huella satelital sobre la propia cancha, o un gimnasio)
fs.writeFileSync(path.join(repo, 'tools/lugares/canchas_tapadas.csv'), 'x,z,m2,deporte\n' + TAPADAS.map((d) => d.join(',')).join('\n') + '\n');

// ---------- juegos infantiles y máquinas de ejercicio ----------
const piezas = new Rejilla();
const hayPieza = (x, z, m) => piezas.en(x, z).some((p) => { const [u, v] = local(p, x, z), [a, b] = F.HUELLA[p.tipo]; return Math.abs(u) < a + m && Math.abs(v) < b + m; });
const estorba = (x, z) => O.ocupado(x, z) || O.cierro(x, z, 0.3) || enCancha(x, z, 0.3);
function cabe(x, z, a, tipo, piso) {
  const [hl, ha] = F.HUELLA[tipo], q = { x, z, a, L: hl * 2, W: ha * 2 };
  return puntos(q, 0.5).every(([u, v]) => { const [X, Z] = mundo(q, u, v); return !estorba(X, Z) && !hayPieza(X, Z, 0.25) && (!piso || dentroForma(piso, X, Z, 0.01)); });
}
const pieza = (x, z, a, tipo, v = 0) => { const p = { clase: F.PIEZA, x, z, a, tipo, v }; SALE.push(p); piezas.pon(p, x - 4, z - 4, x + 4, z + 4); suma('pieza ' + ['torre', 'columpio', 'balancín', 'pasamanos', 'escaño', 'malla de sombra', 'baranda', 'aparato'][tipo]); };

for (const [clase, lista] of [['juegos', datos.juegos], ['ejercicio', datos.ejercicio]]) for (const c of lista) {
  const t = c.t || {}, m = medio(c.p), esJuego = clase === 'juegos';
  if (O.urbano(...m)) { suma(clase + ': en el centro (urban.js)'); continue; }
  const k = O.calle(...m), a0 = k ? Math.atan2(k[2], k[1]) : 0;
  const N = 4 + Math.floor(azar(...m, 21) * 5); // máquinas: de 4 a 8
  let piso = null;
  if (c.p.length >= 3 && area(c.p) >= (esJuego ? 16 : 8)) piso = forma(c.p, estorba);
  if (!piso) for (const [L, W] of esJuego ? [[8, 8], [5.6, 5]] : [[N * 1.6 + 1, 3], [4 * 1.6 + 1, 2.6]]) {
    for (const [dx, dz] of espiral()) { const q = { x: m[0] + dx, z: m[1] + dz, a: a0, L, W }; if (libreRect(q, estorba, 0.5)) { piso = q; break; } }
    if (piso) break;
  }
  if (!piso) { suma(clase + ': sin lugar'); continue; }
  const s = t.surface || '', r = azar(...m, 22);
  piso.suelo = /sand|arena/.test(s) ? F.ARENA : /tartan|rubber|artificial/.test(s) ? F.CAUCHO : /grass|cesped|pasto/.test(s) ? F.PASTO : /concrete|asphalt|paved|pavimento/.test(s) ? F.HORMIGON : /dirt|ground|gravel|unpaved|compacted/.test(s) ? F.MAICILLO : esJuego ? (r < 0.6 ? F.MAICILLO : r < 0.8 ? F.ARENA : F.CAUCHO) : r < 0.5 ? F.HORMIGON : F.MAICILLO;
  const antes = SALE.length;
  if (esJuego) {
    // lo que se quiere poner, según el tamaño; cada pieza donde quepa dentro del piso
    const A = piso.poli ? area(piso.poli) : piso.L * piso.W, pedido = [F.TORRE, F.COLUMPIO, F.BALANCIN, F.ESCANO];
    if (A > 45) pedido.push(F.PASAMANOS);
    if (A > 90) pedido.push(F.ESCANO);
    for (let i = 0; i < Math.min(5, Math.floor((A - 120) / 150)); i++) pedido.push([F.COLUMPIO, F.TORRE, F.ESCANO, F.BALANCIN, F.ESCANO][i]);
    for (let n = 0; n < pedido.length; n++) {
      const tipo = pedido[n], a = piso.a + (tipo === F.ESCANO ? 0 : azar(m[0] + n, m[1], 23) < 0.5 ? 0 : Math.PI / 2);
      // puntos candidatos, en orden revuelto y fijo
      const cand = puntos({ ...piso, L: Math.max(0.5, piso.L - 2), W: Math.max(0.5, piso.W - 2) }, 1.1).map(([u, v], i) => ({ u, v, p: tipo === F.ESCANO ? -Math.max(Math.abs(u) / piso.L, Math.abs(v) / piso.W) + 0.1 * azar(m[0] + i, m[1], n) : azar(m[0] + i, m[1], 24 + n) })).sort((p, q) => p.p - q.p);
      for (const { u, v } of cand.slice(0, 250)) {
        const [x, z] = mundo(piso, u, v), giro = tipo === F.ESCANO ? Math.atan2(z - piso.z, x - piso.x) + Math.PI / 2 : a;
        if (!cabe(x, z, giro, tipo, piso)) continue;
        pieza(x, z, giro, tipo, Math.floor(azar(x, z, 25) * 4));
        if (tipo === F.TORRE && azar(x, z, 26) < 0.22 && [[1, 1], [1, -1], [-1, 1], [-1, -1]].every(([i, j]) => { const [X, Z] = mundo({ x, z, a: giro }, i * 2.6, j * 2.2); return !estorba(X, Z); })) SALE.push({ clase: F.PIEZA, x, z, a: giro, tipo: F.SOMBRA, v: Math.floor(azar(x, z, 27) * 3) }), suma('pieza malla de sombra');
        break;
      }
    }
    // baranda baja verde en parte de los que son rectos (lo más nuevo); entrada hacia la calle
    if (!piso.poli && azar(...m, 28) < 0.3 && piso.L < 30) {
      const tramos = [];
      F.lados(piso.L, piso.W).forEach(([u0, v0, u1, v1]) => {
        const n = Math.max(1, Math.round(Math.hypot(u1 - u0, v1 - v0) / 2.5));
        for (let i = 0; i < n; i++) { const [ax, az] = mundo(piso, u0 + ((u1 - u0) * i) / n, v0 + ((v1 - v0) * i) / n), [bx, bz] = mundo(piso, u0 + ((u1 - u0) * (i + 1)) / n, v0 + ((v1 - v0) * (i + 1)) / n); tramos.push({ x: (ax + bx) / 2, z: (az + bz) / 2, a: Math.atan2(bz - az, bx - ax), l: Math.hypot(bx - ax, bz - az) }); }
      });
      const fuera = (q) => { let nx = -Math.sin(q.a), nz = Math.cos(q.a); if (nx * (q.x - piso.x) + nz * (q.z - piso.z) < 0) { nx = -nx; nz = -nz; } return [q.x + nx, q.z + nz]; };
      const puerta = tramos.map((q) => { const [X, Z] = fuera(q), c = O.calle(q.x, q.z); return { q, p: (O.casa(X, Z, 0.3) || O.cierro(X, Z, 0.4) || enCancha(X, Z) ? 1000 : 0) + (c ? c[0] : 100) }; }).sort((a, b) => a.p - b.p)[0];
      if (puerta.p < 1000) for (const q of tramos) {
        if (junto(q.x, q.z, Math.cos(q.a), Math.sin(q.a), O.cierros, 1.8) || junto(q.x, q.z, Math.cos(q.a), Math.sin(q.a), rejas, 1)) continue;
        const partes = q === puerta.q ? (q.l - F.ENTRADA) / 2 : 0;
        if (q === puerta.q) { if (partes > 0.2) for (const e of [-1, 1]) pieza(q.x + Math.cos(q.a) * e * (F.ENTRADA / 2 + partes / 2), q.z + Math.sin(q.a) * e * (F.ENTRADA / 2 + partes / 2), q.a, F.BARANDA, Math.round(partes * 10)); }
        else pieza(q.x, q.z, q.a, F.BARANDA, Math.round(q.l * 10));
      }
    }
  } else {
    const n = Math.max(1, Math.min(N, Math.floor((piso.L - 0.6) / 1.6)));
    for (let i = 0; i < n; i++) {
      const [x, z] = mundo(piso, (i - (n - 1) / 2) * 1.6, 0);
      if (cabe(x, z, piso.a, F.APARATO, piso)) pieza(x, z, piso.a, F.APARATO, (i + Math.floor(azar(...m, 29) * 6)) % 6 + (azar(...m, 30) < 0.6 ? 0 : 8)); // variante 0..5; +8: verdes
    }
  }
  if (SALE.length === antes) { suma(clase + ': sin lugar para ningún aparato'); continue; }
  SALE.push({ ...piso, clase: F.PISO }); suma(clase + ' puestos');
}

// ---------- piscinas ----------
for (const c of datos.piscina) {
  const t = c.t || {}, m = medio(c.p);
  if (t.covered === 'yes' || (t.building && t.building !== 'no') || +t.layer > 0 || t.indoor === 'yes') { suma('piscina: techada o en azotea'); continue; }
  if (O.urbano(...m)) { suma('piscina: en el centro (urban.js)'); continue; }
  if (c.p.length < 4) { suma('piscina: solo un punto'); continue; }
  const p = c.p.slice(0, -1), q = caja(p); if (!q || q.W < 0.8) { suma('piscina: demasiado chica'); continue; }
  const forma1 = area(p) / (q.L * q.W) < 0.85 ? 1 : 0, borde = 0.4;
  const ocupado = (x, z) => O.casa(x, z) || O.calzada(x, z, 0) || O.vereda(x, z) || enCancha(x, z);
  // el borde de 40 cm va alrededor del agua y también debe estar libre
  let r = achica({ ...q, L: q.L + 2 * borde, W: q.W + 2 * borde }, ocupado, 0.55, 0.5, 0.4);
  if (!r) { suma(puntos(q, 0.5).some(([u, v]) => O.casa(...mundo(q, u, v))) ? 'piscina: bajo una casa' : 'piscina: en la calzada o vereda'); continue; }
  SALE.push({ clase: F.PISCINA, x: r.x, z: r.z, a: r.a, L: Math.min(63, r.L - 2 * borde), W: Math.min(63, r.W - 2 * borde), forma: forma1 }); suma('piscinas puestas');
}

// ---------- escribir ----------
const zonas = new Map();
for (const o of SALE) { const k = Math.floor(o.x / F.ZONA) + '_' + Math.floor(o.z / F.ZONA); let l = zonas.get(k); if (!l) zonas.set(k, (l = [])); l.push(o); }
const dir = path.join(repo, 'data/canchas'); fs.mkdirSync(dir, { recursive: true });
for (const f of fs.readdirSync(dir)) if (f !== 'fuera.bin') fs.rmSync(path.join(dir, f)); // fuera.bin lo hace casas_fuera.py, antes que esto
let total = 0, mayor = 0;
for (const [key, l] of zonas) {
  const [ix, iz] = key.split('_').map(Number), b = [];
  const u8 = (v) => b.push(v & 255), u16 = (v) => b.push(v & 255, (v >> 8) & 255), dm = (v) => u16(Math.max(0, Math.min(65535, Math.round(v * 10))));
  const rumbo = (a, n) => Math.round((((a / (2 * Math.PI)) % 1) + 1) * n) % n;
  const contorno = (o) => { u8(o.poli.length); for (const [x, z] of o.poli) { u16(Math.round((x - o.x) * 10)); u16(Math.round((z - o.z) * 10)); } };
  l.sort((a, b) => a.clase - b.clase || a.x - b.x || a.z - b.z);
  for (const o of l) {
    u8(o.clase); dm(o.x - ix * F.ZONA); dm(o.z - iz * F.ZONA);
    if (o.clase === F.CANCHA) {
      u16(rumbo(o.a, 65536)); dm(o.L); dm(o.W); u8(o.juego); u8(o.suelo); u8(o.marcas | (o.poli ? F.POLIGONO : 0)); u8(Math.round(o.alto * 10)); u8(o.postes);
      if (o.poli) contorno(o);
      if (o.marcas & F.CERCA) {
        u8(o.cierre.lado); u8(o.cierre.pano);
        for (const M of o.cierre.mask) { u8(M.length); for (let i = 0; i < M.length; i += 8) u8(M.slice(i, i + 8).reduce((s, v, k) => s | (v << k), 0)); }
      }
    } else if (o.clase === F.PISO) { u16(rumbo(o.a, 65536)); dm(o.L); dm(o.W); u8(o.suelo); u8(o.poli ? F.POLIGONO : 0); if (o.poli) contorno(o); }
    else if (o.clase === F.PIEZA) { u8(rumbo(o.a, 256)); u8(o.tipo); u8(o.v); }
    else { u8(rumbo(o.a, 256)); u8(Math.round(o.L * 4)); u8(Math.round(o.W * 4)); u8(o.forma); }
  }
  const cab = Buffer.alloc(8); cab.write('CAN1'); cab.writeUInt32LE(l.length, 4);
  const z = zlib.gzipSync(Buffer.concat([cab, Buffer.from(b)]), { level: 9 });
  fs.writeFileSync(path.join(dir, key + '.bin'), z); total += z.length; mayor = Math.max(mayor, z.length);
}
const indice = JSON.stringify([...zonas.keys()].sort());
fs.writeFileSync(path.join(dir, 'index.json'), indice);
console.log(Object.fromEntries(Object.entries(CUENTA).sort()));
console.log(SALE.length, 'cosas en', zonas.size, 'zonas;', total, 'bytes, la mayor', mayor, '; índice', indice.length);

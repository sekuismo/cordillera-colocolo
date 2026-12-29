// Puestos de estacionamiento, patios de micros, automotoras y demás (data/estacionamientos/). Desde la raíz:
//   node tools/estacionamientos/generar.mjs . <carpeta de trabajo> [--procesos 3] [--sin-obstaculos]
// Todo se decide aquí, fuera del juego: contra las casas y rejas que el juego de verdad arma, las calles, los pasillos, las
// canchas y los portones. Al juego solo llegan filas de puestos y un puñado de cosas paradas.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { fuentes } from './comun.mjs';
import { Indice, caja, capsula, circulo, poligono, dentroPol, esquinas } from './geometria.mjs';
import { escribe } from './formato.mjs';

const repo = path.resolve(process.argv[2] || '.'), trabajo = path.resolve(process.argv[3]), args = process.argv.slice(4);
const PROCESOS = +(args[args.indexOf('--procesos') + 1] || 3) || 3;
fs.mkdirSync(trabajo, { recursive: true });
const S = await fuentes(repo), { osm, F } = S;

// ---------- clases ----------
export const COMERCIO = 0, RESIDENCIAL = 1, OFICINA = 2, OTRO = 3, AUTOMOTORA = 4, MICRO = 5, CAMION = 6, TAXI = 7, CHATARRA = 8, REVISION = 9, TALLER = 10;
const ANCHO = [2.5, 2.5, 2.5, 2.5, 2.2, 3.3, 3.5, 5.4, 2.3, 2.5, 2.5], LARGO = [5, 5, 5, 5, 4.8, 12.4, 8.2, 5, 4.6, 5, 5];

const cerrado = (o) => o.p.length > 3 && o.p[0][0] === o.p[o.p.length - 1][0] && o.p[0][1] === o.p[o.p.length - 1][1];
const pts = (o) => (cerrado(o) ? o.p.slice(0, -1) : o.p);
const area = (p) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += (p[j][0] - p[i][0]) * (p[j][1] + p[i][1]); return Math.abs(a / 2); };
const medio = (p) => { let x = 0, z = 0; for (const q of p) { x += q[0]; z += q[1]; } return [x / p.length, z / p.length]; };
const bbox = (p) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, z] of p) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); } return [a, b, c, d]; };
const hash = (x, z, k = 0) => { let h = Math.imul(Math.round(x * 4), 374761393) ^ Math.imul(Math.round(z * 4), 668265263) ^ Math.imul(k + 1, 974634777); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ---------- lotes ----------
const NO_SUELO = new Set(['underground', 'multi-storey', 'rooftop', 'garage', 'lane', 'sheds', 'carports', 'garage_boxes']);
export const deSuperficie = (o) => cerrado(o) && !NO_SUELO.has(o.t.parking) && !o.t.building && o.t.covered !== 'yes' && !(+o.t.layer < 0);
const lotes = [];
const lote = (clase, o, p = pts(o)) => lotes.push({ clase, o, p, c: medio(p), caja: bbox(p), area: cerrado(o) ? area(p) : 0 });
for (const o of osm.puesto) if (cerrado(o)) lote('puesto', o);
const RED = /\bred\b|subus|stp|rbu|metbus|metropol|metrobus|vule|santiago transporte|conecta|voy|eco ?\d|gran am/i;
const DE_MICROS = /terminal|terminar|bus|metbus|subus|metropol|vule|stp|rbu|conecta|voy santiago|transporte|pullman|turbus|el\w*terminal/i, NO_MICROS = /\bmetro\b|metro de|tren|efe\b|ferrocarril|cami[oó]n|aseo|basura|recolect|tranv|bicicleta|teleferico|log[ií]stic/i;
const nombres = (t) => [t.name, t.operator, t.network, t.brand].filter(Boolean).join(' ');
const esDeMicros = (t) => !NO_MICROS.test(nombres(t)) && (/bus/.test(t.industrial || '') || /depot/.test(t.industrial || '') || t.amenity === 'bus_station' || t.bus === 'yes') && (DE_MICROS.test(nombres(t)) || RED.test(nombres(t)) || t.bus === 'yes' || t.industrial === 'bus_depot');
const fuera = [];
for (const k of ['deposito', 'terminal']) for (const o of osm[k]) { if (!cerrado(o)) continue; if (esDeMicros(o.t) && !o.t.building) lote('micros', o); else fuera.push([k, o.t.name || o.id]); }
for (const o of osm.automotora) if (cerrado(o) && !o.t.building) lote('automotora', o);
for (const o of osm.arriendo) if (cerrado(o) && !o.t.building) lote('taller', o);
for (const o of osm.parking) if (deSuperficie(o)) lote('parking', o);
for (const o of osm.warehouse) if (cerrado(o)) lote('bodega', o);
for (const o of osm.scrap_yard) if (cerrado(o)) lote('chatarra', o);
for (const o of osm.vehicle_inspection) if (cerrado(o) && !o.t.building) lote('revision', o);
for (const o of osm.taller) if (cerrado(o) && !o.t.building) lote('taller', o);

// ---------- obstáculos que arma el juego (casas, rejas, árboles): en procesos aparte ----------
const zonasHay = new Set(fs.readdirSync(S.D('zones/bin')).map((f) => f.slice(0, -4)));
const puntos = []; // además de los lotes: automotoras, taxis y entradas de subterráneos que son un punto
for (const o of osm.automotora) if (!cerrado(o)) puntos.push(o.p[0]);
for (const o of osm.taxi) puntos.push(medio(pts(o)));
for (const o of osm.parking) if (!deSuperficie(o)) puntos.push(medio(pts(o)));
const cajas = [...lotes.map((l) => l.caja), ...puntos.map(([x, z]) => [x - 30, z - 30, x + 30, z + 30])];
const zonas = new Set();
for (const [x0, z0, x1, z1] of cajas) for (let i = Math.floor((x0 - 40) / 4096); i <= Math.floor((x1 + 40) / 4096); i++) for (let j = Math.floor((z0 - 40) / 4096); j <= Math.floor((z1 + 40) / 4096); j++) if (zonasHay.has(i + '_' + j)) zonas.add(i + '_' + j);
const fLotes = path.join(trabajo, 'lotes.json');
fs.writeFileSync(fLotes, JSON.stringify({ cajas, zonas: [...zonas].sort() }));
const partes = Array.from({ length: PROCESOS }, (_, i) => path.join(trabajo, `obs${i}.gz`));
if (!args.includes('--sin-obstaculos')) {
  console.log('zonas a armar:', zonas.size);
  await Promise.all(partes.map((f, i) => new Promise((ok, mal) => {
    const h = spawn(process.execPath, ['--max-old-space-size=4000', fileURLToPath(new URL('./obstaculos.mjs', import.meta.url)), repo, fLotes, f, '--parte', `${i}/${PROCESOS}`], { stdio: ['ignore', 'ignore', 'inherit'] });
    h.on('close', (c) => (c ? mal(new Error('obstaculos ' + c)) : ok()));
  })));
}

const { montar } = await import(pathToFileURL(path.join(repo, 'tools/huella/arnes.mjs')).href);
const J = await montar({ repo });
const EDIFICIOS = J.N.EDIFICIOS || (await S.imp('pueblos.js')).EDIFICIOS;
const hay = new Indice(); // todo lo que estorba: {tipo, …, que}
const urbano = [], conj = [];
for (const f of partes) {
  const o = JSON.parse(zlib.gunzipSync(fs.readFileSync(f)));
  for (const [x, z, ax, az, hl, hw] of o.rects) hay.pon(caja(x, z, ax, az, hl + 0.1, hw + 0.1, 'casa'));
  for (const [a, b, c, d, r, que] of o.segs) hay.pon(capsula(a, b, c, d, r, que));
  for (const [x, z, r, que] of o.circs) hay.pon(circulo(x, z, r, que));
  if (!urbano.length) urbano.push(...o.urbano);
  conj.push(...o.conj);
}
const enCentro = (x, z) => urbano.some(([a, b, c, d]) => x > a - 5 && z > b - 5 && x < c + 5 && z < d + 5);
// calles del juego: la calzada (con los autos estacionados en la orilla) y un metro de vereda
const calles = new Indice(64);
for (const nombre of ['pav', 'ter', 'res', 'dirt', 'path']) {
  const c = J.data.lines[nombre]; if (!c) continue;
  for (let k = 0; k < c.types.length; k++) {
    const hw = c.types[k] / 20;
    for (let i = c.offsets[k]; i < c.offsets[k + 1] - 1; i++) {
      const s = capsula(c.coords[i * 2], c.coords[i * 2 + 1], c.coords[i * 2 + 2], c.coords[i * 2 + 3], hw + (hw >= 1.5 ? 1 : 0.2), 'calle'); s.hw = hw; hay.pon(s); if (hw >= 1.5) calles.pon(s);
    }
  }
}
for (const nombre of ['river', 'canal']) {
  const c = J.data.lines[nombre]; if (!c) continue;
  for (let k = 0; k < c.types.length; k++) for (let i = c.offsets[k]; i < c.offsets[k + 1] - 1; i++) hay.pon(capsula(c.coords[i * 2], c.coords[i * 2 + 1], c.coords[i * 2 + 2], c.coords[i * 2 + 3], c.types[k] / 20 + 1.5, 'agua'));
}
const pasillos = new Indice(32);
for (const v of S.interiores) for (let i = 1; i < v.p.length; i++) {
  const [a, b] = v.p[i - 1], [c, d] = v.p[i];
  // Un pasillo de auto se deja libre (el puesto puede tocar su orilla); una huella peatonal o ciclovía, también.
  hay.pon(capsula(a, b, c, d, v.k <= 2 ? Math.max(0.4, v.hw - 0.3) : 0.5, 'pasillo'));
  if (v.k <= 2) pasillos.pon({ ...capsula(a, b, c, d, v.hw, 'pasillo'), hw: v.hw, via: v });
}
for (const o of S.portones) hay.pon(circulo(o.x, o.z, o.r, 'porton'));
for (const o of S.canchas) {
  if (o.clase === F.PIEZA) { hay.pon(circulo(o.x, o.z, 2.4, 'juego')); continue; }
  if (o.p) { const p = []; for (let i = 0; i < o.p.length; i += 2) p.push([o.x + o.p[i], o.z + o.p[i + 1]]); hay.pon(poligono(p, 'cancha')); }
  else hay.pon(caja(o.x, o.z, Math.cos(o.a), Math.sin(o.a), o.L / 2 + 0.3, o.W / 2 + 0.3, 'cancha'));
}
for (const e of EDIFICIOS) hay.pon(circulo((e.lon - S.manifest.core.west) * S.manifest.mPerDegLon, (S.manifest.core.north - e.lat) * S.manifest.mPerDegLat, 9, 'casa'));
{ // bencineras, marquesinas y copas de agua
  const sv = await S.imp('servicentros.js'), zl = (await import('node:zlib'));
  for (const k of JSON.parse(fs.readFileSync(S.D('servicentros/index.json'), 'utf8'))) {
    const [i, j] = k.split('_').map(Number), z = sv.leerZona(JSON.parse(zl.gunzipSync(fs.readFileSync(S.D(`servicentros/${k}.bin`)))), i, j);
    for (const o of z.obj) {
      for (const s of sv.solidos(o)) hay.pon(caja(s[0], s[1], Math.cos(s[2]), Math.sin(s[2]), s[3] + 0.2, s[4] + 0.2, 'casa'));
      if (o.k === 't') hay.pon(poligono(o.P, 'techo'));
      if (o.k === 'b') { for (const t of o.T) if (t.length > 2) hay.pon(poligono(t, 'techo')); if (o.p && o.p.length > 2) hay.pon(poligono(o.p, 'bencinera')); }
    }
  }
}
const bajoPuente = (x, z) => !!J.infra && J.infra.deckAt(x, z) > -Infinity;

// ---------- pruebas de un puesto ----------
let motivos = {};
const choca = (r, ignora) => { const q = hay.choca(r, ignora); if (q) motivos[q.que] = (motivos[q.que] || 0) + 1; return q; };
// ¿La caja cabe entera en el contorno (se perdona `m`)?
const cabe = (P, x, z, ax, az, hl, hw, m = 0.08) => dentroPol(P, x, z) && !poligono(P).cruza(caja(x, z, ax, az, Math.max(0.1, hl - m), Math.max(0.1, hw - m)));

const filas = []; // {x, z, a (rumbo del eje del auto, hacia adentro del puesto), n, k, banderas}
const extras = { letreros: [], rejas: [], casetas: [], banderas: [], pes: [] };
const puestos = []; // todos, para el informe y la revisión
// Un puesto: se anota como obstáculo para que nada más caiga encima.
function toma(x, z, ax, az, k) { hay.pon(caja(x, z, ax, az, LARGO[k] / 2 - 0.02, ANCHO[k] / 2 - 0.02, 'puesto')); }
function libre(P, x, z, ax, az, k, ignora, m = 0.08) {
  const hl = LARGO[k] / 2 - 0.05, hw = ANCHO[k] / 2 - 0.05;
  if (P && !cabe(P, x, z, ax, az, hl, hw, m)) { motivos.borde = (motivos.borde || 0) + 1; return false; }
  if (bajoPuente(x, z)) return false;
  if (k === AUTOMOTORA) { // van en ángulo: se prueba además la planta del auto girado, como lo pone el juego
    const co = Math.cos(0.42), si = Math.sin(0.42), c = caja(x, z, ax * co - az * si, ax * si + az * co, 2.34, 0.99);
    if ((P && !cabe(P, x, z, c.ax, c.az, c.hl, c.hw, m)) || choca(c, (q) => q.que === 'puesto' || (!!ignora && ignora(q)))) return false;
  }
  return !choca(caja(x, z, ax, az, hl, hw), ignora);
}
// Filas de una lista de puestos {x, z, ax, az, fila, i}: los seguidos de una misma fila van juntos.
function anota(lista, k, banderas) {
  let f = null;
  for (const q of lista) {
    const rx = -q.az, rz = q.ax, b = banderas | (q.b || 0);
    if (f && !q.poste && f.b === b && f.n < 127 && Math.hypot(f.x + rx * ANCHO[k] * f.n - q.x, f.z + rz * ANCHO[k] * f.n - q.z) < 0.15) f.n++;
    else { f = { x: q.x, z: q.z, a: Math.atan2(q.az, q.ax), n: 1, k, b, poste: q.poste }; filas.push(f); }
    puestos.push([q.x, q.z, Math.atan2(q.az, q.ax), k, q.lote]);
  }
}
let nFila = 0, nPostes = 0;

// Puestos a los dos lados de los pasillos que pasan por dentro del contorno.
function junto(P, l, k) {
  const out = [], vistos = new Set(), [x0, z0, x1, z1] = l.caja;
  for (const s of pasillos.cerca(x0, z0, x1, z1)) {
    const v = s.via; if (vistos.has(s) || v.k > 1 || v.hw < 2.2) continue; vistos.add(s);
    const dx = s.bx - s.ax, dz = s.bz - s.az, L = Math.hypot(dx, dz); if (L < 4) continue;
    const tx = dx / L, tz = dz / L;
    for (const lado of [1, -1]) {
      const nx = -tz * lado, nz = tx * lado, d = v.hw + LARGO[k] / 2 - 0.15, fila = ++nFila;
      // las filas avanzan hacia (−az, ax): se camina en ese sentido
      const sentido = -nz * tx + nx * tz > 0 ? 1 : -1;
      for (let i = 0, n = Math.floor((L + 0.6) / ANCHO[k]); i < n; i++) {
        const u = (L - n * ANCHO[k]) / 2 + (i + 0.5) * ANCHO[k], w = sentido > 0 ? u : L - u, x = s.ax + tx * w + nx * d, z = s.az + tz * w + nz * d;
        if (!dentroPol(P, x, z) || !libre(P, x, z, nx, nz, k)) continue;
        toma(x, z, nx, nz, k); out.push({ x, z, ax: nx, az: nz, fila, lote: l });
      }
    }
  }
  return out;
}

// Rejilla de filas dobles con su pasillo, alineada con `ang` (rumbo del eje del pasillo).
function rejilla(P, l, k, ang, { pasillo = 6, max = Infinity, doble = true, m = 0.08 } = {}) {
  const ux = Math.cos(ang), uz = Math.sin(ang), vx = -uz, vz = ux, L = LARGO[k], W = ANCHO[k];
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const [x, z] of P) { const u = x * ux + z * uz, v = x * vx + z * vz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  // bandas: [borde v, hacia dónde apunta el puesto]
  const bandas = (off) => {
    const b = [], per = doble ? 2 * L + pasillo : L + pasillo;
    for (let v = v0 + off - per; v < v1; v += per) {
      if (doble) b.push([v, 1], [v + L, -1]); else b.push([v, -1]);
    }
    return b.filter(([v]) => v + L <= v1 + 0.3 && v >= v0 - 0.3);
  };
  // En una fila doble, la de abajo se abre hacia abajo (eje +v) y la de arriba hacia arriba (eje −v).
  const prueba = (off, ph, tomar) => {
    const out = [];
    for (const [v, s] of bandas(off)) {
      const ax = vx * s, az = vz * s, fila = ++nFila, c = v + L / 2, n = Math.floor((u1 - u0 - ph) / W);
      const sentido = -az * ux + ax * uz > 0 ? 1 : -1;
      for (let i = 0; i < n && out.length < max; i++) {
        const j = sentido > 0 ? i : n - 1 - i, u = u0 + ph + (j + 0.5) * W, x = ux * u + vx * c, z = uz * u + vz * c;
        if (!dentroPol(P, x, z) || !libre(P, x, z, ax, az, k, null, m)) continue;
        // delante tiene que haber por dónde salir
        const fx = x - ax * (L / 2 + 1.6), fz = z - az * (L / 2 + 1.6);
        if (!dentroPol(P, fx, fz) || hay.choca(caja(fx, fz, ax, az, 1.5, W / 2 - 0.15), (q) => q.que === 'pasillo' || q.que === 'arbol')) continue;
        if (tomar) toma(x, z, ax, az, k);
        out.push({ x, z, ax, az, fila, lote: l });
      }
    }
    return out;
  };
  const per = doble ? 2 * L + pasillo : L + pasillo;
  let mejor = null, n = -1;
  const guarda = motivos; motivos = {};
  for (const off of [0.2, per * 0.25, per * 0.5, per * 0.75]) for (const ph of [0.2, 1.4]) { const t = prueba(off, ph, false).length; if (t > n) { n = t; mejor = [off, ph]; } }
  motivos = guarda;
  return prueba(mejor[0], mejor[1], true);
}
const ladoLargo = (P) => { let m = 0, a = 0; for (let i = 0; i < P.length; i++) { const [x, z] = P[i], [r, t] = P[(i + 1) % P.length], d = Math.hypot(r - x, t - z); if (d > m) { m = d; a = Math.atan2(t - z, r - x); } } return a; };
// Rumbo que más se repite en los pasillos de dentro; si no hay, el lado largo del contorno.
function rumbo(P, l) {
  const [x0, z0, x1, z1] = l.caja, v = new Map(), vistos = new Set();
  for (const s of pasillos.cerca(x0, z0, x1, z1)) {
    if (vistos.has(s) || s.via.k > 1) continue; vistos.add(s);
    const mx = (s.ax + s.bx) / 2, mz = (s.az + s.bz) / 2, L = Math.hypot(s.bx - s.ax, s.bz - s.az); if (!dentroPol(P, mx, mz)) continue;
    let a = Math.atan2(s.bz - s.az, s.bx - s.ax); a = ((a % Math.PI) + Math.PI) % Math.PI; const k = Math.round(a / 0.1); v.set(k, (v.get(k) || [0, a])); v.get(k)[0] += L;
  }
  let m = 12, a = null; for (const [largo, q] of v.values()) if (largo > m) { m = largo; a = q; }
  return a === null ? ladoLargo(P) : a;
}
// El punto de calle más cercano: {d, x, z, tx, tz, hw} o null.
function calleCerca(x, z, max = 60) {
  let m = null, md = max;
  for (const s of calles.cerca(x - max, z - max, x + max, z + max)) {
    const dx = s.bx - s.ax, dz = s.bz - s.az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / l2)), px = s.ax + dx * t, pz = s.az + dz * t, d = Math.hypot(x - px, z - pz);
    if (d < md) { md = d; const L = Math.sqrt(l2); m = { d, x: px, z: pz, tx: dx / L, tz: dz / L, hw: s.hw }; }
  }
  return m;
}

// ---------- tipo de estacionamiento (SUPUESTO: por lo que dice OSM y lo que hay al lado) ----------
const SUPER = /jumbo|l[ií]der|tottus|unimarc|santa isabel|easy|sodimac|homecenter|ekono|acuenta|mayorista|alvi|construmart|\bmall\b|outlet|\bstrip\b|centro comercial|supermercado|open plaza|portal |arauco|vivo /i;
const DE_OFICINA = /campus|escuela|colegio|liceo|oficina|corporativ|empresa|municip|universidad|instituto|hospital|cl[ií]nica|funcionari|profesor|personal|parque industrial|ministerio|servicio/i, DE_CASA = /condominio|edificio|residen|villa|copropiet|visitas|block/i;
function tipo(l) {
  const t = l.o.t, nom = [t.name, t.operator].filter(Boolean).join(' ');
  if (SUPER.test(nom)) return COMERCIO;
  if (DE_OFICINA.test(nom)) return OFICINA;
  if (DE_CASA.test(nom)) return RESIDENCIAL;
  const [x0, z0, x1, z1] = l.caja, cerca = (x, z, d) => x > x0 - d && x < x1 + d && z > z0 - d && z < z1 + d;
  let tiendas = 0, supers = 0, colegio = 0;
  for (let i = Math.floor((x0 - 70) / 4096); i <= Math.floor((x1 + 70) / 4096); i++) for (let j = Math.floor((z0 - 70) / 4096); j <= Math.floor((z1 + 70) / 4096); j++) {
    for (const [n, r, x, z] of S.pois(i + '_' + j)) {
      if ((r === 0 || r === 6) && SUPER.test(n) && cerca(x, z, 60)) supers++;
      if (r <= 1 && cerca(x, z, 35)) tiendas++;
      if ((r === 2 || r === 3) && cerca(x, z, 25)) colegio++;
    }
  }
  if (supers || t.access === 'customers' || tiendas >= 6) return COMERCIO;
  if (colegio || t.access === 'permit') return OFICINA;
  if (conj.some(([x, z]) => cerca(x, z, 40))) return RESIDENCIAL;
  if (tiendas >= 2) return COMERCIO;
  if (t.access === 'private') return RESIDENCIAL;
  return OTRO;
}

// ---------- cada lote ----------
const orden = { puesto: 0, micros: 1, automotora: 2, parking: 3, revision: 4, chatarra: 5, taller: 6, bodega: 7 };
lotes.sort((a, b) => orden[a.clase] - orden[b.clase] || b.area - a.area);
const resumen = {};
for (const l of lotes) {
  if (enCentro(l.c[0], l.c[1])) { l.n = 0; l.motivo = 'centro'; continue; }
  motivos = {};
  const P = l.p, antes = puestos.length;
  if (l.clase === 'puesto') {
    const i = P.length >= 4 ? ladoLargo(P) : 0, a = area(P);
    if (P.length >= 4 && a > 8 && a < 32) {
      const [x, z] = l.c, ax = Math.cos(i), az = Math.sin(i), d = [x + ax * 4, z + az * 4], frente = calleCerca(d[0], d[1], 40), s = frente && Math.hypot(frente.x - d[0], frente.z - d[1]) < Math.hypot(frente.x - x, frente.z - z) ? -1 : 1;
      // el puesto ya está dibujado en OSM: vale aunque toque su pasillo
      // (el pasillo se perdona en la orilla, no en medio)
      const enMedio = [...pasillos.cerca(x - 5, z - 5, x + 5, z + 5)].some((q) => capsula(q.ax, q.az, q.bx, q.bz, q.hw * 0.65).choca(caja(x, z, ax, az, 2.45, 1.08)));
      if (!enMedio && libre(null, x, z, ax * s, az * s, OTRO, (q) => q.que === 'pasillo')) { toma(x, z, ax * s, az * s, OTRO); l.kind = tipo(l); anota([{ x, z, ax: ax * s, az: az * s, fila: ++nFila, lote: l }], OTRO, 0); filas[filas.length - 1].k = l.kind; puestos[puestos.length - 1][3] = l.kind; }
    }
  } else if (l.clase === 'parking') {
    const k = tipo(l); l.kind = k;
    const lista = junto(P, l, k);
    if (lista.length * 16 < l.area * 0.35) lista.push(...rejilla(P, l, k, rumbo(P, l)));
    if (!lista.length && l.area < 900) lista.push(...rejilla(P, l, k, rumbo(P, l), { doble: false, pasillo: 3 }));
    // postes de luz en los grandes y un puesto azul cerca de la entrada
    if (lista.length >= 60) {
      const porFila = new Map(); for (const q of lista) { let f = porFila.get(q.fila); if (!f) porFila.set(q.fila, (f = [])); f.push(q); }
      for (const f of porFila.values()) for (let i = 7; i + 1 < f.length; i += 16) {
        const q = f[i], s = f[i + 1], rx = -q.az, rz = q.ax;
        if (Math.hypot(q.x + rx * ANCHO[k] - s.x, q.z + rz * ANCHO[k] - s.z) > 0.15) continue; // el poste va justo antes del que sigue
        s.poste = true; lista.splice(lista.indexOf(q), 1); nPostes++;
      }
    }
    if (lista.length >= 15) {
      let m = null, md = Infinity;
      for (const q of lista) { const c = calleCerca(q.x, q.z, 80), d = c ? c.d : 80; if (d < md) { md = d; m = q; } }
      if (m) m.b = 0x10;
    }
    const h = hash(l.c[0], l.c[1], 3);
    anota(lista, k, (h < 0.35 ? 0x20 : 0) | (hash(l.c[0], l.c[1], 4) < 0.25 ? 0x40 : 0) | 0x80);
  } else if (l.clase === 'micros') {
    const t = l.o.t, red = RED.test(nombres(t)), inter = !red && /pullman|turbus|interprov|jac|buses /i.test(nombres(t));
    l.kind = MICRO;
    // Reja en el contorno donde no hay ya un cierro, abierta donde entra una calle o un pasillo; caseta junto a la entrada.
    const abiertos = [];
    for (let i = 0; i < P.length; i++) {
      const [x, z] = P[i], [r, s] = P[(i + 1) % P.length], L = Math.hypot(r - x, s - z), n = Math.ceil(L / 3);
      for (let j = 0; j < n; j++) {
        const a = [x + ((r - x) * j) / n, z + ((s - z) * j) / n], b = [x + ((r - x) * (j + 1)) / n, z + ((s - z) * (j + 1)) / n], c = caja((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (r - x) / L, (s - z) / L, L / n / 2, 0.15);
        const q = hay.choca(c, (o) => !['calle', 'pasillo', 'porton', 'cierro', 'casa', 'puesto'].includes(o.que));
        if (!q) hay.pon(capsula(...a, ...b, 0.15, 'reja'));
        if (!q) { const u = extras.rejas[extras.rejas.length - 1]; if (u && u[2] === a[0] && u[3] === a[1] && u[4] === i) { u[2] = b[0]; u[3] = b[1]; } else extras.rejas.push([...a, ...b, i]); } else if (q.que === 'calle' || q.que === 'pasillo') abiertos.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (r - x) / L, (s - z) / L]);
      }
    }
    for (const [x, z, tx, tz] of abiertos) {
      let listo = false;
      for (const s of [1, -1]) for (const d of [3, 5]) {
        const cx = x - tz * s * d + tx * 4, cz = z + tx * s * d + tz * 4, c = caja(cx, cz, tx, tz, 1.4, 1.2, 'casa');
        if (listo || !cabe(P, cx, cz, tx, tz, 1.6, 1.4, 0) || hay.choca(c)) continue;
        hay.pon(c); extras.casetas.push([cx, cz, Math.atan2(tz, tx)]); listo = true;
      }
      if (listo) break;
    }
    const lista = rejilla(P, l, MICRO, rumbo(P, l), { pasillo: 9, m: 0 });
    anota(lista, MICRO, (inter ? 0x10 : 0) | (red ? 0 : 0) | 0x80);
  } else if (l.clase === 'automotora') {
    l.kind = AUTOMOTORA;
    const c = calleCerca(l.c[0], l.c[1], 90), a = c ? Math.atan2(c.tz, c.tx) : ladoLargo(P);
    const lista = rejilla(P, l, AUTOMOTORA, a, { pasillo: 2.6 });
    anota(lista, AUTOMOTORA, 0x80);
    if (lista.length >= 3 && c) frente(P, c, l.o.t.name);
  } else if (l.clase === 'revision') { l.kind = REVISION; anota(rejilla(P, l, REVISION, rumbo(P, l), { max: 6, doble: false }), REVISION, 0x80); }
  else if (l.clase === 'chatarra') { l.kind = CHATARRA; anota(rejilla(P, l, CHATARRA, ladoLargo(P), { max: 160, pasillo: 3.5 }), CHATARRA, 0); }
  else if (l.clase === 'taller') { l.kind = TALLER; anota(rejilla(P, l, TALLER, ladoLargo(P), { max: l.o.t.shop === 'car_repair' ? 4 : 30, doble: false }), TALLER, 0x80); }
  else if (l.clase === 'bodega') {
    // camiones de cola contra los muros largos de los galpones que quedan dentro (los andenes: SUPUESTO)
    l.kind = CAMION;
    const [x0, z0, x1, z1] = l.caja, lista = [];
    const muros = [...hay.cerca(x0, z0, x1, z1)].filter((q) => q.que === 'casa' && q.tipo === 'caja' && q.hl >= 7 && dentroPol(P, q.x, q.z)).sort((a, b) => b.hl * b.hw - a.hl * a.hw || a.x - b.x);
    for (const q of muros.slice(0, 6)) for (const s of [1, -1]) {
      const vx = -q.az * s, vz = q.ax * s, d = q.hw + LARGO[CAMION] / 2 + 0.3, fila = ++nFila, W = ANCHO[CAMION], n = Math.floor((2 * q.hl) / W);
      let puestos_ = 0; const sentido = vz * q.ax - vx * q.az > 0 ? 1 : -1; // el eje del puesto apunta al muro
      for (let i = 0; i < n && puestos_ < 7; i++) {
        const u = (-n / 2 + i + 0.5) * W * sentido, x = q.x + q.ax * u + vx * d, z = q.z + q.az * u + vz * d;
        if (!libre(P, x, z, vx, vz, CAMION) || hay.choca(caja(x + vx * 6.5, z + vz * 6.5, vx, vz, 2.3, 1.4), (o) => o.que === 'pasillo')) continue;
        toma(x, z, vx, vz, CAMION); lista.push({ x, z, ax: -vx, az: -vz, fila, lote: l }); puestos_++;
      }
      if (lista.length >= 24) break;
    }
    anota(lista, CAMION, 0x80);
  }
  l.n = puestos.length - antes;
  if (!l.n) { const m = Object.entries(motivos).sort((a, b) => b[1] - a[1])[0]; l.motivo = m ? m[0] : 'angosto o chico'; }
}

// Banderines y letrero en el frente (el lado del contorno que mira a la calle).
function frente(P, c, nombre) {
  let mejor = null, md = Infinity;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 6) continue;
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], q = calleCerca(m[0], m[1], 60); if (q && q.d - q.hw < md) { md = q.d - q.hw; mejor = { a, b, L, m, q }; }
  }
  if (!mejor) return;
  const { a, b, L, q } = mejor, tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L;
  let nx = -tz, nz = tx; if (nx * (q.x - mejor.m[0]) + nz * (q.z - mejor.m[1]) < 0) { nx = -nx; nz = -nz; }
  const libreP = (x, z) => !hay.choca(circulo(x, z, 0.2), (o) => o.que !== 'casa' && o.que !== 'calle' && o.que !== 'pasillo' && o.que !== 'porton' && o.que !== 'puesto');
  const n = Math.max(1, Math.round(L / 9)), postes = [];
  for (let i = 0; i <= n; i++) { const x = a[0] + tx * (L * i / n) - nx * 0.15 + tx * (i === 0 ? 0.3 : i === n ? -0.3 : 0), z = a[1] + tz * (L * i / n) - nz * 0.15 + tz * (i === 0 ? 0.3 : i === n ? -0.3 : 0); postes.push(libreP(x, z) ? [x, z] : null); }
  for (let i = 0; i < n; i++) if (postes[i] && postes[i + 1]) extras.banderas.push([...postes[i], ...postes[i + 1]]);
  if (nombre) for (const f of [0.5, 0.25, 0.75, 0.1, 0.9]) {
    const x = a[0] + tx * L * f - nx * 0.3, z = a[1] + tz * L * f - nz * 0.3;
    if (libreP(x, z)) { extras.letreros.push([x, z, Math.atan2(nz, nx), nombre.slice(0, 26)]); break; }
  }
}

// Automotoras que son un punto: solo si entre la calle y el punto hay un antejardín donde quepan los autos (SUPUESTO que es suyo).
const contornos = lotes.filter((l) => l.clase === 'automotora').map((l) => l.p);
let autoPunto = 0;
for (const o of osm.automotora) {
  if (cerrado(o)) continue;
  const [x, z] = o.p[0]; if (enCentro(x, z) || contornos.some((P) => dentroPol(P, x, z))) continue;
  const c = calleCerca(x, z, 40); if (!c || c.d < c.hw + 7) continue;
  const nx = (x - c.x) / c.d, nz = (z - c.z) / c.d, d = c.hw + 1.4 + LARGO[AUTOMOTORA] / 2, fila = ++nFila, lista = [];
  if (d + 2.4 > c.d) continue;
  const sentido = -nz * c.tx + nx * c.tz > 0 ? 1 : -1;
  for (let i = -4; i <= 4; i++) {
    const u = i * ANCHO[AUTOMOTORA] * sentido, px = c.x + nx * d + c.tx * u, pz = c.z + nz * d + c.tz * u;
    if (!libre(null, px, pz, nx, nz, AUTOMOTORA)) continue;
    lista.push({ x: px, z: pz, ax: nx, az: nz, fila, lote: null });
  }
  if (lista.length < 4) continue;
  for (const q of lista) toma(q.x, q.z, q.ax, q.az, AUTOMOTORA);
  anota(lista, AUTOMOTORA, 0x80); autoPunto++;
  if (o.t.name) {
    const u = (lista[0].x - c.x - nx * d) * c.tx + (lista[0].z - c.z - nz * d) * c.tz, px = c.x + nx * (d - 2.9) + c.tx * (u - 1.5), pz = c.z + nz * (d - 2.9) + c.tz * (u - 1.5);
    if (!hay.choca(circulo(px, pz, 0.15), (q) => q.que === 'calle' || q.que === 'puesto')) extras.letreros.push([px, pz, Math.atan2(-nz, -nx), o.t.name.slice(0, 26)]);
  }
}
// Taxis en fila junto a su solera (3 a 6).
let paraderos = 0;
for (const o of osm.taxi) {
  const [x, z] = medio(pts(o)); if (enCentro(x, z)) continue;
  const c = calleCerca(x, z, 22); if (!c || c.hw < 2.5 || c.hw >= 7) continue;
  const lado = (x - c.x) * -c.tz + (z - c.z) * c.tx >= 0 ? 1 : -1, nx = -c.tz * lado, nz = c.tx * lado, n = Math.min(6, Math.max(3, +o.t.capacity || 3 + Math.floor(hash(x, z) * 4)));
  const fx = c.tx * lado, fz = c.tz * lado, lista = [], q = c.hw - 1.05;
  for (let i = 0; i < n; i++) {
    const u = (i - (n - 1) / 2) * 5.4, px = c.x + nx * q + c.tx * u, pz = c.z + nz * q + c.tz * u;
    if (S.cruces.some(([a, b]) => Math.hypot(a - px, b - pz) < 8)) continue;
    const s = calleCerca(px, pz, 12); if (!s || Math.abs(s.d - q) > 0.4) continue; // la calle dobla o se corta ahí
    const otra = [...calles.cerca(px - 8, pz - 8, px + 8, pz + 8)].some((v) => Math.abs((v.bx - v.ax) * c.tz - (v.bz - v.az) * c.tx) > 0.5 * Math.hypot(v.bx - v.ax, v.bz - v.az) && v.choca(caja(px, pz, fx, fz, 2.6, 1.1)));
    if (otra || bajoPuente(px, pz) || hay.choca(caja(px, pz, fx, fz, 2.4, 0.95), (v) => v.que === 'calle' || v.que === 'arbol' && false)) continue;
    hay.pon(caja(px, pz, fx, fz, 2.5, 1, 'puesto'));
    filas.push({ x: px, z: pz, a: Math.atan2(fz, fx), n: 1, k: TAXI, b: 0 }); puestos.push([px, pz, Math.atan2(fz, fx), TAXI, null]); lista.push(1);
  }
  if (lista.length) paraderos++;
}
// Estacionamientos bajo tierra o en edificio: solo el letrero con la E, junto a la calle.
for (const o of osm.parking) {
  if (o.t.parking !== 'underground' && o.t.parking !== 'multi-storey') continue;
  const [x, z] = medio(pts(o)); if (enCentro(x, z) || extras.pes.some((q) => Math.hypot(q[0] - x, q[1] - z) < 60)) continue;
  const c = calleCerca(x, z, 45); if (!c) continue;
  const nx = (x - c.x) / (c.d || 1), nz = (z - c.z) / (c.d || 1);
  for (const u of [0, 4, -4, 9, -9]) {
    const px = c.x + nx * (c.hw + 1.3) + c.tx * u, pz = c.z + nz * (c.hw + 1.3) + c.tz * u;
    if (hay.choca(circulo(px, pz, 0.25), (q) => q.que === 'calle' || q.que === 'arbol' && false)) continue;
    extras.pes.push([px, pz, Math.atan2(c.tz, c.tx)]); break;
  }
}

// ---------- escribir ----------
const bytes = escribe(path.join(repo, 'data/estacionamientos'), filas, extras);
const sup = lotes.filter((l) => l.clase === 'parking' && l.area >= 300 && l.motivo !== 'centro'), con = sup.filter((l) => l.n > 0);
const porClase = {}; for (const l of lotes) { const r = (porClase[l.clase] ||= { lotes: 0, con: 0, puestos: 0, motivos: {} }); r.lotes++; if (l.n) { r.con++; r.puestos += l.n; } else r.motivos[l.motivo] = (r.motivos[l.motivo] || 0) + 1; }
const porKind = {}; for (const p of puestos) porKind[p[3]] = (porKind[p[3]] || 0) + 1;
Object.assign(resumen, { superficie300: sup.length, conPuestos: con.length, parte: +(con.length / sup.length).toFixed(3), puestos: puestos.length, filas: filas.length, porClase, porKind, paraderos, automotorasPunto: autoPunto, extras: Object.fromEntries(Object.entries(extras).map(([k, v]) => [k, v.length])), depositosFuera: fuera.length, postes: nPostes, bytes });
console.log(JSON.stringify(resumen, null, 1));
fs.writeFileSync(path.join(trabajo, 'resumen.json'), JSON.stringify(resumen));
fs.writeFileSync(path.join(trabajo, 'lotes_fin.json'), JSON.stringify(lotes.map((l) => ({ id: l.o.id, clase: l.clase, kind: l.kind, n: l.n, motivo: l.motivo, c: l.c.map(Math.round), area: Math.round(l.area), name: l.o.t.name, p: l.p }))));
process.exit(0);

// Arma data/equip/: qué contorno de OSM ocupa cada colegio, templo, tienda, consultorio, cuartel, etc., con su altura,
// su frente, su reja, su mástil y su nombre, y qué casas del juego hay que dejar de dibujar. Datos: equipamiento.json.gz (ODbL).
//   node tools/huella/dorada.mjs . antes.json --procesos 3 --datos casas     (con ?equip por defecto apagado en la huella)
//   node tools/lugares/equipamiento.mjs . casas [resumen.json]
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import zlib from 'node:zlib';
import { montar } from '../huella/arnes.mjs';
import { area, centro, dentro, aBorde, rect, muestras, azar, casaDe, enCasa } from './geom.mjs';

const [repo, huella, resumen] = process.argv.slice(2).map((p) => path.resolve(p));
const Z = 4096, zonaDe = (x, z) => Math.floor(x / Z) + '_' + Math.floor(z / Z);
const leer = (f) => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(repo, f))));
const D = leer('tools/lugares/equipamiento.json.gz');
const J = await montar({ repo });
const { hf, urban, city, props, cuadra, manifest } = J, calles = props.streets;
const { Veredas } = await import(pathToFileURL(path.join(repo, 'src/veredas.js')).href);
const VD = path.join(repo, 'data/veredas'), indice = JSON.parse(fs.readFileSync(path.join(VD, 'indice.json')));
const veredas = new Veredas({ base: null, indice, hf, env: {}, shadowTex: null, manifest });
const CUENTA = {}, cuenta = (k, n = 1) => { CUENTA[k] = (CUENTA[k] || 0) + n; };

export const CLASES = ['colegio', 'templo', 'bomberos', 'policia', 'salud', 'tienda', 'publico', 'universidad', 'deporte']; // el orden es la prioridad por un contorno
const hay = new Set(fs.readdirSync(path.join(repo, 'data/zones/bin')).filter((f) => f.endsWith('.bin')).map((f) => f.slice(0, -4)));
const abierto = (p) => (p.length > 1 && p[0][0] === p[p.length - 1][0] && p[0][1] === p[p.length - 1][1] ? p.slice(0, -1) : p);
const caja4 = (p) => [Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1]))];

// ---------- rejilla ----------
const REJ = 48;
function mete(m, o, p) {
  const [x0, z0, x1, z1] = caja4(p);
  for (let i = Math.floor(x0 / REJ); i <= Math.floor(x1 / REJ); i++) for (let j = Math.floor(z0 / REJ); j <= Math.floor(z1 / REJ); j++) { const k = i * 65536 + j; let l = m.get(k); if (!l) m.set(k, (l = [])); l.push(o); }
}
const cerca = (m, x, z, r = 0) => {
  const s = new Set();
  for (let i = Math.floor((x - r) / REJ); i <= Math.floor((x + r) / REJ); i++) for (let j = Math.floor((z - r) / REJ); j <= Math.floor((z + r) / REJ); j++) for (const o of m.get(i * 65536 + j) || []) s.add(o);
  return s;
};

// ---------- juntar los repetidos ----------
const limpio = (n) => (n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const mismoNombre = (a, b) => !a || !b || a === b || a.includes(b) || b.includes(a);
const lugares = [];
for (const cls of CLASES) {
  const todos = D[cls].map((o) => ({ ...o, p: abierto(o.p), t: o.t || {}, b: (o.b || []).map((b) => ({ ...b, p: abierto(b.p), t: b.t || {} })) }));
  const rango = (o) => (o.p.length >= 3 && !o.e ? 0 : o.p.length >= 3 ? 1 : 2);
  todos.sort((a, b) => rango(a) - rango(b) || Math.abs(area(b.p)) - Math.abs(area(a.p)));
  const rej = new Map();
  for (const o of todos) {
    const c = centro(o.p), n = limpio(o.t.name);
    if (!hay.has(zonaDe(c[0], c[1]))) continue;
    let ya = null;
    for (const e of cerca(rej, c[0], c[1], 90)) {
      if (e.lote && dentro(e.lote, c[0], c[1])) { if (rango(o) === 2 || mismoNombre(n, e.n) || rango(o) === 1) { ya = e; break; } }
      const d = Math.hypot(e.c[0] - c[0], e.c[1] - c[1]);
      if (rango(o) === 2 && ((d < 25 && mismoNombre(n, e.n)) || (d < 70 && n && n === e.n) || e.edificios.some((q) => dentro(q.p, c[0], c[1])))) { ya = e; break; }
      if (rango(o) === 1 && n && n === e.n && d < 90) { ya = e; break; }
    }
    if (ya) {
      cuenta(cls + ': repetido');
      for (const [k, v] of Object.entries(o.t)) if (ya.t[k] === undefined) ya.t[k] = v;
      ya.n ||= n;
      if (o.e && o.p.length >= 3) ya.edificios.push({ id: o.id, p: o.p, t: o.t });
      ya.edificios.push(...o.b);
      continue;
    }
    const e = { cls, id: o.id, c, n, t: { ...o.t }, lote: o.p.length >= 3 && !o.e ? o.p : null, punto: o.p.length < 3, edificios: o.e && o.p.length >= 3 ? [{ id: o.id, p: o.p, t: o.t }, ...o.b] : [...o.b] };
    lugares.push(e); mete(rej, e, e.lote || [c]);
  }
}
for (const e of lugares) cuenta(e.cls + ': lugares');

// ---------- lo que ya hay: casas, árboles, veredas ----------
const zonas = new Set();
for (const e of lugares) for (const [a, b] of [[0, 0], [-250, -250], [250, -250], [-250, 250], [250, 250]]) if (hay.has(zonaDe(e.c[0] + a, e.c[1] + b))) zonas.add(zonaDe(e.c[0] + a, e.c[1] + b));
const casas = new Map(), arboles = new Map();
for (const k of zonas) {
  const f = path.join(huella, k + '.casas.f64');
  if (fs.existsSync(f)) {
    const b = fs.readFileSync(f), c = new Float64Array(b.buffer, b.byteOffset, b.length / 8);
    for (let i = 0; i < c.length; i += 5) { const h = casaDe(c, i); if (h) mete(casas, h, h.p); }
  }
  if (J.conjuntos) await J.conjuntos.asegura(k);
  if (indice.zonas.includes(k)) await veredas._lee(zlib.gunzipSync(fs.readFileSync(path.join(VD, k + '.bin'))).buffer, k);
}
const conj = new Map();
for (const e of J.conjuntos?.ed || []) { const p = rect(e.x, e.z, Math.atan2(-Math.sin(e.rumbo), Math.cos(e.rumbo)), e.largo / 2, e.ancho / 2); mete(conj, { p }, p); }
// bencineras, techos y copas (ya los dibuja servicentros.js) y canchas (canchas.js)
const otros = new Map(), pistas = new Map();
{ const B = leer('tools/lugares/bencineras.json.gz'); for (const o of [...B.techo, ...B.bencinera]) { const p = abierto(o.p); if (p.length >= 3 && (o.t?.building || o.t?.amenity === 'fuel') && Math.abs(area(p)) < 20000) mete(otros, { p }, p); } }
{ const C = leer('tools/lugares/canchas.json.gz'); for (const o of [...C.cancha, ...C.juegos, ...C.piscina]) { const p = abierto(o.p); if (p.length >= 3 && Math.abs(area(p)) < 30000) mete(pistas, { p }, p); } }
// lo hecho a mano
const aX = (lon) => (lon - manifest.core.west) * manifest.mPerDegLon, aZ = (lat) => (manifest.core.north - lat) * manifest.mPerDegLat;
const { HITOS } = await import(pathToFileURL(path.join(repo, 'src/city.js')).href);
const { EDIFICIOS } = await import(pathToFileURL(path.join(repo, 'src/pueblos.js')).href);
const aMano = [
  ...HITOS.map((h) => [aX(h.lon), aZ(h.lat), h.id === 'estadio' ? 300 : 90]),
  ...EDIFICIOS.filter((h) => !h.hito).map((h) => [aX(h.lon), aZ(h.lat), 25]),
  [aX(-70.5936), aZ(-33.4545), 130], [aX(-70.5752), aZ(-33.6095), 110], [aX(-70.3527), aZ(-33.6400), 100], // plazas de Ñuñoa, Puente Alto y San José
];

const calzada = (x, z, m = 0) => calles.pisa(x, z, m);
const vereda = (x, z) => !!veredas.en(x, z);
const torre = (x, z) => city.solidos.techo(x, z, 1e5) > -1e9;
const enConj = (x, z) => { for (const c of cerca(conj, x, z)) if (dentro(c.p, x, z)) return true; return false; };
const quitadas = new Set(), puestos = new Map();
const nuestroEn = (x, z, salvo) => { for (const b of cerca(puestos, x, z)) if (b !== salvo && dentro(b.p, x, z)) return b; return null; };
const casaEn = (x, z, m = 0) => { for (const h of cerca(casas, x, z, m)) if (!quitadas.has(h) && enCasa(h, x, z, m)) return h; return null; };

function sobreElBorde(p, paso, f) {
  for (let i = 0; i < p.length; i++) {
    const [ax, az] = p[i], [bx, bz] = p[(i + 1) % p.length], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / paso));
    for (let k = 0; k < n; k++) if (f(ax + (bx - ax) * k / n, az + (bz - az) * k / n)) return true;
  }
  return false;
}

// ¿Sirve este contorno? Devuelve por qué no, o null.
function descarta(p) {
  const A = Math.abs(area(p));
  if (A < 25) return 'contorno de menos de 25 m²';
  if (A > 60000) return 'contorno de más de 6 ha';
  const c = centro(p);
  if (urban && urban.dentro(c[0], c[1])) return 'en el centro (lo dibuja urban.js)';
  if (cuadra && cuadra.tapa(c[0], c[1])) return 'en una cuadra modelada a mano';
  if (aMano.some(([x, z, r]) => Math.hypot(c[0] - x, c[1] - z) < r)) return 'en un hito o plaza hecho a mano';
  const m = muestras(p, A > 2500 ? 3 : A > 400 ? 1.5 : 0.8), parte = (f) => m.filter(([x, z]) => f(x, z)).length / m.length;
  if (parte(torre) > 0.25) return 'ya es una torre (city.js)';
  if (parte(enConj) > 0.15) return 'edificio de una villa (conjuntos.js)';
  if (parte((x, z) => [...cerca(otros, x, z)].some((o) => dentro(o.p, x, z))) > 0.2) return 'bencinera o techo abierto (servicentros.js)';
  if (parte((x, z) => [...cerca(pistas, x, z)].some((o) => dentro(o.p, x, z))) > 0.15) return 'encima de una cancha o piscina';
  if (muestras(p, 0.5).filter(([x, z]) => !!nuestroEn(x, z)).length * 0.25 > 0.6) return 'contorno ya ocupado';
  { // y al revés: lo ya puesto metido dentro de este
    const [x0, z0, x1, z1] = caja4(p), vecinos = new Set();
    for (let x = x0; x < x1 + REJ; x += REJ) for (let z = z0; z < z1 + REJ; z += REJ) for (const b of cerca(puestos, x, z)) vecinos.add(b);
    for (const b of vecinos) { const q = caja4(b.p); if (q[0] < x1 && q[2] > x0 && q[1] < z1 && q[3] > z0 && (b.m ||= muestras(b.p, 0.5)).filter(([x, z]) => dentro(p, x, z)).length * 0.25 > 0.6) return 'contorno ya ocupado'; }
  }
  if (sobreElBorde(p, 0.5, (x, z) => calzada(x, z, 0.05))) return 'sobre la calzada';
  if (parte(calzada) > 0.02) return 'sobre la calzada';
  if (parte(vereda) > 0.12) return 'sobre la vereda';
  return null;
}

// Las casas que una planta tapa: su centro cae dentro, o la planta se come un quinto o más de ellas.
function tapadas(p) {
  const [cx, cz] = centro(p), r = Math.max(...p.map((q) => Math.hypot(q[0] - cx, q[1] - cz))), out = [];
  for (const h of cerca(casas, cx, cz, r + 30)) {
    if (quitadas.has(h) || Math.hypot(h.x - cx, h.z - cz) > r + Math.hypot(h.hl, h.ha)) continue;
    let en = 0, n = 0;
    for (let a = -0.9; a <= 0.91; a += 0.2) for (let b = -0.9; b <= 0.91; b += 0.2, n++) { const lx = a * h.hl, lz = b * h.ha; if (dentro(p, h.x + h.co * lx + h.si * lz, h.z - h.si * lx + h.co * lz)) en++; }
    if (dentro(p, h.x, h.z) || en / n >= 0.18) out.push(h);
  }
  return out;
}

// ---------- contornos de cada lugar ----------
const MINIMO = { colegio: 90, templo: 40, bomberos: 80, policia: 60, salud: 90, tienda: 300, publico: 60, universidad: 100, deporte: 250 };
const generico = (t) => !t.building || ['yes', 'no', 'public', 'civic'].includes(t.building);
const AJENO = /^(apartments|house|residential|detached|roof|garage|garages|shed|carport)$/;
function contornos(e) {
  const M = MINIMO[e.cls], A = (b) => Math.abs(area(b.p));
  const vistos = new Set(), l = e.edificios.filter((b) => b.p.length >= 3 && b.t.building !== 'roof' && !vistos.has(b.id) && vistos.add(b.id));
  if (e.punto) {
    // el edificio que contiene al punto, si es del tamaño de la institución y no parece de otra cosa
    const tope = { colegio: 3000, templo: 2500, bomberos: 1500, policia: 1500, salud: 2500, tienda: 12000, publico: 1500, universidad: 4000, deporte: 6000 }[e.cls];
    if (e.cls === 'salud' && !['clinic', 'hospital'].includes(e.t.amenity)) return [];
    if (e.cls === 'tienda' && e.t.shop === 'mall') return [];
    const q = l.filter((b) => A(b) <= tope && (e.cls === 'templo' || !AJENO.test(b.t.building || '')) && (e.cls !== 'tienda' || A(b) >= M) && (parseInt(b.t['building:levels']) || 1) <= (e.cls === 'salud' || e.cls === 'universidad' ? 12 : 4));
    if (q.length) return q.slice(0, 1);
  } else if (l.length) return l.filter((b) => A(b) >= 25 && (!AJENO.test(b.t.building || '') || b.t.building === 'house'));
  // sin contorno: la construcción que el juego ya tiene ahí, si es claramente la de la institución
  // los colegios, solo si la construcción tiene 400 m² o más: en una casa se parece más la casa con su letrero (poda_equip.mjs)
  const comoContorno = (h) => (e.cls === 'colegio' && h.hl * h.ha * 4 < 400 ? [] : [{ id: e.id, p: h.p, t: {}, casa: true }]);
  if (e.lote) {
    const q = [...cerca(casas, e.c[0], e.c[1], 150)].filter((h) => !quitadas.has(h) && dentro(e.lote, h.x, h.z)).sort((a, b) => b.hl * b.ha - a.hl * a.ha);
    return q.length && q[0].hl * q[0].ha * 4 >= Math.max(M, 120) && (q.length < 2 || q[0].hl * q[0].ha > 2 * q[1].hl * q[1].ha) ? comoContorno(q[0]) : [];
  }
  if (e.cls === 'salud' && !['clinic', 'hospital'].includes(e.t.amenity)) return [];
  if (e.cls === 'tienda' || e.cls === 'universidad') return [];
  // Un punto suelto no dice cuál es su terreno: se usa la construcción que lo contiene solo si su tamaño es de lo que dice ser.
  const h = casaEn(e.c[0], e.c[1], 1.5), piso = { colegio: tipo(e) === 1 ? 70 : 220, templo: 40, bomberos: 100, policia: 90, salud: 150, publico: 60, deporte: 250 }[e.cls];
  return h && h.hl * h.ha * 4 >= piso && h.hl * h.ha * 4 < 1200 ? comoContorno(h) : [];
}

// ---------- calle y frente ----------
function calle(x, z, max = 80) {
  const s = calles.nearest(x, z, max); if (!s) return null;
  return { d: s.d, px: x - s.px, pz: z - s.pz, tx: s.tx, tz: s.tz, hw: s.hw };
}
const signo = (p) => (area(p) > 0 ? 1 : -1);
const normal = (p, i, s = signo(p)) => { const [ax, az] = p[i], [bx, bz] = p[(i + 1) % p.length], L = Math.hypot(bx - ax, bz - az) || 1; return [((bz - az) / L) * s, (-(bx - ax) / L) * s, L]; };
// El lado del contorno que da a la calle: largo, mirando hacia ella y sin otro edificio delante.
function frente(p, propio) {
  let mejor = -1, m = -1e9, dist = 40;
  const s = signo(p);
  for (let i = 0; i < p.length; i++) {
    const [nx, nz, L] = normal(p, i, s); if (L < 2.5) continue;
    const x = (p[i][0] + p[(i + 1) % p.length][0]) / 2, z = (p[i][1] + p[(i + 1) % p.length][1]) / 2, c = calle(x + nx * 2, z + nz * 2);
    let mira = 0, d = 60;
    if (c) { const dx = c.px - (x + nx * 2), dz = c.pz - (z + nz * 2), l = Math.hypot(dx, dz) || 1; mira = (dx * nx + dz * nz) / l; d = c.d; }
    let tapado = 0;
    for (let t = 1.5; t <= Math.min(10, d); t += 1.5) if (nuestroEn(x + nx * t, z + nz * t, propio) || casaEn(x + nx * t, z + nz * t)) { tapado = 1; break; }
    const v = mira * 30 - d * 0.6 + Math.min(L, 30) * 0.5 - tapado * 25;
    if (v > m) { m = v; mejor = i; dist = c ? Math.max(0, c.d - c.hw) : 40; }
  }
  return { i: Math.max(0, mejor), v: m, dist };
}

// ---------- altura, tipo y marca ----------
const niveles = (t) => { const n = parseInt(t['building:levels']); return n >= 1 && n <= 30 ? n : 0; };
const altura = (t) => { const h = parseFloat(t.height); return h >= 2.4 && h <= 90 ? h : 0; };
function tipo(e) {
  const t = e.t, n = e.n;
  if (e.cls === 'templo') {
    const d = `${t.denomination || ''} ${t.religion || ''}`;
    if (/mormon/.test(d) || /santos de los ultim/.test(n)) return 2;
    if (/jehovah/.test(d) || /testigos de jehova|salon del reino/.test(n)) return 3;
    if (/jewish|muslim|buddhist|hindu|shinto|bahai|mapuche/.test(t.religion || '')) return 4;
    if (/catholic|catolica/.test(d) || /parroquia|capilla|santuario|basilica|catedral/.test(n)) return 1;
    return 0;
  }
  if (e.cls === 'colegio') return t.amenity === 'kindergarten' || /jardin|sala cuna/.test(n) ? 1 : 0;
  if (e.cls === 'salud') return t.amenity === 'hospital' || t.healthcare === 'hospital' || (/hospital|clinica/.test(n) && !/veterinari|dental/.test(n)) ? 1 : 0;
  if (e.cls === 'tienda') return t.shop === 'mall' ? 1 : t.shop === 'doityourself' || t.shop === 'hardware' || t.shop === 'wholesale' ? 2 : t.shop === 'department_store' ? 3 : 0;
  if (e.cls === 'publico') return t.amenity === 'community_centre' ? 1 : t.amenity === 'marketplace' || t.shop === 'marketplace' ? 2 : /library|theatre|cinema|arts_centre/.test(t.amenity || '') ? 3 : 0;
  if (e.cls === 'deporte') return t.leisure === 'stadium' ? 1 : 0;
  return 0;
}
export const MARCAS = ['', 'lider', 'santa isabel', 'unimarc', 'tottus', 'jumbo', 'sodimac', 'easy', 'falabella', 'paris', 'ripley', 'ekono', 'acuenta'];
const marca = (e) => { const s = limpio(`${e.t.brand || ''} ${e.t.name || ''}`); const i = MARCAS.findIndex((m) => m && s.includes(m)); return Math.max(0, i); };
function alto(e, b, tp) {
  const h = altura(b.t) || altura(e.t), n = niveles(b.t) || (e.edificios.length <= 1 ? niveles(e.t) : 0), A = Math.abs(area(b.p)), r = azar(b.p[0][0], b.p[0][1], 31);
  const de = (pisos, por, extra = 0.4) => [h || pisos * por + extra, pisos];
  switch (e.cls) {
    case 'colegio': return tp === 1 ? de(n || 1, 3.1) : de(n || (A < 120 ? 1 : A < 300 ? (r < 0.5 ? 1 : 2) : r < 0.7 ? 2 : r < 0.95 ? 3 : 4), 3.1);
    case 'templo': return tp === 2 ? [h || 5.2, 1] : tp === 3 ? [h || 3.6, 1] : tp === 1 ? [h || (A > 500 ? 8 : A > 200 ? 6 : 4.2), n || 1] : [h || (A > 250 ? 4.6 : 3.4), n || 1];
    case 'bomberos': return de(n || 2, 3.1, 0.9);
    case 'policia': return de(n || (A < 200 ? 1 : 2), 3.1);
    case 'salud': return tp === 1 ? de(n || (A > 1500 ? 4 : A > 400 ? 3 : 2), 3.4, 0.8) : de(n || (A > 700 && r < 0.6 ? 2 : 1), 3.3, 0.6);
    case 'tienda': return tp === 1 ? [h || (n ? n * 4.5 + 1 : A > 8000 ? 15 : 12), n || 3] : tp === 3 ? [h || (n ? n * 4.5 + 1 : 13), n || 3] : [h || (n > 1 ? n * 4 + 2 : A > 2500 ? 9 : A > 900 ? 7.5 : 5.5), n || 1];
    case 'publico': return tp === 2 ? [h || 5.5, 1] : tp === 1 ? [h || 3.4, n || 1] : de(n || (A > 500 ? 2 : 1), 3.5, 0.6);
    case 'universidad': return de(n || (A < 200 ? 2 : r < 0.5 ? 3 : 4), 3.4, 0.6);
    default: return [h || (A > 1500 ? 10 : 7.5), n || 1];
  }
}

// ---------- entrada, mástil, tótem, reja ----------
const enMano = (x, z) => aMano.some(([a, b, r]) => Math.hypot(x - a, z - b) < r);
// ¿Se puede parar algo de radio r en (x, z)? Fuera de la calzada y de todo edificio.
const libre = (x, z, r = 0.3, enVereda = false) => !calzada(x, z, r + 0.15) && (enVereda || !vereda(x, z)) && !casaEn(x, z, r) && !torre(x, z) && !enConj(x, z) && !enMano(x, z)
  && ![[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].some(([a, b]) => nuestroEn(x + a, z + b) || [...cerca(pistas, x + a, z + b)].some((o) => dentro(o.p, x + a, z + b)));

// Tramos libres de la recta a→b: [[x0, z0, x1, z1]], cortada donde pisa calzada, vereda o un edificio.
function tramosLibres(a, b) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 0.5)), P = (k) => [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n], out = [];
  let ini = null;
  for (let k = 0; k <= n; k++) {
    const q = P(k), ok = libre(q[0], q[1], 0.05);
    if (ok && ini === null) ini = k;
    if (ini !== null && (!ok || k === n)) { const fin = ok ? k : k - 1; if ((fin - ini) * L / n >= 2) out.push([...P(ini), ...P(fin)]); ini = null; }
  }
  return out;
}
// La reja del terreno: los lados del recinto que dan a una calle, metidos hasta salir de la vereda.
function rejaDelTerreno(lote) {
  const s = signo(lote), out = [];
  let largo = 0;
  for (let i = 0; i < lote.length && largo < 320; i++) {
    const [nx, nz, L] = normal(lote, i, s); if (L < 2.5) continue;
    const a = lote[i], b = lote[(i + 1) % lote.length], x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, c = calle(x, z, 40);
    if (!c || c.d - c.hw > 11) continue;
    const dx = c.px - x, dz = c.pz - z, l = Math.hypot(dx, dz) || 1;
    if (c.d > 0.5 && (dx * nx + dz * nz) / l < 0.6) continue;
    for (const adentro of [0.15, 0.8, 1.6, 2.6, 3.8]) {
      const t = tramosLibres([a[0] - nx * adentro, a[1] - nz * adentro], [b[0] - nx * adentro, b[1] - nz * adentro]);
      const total = t.reduce((q, r) => q + Math.hypot(r[2] - r[0], r[3] - r[1]), 0);
      if (total > L * 0.6) { out.push(...t); largo += total; break; }
    }
  }
  return out;
}

const CON_REJA = new Set(['colegio', 'templo', 'policia', 'salud', 'bomberos', 'publico']);
function extras(e, tp, main, F) {
  const p = main.p, [nx, nz, L] = normal(p, F.i), a = p[F.i], b = p[(F.i + 1) % p.length], mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, ux = -nz, uz = nx, x = {};
  const busca = (lejos, lados, r, enVereda) => { for (const d of lejos) for (const s of lados) { const px = mx + nx * d + ux * s, pz = mz + nz * d + uz * s; if (libre(px, pz, r, enVereda)) return [px, pz]; } return null; };
  const banderas = e.cls === 'bomberos' ? 3 : e.cls === 'colegio' || e.cls === 'policia' || (e.cls === 'publico' && tp === 0) ? 1 : 0;
  if (banderas) {
    const m = [];
    // al costado del frente: delante tapaban el letrero
    for (const s of [L / 2 + 0.8, -L / 2 - 0.8, L / 2 - 0.3, -L / 2 + 0.3, L / 2 + 2.6, -L / 2 - 2.6, L * 0.3, -L * 0.3]) {
      if (m.length >= banderas) break;
      const q = busca([2.2, 1.4, 3.5, 0.8], [s, s + 1.2], 0.15);
      if (q && !m.some((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) < 1.4)) m.push(q);
    }
    if (m.length) x.m = m;
  }
  if (e.cls === 'tienda') { // tótem junto a la calle
    const s = [L * 0.45, -L * 0.45, L * 0.2, -L * 0.2, 0], lejos = [];
    for (let d = Math.min(45, F.dist - 0.6); d >= 2; d -= 1) lejos.push(d);
    const q = busca(lejos, s, 1.1);
    if (q) x.t = [q[0], q[1], Math.atan2(nz, nx)];
  }
  if (e.cls === 'bomberos') { const q = traseraLibre(p, F.i, 1.6); if (q) x.a = q; }
  if (e.cls === 'templo' && tp === 2) { // el pináculo de los mormones, al costado del frente
    const q = busca([1.5, 2.5, 0.9, 4, 6], [L / 2 + 1.5, -L / 2 - 1.5, L / 2, -L / 2, 3, -3], 0.8);
    x.s = q || [mx - nx * 2, mz - nz * 2]; // sin sitio al costado, va sobre el techo
  }
  const reja = CON_REJA.has(e.cls) && !(e.cls === 'templo' && tp === 1) && !(e.cls === 'publico' && tp === 2) && !(e.cls === 'salud' && tp === 1) && e.cls !== 'bomberos';
  if (reja) {
    let r = e.lote ? rejaDelTerreno(e.lote) : [];
    const delante = (x, z) => { const v = (x - mx) * nx + (z - mz) * nz; return v > -1 && v < 15 && Math.abs((x - mx) * nz - (z - mz) * nx) < L / 2; };
    if (!r.some((s) => delante((s[0] + s[2]) / 2, (s[1] + s[3]) / 2)) && F.dist >= 2.2 && F.dist < 30) { // sin reja del recinto al frente: delante de la fachada
      const d = Math.min(3, F.dist - 0.5), h = L / 2 + 1.5;
      r = [...tramosLibres([mx + nx * d - ux * h, mz + nz * d - uz * h], [mx + nx * d + ux * h, mz + nz * d + uz * h]), ...r];
    }
    if (r.length) x.r = r.slice(0, 24);
  }
  return x;
}
function traseraLibre(p, i, r) {
  const [nx, nz] = normal(p, i), c = centro(p);
  for (let d = 2; d < 30; d += 1) for (const s of [0, 4, -4, 8, -8]) { const x = c[0] - nx * d - nz * s, z = c[1] - nz * d + nx * s; if (libre(x, z, r)) return [x, z]; }
  return null;
}

// ---------- poner ----------
const salida = new Map(), Zo = (k) => { let z = salida.get(k); if (!z) salida.set(k, (z = { o: [], q: [] })); return z; };
const listos = [];
// Primero los que traen su edificio dibujado (un templo dentro de un colegio es del templo), después los recintos y los puntos.
const orden = lugares.map((e) => ({ e, r: e.punto ? 2 : e.lote ? 1 : 0 })).sort((a, b) => a.r - b.r || CLASES.indexOf(a.e.cls) - CLASES.indexOf(b.e.cls));
for (const { e } of orden) {
  const cand = contornos(e);
  if (!cand.length) { cuenta(e.cls + ': sin contorno (queda como estaba)'); continue; }
  const tp = tipo(e), bien = [];
  let razon = '';
  for (const b of cand.sort((a, c) => Math.abs(area(c.p)) - Math.abs(area(a.p))).slice(0, 40)) {
    if (area(b.p) < 0) b.p = b.p.slice().reverse(); // todos en el mismo sentido
    const p = b.p.filter((q, i) => { const s = b.p[(i + b.p.length - 1) % b.p.length]; return Math.hypot(q[0] - s[0], q[1] - s[1]) > 0.35; });
    if (p.length < 3) continue;
    const no = descarta(p);
    if (no) { razon ||= no; cuenta('contornos fuera: ' + no); continue; }
    const q = { ...b, p }; bien.push(q); mete(puestos, q, p);
  }
  if (cand.some((b) => !b.casa) && !/torre|villa|centro|a mano/.test(bien.length ? '' : razon)) { cuenta('con contorno OSM (meta 2)'); if (bien.some((b) => !b.casa)) cuenta('con contorno OSM y edificio (meta 2)'); }
  if (!bien.length) { cuenta(e.cls + ': no se puede (' + (razon || 'contorno malo') + ')'); e.imposible = razon; continue; }
  // el principal: grande y cerca de la calle
  let main = null, m = -1e9, F = null;
  for (const b of bien) {
    const f = frente(b.p, b), v = Math.sqrt(Math.abs(area(b.p))) + f.v * 0.6;
    b.f = f; if (v > m) { m = v; main = b; F = f; }
  }
  const x = extras(e, tp, main, F);
  // el nombre de OSM, abreviado y cortado en una palabra si no cabe
  let nombre = (e.t.name || '').trim().replace(/( del)? Cuerpo de Bomberos( de)?/i, ' Bomberos').replace(/\s+/g, ' ');
  if (nombre.length > 48) nombre = nombre.slice(0, 49).replace(/[\s,(-]+\S*$/, '');
  for (const b of bien) {
    const [H, pisos] = alto(e, b, tp), c = centro(b.p);
    const baja = tapadas(b.p); for (const h of baja) quitadas.add(h);
    const o = { cls: CLASES.indexOf(e.cls), tp, H, pisos, marca: e.cls === 'tienda' ? marca(e) : 0, main: b === main, f: b.f.i, p: b.p, n: b === main ? nombre : '', x: b === main ? x : {}, casas: baja.length };
    const k = zonaDe(c[0], c[1]); Zo(k).o.push(o); for (const h of baja) Zo(k).q.push([Math.round(h.x * 16), Math.round(h.z * 16)]);
  }
  listos.push({ e, tp, main, F, n: bien.length, x, casas: bien.some((b) => b.casa) });
  cuenta(e.cls + ': con edificio propio'); if (main.casa) cuenta(e.cls + ': sobre la casa que ya había (sin contorno OSM)');
}

// ---------- archivos ----------
const out = path.join(repo, 'data/equip');
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
let bytes = 0;
for (const [k, z] of [...salida].sort()) {
  const [i, j] = k.split('_').map(Number), x0 = i * Z, z0 = j * Z, X = (x) => Math.round((x - x0) * 10), Y = (v) => Math.round((v - z0) * 10);
  const o = z.o.map((o) => {
    const p = []; let ax = 0, az = 0; for (const q of o.p) { const a = X(q[0]), b = Y(q[1]); p.push(a - ax, b - az); ax = a; az = b; }
    const e = {};
    if (o.x.m) e.m = o.x.m.flatMap(([a, b]) => [X(a), Y(b)]);
    if (o.x.t) e.t = [X(o.x.t[0]), Y(o.x.t[1]), Math.round(o.x.t[2] * 100)];
    if (o.x.a) e.a = [X(o.x.a[0]), Y(o.x.a[1])];
    if (o.x.s) e.s = [X(o.x.s[0]), Y(o.x.s[1])];
    if (o.x.r) e.r = o.x.r.flatMap(([a, b, c, d]) => [X(a), Y(b), X(c), Y(d)]);
    const r = [o.cls * 16 + o.tp, Math.round(o.H * 10), o.pisos, o.marca * 2 + (o.main ? 1 : 0), o.f, p];
    if (o.n || Object.keys(e).length) r.push(o.n); if (Object.keys(e).length) r.push(e);
    return r;
  });
  const q = []; const vistos = z.q.map(([a, b]) => [a - x0 * 16, b - z0 * 16]).sort((a, b) => a[0] - b[0] || a[1] - b[1]); let ua = 0; for (const [a, b] of vistos) { q.push(a - ua, b); ua = a; }
  const b = zlib.gzipSync(JSON.stringify({ o, q }), { level: 9 }); bytes += b.length;
  fs.writeFileSync(path.join(out, k + '.bin'), b);
}
fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify([...salida.keys()].sort()));
CUENTA['edificios dibujados'] = [...salida.values()].reduce((a, z) => a + z.o.length, 0);
CUENTA['casas que dejan de dibujarse'] = quitadas.size;
CUENTA['zonas con datos'] = salida.size;
CUENTA['KB comprimidos'] = Math.round((bytes + fs.statSync(path.join(out, 'index.json')).size) / 1024);
console.log(Object.entries(CUENTA).sort().map(([k, v]) => `${k}: ${v}`).join('\n'));
if (resumen) fs.writeFileSync(resumen, JSON.stringify({ cuenta: CUENTA, lugares: listos.map(({ e, tp, main, F, n, x }) => ({ cls: e.cls, tp, id: e.id, n: e.t.name || '', t: e.t, c: centro(main.p), p: main.p, f: F.i, dist: F.dist, edificios: n, casa: !!main.casa, lote: !!e.lote, reja: x.r?.length || 0 })) }));
process.exit(0);

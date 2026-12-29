// data/monumentos/<zona>.bin desde tools/monumentos/osm.json.gz (© colaboradores de OpenStreetMap, ODbL): junta los repetidos,
// deja fuera lo que ya está hecho a mano y corre lo justo lo que cae sobre calzada, casa u otra cosa. Desde la raíz:
//   node tools/huella/dorada.mjs . antes.json --datos <carpeta>     (casas y cierros finales del juego)
//   node tools/monumentos/genera.mjs . <carpeta> [resumen.json]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { obstaculos, Rejilla } from '../lugares/obstaculos.mjs';
import { montar } from '../huella/arnes.mjs';
import * as F from '../../src/monumentos_datos.js';
import { leer as leerCanchas, dentro as enCanchaDe, CANCHA, PISCINA } from '../../src/canchas_datos.js';
import { CUADRAS } from '../../src/cuadras_datos.js';

const [repo, huella] = process.argv.slice(2, 4).map((p) => path.resolve(p)), resumen = process.argv[4];
const O = await obstaculos(repo, huella);
const J = await montar({ repo });
const U = J.urban, D = path.join(repo, 'data');
const osm = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(repo, 'tools/monumentos/osm.json.gz'))));
const cuenta = {}, suma = (c, k) => { const q = (cuenta[F.NOMBRES[c] ?? c] ||= {}); q[k] = (q[k] || 0) + 1; };
const omitidos = {}, omite = (k) => (omitidos[k] = (omitidos[k] || 0) + 1);

// ---------- clasificar ----------
const centro = (p) => (p.length === 1 ? p[0] : (([x, z, n]) => [x / n, z / n])(p.slice(0, -1).reduce((s, q) => [s[0] + q[0], s[1] + q[1], s[2] + 1], [0, 0, 0])));
const areaDe = (p) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return Math.abs(a) / 2; };
const num = (s) => { const v = parseFloat(String(s ?? '').replace(',', '.')); return v > 0 ? v : 0; };
const sin = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function silueta(nombre, x, z) {
  const n = sin(nombre);
  if (/virgen|inmaculada|nuestra senora|senora del|la dolorosa|lourdes|santa maria|maria auxiliadora/.test(n)) return F.VIRGEN;
  // las ecuestres que se conocen de Santiago (supuesto a partir del nombre)
  if (/ecuestre|a caballo/.test(n) || /pedro de valdivia|baquedano|libertador general san martin|general jose de san martin/.test(n) || (/bernardo o'higgins/.test(n) && x > 13550 && x < 13700 && z > 43820 && z < 43900)) return F.ECUESTRE;
  if (/(^| )(san|santo|fray|papa|padre|cardenal|monsenor|arzobispo|obispo|cristo|jesus|apostol|arcangel|angel|beato|don bosco)( |$)|alberto hurtado|crescente errazuriz/.test(n)) return F.RELIGIOSO;
  if (/mistral|mujer|madre|santa |laura|teresa|dona |diosa|diana|justicia|republica|gloria|victoria|libertad|ines de suarez|beata|maternidad|nina /.test(n)) return F.FEMENINA;
  if (/andres bello|barros arana|lastarria|neruda|huidobro|dario|rodo|marti|henriquez|gibran|pensador/.test(n)) return F.azar(x, z, 5) < 0.3 ? F.SENTADO : F.LIBRO;
  const r = F.azar(x, z, 5);
  return r < 0.58 ? F.CAPA : r < 0.9 ? F.LIBRO : F.SENTADO;
}
function material(t, sil, x, z) {
  const m = sin(t.material);
  if (/bronze|bronce|copper|cobre|brass|metal|iron|steel/.test(m)) return F.BRONCE;
  if (/marble|marmol/.test(m)) return F.MARMOL;
  if (/concrete/.test(m)) return sil === F.VIRGEN ? F.BLANCA : F.GRANITO;
  if (/stone|granite|limestone|granito|piedra/.test(m)) return F.GRANITO;
  return sil === F.VIRGEN || (sil === F.RELIGIOSO && F.azar(x, z, 6) < 0.3) ? F.BLANCA : F.BRONCE;
}
function matEscultura(t, x, z) {
  const m = sin(t.material), r = F.azar(x, z, 7);
  if (/marble|stone|limestone|granite|piedra|dry/.test(m)) return F.E_PIEDRA;
  if (/concrete/.test(m)) return F.E_HORMIGON;
  if (/bronze|copper|cobre|brass/.test(m)) return F.E_BRONCE;
  if (/corten|wood|greda|ceramic/.test(m)) return F.E_CORTEN;
  if (/steel|iron|metal/.test(m)) return r < 0.45 ? F.E_CORTEN : r < 0.65 ? F.E_ROJO : r < 0.8 ? F.E_AZUL : r < 0.9 ? F.E_AMARILLO : F.E_HORMIGON;
  return [F.E_PIEDRA, F.E_CORTEN, F.E_CORTEN, F.E_HORMIGON, F.E_ROJO, F.E_AZUL, F.E_AMARILLO][Math.floor(r * 7)];
}

const COSAS = [];
function nueva(c, e, extra = {}) {
  const [x, z] = centro(e.p), t = e.t || {};
  const nombre = String(t.name || '').replace(/\s+/g, ' ').trim().slice(0, 64);
  const o = { c, x, z, x0: x, z0: z, v: 0, alto: 0, e: 0, nombre, p: null, t, poli: e.p.length > 3 ? e.p.slice(0, -1) : null, id: e.id, ...extra };
  COSAS.push(o); return o;
}
function estatuaria(c, e) {
  const [x, z] = centro(e.p), t = e.t, nombre = t.name || '', h = num(t.height);
  if (c === F.ESTATUA) { const s = silueta(nombre, x, z); return nueva(c, e, { v: s + 16 * material(t, s, x, z), alto: Math.min(14, h) }); }
  if (c === F.BUSTO) return nueva(c, e, { v: 16 * material(t, -1, x, z) });
  if (c === F.ESCULTURA) return nueva(c, e, { v: Math.floor(F.azar(x, z, 8) * 8) + 16 * matEscultura(t, x, z), alto: h ? Math.max(0.8, Math.min(12, h)) : +(1.8 + 2.8 * F.azar(x, z, 9)).toFixed(1) });
  if (c === F.OBELISCO) return nueva(c, e, { alto: h ? Math.max(2, Math.min(24, h)) : +(3.5 + 3.5 * F.azar(x, z, 9)).toFixed(1) });
  if (c === F.CRUZ) return nueva(c, e, { v: /iron|steel|metal|wood/.test(t.material || '') ? 1 : 0, alto: h ? Math.max(1, Math.min(24, h)) : e.clase === 'cross' ? +(3.5 + 2 * F.azar(x, z, 9)).toFixed(1) : 1.9 });
  if (c === F.CANON) return nueva(c, e, { v: F.azar(x, z, 9) < 0.5 ? 0 : 1 });
  if (c === F.GHOST || c === F.ANIMITA) return nueva(c, e, { nombre: '' }); // sin nombres de personas
  return nueva(c, e, { alto: c === F.PIEDRA ? Math.min(3, h) : 0 });
}
function porNombre(nombre, def) {
  const n = sin(nombre);
  return /busto/.test(n) ? F.BUSTO : /^estatua|^virgen|^cristo/.test(n) ? F.ESTATUA : /obelisco/.test(n) ? F.OBELISCO : /animita/.test(n) ? F.ANIMITA : /^cruz/.test(n) ? F.CRUZ : /monolito|piedra/.test(n) ? F.PIEDRA : /placa/.test(n) ? F.PLACA : /memorial|muro|memoria/.test(n) ? F.MURO : def;
}
const SUELTAS = new Set(['mural', 'graffiti', 'mosaic', 'painting', 'mural_painting', 'azulejo']);
const MEM = { statue: F.ESTATUA, bust: F.BUSTO, sculpture: F.ESCULTURA, plaque: F.PLACA, stone: F.PIEDRA, stele: F.PIEDRA, ghost_bike: F.GHOST, war_memorial: F.MURO, obelisk: F.OBELISCO, cannon: F.CANON, cenotaph: F.MURO, peace_pole: F.PIEDRA, monolito: F.PIEDRA };
const osmde = (k) => (osm[k] || []).map((e) => ({ ...e, clase: k }));

// Orden: primero lo que más dice sobre la forma (al juntar repetidos se queda el primero).
for (const e of osmde('arte')) {
  const t = e.t, a = t.artwork_type;
  if (SUELTAS.has(a) || t.memorial === 'mosaic') { omite('mural, rayado o mosaico'); continue; }
  const c = MEM[t.memorial] ?? (a === 'statue' ? F.ESTATUA : a === 'bust' ? F.BUSTO : a === 'relief' ? F.MURO : a === 'sculpture' || a === 'installation' || a === 'land_art' ? F.ESCULTURA : porNombre(t.name, /^monumento a/.test(sin(t.name)) ? F.ESTATUA : F.ESCULTURA));
  estatuaria(c, e);
}
for (const k of ['memorial', 'monument']) for (const e of osmde(k)) {
  const t = e.t;
  if (t.building && t.building !== 'no') { omite('monumento que es un edificio'); continue; }
  if (t.memorial === 'mosaic') { omite('mural, rayado o mosaico'); continue; }
  estatuaria(MEM[t.memorial] ?? (SUELTAS.has(t.artwork_type) ? F.MURO : porNombre(t.name, k === 'memorial' ? F.PIEDRA : F.MURO)), e);
}
for (const e of osmde('obelisk')) estatuaria(F.OBELISCO, e);
for (const k of ['cross', 'wayside_cross']) for (const e of osmde(k)) estatuaria(F.CRUZ, e);
for (const e of osmde('cannon')) estatuaria(F.CANON, e);
for (const e of osmde('wayside_shrine')) {
  const n = sin(e.t.name);
  if (/virgen|gruta|lourdes|senora|laura vicuna|ermita/.test(n)) { const [x, z] = centro(e.p); nueva(F.ESTATUA, e, { v: F.VIRGEN + 16 * F.BLANCA }); void x; void z; }
  else estatuaria(F.ANIMITA, e);
}
for (const e of osmde('ruins')) omite('ruinas');
for (const e of osmde('fountain')) {
  const t = e.t, poli = e.p.length > 3;
  if (!poli && t.drinking_water === 'yes' && !t.fountain) { nueva(F.BEBEDERO, e, { nombre: '' }); continue; }
  const [x, z] = centro(e.p);
  nueva(F.PILETA, e, { v: (F.azar(x, z, 10) < 0.3 ? 1 : 0) | (F.azar(x, z, 11) < 0.25 ? 2 : 0) | (F.azar(x, z, 12) < 0.5 ? 4 : 0), e: Math.round(10 * (poli ? Math.min(25, Math.sqrt(areaDe(e.p) / Math.PI)) : 1.6 + 1.5 * F.azar(x, z, 13))), nombre: '' });
}
for (const e of osmde('flagpole')) {
  const t = e.t, tipo = t['flag:type'], pais = t.country, n = sin(t['flag:name']), [x, z] = centro(e.p);
  const chile = n === 'chile' || (pais === 'CL' && tipo === 'national') || (!pais && !n && (!tipo || tipo === 'national'));
  const v = chile ? F.BANDERA_CHILE : tipo === 'governmental' ? F.BANDERA_AZUL : tipo === 'municipal' || tipo === 'regional' ? F.BANDERA_VERDE : tipo === 'military' ? F.BANDERA_ROJA : F.BANDERA_BLANCA; // las extranjeras, de un color liso
  const h = num(t.height);
  nueva(F.MASTIL, e, { v, alto: h ? Math.max(5, Math.min(25, h)) : +(7 + 4 * F.azar(x, z, 14)).toFixed(1), nombre: '' });
}
for (const e of osmde('bicycle_rental')) { const cap = num(e.t.capacity); nueva(F.BICI_PUB, e, { e: Math.round(Math.max(10, Math.min(20, cap || 12))), nombre: '' }); }
for (const e of osmde('bicycle_parking')) {
  const t = e.t;
  if (['building', 'lockers', 'shed'].includes(t.bicycle_parking) || t.location === 'underground' || t.indoor === 'yes' || +t.level < 0 || +t.layer < 0) { omite('bicicletero bajo techo o subterráneo'); continue; }
  const cap = num(t.capacity); nueva(F.BICI_FIERRO, e, { e: cap ? Math.max(1, Math.min(6, Math.ceil(cap / 2))) : 3, nombre: '' });
}
for (const e of osmde('recycling')) {
  const t = e.t;
  if ((t.building && t.building !== 'no') || t.indoor === 'yes') { omite('punto limpio que es un edificio'); continue; }
  const si = (...k) => k.some((q) => t['recycling:' + q] === 'yes');
  let v = (si('glass', 'glass_bottles') ? 1 : 0) | (si('paper', 'cardboard') ? 2 : 0) | (si('plastic', 'plastic_bottles', 'plastic_packaging') ? 4 : 0) | (si('cans', 'aluminium', 'metal', 'scrap_metal') ? 8 : 0);
  if (!v) v = 1 | 2 | 4;
  const n = [1, 2, 4, 8].filter((b) => v & b).length;
  nueva(F.PUNTO, e, { v, e: t.recycling_type === 'centre' ? Math.max(3, n) : n, nombre: '' });
}
for (const e of osmde('fono_sos')) nueva(F.SOS, e, { nombre: '' });
for (const e of osmde('drinking_water')) nueva(F.BEBEDERO, e, { nombre: '' });
for (const e of osmde('water_tap')) if (e.t.drinking_water !== 'no') nueva(F.BEBEDERO, e, { nombre: '' });
for (const e of osmde('picnic_table')) nueva(F.MESA, e, { nombre: '' });
for (const e of osmde('planter')) { const poli = e.p.length > 3, [x, z] = centro(e.p); nueva(F.JARDINERA, e, { v: F.azar(x, z, 15) < 0.5 ? 1 : 0, e: Math.round(10 * (poli ? Math.max(0.4, Math.min(2, Math.sqrt(areaDe(e.p) / Math.PI))) : 0.5)), nombre: '' }); }
for (const e of osmde('flores')) { const poli = e.p.length > 3; nueva(F.FLORES, e, { e: Math.round(10 * (poli ? Math.min(25, Math.sqrt(areaDe(e.p) / Math.PI)) : 1.2)), nombre: '' }); }
for (const e of [...osmde('shelter'), ...osmde('bandstand')]) {
  if (e.t.building && e.t.building !== 'no') { omite('techo que ya es un edificio'); continue; }
  const poli = e.p.length > 3; nueva(F.TECHO, e, { e: Math.round(10 * (poli ? Math.max(1.2, Math.min(4, Math.sqrt(areaDe(e.p)) / 2)) : 1.5)), nombre: '' });
}
for (const e of osmde('aircraft')) { const [x, z] = centro(e.p), r = F.azar(x, z, 16); nueva(F.AVION, e, { v: r < 0.45 ? 0 : r < 0.82 ? 1 : 2, nombre: '' }); }
for (const e of osmde('clock')) { if (e.t.support === 'wall_mounted' || e.t.support === 'tower' || e.t.indoor === 'yes') { omite('reloj de muro, de torre o interior'); continue; } nueva(F.RELOJ, e, { nombre: '' }); }
for (const e of osmde('informacion')) {
  const k = e.t.information;
  if (['office', 'visitor_centre', 'tactile_model', 'audioguide', 'route_marker'].includes(k) || (e.t.building && e.t.building !== 'no')) { omite('información: oficina, marca o edificio'); continue; }
  nueva(F.PANEL, e, { v: k === 'guidepost' ? 2 : k === 'terminal' ? 1 : 0, nombre: '' });
}
for (const e of osmde('toilets')) {
  if ((e.t.building && e.t.building !== 'no') || ['private', 'customers', 'no', 'permit'].includes(e.t.access) || e.t.level || e.t.indoor === 'yes') { omite('baño dentro de un edificio o privado'); continue; }
  nueva(F.BANO, e, { nombre: '' });
}
for (const k of ['garden', 'bbq', 'bleachers', 'dog_park', 'outdoor_seating', 'parcel_locker', 'loading_dock']) omitidos[k + ' (no se modela)'] = (osm[k] || []).length;
for (const o of COSAS) suma(o.c, 'en OSM');

// ---------- juntar repetidos ----------
const FIGURAS = new Set([F.ESTATUA, F.BUSTO, F.ESCULTURA, F.PLACA, F.PIEDRA, F.MURO, F.OBELISCO, F.CRUZ, F.GHOST, F.ANIMITA, F.CANON]);
const junta = new Rejilla(), UNICAS = [];
const cerca = (o, m) => { const out = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) out.push(...junta.en(o.x + i * 32, o.z + j * 32)); return out.filter((q) => Math.hypot(q.x - o.x, q.z - o.z) < m); };
const enPoli = (p, x, z) => { let si = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) si = !si; return si; };
// los contornos primero, para que el punto de adentro se junte con ellos (piletas, jardineras, flores)
for (const o of COSAS.map((o, i) => [o, i]).sort((a, b) => (FIGURAS.has(a[0].c) ? 0 : (b[0].poli ? 1 : 0) - (a[0].poli ? 1 : 0)) || a[1] - b[1]).map((a) => a[0])) {
  let ya = null;
  if (FIGURAS.has(o.c)) ya = cerca(o, 30).find((q) => FIGURAS.has(q.c) && (Math.hypot(q.x - o.x, q.z - o.z) < (q.c === o.c ? 2.5 : 1.8) || (o.nombre && sin(q.nombre) === sin(o.nombre) && Math.hypot(q.x - o.x, q.z - o.z) < 20)));
  else ya = cerca(o, 45).find((q) => q.c === o.c && (Math.hypot(q.x - o.x, q.z - o.z) < (o.c === F.MASTIL || o.c === F.SOS ? 0.8 : o.c === F.PUNTO ? 5 : o.c === F.PILETA ? 2.5 : o.c === F.BICI_PUB ? 8 : 1.5) || (q.poli && enPoli(q.poli, o.x, o.z)) || (o.poli && enPoli(o.poli, q.x, q.z))));
  if (ya) {
    suma(o.c, 'repetida');
    if (!ya.nombre) ya.nombre = o.nombre;
    if (!ya.alto) ya.alto = o.alto;
    if (o.c === F.PUNTO) { ya.v |= o.v; ya.e = Math.max(ya.e, [1, 2, 4, 8].filter((b) => ya.v & b).length); }
    continue;
  }
  UNICAS.push(o); junta.pon(o, o.x, o.z, o.x, o.z);
}

// ---------- lo hecho a mano ----------
const armas = new J.N.PlazaArmas({ hf: J.hf, env: {}, shadowTex: null, manifest: J.manifest, liviana: false });
const nunoa = new J.N.PlazasNunoa({ hf: J.hf, env: {}, shadowTex: null, manifest: J.manifest, liviana: false });
const PISO_SJ = [[41390, 65420], [41500, 65430], [41495, 65550], [41390, 65540]];
const cerros = JSON.parse(fs.readFileSync(path.join(D, 'cerros.json')));
const PIEZAS = [[13827, 42392, 8], [13815, 42435, 8], [14473, 43440, 10], [14481, 43324, 4], [14463.7, 43461.7, 7], [15465.6, 41629.1, 12], [20820, 62055, 6]]; // obeliscos; Neptuno, Vicuña y la pileta del Santa Lucía; la Virgen del San Cristóbal; el memorial de la plaza de Puente Alto
for (const [t, p, q, ...r] of JSON.parse(fs.readFileSync(path.join(D, 'urban/centro.json'))).obras) if (t === 'M') { void r; PIEZAS.push([p + 13117, q + 42594, 6]); }
function enCuadra(x, z) {
  return CUADRAS.some((c) => {
    const dx = x - c.o[0], dz = z - c.o[1]; if (Math.abs(dx) > 300 || Math.abs(dz) > 300) return false;
    const s = dx * c.u[0] + dz * c.u[1], d = dx * c.u[1] - dz * c.u[0];
    return (c.cuerpos || []).some((q) => (c.libre ? s > q[0] && s < q[1] && d > q[2] && d < q[3] : s > q[0] && s < q[1] && d > c.fachada + (q[4] || 0) && d < c.fachada + (q[4] || 0) + q[2]));
  });
}
function aMano(x, z) {
  if (armas.dentro(x, z) || enPoli(PISO_SJ, x, z)) return 'plaza de San José de Maipo';
  if (nunoa.dentro(x, z)) return 'plazas de Ñuñoa';
  if (PIEZAS.some(([a, b, r]) => Math.hypot(x - a, z - b) < r)) return 'obra ya hecha';
  for (const c of Object.values(cerros)) if ((c.terrazas || []).some((t) => t.g && enPoli(t.g, x, z))) return 'terraza de un cerro';
  return null;
}

// ---------- dónde cabe ----------
const canchas = new Rejilla();
for (const k of JSON.parse(fs.readFileSync(path.join(D, 'canchas/index.json')))) {
  const [i, j] = k.split('_').map(Number), b = zlib.gunzipSync(fs.readFileSync(path.join(D, 'canchas', k + '.bin')));
  for (const q of leerCanchas(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), i, j)) if (q.clase === CANCHA || q.clase === PISCINA) { const r = Math.hypot(q.L, q.W) / 2 + 1; canchas.pon(q, q.x - r, q.z - r, q.x + r, q.z + r); }
}
const objetos = new Rejilla(); // semáforos, grifos, bancas, basureros y quioscos que el juego ya pone
for (const d of ['objetos_calle', 'vereda_viva']) for (const k of JSON.parse(fs.readFileSync(path.join(D, d, 'index.json')))) {
  const [i, j] = k.split('_').map(Number), b = zlib.gunzipSync(fs.readFileSync(path.join(D, d, k + '.bin')));
  for (let n = b.readUInt32LE(4), p = 8; n > 0; n--, p += 8) { const tipo = b[p + 4]; if (tipo >= 9 || tipo === 3) continue; const q = { x: i * 4096 + b.readUInt16LE(p) / 10, z: j * 4096 + b.readUInt16LE(p + 2) / 10, r: [0.2, 0.2, 0.25, 0, 2, 0.8, 0.4, 0.9, 1.2][tipo] }; objetos.pon(q, q.x - 3, q.z - 3, q.x + 3, q.z + 3); }
}
// los árboles, faroles, semáforos y bancos que dibuja urban.js en el centro
for (const u of U ? U.zonas : []) {
  const d = JSON.parse(fs.readFileSync(path.join(D, 'urban/centro.json')));
  for (const [capa, r] of [['arboles', 0.5], ['faroles', 0.2], ['semaforos', 0.25], ['bancos', 0.8]]) for (let i = 0; i < d[capa].length; i += 2) { const q = { x: d[capa][i] / d.u + u.x0, z: d[capa][i + 1] / d.u + u.z0, r }; objetos.pon(q, q.x - 3, q.z - 3, q.x + 3, q.z + 3); }
}
const enUrbano = (x, z) => U && U.dentro(x, z);
const agua = (x, z) => enUrbano(x, z) && (() => { const u = U.zonas.find((q) => q.dentro(x, z)); return u._capa(x - u.x0, z - u.z0) === 5; })();
const via = (x, z, m = 0.15) => {
  if (!enUrbano(x, z)) return O.calzada(x, z, m);
  const u = U.zonas.find((q) => q.dentro(x, z)); return u._capa(x - u.x0, z - u.z0) === 1;
};
const casa = (x, z, m = 0.1) => (enUrbano(x, z) ? !!U.edificioEn(x, z) || O.casa(x, z, m) : O.casa(x, z, m)) || enCuadra(x, z);
const tomado = new Rejilla(); // lo ya puesto
const enCancha = (x, z) => canchas.en(x, z).some((q) => enCanchaDe(q, x, z, 0.2));
const enCosa = (x, z, o) => tomado.en(x, z).some((q) => {
  if ((o.c === F.ESTATUA || o.c === F.ESCULTURA) && q.c === F.PILETA) return false; // una figura puede ir en medio de una pileta
  if ((o.c === F.PILETA && (q.c === F.ESTATUA || q.c === F.ESCULTURA)) || (o.c === F.FLORES && q.c !== F.PILETA)) return false;
  const c = Math.cos(q.a), s = Math.sin(q.a), dx = x - q.x, dz = z - q.z, [hx, hz] = F.huella(q);
  return Math.abs(dx * c - dz * s) < hx && Math.abs(dx * s + dz * c) < hz;
});
// Puntos de la huella, en el mundo.
function puntos(o, x, z) {
  const c = Math.cos(o.a), s = Math.sin(o.a), W = (u, v) => [x + u * c + v * s, z - u * s + v * c], out = [[x, z]];
  if (o.p) {
    for (let i = 0, n = o.p.length; i < n; i += 2) { const a = [o.p[i], o.p[i + 1]], b = [o.p[(i + 2) % n], o.p[(i + 3) % n]], m = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.8)); for (let k = 0; k < m; k++) { const u = a[0] + ((b[0] - a[0]) * k) / m, v = a[1] + ((b[1] - a[1]) * k) / m; out.push(W(u, v), W(u * 0.5, v * 0.5)); } }
    return out;
  }
  const [hx, hz] = F.huella(o), nx = Math.max(2, Math.ceil((2 * hx) / 0.7)), nz = Math.max(2, Math.ceil((2 * hz) / 0.7));
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) out.push(W((i / nx - 0.5) * 2 * hx, (j / nz - 0.5) * 2 * hz));
  return out;
}
function estorbo(o, x, z) {
  for (const [a, b] of puntos(o, x, z)) {
    if (via(a, b)) return 'calzada';
    if (casa(a, b)) return 'casa';
    if (enCancha(a, b)) return 'cancha';
    if (enCosa(a, b, o)) return 'otra cosa';
    if (o.c !== F.FLORES && objetos.en(a, b).some((q) => Math.hypot(q.x - a, q.z - b) < q.r)) return 'banca, árbol o poste';
    if (o.c !== F.FLORES && O.cierro(a, b, 0.12)) return 'cierro';
  }
  return null;
}
function busca(o, max) {
  let razon = null;
  for (let r = 0; r <= max + 1e-6; r += r < 3 ? 0.3 : 0.6) {
    const n = r ? Math.max(8, Math.round(r * 5)) : 1;
    for (let i = 0; i < n; i++) {
      const x = o.x0 + r * Math.cos((i / n) * 6.2832), z = o.z0 + r * Math.sin((i / n) * 6.2832), e = estorbo(o, x, z);
      if (!e) return [x, z, r];
      if (!razon) razon = e;
    }
  }
  return razon;
}
function rumbo(o) {
  const d = +o.t.direction;
  if (Number.isFinite(d)) return Math.PI - (d * Math.PI) / 180; // grados desde el norte, hacia el este
  const k = O.calle(o.x, o.z);
  if (!k) return F.azar(o.x, o.z, 20) * 6.2832;
  const fx = k[3] - o.x, fz = k[4] - o.z;
  if (Math.hypot(fx, fz) < 0.5) return Math.atan2(-k[2], k[1]); // sobre el eje: perpendicular a la calle
  return Math.atan2(fx, fz); // de frente a la calle
}
const PRIORIDAD = [F.PILETA, F.ESTATUA, F.ESCULTURA, F.BUSTO, F.OBELISCO, F.MASTIL, F.CRUZ, F.MURO, F.PIEDRA, F.PLACA, F.ANIMITA, F.GHOST, F.BICI_PUB, F.PUNTO, F.BICI_FIERRO, F.SOS, F.AVION, F.CANON, F.RELOJ, F.TECHO, F.BANO, F.BEBEDERO, F.MESA, F.JARDINERA, F.PANEL, F.FLORES];
UNICAS.sort((a, b) => PRIORIDAD.indexOf(a.c) - PRIORIDAD.indexOf(b.c) || (b.poli ? 1 : 0) - (a.poli ? 1 : 0) || a.x - b.x || a.z - b.z);
const SALE = [], corridas = {};
for (const o of UNICAS) {
  const mano = aMano(o.x, o.z);
  if (mano) { suma(o.c, 'ya hecho a mano'); continue; }
  if ((o.c === F.PILETA || o.c === F.BEBEDERO) && agua(o.x, o.z)) { suma(o.c, 'ya hecho a mano'); continue; } // las piletas del centro las pinta urban.js
  if (o.c === F.FLORES && o.poli && armas.dentro(o.x, o.z)) continue;
  o.a = o.c === F.MASTIL || o.c === F.PILETA || o.c === F.FLORES ? 0 : rumbo(o);
  if (o.c === F.PILETA || o.c === F.FLORES || o.c === F.JARDINERA) { // el contorno, en sus ejes
    if (o.poli && o.c !== F.JARDINERA) {
      let P = o.poli.map(([x, z]) => [x - o.x, z - o.z]);
      for (let tol = 0.15; P.length > 24; tol *= 1.6) P = simplifica(P, tol);
      if (P.length >= 3 && areaDe([...P, P[0]]) > 1.5) o.p = P.flat();
    }
  }
  // las figuras dentro de una pileta se quedan donde están
  const enPileta = (o.c === F.ESTATUA || o.c === F.ESCULTURA) && tomado.en(o.x, o.z).some((q) => q.c === F.PILETA && (q.p ? enPoli(par(q.p).map(([u, v]) => [u + q.x, v + q.z]), o.x, o.z) : Math.hypot(o.x - q.x, o.z - q.z) < q.e / 10));
  const max = o.c === F.SOS ? 14 : o.c === F.FLORES ? 1.5 : o.c === F.PILETA || o.c === F.AVION ? 6 : o.c === F.TECHO || o.c === F.BANO ? 2.5 : o.c === F.ANIMITA || o.c === F.GHOST ? 9 : 7;
  let r = enPileta ? [o.x, o.z, 0] : busca(o, max);
  // si no cabe entero, más chico (piletas, flores, filas de bicicletas, mástiles sin pie)
  for (let k = 0; !Array.isArray(r) && k < 4; k++) {
    if (o.c === F.PILETA || o.c === F.FLORES) { if (o.e <= 9) break; o.e = Math.max(8, Math.round(o.e * 0.7)); if (o.p) o.p = o.p.map((v) => +(v * 0.7).toFixed(1)); }
    else if (o.c === F.BICI_PUB) { if (o.e <= 5) break; o.e = Math.max(5, o.e - 4); }
    else if (o.c === F.BICI_FIERRO || o.c === F.PUNTO) { if (o.e <= 1) break; o.e = Math.max(1, Math.floor(o.e / 2)); }
    else if (o.c === F.AVION) { if (o.v === 2) o.v = 0; else break; }
    else if (o.c === F.MURO) { o.c = F.PLACA; }
    else break;
    r = busca(o, max);
  }
  if (!Array.isArray(r)) { suma(o.c, 'sin lugar: ' + r); continue; }
  [o.x, o.z] = r;
  if (r[2] > 0) corridas[F.NOMBRES[o.c]] = [...(corridas[F.NOMBRES[o.c]] || []), +r[2].toFixed(1)];
  const rad = Math.hypot(...F.huella(o)) + 1;
  tomado.pon(o, o.x - rad, o.z - rad, o.x + rad, o.z + rad);
  SALE.push(o); suma(o.c, 'puestas');
}
function par(p) { const out = []; for (let i = 0; i < p.length; i += 2) out.push([p[i], p[i + 1]]); return out; }
function simplifica(p, tol) { // saca el vértice que menos aporta mientras aporte menos que tol
  const q = [...p];
  while (q.length > 8) {
    let m = 1e9, k = -1;
    for (let i = 0; i < q.length; i++) { const a = q[(i + q.length - 1) % q.length], b = q[(i + 1) % q.length], v = q[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d = Math.abs((v[0] - a[0]) * (b[1] - a[1]) - (v[1] - a[1]) * (b[0] - a[0])) / l; if (d < m) { m = d; k = i; } }
    if (m > tol) break;
    q.splice(k, 1);
  }
  return q;
}

// ---------- escribir ----------
const zonas = new Map();
for (const o of SALE) { const k = Math.floor(o.x / F.ZONA) + '_' + Math.floor(o.z / F.ZONA); let l = zonas.get(k); if (!l) zonas.set(k, (l = [])); l.push(o); }
const dir = path.join(D, 'monumentos'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
let total = 0, mayor = 0;
for (const [key, l] of zonas) {
  const [ix, iz] = key.split('_').map(Number), b = [], nombres = [];
  const u8 = (v) => b.push(v & 255), u16 = (v) => b.push(v & 255, (v >> 8) & 255), i16 = (v) => u16(Math.round(v * 10) & 0xffff);
  l.sort((a, b) => a.c - b.c || a.x - b.x || a.z - b.z);
  for (const o of l) {
    const conNombre = [F.ESTATUA, F.BUSTO, F.ESCULTURA, F.PLACA, F.PIEDRA, F.MURO, F.OBELISCO].includes(o.c) && o.nombre;
    u8(o.c + (o.p ? F.POLIGONO : 0)); u16(Math.max(0, Math.min(40959, Math.round((o.x - ix * F.ZONA) * 10)))); u16(Math.max(0, Math.min(40959, Math.round((o.z - iz * F.ZONA) * 10))));
    u8(Math.round(((o.a / 6.2831853) % 1 + 1) * 256) % 256); u8(o.v); u8(Math.min(255, Math.round(o.alto * 10))); u8(Math.min(255, o.e)); u8(conNombre ? 1 : 0);
    if (o.p) { u8(o.p.length / 2); for (const v of o.p) i16(v); }
    if (conNombre) nombres.push(o.nombre);
  }
  const cab = Buffer.alloc(8); cab.write('MON1'); cab.writeUInt32LE(l.length, 4);
  const z = zlib.gzipSync(Buffer.concat([cab, Buffer.from(b), Buffer.from(nombres.join('\n'), 'utf8')]), { level: 9 });
  fs.writeFileSync(path.join(dir, key + '.bin'), z); total += z.length; mayor = Math.max(mayor, z.length);
}
const indice = JSON.stringify([...zonas.keys()].sort());
fs.writeFileSync(path.join(dir, 'index.json'), indice);

// ---------- revisión: nada sobre calzada ni dentro de casas ----------
let enVia = 0, enCasaN = 0, encima = 0;
for (const o of SALE) {
  const enPileta = (o.c === F.ESTATUA || o.c === F.ESCULTURA) && SALE.some((q) => q.c === F.PILETA && Math.hypot(o.x - q.x, o.z - q.z) < q.e / 10 + 1);
  if (enPileta) continue;
  if (puntos(o, o.x, o.z).some(([a, b]) => via(a, b, 0))) enVia++;
  if (puntos(o, o.x, o.z).some(([a, b]) => casa(a, b, 0))) enCasaN++;
  if (aMano(o.x, o.z)) encima++;
}
const med = (l) => { const s = [...l].sort((a, b) => a - b); return { n: s.length, mediana: s[s.length >> 1], max: s[s.length - 1] }; };
const R = { puestas: SALE.length, zonas: zonas.size, bytes: total, mayor, indice: indice.length, sobre_calzada: enVia, dentro_de_casas: enCasaN, sobre_hecho_a_mano: encima, con_nombre: SALE.filter((o) => o.nombre).length, clases: cuenta, corridas: Object.fromEntries(Object.entries(corridas).map(([k, v]) => [k, med(v)])), omitidos };
console.log(JSON.stringify(R, null, 1));
if (resumen) fs.writeFileSync(resumen, JSON.stringify({ ...R, lista: SALE.map((o) => [o.c, +o.x.toFixed(1), +o.z.toFixed(1), +o.a.toFixed(2), o.v, o.alto, o.e, o.nombre, +Math.hypot(o.x - o.x0, o.z - o.z0).toFixed(1)]) }));
process.exit(0);

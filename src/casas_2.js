// Tipos de casa de Santiago (fichas en casas_fichas.js). ?casas2=0 lo apaga. No cambia la posición, la huella ni el alto de ninguna
// casa: cada una lleva un código en el atributo que ya usaban los galpones (iTipo), y el sombreador de las casas la dibuja según su
// ficha. De cerca, la malla de las casas de al lado suma aleros, cornisas, pilares de corredor y chimeneas.
import { PUNTOS } from './casas_comunas.js';
import { CASAS2, GRUPO_DE, EXCEPCIONES2, PENALOLEN_ALTO, REGLAS2, POR_EPOCA, GRANDES, SECTOR, POR_SECTOR } from './casas_fichas.js';
import { comunaDe } from './casas_tipos.js';

export const APAGADO = typeof location !== 'undefined' && /[?&]casas2=0/.test(location.search);
const ID = new Map(CASAS2.map((f, i) => [f.id, i])), GRUPO = new Map(Object.entries(GRUPO_DE).flatMap(([g, l]) => l.map((c) => [c, g])));
const PUNTOS_L = PUNTOS.flatMap(([c, p]) => { const o = []; for (let i = 0; i < p.length; i += 2) o.push([p[i], p[i + 1], c]); return o; });
const POLIGONOS = ['Providencia', 'Ñuñoa', 'La Florida', 'Puente Alto']; // los cuatro con límite (casas_tipos.js)
const LEJOS = 3500; // m: a más que esto de todo punto de referencia, la casa queda como estaba
const celdas = new Map(), C = 512;
function cercanos(x, z) { // puntos que pueden ser el más cercano desde alguna parte de la celda
  const i = Math.floor(x / C), j = Math.floor(z / C), k = i * 65536 + j; let l = celdas.get(k);
  if (!l) {
    const cx = (i + 0.5) * C, cz = (j + 0.5) * C, d = PUNTOS_L.map((p) => Math.hypot(p[0] - cx, p[1] - cz)), min = Math.min(...d);
    celdas.set(k, (l = PUNTOS_L.filter((_, n) => d[n] <= min + C * 1.42 && d[n] <= LEJOS + C)));
  }
  return l;
}
// Nombre de la comuna (aproximada fuera de las cuatro con límite), o null. Se guarda por cuadrado de 32 m: se pregunta por cada casa.
const sabidas = new Map();
export function comuna(x, z) {
  const k = Math.floor(x / 32) * 16384 + Math.floor(z / 32); let c = sabidas.get(k);
  if (c === undefined) sabidas.set(k, (c = busca((Math.floor(x / 32) + 0.5) * 32, (Math.floor(z / 32) + 0.5) * 32)));
  return c;
}
function busca(x, z) {
  const p = comunaDe(x, z); if (p >= 0) return POLIGONOS[p];
  let m = null, d = LEJOS * LEJOS;
  for (const q of cercanos(x, z)) { const e = (q[0] - x) ** 2 + (q[1] - z) ** 2; if (e < d) { d = e; m = q[2]; } }
  return m;
}

const hash = (x, z, k) => { let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(k, 1597334677); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const tabla = (r) => Object.fromEntries(Object.entries(r).map(([k, q]) => [k, Object.entries(q).map(([id, p]) => [ID.get(id), p])]));
const R = new Map(Object.entries(REGLAS2).map(([g, r]) => [g, tabla(r)])), E = new Map(Object.entries(POR_EPOCA).map(([g, r]) => [+g, tabla(r)]));
const DEL_SECTOR = new Map(Object.entries(POR_SECTOR).map(([g, r]) => [+g, tabla(r)])), enSector = (x, z) => x > SECTOR[0] && z > SECTOR[1] && x < SECTOR[2] && z < SECTOR[3];
const chico = new Set(GRANDES.map((g) => ID.get(g)));
const EPOCA = { 1: 1, 2: 2, 3: 60, 6: 60, 7: 60, 9: 40 };
const VILLA = 180; // m: en un barrio de villa, las casas de un cuadrado de este lado salen del mismo molde

// Ficha de una casa. clase: la del SII (0 sin dato); adobe: la huella es adobe de fachada continua.
export function elige(x, z, { comuna: com, area, pisos, pegada, clase }) {
  for (const [ex, ez, r, id] of EXCEPCIONES2) if (Math.hypot(x - ex, z - ez) < r) return ID.get(id);
  if (clase === 5) return ID.get('adobe');
  let g = GRUPO.get(com) || 'popular';
  if (com === 'Peñalolén' && x > PENALOLEN_ALTO) g = 'oriente';
  const k = (pegada ? 'p' : 's') + (pisos > 1 ? 2 : 1), ep = EPOCA[clase];
  // En el oriente y en Chicureo la clase del SII no dice el estilo: solo la de 1940 a 1959.
  const usa = ep && (g === 'medio' || g === 'popular' || g === 'campo' || (g !== 'chicureo' && ep === 40));
  const aqui = clase !== 1 && clase !== 2 && enSector(x, z), lista = (aqui ? DEL_SECTOR.get(clase === 8 ? 8 : 0) : usa ? E.get(ep) : R.get(g))[k];
  const villa = g === 'popular' || g === 'medio' ? pegada || ep === 1 || ep === 2 : g === 'chicureo';
  const u = villa && !aqui ? hash(Math.floor(x / VILLA), Math.floor(z / VILLA), 91 + pisos + (ep || 0) * 3) : hash(Math.round(x * 4), Math.round(z * 4), 92);
  let total = 0; for (const [id, p] of lista) if (area >= 55 || !chico.has(id)) total += p;
  const todas = !total; // en Chicureo todas son grandes: ahí también van en huellas chicas
  if (todas) for (const [, p] of lista) total += p;
  let s = u * total; for (const [id, p] of lista) { if (!todas && area < 55 && chico.has(id)) continue; if ((s -= p) < 0) return id; }
  return lista[lista.length - 1][0];
}

// Código de una casa (va en iTipo, desde 2; 1 es galpón): ficha, cara que da a la calle (0 +x, 1 -x, 2 +z, 3 -z), color, variante
// del dueño y si hay sitio delante para las piezas. El color sigue un dibujo por posición: dos vecinas no salen iguales.
export function codigo(x, z, ficha, cara, libre) {
  const i = Math.floor(x / 4.5), j = Math.floor(z / 4.5), de = (v, n) => ((v % n) + n) % n;
  const color = de(i * 3 + j * 5 + (hash(Math.floor(x / 90), Math.floor(z / 90), 93) * 7 | 0), 7);
  const dueño = de(i + j * 3 + (hash(Math.round(x * 4), Math.round(z * 4), 94) < 0.35 ? 4 : 0), 8);
  return 2 + ficha + 32 * (cara + 4 * (color + 8 * (dueño + 8 * (libre ? 1 : 0))));
}
export const partes = (cod) => { const n = (cod - 2) & 16383; return { ficha: n & 31, cara: (n >> 5) & 3, color: (n >> 7) & 7, dueno: (n >> 10) & 7, libre: (n >> 13) & 1 }; };
export const pendiente = (cod, W) => Math.min(1.3, W / 5.4) * CASAS2[(cod - 2) & 31].pend;

// La llamada de props.js por cada casa al repartir la zona: ficha, color y variante (sin cara ni sitio), o 0 si queda como estaba.
export function casa2(x, z, L, W, pisos, pegada, clase) {
  if (pisos > 2 || L * W < 16 || L * W > 420) return 0;
  const com = comuna(x, z); if (!com) return 0;
  return codigo(x, z, elige(x, z, { comuna: com, area: L * W, pisos, pegada, clase }), 0, false);
}
// La casa en el mapa de su zona (de 4096 m): 15 bits por eje, a 1/8 m. Con números chicos el mapa no deja basura.
export const clave = (x, z) => ((Math.round(Math.fround(x) * 8) & 32767) << 15) | (Math.round(Math.fround(z) * 8) & 32767);

// El rectángulo de la pieza que sobresale del muro: [medio ancho, cuánto sale], o null.
export function saliente(cod, L, W) {
  const p = partes(cod), b = CASAS2[p.ficha].piezas, Lf = p.cara < 2 ? W : L;
  return b & 8 ? [Lf / 2, 0.16] : b & 4 ? [Lf * 0.48, 1.15] : b & 1 && !(p.dueno & 1) ? [Math.min(Lf * 0.3, 1.5), 0.65] : null;
}
// Puntos (x, z locales a la casa) que cubren ese rectángulo, cada `paso` m a lo más.
export function huellaPiezas(cod, L, W, paso = 0.5) {
  const p = partes(cod), r = p.libre && saliente(cod, L, W), o = []; if (!r) return o;
  const medio = p.cara < 2 ? L / 2 : W / 2, n = Math.max(2, Math.ceil((2 * r[0]) / paso));
  for (let i = 0; i <= n; i++) for (const f of [0.15, 0.55, 1]) {
    const a = r[0] * ((2 * i) / n - 1), s = medio + r[1] * f;
    o.push(p.cara === 2 ? [a, s] : p.cara === 3 ? [-a, -s] : p.cara === 0 ? [s, -a] : [-s, a]);
  }
  return o;
}
const PIEZA = {}; // la que se está probando: sin crear nada por casa
function choca(l) {
  const P = PIEZA;
  for (let k = 0; k < l.length; k += 5) {
    const q = -l[k + 3]; if (q <= 0) continue;
    const hl = Math.floor(q / 1000) * 0.05, hw = (q % 1000) * 0.05, dx = l[k] - P.x, dz = l[k + 1] - P.z, r = P.R + hl + hw;
    if (dx * dx + dz * dz > r * r || (Math.abs(dx) < 0.01 && Math.abs(dz) < 0.01 && Math.abs(q + P.sc) < 0.5)) continue; // lejos, o ella misma
    if (cruzan(P.cx, P.cz, P.al, P.aw, P.co, P.si, l[k], l[k + 1], hl, hw, Math.cos(l[k + 2]), Math.sin(l[k + 2]))) return true;
  }
  return false;
}
// ¿Se tocan dos rectángulos girados? (cx, cz, medio a lo largo de su x local, medio a lo ancho, cos, sin del giro)
function cruzan(ax, az, al, aw, ac, as, bx, bz, bl, bw, bc, bs) {
  const dx = bx - ax, dz = bz - az, k = Math.abs(ac * bc + as * bs), m = Math.abs(ac * bs - as * bc);
  return Math.abs(ac * dx - as * dz) < al + bl * k + bw * m && Math.abs(as * dx + ac * dz) < aw + bl * m + bw * k &&
    Math.abs(bc * dx - bs * dz) < bl + al * k + aw * m && Math.abs(bs * dx + bc * dz) < bw + al * m + aw * k;
}
// Lo que falta se sabe al armar cada celda (props.js, _tipos), con las casas ya corridas: la cara que da a la calle y si lo que
// sobresale cabe sin pisar calzada, vereda ni otra casa. calles: streets; casas: listas [x, z, giro, sc, v] por celda de `lado` m;
// grandes: las de más de 60 m; las veredas llegan después y rehacen la celda.
export function completa(cod, x, z, giro, sc, calles, casas, lado, veredas, grandes) {
  if (sc >= 0) return cod;
  const L = Math.floor(-sc / 1000) * 0.1, W = (-sc % 1000) * 0.1, co = Math.cos(giro), si = Math.sin(giro);
  const n = calles && calles.nearest(x, z, 40);
  let cara = L >= W ? 2 : 0, hueco = -1;
  if (n) { // hacia la calle, en coordenadas de la casa
    const lx = -(co * n.nx - si * n.nz), lz = -(si * n.nx + co * n.nz);
    cara = Math.abs(lx) > Math.abs(lz) ? (lx > 0 ? 0 : 1) : lz > 0 ? 2 : 3;
    hueco = n.d - n.hw - (cara < 2 ? L : W) / 2; // del muro al borde de la calzada
  }
  cod += 32 * cara;
  const r = hueco > 2.6 && saliente(cod, L, W), medio = cara < 2 ? L / 2 : W / 2;
  if (!r) return hueco > 2.6 ? cod + 8192 : cod;
  // la pieza como rectángulo en el mundo
  const out = medio + r[1] / 2 + 0.02, [px, pz] = cara === 2 ? [0, out] : cara === 3 ? [0, -out] : cara === 0 ? [out, 0] : [-out, 0];
  const cx = x + co * px + si * pz, cz = z - si * px + co * pz, al = cara < 2 ? r[1] / 2 : r[0], aw = cara < 2 ? r[0] : r[1] / 2;
  for (const [a, b] of huellaPiezas(cod + 8192, L, W, 0.25)) { // contra las veredas y la calzada de la esquina
    const qx = x + co * a + si * b, qz = z - si * a + co * b;
    if ((veredas && veredas.en(qx, qz)) || (calles.pisa && calles.pisa(qx, qz, 0.1))) return cod;
  }
  const i = Math.floor(x / lado), j = Math.floor(z / lado), R = Math.hypot(r[0], medio + r[1]);
  PIEZA.x = x; PIEZA.z = z; PIEZA.sc = sc; PIEZA.R = R; PIEZA.cx = cx; PIEZA.cz = cz; PIEZA.al = al; PIEZA.aw = aw; PIEZA.co = co; PIEZA.si = si;
  for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { const l = casas.get((i + a) * 65536 + j + b); if (l && choca(l)) return cod; }
  if (grandes) for (const l of grandes) if (choca(l)) return cod;
  return cod + 8192;
}

// ---------- piezas de cerca (26 triángulos) ----------
// Coordenadas de molde: x a lo largo (-1..1), y (0..1), z hacia afuera (0..1). uv.x (la parte): 3 losa, 4 y 5 pilares, 6 chimenea.
export function piezas(THREE) {
  const geo = (tris) => {
    const pos = [], nor = [];
    for (const [a, b, c2, d, n] of tris) for (const p of [a, b, c2, a, c2, d]) { pos.push(...p); nor.push(...n); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g;
  };
  const losa = geo([[[-1, 1, 0], [-1, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], [[-1, 0, 0], [1, 0, 0], [1, 0, 1], [-1, 0, 1], [0, -1, 0]]]);
  const cara = (n, a, b) => [[a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], 1, b[1]], [a[0], 1, a[1]], n];
  const lados = [cara([0, 0, 1], [-1, 1], [1, 1]), cara([1, 0, 0], [1, 1], [1, 0]), cara([-1, 0, 0], [-1, 0], [-1, 1])];
  const pilar = geo(lados), pilar2 = geo(lados);
  const chimenea = geo([...lados, cara([0, 0, -1], [1, 0], [-1, 0]), [[-1, 1, 0], [-1, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]]]);
  return [{ geo: losa, part: 3 }, { geo: pilar, part: 4 }, { geo: pilar2, part: 5 }, { geo: chimenea, part: 6 }];
}

// ---------- sombreadores ----------
const v3 = (c) => `vec3(${c.join(', ')})`, f1 = (n) => n.toFixed(3);
const lista = (tipo, nombre, l) => `const ${tipo} ${nombre}[${l.length}] = ${tipo}[${l.length}](${l.join(', ')});`;
const N = CASAS2.length;
const comun = `
${lista('float', 'C2_PEND', CASAS2.map((f) => f1(f.pend)))}
${lista('int', 'C2_PIEZAS', CASAS2.map((f) => String(f.piezas)))}
`;
// Después de escalar la casa. p en metros locales; H alto del muro; devuelve la pieza en su lugar y su normal.
export const C2_VERT = /* glsl */ `
${comun}
flat varying float vC2, vCara2, vH2; // código de la casa (-1: ninguno), cara de este muro y alto del muro sobre el suelo
void pieza2(inout vec3 p, inout vec3 nl, float parte, vec3 q, int cod, float L, float Wd, float H, float roofK, float pisos) {
  int ficha = cod & 31, cara = (cod >> 5) & 3, dueno = (cod >> 10) & 7, piezas = C2_PIEZAS[ficha];
  bool libre = ((cod >> 13) & 1) == 1;
  float Lf = cara < 2 ? Wd : L, medio = cara < 2 ? L * 0.5 : Wd * 0.5; // largo de la fachada y distancia del centro a ella
  vec3 r = vec3(0.0, -20.0, 0.0), n = nl;
  bool corredor = (piezas & 4) != 0, cornisa = (piezas & 8) != 0;
  if (parte < 3.5) { // losa: cornisa, corredor o alero sobre la puerta
    if (libre && cornisa) r = vec3(q.x * Lf * 0.5, H - 0.22 + q.y * 0.14, medio + q.z * 0.16);
    else if (libre && corredor) r = vec3(q.x * Lf * 0.48, H - 0.12 - 0.22 * q.z + q.y * 0.06, medio + q.z * 1.15);
    else if (libre && (piezas & 1) != 0 && (dueno & 1) == 0) r = vec3(q.x * min(Lf * 0.3, 1.5), (pisos > 1.5 ? H * 0.5 + 0.35 : H - 0.14) - 0.12 * q.z + q.y * 0.1, medio + q.z * 0.65);
  } else if (parte < 5.5) {
    if (libre && corredor) r = vec3((parte < 4.5 ? -1.0 : 1.0) * (Lf * 0.48 - 0.12) + q.x * 0.07, q.y * (H - 0.38), medio + 0.96 + q.z * 0.14);
  } else if ((piezas & 2) != 0 && (dueno & 2) == 0) {
    float x = (dueno >= 4 ? 1.0 : -1.0) * (L * 0.5 - 0.7), z = Wd * 0.18, pie = H + 1.4 * roofK * max(0.0, 1.0 - (z + 0.3) / (3.0 * Wd / 5.4)) - 0.1;
    float alto = H + 1.4 * roofK + 0.35;
    p = vec3(x + q.x * 0.28, mix(pie, alto, q.y), z - 0.22 + q.z * 0.44); return;
  }
  if (r.y < -10.0) { p = r; return; }
  // la fachada: +x, -x, +z, -z
  if (cara == 2) { p = r; } else if (cara == 3) { p = vec3(-r.x, r.y, -r.z); n = vec3(-n.x, n.y, -n.z); }
  else if (cara == 0) { p = vec3(r.z, r.y, -r.x); n = vec3(n.z, n.y, -n.x); } else { p = vec3(-r.z, r.y, r.x); n = vec3(-n.z, n.y, n.x); }
  nl = n;
}
float pend2(int cod, float Wd) { return min(1.3, Wd / 5.4) * C2_PEND[cod & 31]; }
`;

export const C2_FRAG = /* glsl */ `
flat varying float vC2, vCara2, vH2;
${comun}
${lista('vec3', 'C2_MURO', CASAS2.flatMap((f) => f.muros.map(v3)))}
${lista('vec4', 'C2_VANO', CASAS2.map((f) => `vec4(${f.vano.map(f1).join(', ')})`))}
// x: alto del zócalo, y: su material, z: acabado del muro, w: cada cuántos metros parte otra casa de la tira
${lista('vec4', 'C2_MURO_DE', CASAS2.map((f) => `vec4(${[f.zocalo[0], f.zocalo[1], f.acabado, f.tira].map(f1).join(', ')})`))}
// x: marco, y: hojas, z: fracción con rejas, w: techo
${lista('vec4', 'C2_DET', CASAS2.map((f) => `vec4(${[f.marco, f.hojas, f.rejas, f.techo].map(f1).join(', ')})`))}
// 1 arco, 2 postigos, 4 entramado, 8 puerta alta con mampara, y desde 16 el segundo piso
${lista('int', 'C2_MAS', CASAS2.map((f) => String((f.arco ? 1 : 0) + (f.postigos ? 2 : 0) + (f.entramado ? 4 : 0) + (f.puerta ? 8 : 0) + 16 * (f.piso2 || 0))))}
const vec3 C2_MARCOS[5] = vec3[5](vec3(0.72, 0.70, 0.64), vec3(0.045, 0.05, 0.055), vec3(0.36, 0.38, 0.39), vec3(0.80, 0.81, 0.80), vec3(0.085, 0.040, 0.018));
float t2(float a, float b, float x, float w) { return smoothstep(a - w, a + w, x) - smoothstep(b - w, b + w, x); }
float az2(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
// Ladrillo: hiladas de 9,5 cm; trabado, una hilada de cabezas cada dos.
vec3 ladrillo2(vec3 base, float a, float y, bool trabado, float ax, float ay, float cerca) {
  float fy = y / 0.095, fila = floor(fy), largo = trabado && mod(fila, 2.0) > 0.5 ? 0.145 : 0.29, uu = a / largo + 0.5 * mod(fila, 2.0);
  float j = max(1.0 - smoothstep(0.0, 0.08 + ay / 0.095, min(fract(fy), 1.0 - fract(fy))), 1.0 - smoothstep(0.0, 0.035 + ax / largo, min(fract(uu), 1.0 - fract(uu))));
  vec3 l = base * mix(1.0, 0.82 + 0.36 * az2(floor(uu) + fila * 31.0), cerca);
  return mix(l, vec3(0.34, 0.32, 0.28), j * 0.7 * cerca);
}
// Color del techo sin dato.
vec3 techoLiso2(int ficha, float s2) {
  float m = C2_DET[ficha].w;
  return m < 0.5 ? (s2 < 0.6 ? vec3(0.27, 0.10, 0.06) : vec3(0.16, 0.085, 0.055)) : m < 1.5 ? (s2 < 0.6 ? vec3(0.33, 0.34, 0.35) : vec3(0.22, 0.12, 0.075)) : m < 2.5 ? vec3(0.19, 0.185, 0.17) : (s2 < 0.5 ? vec3(0.085, 0.085, 0.09) : vec3(0.19, 0.065, 0.045));
}
// a: metros a lo largo del muro desde su centro; Lf: largo del muro; cara: cuál es.
vec3 fachada2(int cod, float a, float Lf, float tw, float fl, float v, float aw, float ap, float speck, bool visto, vec3 base, int cl) {
  int ficha = cod & 31, calle = (cod >> 5) & 3, color = (cod >> 7) & 7, dueno = (cod >> 10) & 7, cara = int(vCara2 + 0.5), mas = C2_MAS[ficha], piso2 = mas >> 4;
  vec4 M = C2_MURO_DE[ficha], D = C2_DET[ficha], V = C2_VANO[ficha];
  float P = 2.75, alH = fl * P / vH2, y = (vPie.x - 0.5) * alH, piso = floor(min(tw * fl, fl - 0.001)), yy = y - piso * P, ay = ap * alH * 0.8 + 1e-3, ax = aw * 0.8 + 1e-3;
  float cerca = 1.0 - smoothstep(0.03, 0.12, aw), s2 = fract(v * 29.77), s3 = fract(v * 53.13);
  Lf = floor(Lf * 10.0 + 0.5) * 0.1;
  bool alFrente = cara == calle, atras = (cara ^ 1) == calle;
  // la tira: unidades iguales, cada una con su color
  float n = M.w > 0.0 && (alFrente || atras) ? max(1.0, floor(Lf / M.w + 0.5)) : 1.0, w = Lf / n, u = clamp(a + Lf * 0.5, 0.0, Lf - 0.001), iu = floor(u / w), x0 = u - iu * w;
  int idc = int(mod(float(color) + iu * 3.0, 7.0));
  vec3 muro = C2_MURO[ficha * 7 + idc];
  float se = fract(v * 17.31 + iu * 0.381); // con clase del SII, el color sale con la proporción contada en fotos (casas_tipos.js)
  if (cl > 0 && ficha < ${ID.get('pob')}) muro = cl == 1 ? EP_M6[int(se * 21.0)] : cl == 2 ? EP_M7[int(se * 27.0)] : EP_M9[int(se * 15.0)];
  if (visto) muro = base;
  bool vista = M.z > 1.5 && M.z < 3.5 && !visto; // ladrillo a la vista
  if (ficha == ${ID.get('villa80')} && (idc == 1 || idc == 3)) vista = !visto;
  muro *= 0.94 + 0.12 * az2(float(dueno) + iu * 7.0); // cada una gastada a su modo
  gMuro = muro;
  vec3 wc = muro;
  if (vista) wc = ladrillo2(muro, a, y, M.z > 2.5, ax, ay, cerca);
  else if (M.z > 0.5 && M.z < 1.5) wc = muro * (1.0 + cerca * (0.22 * (vnoise(vec3(a * 38.0, y * 9.0, v * 9.0)) - 0.5) + 0.12 * (vnoise(vec3(a * 7.0, y * 24.0, v)) - 0.5))); // estuco rasgado
  else if (M.z > 3.5) wc = muro * (0.86 + 0.24 * mix(0.5, az2(floor(y / 0.17) + v * 13.0), cerca)) * (1.0 - 0.45 * cerca * step(fract(y / 0.17), 0.12)); // tabla tinglada
  wc *= (0.9 + 0.1 * tw) * (0.94 + 0.12 * speck);

  // zócalo
  float zh = M.x, enZ = 1.0 - smoothstep(zh - ay, zh + ay, y);
  if (piso < 0.5 && enZ > 0.0) {
    vec3 z;
    if (M.y < 0.5) z = muro * (dueno < 4 ? 0.55 : 0.75);
    else if (M.y < 1.5) { float h = floor(y / 0.11), q = a / (0.22 + 0.2 * az2(h)) + h * 0.37; z = vec3(0.15, 0.155, 0.16) * (0.7 + 0.7 * az2(floor(q) + h * 17.0)); z *= 1.0 - 0.45 * cerca * max(step(fract(y / 0.11), 0.14), step(fract(q), 0.07)); } // laja de pizarra
    else z = ladrillo2(vec3(0.24, 0.085, 0.05), a, y, false, ax, ay, cerca);
    wc = mix(wc, z, enZ);
  }
  float alto = fl * P;
  if (ficha == ${ID.get('adobe')}) { // cornisa y antetecho liso
    wc = mix(wc, muro * 0.9, smoothstep(alto - 0.3 - ay, alto - 0.3 + ay, y));
    wc = mix(wc, vec3(0.66, 0.63, 0.56), t2(alto - 0.44, alto - 0.24, y, ay));
    wc *= 1.0 - 0.35 * t2(alto - 0.54, alto - 0.44, y, ay);
    wc = mix(wc, muro * 0.72, t2(x0 - 1.0, 0.16, 0.0, ax) + t2(w - 0.16, w + 1.0, x0, ax)); // pilastras
  } else wc *= 1.0 - (ficha == ${ID.get('bungalow')} ? 0.45 : 0.22) * smoothstep(alto - (ficha == ${ID.get('bungalow')} ? 0.55 : 0.25), alto - 0.05, y); // sombra del alero

  if (ficha == ${ID.get('campo')} && alFrente) wc *= 1.0 - 0.38 * smoothstep(alto * 0.4, alto * 0.95, y); // la sombra del corredor

  // segundo piso distinto
  bool sinVentana = false, obra = false, mansarda = piso2 == 2 && piso > 0.5 && (alFrente || atras), ampliado = false; // la mansarda, solo adelante y atrás
  if (piso > 0.5 && (piso2 == 1 || (piso2 == 3 && (dueno & 1) == 0))) {
    ampliado = true;
    int m = piso2 == 1 ? (dueno & 3) : (dueno >> 1);
    if (piso2 == 1 && m == 3) { obra = true; wc = ladrillo2(vec3(0.30, 0.13, 0.08), a, y, false, ax, ay, cerca) * (0.9 + 0.2 * speck); wc = mix(wc, vec3(0.30, 0.29, 0.27), max(t2(-0.1, 0.1, yy, ay), t2(-0.09, 0.09, abs(mod(a, 2.6) - 1.3), ax))); }
    else if (m == 0) wc = vec3(0.21, 0.115, 0.06) * (0.85 + 0.3 * az2(floor(a / 0.16) + v * 7.0)) * (1.0 - 0.3 * cerca * step(fract(a / 0.16), 0.1)); // tabla parada
    else if (m == 1) wc = vec3(0.34, 0.36, 0.37) * (1.0 + cerca * 0.16 * sin(a * 41.0)) * (0.9 + 0.2 * speck); // zinc
    else wc = vec3(0.42, 0.41, 0.37) * (0.9 + 0.16 * speck) * (1.0 - 0.35 * cerca * step(fract(a / 1.22), 0.014)); // internit
    wc *= 1.0 - 0.4 * t2(-0.05, 0.12, yy, ay);
    gMuro = wc;
  }
  if (mansarda) { // el segundo piso es techo: hiladas de teja y las ventanas asomadas
    int tm = int(mod(float(color), 3.0));
    wc = (tm == 0 ? vec3(0.10, 0.045, 0.032) : tm == 1 ? vec3(0.23, 0.07, 0.045) : vec3(0.075, 0.075, 0.082)) * (0.85 + 0.3 * speck) * (1.0 - 0.3 * cerca * step(fract(y / 0.2), 0.18)) * (1.0 + 0.18 * cerca * (az2(floor(a / 0.3 + floor(y / 0.2) * 0.5) + floor(y / 0.2) * 9.0) - 0.5));
    wc = mix(wc, muro * 1.1, t2(P - 0.05, P + 0.14, y, ay));
  }
  if ((mas & 4) != 0 && piso > 0.5) { // entramado de madera sobre estuco claro
    vec3 est = vec3(0.66, 0.63, 0.54) * (0.94 + 0.12 * speck);
    float q = mod(a, 1.1), dg = abs(fract((q + yy * 0.6) / 1.1) - 0.5) * 1.1;
    float pal = max(max(t2(-0.07, 0.07, q - 0.07, ax), t2(-0.09, 0.09, yy - 0.12, ay)), max(t2(alto - 0.16, alto, y, ay), mod(floor(a / 1.1), 3.0) == 0.0 ? 1.0 - smoothstep(0.05, 0.05 + ax, dg) : 0.0));
    wc = mix(est, vec3(0.06, 0.035, 0.022), pal); gMuro = est;
  }

  // vanos: repartidos parejo en cada unidad; la puerta solo a la calle
  float mod_ = V.x, hw = V.y, y0 = V.z, y1 = V.w;
  if (!alFrente && !atras) { mod_ = 4.2; hw = min(hw, 0.5); y0 = max(y0, 1.3); }
  if (ampliado) { mod_ = 2.2; hw = 0.3 + 0.25 * az2(float(dueno) + iu); y0 = 1.0 + 0.3 * az2(float(dueno) * 3.0); y1 = y0 + 0.8; }
  if (ficha == ${ID.get('adobe')}) { y0 = 1.05; y1 = 2.45; }
  float nv = max(1.0, floor(w / mod_ + 0.35)), mw = w / nv, iv = floor(x0 / mw), x = x0 - (iv + 0.5) * mw, h = az2(iv * 3.1 + iu * 5.3 + piso * 7.7 + v * 78.233);
  hw = min(hw, mw * 0.5 - 0.16);
  float ip = mod(floor(float(dueno) * 0.5) + iu, max(nv, 1.0));
  if (M.w > 0.0) ip = mod(iu, 2.0) < 0.5 ? nv - 1.0 : 0.0; // en las pareadas, las puertas en espejo
  bool puerta = alFrente && piso < 0.5 && abs(iv - ip) < 0.5;
  if (puerta && nv < 1.5) x += mw * 0.26; // casa angosta: puerta a un lado y ventana al otro
  bool doble = alFrente && piso < 0.5 && nv < 1.5 && x0 < mw * 0.5;
  if (doble) { puerta = false; x = x0 - mw * 0.3; hw = min(hw, mw * 0.24); }
  if (nv < 1.5 && puerta) x = x0 - mw * 0.76;
  if (!alFrente && !atras && (M.w > 0.0 ? h < 0.75 : h < 0.3)) sinVentana = true; // medianeras y costados casi ciegos
  float hay = (puerta || sinVentana || hw < 0.2) ? 0.0 : 1.0;
  vec3 marco = C2_MARCOS[int(D.x)];
  if (dueno >= 6 && D.x != 4.0) marco = C2_MARCOS[3]; // cambió las ventanas a PVC
  else if (dueno == 5 && D.x < 1.5) marco = C2_MARCOS[2]; // o a aluminio
  float tope = y1; if ((mas & 1) != 0 && piso < 0.5) tope = y1 + 0.3 * sqrt(max(0.0, 1.0 - x * x / (hw * hw + 1e-3)));
  float win = t2(-hw, hw, x, ax) * t2(y0, tope, yy, ay) * hay, cerco = t2(-hw - 0.08, hw + 0.08, x, ax) * t2(y0 - 0.09, tope + 0.09, yy, ay) * hay;
  if (obra) wc = mix(wc, vec3(0.012), win);
  else {
    if (mansarda) wc = mix(wc, muro * 1.05, t2(-hw - 0.24, hw + 0.24, x, ax) * t2(y0 - 0.2, y1 + 0.22, yy, ay) * hay); // la lucarna
    wc = mix(wc, marco, clamp(cerco - win, 0.0, 1.0));
    if ((mas & 2) != 0 && dueno != 3) { float po = t2(hw + 0.08, hw + 0.08 + hw * 0.75, abs(x), ax) * t2(y0, y1, yy, ay) * hay; wc = mix(wc, (s3 < 0.5 ? vec3(0.04, 0.10, 0.065) : vec3(0.13, 0.065, 0.035)) * (1.0 - 0.3 * cerca * step(fract(yy / 0.1), 0.3)), po); }
    vec3 vidrio = mix(vec3(0.028, 0.036, 0.047), vec3(0.15, 0.19, 0.25), smoothstep(y0, y1, yy) * 0.8);
    vidrio = mix(vidrio, az2(h * 5.0) < 0.5 ? vec3(0.42, 0.37, 0.29) : vec3(0.52, 0.52, 0.50), step(hw > 0.9 ? 0.85 : 0.62, fract(h * 9.7)) * 0.6); // cortinas; en los ventanales, pocas
    float ancho = 2.0 * hw / D.y, div = 1.0 - smoothstep(0.018, 0.03 + ax, abs(fract((x + hw) / ancho + 0.5) - 0.5) * ancho);
    if (D.x > 3.5 || D.x < 0.5) div = max(div, 1.0 - smoothstep(0.012, 0.025 + ay, abs(yy - mix(y0, y1, 0.66)))); // palillaje
    if (D.x > 0.5 && D.x < 1.5) div = max(div, 1.0 - smoothstep(0.008, 0.02 + ay, abs(yy - y1 + 0.34))); // banderola de fierro
    wc = mix(wc, mix(vidrio, marco, div * cerca), win * 0.95);
    wc = mix(wc, vec3(0.45, 0.44, 0.40), t2(-hw - 0.12, hw + 0.12, x, ax) * t2(y0 - 0.17, y0 - 0.09, yy, ay) * hay); // alféizar
    // protecciones de fierro, con el dibujo de su década
    if (az2(h * 3.3 + s3) < D.z && piso < 1.5 && !ampliado) {
      float caja = t2(-hw - 0.05, hw + 0.05, x, ax) * t2(y0 - 0.05, y1 + 0.05, yy, ay) * hay, ym = yy - (y0 + y1) * 0.5, e = 0.014 + ax;
      int dib = dueno & 3; float raya;
      if (dib == 0) raya = max(step(abs(fract(x / 0.13) - 0.5) * 0.13, e), step(abs(abs(ym) - (y1 - y0) * 0.3), e)); // barrotes
      else if (dib == 1) raya = max(step(abs(fract((x + ym) / 0.24) - 0.5) * 0.24, e), step(abs(fract((x - ym) / 0.24) - 0.5) * 0.24, e)); // rombos
      else if (dib == 2) raya = max(step(abs(fract(x / 0.16) - 0.5) * 0.16, e), step(abs(length(vec2(x, (yy - y0) * 1.3)) - hw * 0.85), e * 1.6)); // barrotes con arco
      else raya = max(step(abs(fract(x / 0.34) - 0.5) * 0.34, e), step(abs(fract(ym / 0.26) - 0.5) * 0.26, e)); // cuadrícula
      wc = mix(wc, dueno >= 6 ? vec3(0.55, 0.54, 0.51) : vec3(0.018, 0.02, 0.022), caja * mix(0.25, raya, cerca) * 0.92);
    }
  }
  if (puerta) {
    bool alta = (mas & 8) != 0; float dh = alta ? 0.6 : 0.46, dy = alta ? 2.65 : 2.25;
    float d = t2(-dh, dh, x, ax) * (1.0 - smoothstep(dy - ay, dy + ay, y)), dm = t2(-dh - 0.1, dh + 0.1, x, ax) * (1.0 - smoothstep(dy + 0.1 - ay, dy + 0.1 + ay, y));
    wc = mix(wc, alta ? vec3(0.66, 0.63, 0.56) : marco, clamp(dm - d, 0.0, 1.0));
    int cp = (dueno + color) % 4;
    vec3 pu = cp == 0 ? vec3(0.12, 0.055, 0.025) : cp == 1 ? vec3(0.04, 0.045, 0.05) : cp == 2 ? vec3(0.19, 0.11, 0.05) : vec3(0.05, 0.09, 0.14);
    pu *= 0.85 + 0.3 * az2(floor(x / (alta ? 0.6 : 0.17)) + v);
    pu *= 1.0 - 0.3 * cerca * t2(0.1, dh - 0.12, abs(x), ax) * max(t2(0.25, 1.0, y, ay), t2(1.2, 1.85, y, ay)); // tableros
    wc = mix(wc, pu, d);
    if (alta) { wc = mix(wc, vec3(0.06, 0.08, 0.1), t2(-dh + 0.1, dh - 0.1, x, ax) * t2(2.2, dy - 0.08, y, ay)); wc = mix(wc, vec3(0.012), t2(-0.015, 0.015, x, ax) * d); } // mampara de dos hojas
    wc = mix(wc, vec3(0.5, 0.46, 0.3), t2(dh - 0.16, dh - 0.09, x, ax) * t2(1.02, 1.1, y, ay)); // manilla
  }
  // raya entre casa y casa, canaleta y bajada de agua
  if (n > 1.5) wc *= 1.0 - 0.45 * (1.0 - smoothstep(0.03, 0.06 + aw, min(x0, w - x0)));
  if (ficha != ${ID.get('adobe')}) {
    wc = mix(wc, ficha == ${ID.get('condominio')} ? vec3(0.1) : vec3(0.30, 0.31, 0.30), t2(alto - 0.09, alto + 0.1, y, ay) * cerca);
    float bx = alFrente ? t2(w - 0.17, w - 0.08, x0, ax) : 0.0;
    wc = mix(wc, vec3(0.33, 0.34, 0.34), bx * cerca);
  }
  return wc;
}
// El relieve del techo según su material. h: altura (m) sobre el origen de la casa.
float techo2(int cod, float a, float h, float aw, float ap) {
  float m = C2_DET[cod & 31].w, cerca = 1.0 - smoothstep(0.02, 0.09, aw), hy = ap;
  float ch = 1.0 - smoothstep(0.02, 0.1, hy);
  if (m < 0.5) return 1.0 + 0.26 * cerca * (abs(sin(a * 15.0)) - 0.6) - 0.28 * ch * step(fract(h / 0.16), 0.2); // teja
  if (m < 1.5) return 1.0 + 0.14 * cerca * sin(a * 82.0) - 0.12 * cerca * step(fract(a / 0.8), 0.03); // zinc
  if (m < 2.5) return 1.0 + 0.2 * (1.0 - smoothstep(0.05, 0.16, aw)) * sin(a * 35.0) - 0.22 * ch * step(fract(h / 0.45), 0.08); // pizarreño
  return 1.0 - 0.2 * ch * step(fract(h / 0.11), 0.2) + 0.2 * cerca * ch * (az2(floor(a / 0.3) + floor(h / 0.11) * 13.0) - 0.5); // teja asfáltica
}
// Piezas de cerca. parte: 3 losa, 4 y 5 pilares, 6 chimenea.
vec3 color2(int cod, float parte, vec3 roof, float speck) {
  int ficha = cod & 31;
  if (parte > 5.5) return (ficha == ${ID.get('condominio')} ? vec3(0.3, 0.29, 0.27) : ficha == ${ID.get('mediterranea')} ? gMuro : vec3(0.24, 0.085, 0.05)) * (0.85 + 0.3 * speck);
  if (parte > 3.5) return vec3(0.10, 0.052, 0.025) * (0.85 + 0.3 * speck);
  if (ficha == ${ID.get('adobe')}) return vec3(0.66, 0.63, 0.56);
  return roof * (0.5 + 0.2 * speck);
}
`;

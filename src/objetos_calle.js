// Objetos de calle donde de verdad están (data/objetos_calle/, por zona; tools/calles/objetos_calle.py): semáforos y grifos (objetos de
// Mapillary, CC BY-SA 4.0), lomos de toro y refugios de paradero (OpenStreetMap, ODbL) y vallas publicitarias (OpenStreetMap,
// solo las vistas en foto). Los lomos y refugios se saben dibujar, pero hoy no vienen en los datos (no llegaron a 7 de 10). Las formas, medidas y colores se miraron en fotos; la publicidad son figuras inventadas, sin texto,
// marcas ni personas. Todo lo cercano va junto en una sola malla (una llamada de dibujo) que se rehace al caminar.
// data/vereda_viva/ (tools/calles/vereda_viva.py) suma basureros y bancas (Mapillary y OpenStreetMap), quioscos (OpenStreetMap,
// vistos en foto) y los perros y palomas, que dibuja fauna_calle.js.
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL, PROFUNDO_FRAG } from './shaders.js';

const ZONA = 4096, CELDA = 128, RENUEVA = 24, PLAZO = 2; // m, m caminados para rehacer, ms por cuadro
const SEMAFORO = 0, PEATONAL = 1, GRIFO = 2, LOMO = 3, REFUGIO = 4, VALLA = 5;
export const BASURERO = 6, BANCA = 7, QUIOSCO = 8, FAUNA = 9; // de FAUNA en adelante son animales
const ALCANCE = [320, 160, 140, 180, 260, 900, 100, 110, 170];  // m por tipo, calidad alta; la liviana, algo menos de la mitad
// radio que ocupa cada uno nuevo, para no quedar metido en un poste (los postes se ponen al caminar, no vienen en los datos)
const OCUPA = { [BASURERO]: 0.34, [BANCA]: 0.8, [QUIOSCO]: 1.1 };
const VERTICES = [150000, 54000];                // tope de la malla: calidad alta, liviana

export const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec3 color;
attribute float luz;
varying vec3 vRel, vN, vCol; varying vec2 vXZ; varying float vLuz;
void main() {
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  vRel = wp - cameraPosition; vXZ = wp.xz; vCol = color; vLuz = luz; vN = normal;
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(position, 1.0));
}`;
export const FRAG = /* glsl */ `
${ATMOS_GLSL}
${PROFUNDO_FRAG}
uniform vec2 uCoreSize; uniform sampler2D uShadow;
varying vec3 vRel, vN, vCol; varying vec2 vXZ; varying float vLuz;
void main() {
  HONDURA
  float shade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r * sombraDe(vRel);
  vec3 N = normalize(vN); if (dot(N, vRel) > 0.0) N = -N;
  vec3 amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.6);
  vec3 c = vCol * (uSunColor * max(dot(N, uSunDir), 0.0) * shade + amb * (0.95 + 0.25 * N.y));
  c = mix(c, vCol * 1.3, vLuz);
  c = applyFog(c, cameraPosition.y, vRel, length(vRel));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------- piezas ----------
// Cada molde es una lista de vértices [x, y, z, nx, ny, nz, r, g, b, luz]; x a lo largo de la calle, z hacia atrás de la cara.
const NEGRO = [0.012, 0.012, 0.014], FIERRO = [0.045, 0.048, 0.052], GALV = [0.28, 0.29, 0.30], BLANCO = [0.62, 0.62, 0.60];
const AMARILLO = [0.72, 0.42, 0.012], ROJO = [0.36, 0.018, 0.022], VIDRIO = [0.10, 0.14, 0.16], HORM = [0.22, 0.21, 0.19];
export function tri(M, a, b, c, col, luz = 0) {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
  for (const p of [a, b, c]) M.push(p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l, col[0], col[1], col[2], luz);
}
export const quad = (M, a, b, c, d, col, luz) => { tri(M, a, b, c, col, luz); tri(M, a, c, d, col, luz); };
export function caja(M, cx, y0, cz, sx, sy, sz, col, luz) { // sin la cara de abajo
  const x0 = cx - sx / 2, x1 = cx + sx / 2, z0 = cz - sz / 2, z1 = cz + sz / 2, y1 = y0 + sy;
  quad(M, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], col, luz); quad(M, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], col, luz);
  quad(M, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], col, luz); quad(M, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], col, luz);
  quad(M, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], col, luz);
}
function palo(M, cx, y0, cz, r0, r1, h, col, lados = 6, tapa = false) {
  for (let i = 0; i < lados; i++) {
    const a = (i / lados) * 6.2832, b = ((i + 1) / lados) * 6.2832, p = (t, r, y) => [cx + Math.cos(t) * r, y, cz + Math.sin(t) * r];
    quad(M, p(b, r0, y0), p(a, r0, y0), p(a, r1, y0 + h), p(b, r1, y0 + h), col);
    if (tapa) tri(M, p(b, r1, y0 + h), p(a, r1, y0 + h), [cx, y0 + h, cz], col);
  }
}
function disco(M, cx, cy, z, r, col, luz) { for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.2832, b = ((i + 1) / 6) * 6.2832; tri(M, [cx, cy, z], [cx + Math.cos(a) * r, cy + Math.sin(a) * r, z], [cx + Math.cos(b) * r, cy + Math.sin(b) * r, z], col, luz); } }

// Cabeza de semáforo mirando a −z: caja negra sobre una placa con borde blanco (así son en Santiago) y tres luces.
function cabeza(M, x, y, z, roja) {
  caja(M, x, y, z + 0.03, 0.52, 1.12, 0.03, NEGRO); // por detrás es negra
  quad(M, [x + 0.26, y, z + 0.012], [x - 0.26, y, z + 0.012], [x - 0.26, y + 1.12, z + 0.012], [x + 0.26, y + 1.12, z + 0.012], BLANCO);
  quad(M, [x + 0.225, y + 0.035, z], [x - 0.225, y + 0.035, z], [x - 0.225, y + 1.085, z], [x + 0.225, y + 1.085, z], NEGRO);
  caja(M, x, y + 0.08, z - 0.09, 0.32, 0.96, 0.17, NEGRO);
  for (const [k, on, off] of [[2, [1.0, 0.03, 0.02], [0.06, 0.008, 0.006]], [1, [1.0, 0.5, 0.02], [0.06, 0.04, 0.005]], [0, [0.02, 0.8, 0.45], [0.005, 0.05, 0.03]]]) {
    const enc = (k === 2 && roja) || (k === 0 && !roja);
    disco(M, x, y + 0.25 + k * 0.31, z - 0.181, 0.11, enc ? on : off, enc ? 1 : 0);
  }
}
// Basurero con ruedas: el que más sale en las fotos de vereda. p (0 a 99) sortea el color.
function basurero(M, p) {
  const c = p < 40 ? [0.022, 0.024, 0.027] : p < 75 ? [0.016, 0.085, 0.035] : p < 85 ? [0.02, 0.07, 0.25] : [0.33, 0.02, 0.018];
  const boca = c.map((v) => v * 1.35);
  caja(M, 0, 0.09, 0, 0.5, 0.45, 0.56, c); caja(M, 0, 0.54, 0, 0.56, 0.42, 0.64, c); caja(M, 0, 0.96, 0.01, 0.62, 0.09, 0.72, boca);
  caja(M, 0, 0.98, 0.39, 0.5, 0.04, 0.05, NEGRO); for (const x of [-0.26, 0.26]) caja(M, x, 0, 0.24, 0.07, 0.18, 0.18, NEGRO);
}
// Banca de 1,7 m con el frente hacia −z. 0: hormigón claro sin respaldo, 1: listones de madera, 2: fierro gris.
function banca(M, p) {
  if (p === 0) { caja(M, 0, 0.38, 0, 1.7, 0.09, 0.46, [0.48, 0.47, 0.43]); for (const x of [-0.62, 0.62]) caja(M, x, -0.1, 0, 0.14, 0.48, 0.36, HORM); return; }
  const c = p === 1 ? [0.17, 0.075, 0.028] : [0.20, 0.21, 0.22];
  for (const z of [-0.15, 0, 0.15]) caja(M, 0, 0.42, z, 1.7, 0.04, 0.12, c);
  for (const [y, z] of [[0.6, 0.26], [0.76, 0.3]]) caja(M, 0, y, z, 1.7, 0.12, 0.035, c);
  for (const x of [-0.72, 0.72]) { caja(M, x, -0.1, -0.16, 0.06, 0.52, 0.06, FIERRO); caja(M, x, -0.1, 0.24, 0.06, 1.0, 0.06, FIERRO); caja(M, x, 0.36, 0.03, 0.06, 0.06, 0.44, FIERRO); }
}
// Quiosco de diarios y dulces: caseta metálica de 1,8 × 1,2 m con techo de cuatro aguas y alero, sin nombre. El mostrador mira a −z.
const PINTA_Q = [[0.012, 0.072, 0.045], [0.022, 0.025, 0.03], [0.20, 0.21, 0.22], [0.025, 0.05, 0.12], [0.30, 0.025, 0.02]];
const COSAS = [[0.55, 0.5, 0.42], [0.5, 0.05, 0.04], [0.7, 0.45, 0.03], [0.05, 0.2, 0.42], [0.1, 0.3, 0.09], [0.62, 0.62, 0.6]];
function quiosco(M, p, v) {
  const c = PINTA_Q[p] || PINTA_Q[0], t = c.map((x) => x * 0.7), desde = M.length;
  caja(M, 0, -0.15, 0, 2.0, 1.12, 1.4, c); caja(M, 0, 0.97, 0.36, 2.0, 1.25, 0.68, c); caja(M, 0, 2.02, -0.34, 2.0, 0.2, 0.72, c);
  for (const x of [-0.95, 0.95]) caja(M, x, 0.97, -0.34, 0.1, 1.05, 0.72, c);
  quad(M, [0.9, 0.97, 0.015], [-0.9, 0.97, 0.015], [-0.9, 2.02, 0.015], [0.9, 2.02, 0.015], NEGRO);
  caja(M, 0, 0.97, -0.72, 1.9, 0.05, 0.18, GALV);
  for (let f = 0; f < 3; f++) for (let i = 0; i < 7; i++) { // revistas, diarios y dulces
    const x = -0.72 + i * 0.24, y = 1.08 + f * 0.3, col = COSAS[(i * 5 + f * 3 + v) % 6];
    quad(M, [x + 0.09, y, 0.005], [x - 0.09, y, 0.005], [x - 0.09, y + 0.22, 0.005], [x + 0.09, y + 0.22, 0.005], col);
  }
  for (let i = 0; i < 6; i++) { const x = -0.7 + i * 0.28; quad(M, [x + 0.11, 0.38, -0.705], [x - 0.11, 0.38, -0.705], [x - 0.11, 0.82, -0.705], [x + 0.11, 0.82, -0.705], COSAS[(i + v) % 6]); }
  for (const [x, y, w, h, k] of [[0.45, 0.6, 0.55, 0.8, 0], [-0.2, 0.75, 0.4, 0.55, 3], [-0.7, 0.5, 0.3, 0.45, 2]]) quad(M, [x - w / 2, y, 0.705], [x + w / 2, y, 0.705], [x + w / 2, y + h, 0.705], [x - w / 2, y + h, 0.705], COSAS[(k + v) % 6]); // afiches sin texto por detrás
  caja(M, 0, 2.22, -0.08, 2.4, 0.08, 1.9, t);
  const A = [-1.2, 2.3, -1.03], B = [1.2, 2.3, -1.03], C = [1.2, 2.3, 0.87], D = [-1.2, 2.3, 0.87], E = [-0.35, 2.72, -0.08], F = [0.35, 2.72, -0.08];
  quad(M, A, E, F, B, t); tri(M, B, F, C, t); quad(M, C, F, E, D, t); tri(M, D, E, A, t);
  for (let i = desde; i < M.length; i += 10) { M[i] *= 0.88; M[i + 2] *= 0.85; } // 1,8 × 1,2 m de caseta
}
const MOLDE = new Map();
function molde(tipo, p, v) { // v: variante (bit 0: color o luz)
  const k = tipo * 4096 + p * 16 + v; let M = MOLDE.get(k); if (M) return M;
  M = []; MOLDE.set(k, M);
  if (tipo === SEMAFORO) {
    const brazo = (((p >> 1) & 63) / 5) * (p & 128 ? -1 : 1), peaton = p & 1, roja = v & 1; // brazo: metros del poste a la cabeza, hacia +x o −x
    palo(M, 0, -0.2, 0, 0.085, 0.065, brazo ? 6.2 : 4.1, FIERRO, 6, true);
    cabeza(M, 0, 2.95, -0.13, roja);
    if (brazo) { caja(M, brazo / 2, 5.95, 0, Math.abs(brazo), 0.11, 0.11, FIERRO); caja(M, brazo * 0.18, 5.6, 0, 0.07, 0.36, 0.07, FIERRO); cabeza(M, brazo, 5.45, -0.08, roja); }
    if (peaton) { caja(M, 0.2, 2.3, 0.02, 0.3, 0.55, 0.2, NEGRO); disco(M, 0.2, 2.72, -0.082, 0.09, roja ? [0.05, 0.008, 0.006] : [1.0, 0.04, 0.02], roja ? 0 : 1); disco(M, 0.2, 2.45, -0.082, 0.09, roja ? [0.02, 0.8, 0.4] : [0.005, 0.05, 0.03], roja ? 1 : 0); }
  } else if (tipo === PEATONAL) {
    const roja = v & 1;
    palo(M, 0, -0.2, 0, 0.06, 0.05, 2.95, FIERRO, 6, true);
    caja(M, 0, 2.3, -0.11, 0.32, 0.6, 0.18, NEGRO);
    disco(M, 0, 2.75, -0.201, 0.1, roja ? [1.0, 0.04, 0.02] : [0.05, 0.008, 0.006], roja ? 1 : 0); disco(M, 0, 2.45, -0.201, 0.1, roja ? [0.005, 0.05, 0.03] : [0.02, 0.8, 0.4], roja ? 0 : 1);
  } else if (tipo === GRIFO) { // amarillo con la base más oscura, como en 22 de 24 detecciones miradas
    const c = [AMARILLO, [0.55, 0.36, 0.04]][v & 1], base = [c[0] * 0.55, c[1] * 0.55, c[2] * 0.6];
    palo(M, 0, -0.05, 0, 0.19, 0.14, 0.17, base); palo(M, 0, 0.12, 0, 0.105, 0.095, 0.5, c); palo(M, 0, 0.62, 0, 0.13, 0.13, 0.07, c, 6, true); palo(M, 0, 0.69, 0, 0.11, 0.035, 0.13, c, 6, true);
    caja(M, 0.12, 0.44, 0, 0.09, 0.11, 0.11, c); caja(M, -0.12, 0.44, 0, 0.09, 0.11, 0.11, c); caja(M, 0, 0.4, -0.125, 0.14, 0.15, 0.07, base);
  } else if (tipo === REFUGIO) { // el paradero de la red: estructura oscura, techo con canto rojo, vidrio atrás, banca y paleta en una punta
    const L = 3.9;
    for (const x of [-L / 2 + 0.1, 0.35, L / 2 - 0.08]) caja(M, x, -0.2, 0.55, 0.09, 2.7, 0.09, FIERRO);
    caja(M, 0, 2.5, 0.05, L + 0.3, 0.09, 1.55, FIERRO); caja(M, 0, 2.36, -0.72, L + 0.3, 0.2, 0.05, ROJO); caja(M, 0, 2.36, 0.82, L + 0.3, 0.2, 0.05, ROJO);
    caja(M, -0.78, 0.5, 0.57, 2.1, 1.6, 0.025, VIDRIO); caja(M, -0.78, 2.1, 0.55, 2.16, 0.07, 0.05, FIERRO);
    caja(M, -0.75, 0.46, 0.3, 2.0, 0.06, 0.36, GALV); for (const x of [-1.6, 0.1]) caja(M, x, 0, 0.3, 0.07, 0.46, 0.3, FIERRO);
    caja(M, 1.1, 0.35, 0.53, 1.34, 1.9, 0.1, FIERRO); aviso(M, 1.1, 0.45, 0.47, 1.18, 1.7, (p + v) % 6, -1); aviso(M, 1.1, 0.45, 0.59, 1.18, 1.7, (p + v + 2) % 6, 1);
  } else if (tipo === VALLA) { // unipolo: un tubo grueso y arriba dos caras de 10 × 4 m
    const alto = 8 + p % 4, pintura = [NEGRO, FIERRO, GALV, BLANCO][v & 3];
    palo(M, 0, -0.3, 0, 0.42, 0.36, alto + 0.3, pintura, 8, true);
    caja(M, 0, alto, 0, 10.3, 0.16, 0.9, FIERRO); caja(M, 0, alto + 4.35, 0, 10.3, 0.12, 0.7, FIERRO);
    for (const x of [-4.8, -1.6, 1.6, 4.8]) caja(M, x, alto + 0.16, 0, 0.12, 4.2, 0.5, FIERRO);
    aviso(M, 0, alto + 0.25, -0.32, 10, 4, p % 6, -1); aviso(M, 0, alto + 0.25, 0.32, 10, 4, (p + 3) % 6, 1);
    for (const x of [-3.3, 0, 3.3]) { caja(M, x, alto - 0.05, -0.75, 0.07, 0.07, 0.8, FIERRO); caja(M, x, alto - 0.1, -1.18, 0.35, 0.12, 0.18, GALV); }
  } else if (tipo === BASURERO) basurero(M, p);
  else if (tipo === BANCA) banca(M, p);
  else if (tipo === QUIOSCO) quiosco(M, p, v);
  return M;
}
// Publicidad inventada: figuras de colores (cerros, sol, franjas, círculos). Ni letras ni marcas ni personas.
const AVISOS = [
  [[0.03, 0.22, 0.45], [0.78, 0.55, 0.05], [0.62, 0.66, 0.70]], [[0.70, 0.68, 0.62], [0.45, 0.03, 0.05], [0.05, 0.08, 0.12]],
  [[0.02, 0.25, 0.14], [0.75, 0.75, 0.70], [0.55, 0.40, 0.02]], [[0.80, 0.34, 0.02], [0.80, 0.78, 0.72], [0.12, 0.04, 0.20]],
  [[0.04, 0.04, 0.06], [0.02, 0.45, 0.55], [0.70, 0.70, 0.70]], [[0.55, 0.62, 0.68], [0.10, 0.20, 0.08], [0.70, 0.12, 0.04]],
];
function aviso(M, cx, y0, z, w, h, d, cara) { // cara −1: mira a −z
  const [f, a, b] = AVISOS[d], s = -cara, X = (u) => cx + (u - 0.5) * w * s, Y = (v) => y0 + v * h, Z = (n) => z + cara * n;
  const rect = (u0, v0, u1, v1, c, n) => quad(M, [X(u0), Y(v0), Z(n)], [X(u1), Y(v0), Z(n)], [X(u1), Y(v1), Z(n)], [X(u0), Y(v1), Z(n)], c);
  const tres = (p, q, r, c, n) => tri(M, [X(p[0]), Y(p[1]), Z(n)], [X(q[0]), Y(q[1]), Z(n)], [X(r[0]), Y(r[1]), Z(n)], c);
  const bola = (u, v, r, c, n) => { for (let i = 0; i < 8; i++) { const t = (i / 8) * 6.2832, q = ((i + 1) / 8) * 6.2832; tres([u, v], [u + (Math.cos(t) * r * h) / w, v + Math.sin(t) * r], [u + (Math.cos(q) * r * h) / w, v + Math.sin(q) * r], c, n); } };
  rect(0, 0, 1, 1, f, 0);
  if (d === 0) { bola(0.76, 0.68, 0.16, a, 0.004); tres([0.05, 0], [0.34, 0.62], [0.62, 0], b, 0.008); tres([0.38, 0], [0.66, 0.46], [0.95, 0], b, 0.006); }
  else if (d === 1) { rect(0, 0, 0.42, 1, a, 0.004); rect(0.5, 0.58, 0.92, 0.72, b, 0.004); rect(0.5, 0.34, 0.82, 0.44, b, 0.004); bola(0.21, 0.5, 0.26, f, 0.008); }
  else if (d === 2) { for (let i = 0; i < 3; i++) rect(0.08 + i * 0.3, 0.2 + i * 0.1, 0.3 + i * 0.3, 0.8, i === 1 ? b : a, 0.004); }
  else if (d === 3) { bola(0.3, 0.52, 0.34, a, 0.004); bola(0.3, 0.52, 0.2, b, 0.008); rect(0.56, 0.55, 0.92, 0.68, a, 0.004); rect(0.56, 0.3, 0.8, 0.4, a, 0.004); }
  else if (d === 4) { tres([0, 0], [0.55, 0], [0, 1], a, 0.004); rect(0.52, 0.5, 0.9, 0.66, b, 0.004); bola(0.7, 0.26, 0.12, a, 0.004); }
  else { rect(0, 0, 1, 0.34, a, 0.004); bola(0.62, 0.6, 0.24, b, 0.008); rect(0.08, 0.52, 0.34, 0.66, a, 0.004); }
}

// Un archivo de zona ya descomprimido → sus objetos sumados a `celdas`: Map de celda → [x, z, tipo, giro, p, ...]
export function leer(buf, ix, iz, celdas) {
  const v = new DataView(buf);
  for (let k = 0, n = v.getUint32(4, true), o = 8; k < n; k++, o += 8) {
    const x = ix * ZONA + v.getUint16(o, true) / 10, z = iz * ZONA + v.getUint16(o + 2, true) / 10, c = Math.floor(x / CELDA) * 65536 + Math.floor(z / CELDA);
    let l = celdas.get(c); if (!l) celdas.set(c, (l = []));
    l.push(x, z, v.getUint8(o + 4), (v.getUint8(o + 5) / 256) * 6.2831853, v.getUint16(o + 6, true));
  }
  return celdas;
}

export class ObjetosCalle {
  constructor({ hf, manifest, env, shadowTex, liviano }) {
    this.hf = hf; this.k = liviano ? 0.45 : 1; this.max = VERTICES[liviano ? 1 : 0]; this.celdas = new Map(); this.index = null; this.zonas = new Set(); this.stats = { objetos: 0, tris: 0 };
    const uniforms = { ...env, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) }, uShadow: { value: shadowTex } };
    const geo = new THREE.BufferGeometry(), at = (n, s) => { const a = new THREE.BufferAttribute(new Float32Array(this.max * s), s); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, a); return a; };
    this.at = [at('position', 3), at('normal', 3), at('color', 3), at('luz', 1)]; geo.setDrawRange(0, 0);
    this.malla = new THREE.Mesh(geo, new THREE.ShaderMaterial({ defines: { PROFUNDO: 1 }, uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }));
    this.malla.frustumCulled = false; this.malla.visible = false; this.group = new THREE.Group(); this.group.add(this.malla);
    this.cx = this.cz = 1e9; this.cuando = 0;
    this.ocultos = new Set(); this.postes = null; this.omite = null; this.vereda = null; // postes: () => celdas del camino; omite: donde una cuadra ya trae lo suyo
    const indice = (d) => fetch(new URL(`../data/${d}/index.json`, import.meta.url)).then((r) => (r.ok ? r.json() : [])).catch(() => []).then((l) => l.map((k) => d + '/' + k));
    Promise.all([indice('objetos_calle'), indice('vereda_viva')]).then(([a, b]) => { this.index = new Set([...a, ...b]); });
  }

  _pide(x, z) { // las zonas a menos de lo que se ve
    const R = ALCANCE[VALLA] * this.k;
    for (let i = Math.floor((x - R) / ZONA); i <= Math.floor((x + R) / ZONA); i++) for (let j = Math.floor((z - R) / ZONA); j <= Math.floor((z + R) / ZONA); j++) for (const d of ['objetos_calle', 'vereda_viva']) {
      const k = `${d}/${i}_${j}`; if (!this.index.has(k) || this.zonas.has(k)) continue;
      this.zonas.add(k);
      fetch(new URL(`../data/${k}.bin`, import.meta.url))
        .then((r) => new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
        .then((b) => { leer(b, i, j, this.celdas); this.cx = 1e9; })
        .catch((e) => { console.warn('[objetos]', e); });
    }
  }

  update(camera) {
    if (!this.index) return;
    const x = camera.position.x, z = camera.position.z, ahora = performance.now();
    // al caminar, y cada 2 s porque el relieve de cerca se termina de tallar después
    if (Math.hypot(x - this.cx, z - this.cz) < RENUEVA && ahora - this.cuando < 2000) return;
    this.cx = x; this.cz = z; this.cuando = ahora; this._pide(x, z);
    const R = ALCANCE[VALLA] * this.k, cerca = [];
    for (let i = Math.floor((x - R) / CELDA); i <= Math.floor((x + R) / CELDA); i++) for (let j = Math.floor((z - R) / CELDA); j <= Math.floor((z + R) / CELDA); j++) {
      const l = this.celdas.get(i * 65536 + j); if (!l) continue;
      for (let q = 0; q < l.length; q += 5) { if (l[q + 2] >= FAUNA) continue; const d = Math.hypot(l[q] - x, l[q + 1] - z); if (d < ALCANCE[l[q + 2]] * this.k) cerca.push([d, l, q]); }
    }
    cerca.sort((a, b) => a[0] - b[0]);
    const poste = this._postesCerca(x, z, ALCANCE[QUIOSCO] * this.k + 2); this.ocultos.clear();
    const [P, N, C, L] = this.at.map((a) => a.array); let n = 0, total = 0;
    this.malla.position.set(x, 0, z); this.malla.updateMatrixWorld();
    for (const [, l, q] of cerca) {
      const ox = l[q], oz = l[q + 1], tipo = l[q + 2], giro = l[q + 3], p = l[q + 4];
      if (OCUPA[tipo] && ((this.omite && this.omite(ox, oz)) || poste(ox, oz, giro, tipo))) { this.ocultos.add(ox * 1e6 + oz); continue; }
      if (tipo !== LOMO && this.tapa && this.tapa(ox, oz, tipo === GRIFO ? 1.5 : tipo === VALLA ? 12 : 6)) continue; // no atraviesan pasos sobre nivel
      const v = (Math.floor(Math.abs(Math.sin(ox * 12.9898 + oz * 78.233)) * 43758.5453) % 8);
      const M = tipo === LOMO ? this._lomo(ox, oz, giro, p / 10) : molde(tipo, p, tipo === VALLA ? v & 3 : tipo === GRIFO ? (v ? 0 : 1) : v & 1);
      if (n + M.length / 10 > this.max) break;
      const y = tipo === LOMO ? 0 : tipo >= BASURERO ? this.suelo(ox, oz) : this.hf.height(ox, oz, true), co = Math.cos(giro), si = Math.sin(giro);
      for (let i = 0; i < M.length; i += 10, n++) {
        const o = n * 3;
        P[o] = ox - x + M[i] * co + M[i + 2] * si; P[o + 1] = y + M[i + 1]; P[o + 2] = oz - z - M[i] * si + M[i + 2] * co;
        N[o] = M[i + 3] * co + M[i + 5] * si; N[o + 1] = M[i + 4]; N[o + 2] = -M[i + 3] * si + M[i + 5] * co;
        C[o] = M[i + 6]; C[o + 1] = M[i + 7]; C[o + 2] = M[i + 8]; L[n] = M[i + 9];
      }
      total++;
    }
    this.malla.geometry.setDrawRange(0, n); this.malla.visible = n > 0;
    for (const a of this.at) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
    this.stats = { objetos: total, tris: n / 3 };
  }

  // lo nuevo se para sobre la vereda dibujada (15 cm sobre el relieve), donde la hay
  suelo(x, z) { const y = this.hf.height(x, z, true); return this.vereda ? Math.max(y, this.vereda.cota(x, z)) : y; }

  // ¿Hay un poste metido en (x, z)? Se juntan una vez por malla los postes cercanos, en cuadros de 8 m.
  _postesCerca(x, z, R) {
    const G = new Map();
    if (this.postes) for (const c of this.postes().values()) {
      if (!c.postes || c.x0 > x + R || c.z0 > z + R || c.x0 < x - R - 600 || c.z0 < z - R - 600) continue;
      for (const l of c.postes.values()) for (const p of l) { const k = Math.floor(p.x / 8) * 65536 + Math.floor(p.z / 8); let g = G.get(k); if (!g) G.set(k, (g = [])); g.push(p); }
    }
    return (ox, oz, giro, tipo) => {
      const largo = tipo === BANCA ? 0.6 : 0, r = tipo === BANCA ? 0.45 : OCUPA[tipo], ux = Math.cos(giro), uz = -Math.sin(giro);
      const i = Math.floor(ox / 8), j = Math.floor(oz / 8);
      for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (const p of G.get(a * 65536 + b) || []) {
        const u = Math.max(-largo, Math.min(largo, (p.x - ox) * ux + (p.z - oz) * uz));
        if (Math.hypot(p.x - ox - ux * u, p.z - oz - uz * u) < r + 0.15) return true;
      }
      return false;
    };
  }

  // Lomo de toro: franja pintada de amarillo con triángulos blancos, de 3,6 m por el ancho de la calzada, sobre la rasante.
  // x cruza la calle, z a lo largo. Las alturas salen del suelo, así que se arma en el lugar (y se guarda mientras se use).
  _lomo(ox, oz, giro, hw) {
    const M = [], co = Math.cos(giro), si = Math.sin(giro), F = [[-1.8, 0.015], [-1.1, 0.085], [1.1, 0.085], [1.8, 0.015]], n = Math.max(2, Math.ceil(hw * 2 / 1.6));
    const Y = (x, z) => this.hf.height(ox + x * co + z * si, oz - x * si + z * co, true);
    for (let i = 0; i < n; i++) {
      const a = -hw + (i * 2 * hw) / n, b = -hw + ((i + 1) * 2 * hw) / n, ya = F.map(([z]) => Y(a, z)), yb = F.map(([z]) => Y(b, z));
      for (let j = 0; j < 3; j++) quad(M, [a, ya[j] + F[j][1], F[j][0]], [a, ya[j + 1] + F[j + 1][1], F[j + 1][0]], [b, yb[j + 1] + F[j + 1][1], F[j + 1][0]], [b, yb[j] + F[j][1], F[j][0]], [0.50, 0.33, 0.035]);
      const m = (a + b) / 2, w = (b - a) * 0.3, ym = (j, z) => (ya[j] + yb[j]) / 2 + (ya[j + 1] + yb[j + 1] - ya[j] - yb[j]) / 2 * ((z - F[j][0]) / (F[j + 1][0] - F[j][0]));
      for (const [j, z0, z1] of [[0, -1.75, -1.15], [2, 1.75, 1.15]]) {
        const y0 = ym(j, z0) + (j ? F[3][1] : F[0][1]) + 0.006, y1 = ym(j, z1) + F[1][1] + 0.006;
        tri(M, [m - w, y0, z0], [m, y1, z1], [m + w, y0, z0], [0.55, 0.55, 0.52]);
      }
    }
    return M;
  }

  // Corrige (x, z) para que un cuerpo de radio r no atraviese postes, grifos ni el fondo de un refugio.
  choca(x, z, y, r = 0.33) {
    const p = [x, z];
    const i0 = Math.floor(x / CELDA), j0 = Math.floor(z / CELDA);
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) {
      if (x < i * CELDA - 8 || x > (i + 1) * CELDA + 8 || z < j * CELDA - 8 || z > (j + 1) * CELDA + 8) continue;
      const l = this.celdas.get(i * 65536 + j); if (!l) continue;
      for (let q = 0; q < l.length; q += 5) {
        const tipo = l[q + 2]; if (tipo === LOMO || tipo >= FAUNA || Math.abs(l[q] - p[0]) > 4 || Math.abs(l[q + 1] - p[1]) > 4) continue;
        if (OCUPA[tipo] && this.ocultos.has(l[q] * 1e6 + l[q + 1])) continue;
        let ax = l[q], az = l[q + 1], bx = ax, bz = az, gr = [0.09, 0.07, 0.15, 0, 0.06, 0.42, 0.34, 0.3, 0.68][tipo];
        if (tipo === BANCA || tipo === QUIOSCO) { const m = tipo === BANCA ? 0.65 : 0.35, co = Math.cos(l[q + 3]) * m, si = Math.sin(l[q + 3]) * m; ax -= co; az += si; bx += co; bz -= si; }
        if (tipo === REFUGIO) { const co = Math.cos(l[q + 3]), si = Math.sin(l[q + 3]); ax = l[q] - 1.85 * co + 0.56 * si; az = l[q + 1] + 1.85 * si + 0.56 * co; bx = l[q] + 1.87 * co + 0.56 * si; bz = l[q + 1] - 1.87 * si + 0.56 * co; }
        const ex = bx - ax, ez = bz - az, u = Math.max(0, Math.min(1, ((p[0] - ax) * ex + (p[1] - az) * ez) / (ex * ex + ez * ez || 1)));
        const dx = p[0] - ax - ex * u, dz = p[1] - az - ez * u, d = Math.hypot(dx, dz), lim = r + gr;
        if (d >= lim || d < 1e-4) continue;
        const suelo = tipo >= BASURERO ? this.suelo(l[q], l[q + 1]) : this.hf.height(ax, az, true);
        if (y > suelo + (tipo === GRIFO || tipo === BANCA ? 0.8 : tipo === BASURERO ? 1.05 : 3) || y < suelo - 1.5) continue;
        p[0] += (dx / d) * (lim - d); p[1] += (dz / d) * (lim - d);
      }
    }
    return p;
  }
}

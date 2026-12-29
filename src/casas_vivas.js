// Casas intervenidas: cobertizos entre la casa y el cierro, planchas de zinc manchadas u oxidadas, chimeneas, platos satelitales y
// antenas de TV. Las proporciones están contadas en 135 fotos de calle (Mapillary, CC BY-SA 4.0) con 471 casas, por grupo de comunas
// (data/casas_vivas.bin: grilla de 500 m). Qué casa lleva qué, y sus medidas y colores, son sorteo fijo según su posición: no es un
// dato de cada casa. Todo va en una sola malla (una llamada de dibujo) que se rehace de a poco al caminar.
import { rutaZona, sumaPoniente } from './poniente.js';
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL, PROFUNDO_FRAG } from './shaders.js';
import { DE_FICHA } from './casas_fichas.js';
import { pendiente, APAGADO as SIN_CASAS2 } from './casas_2.js';

const PASO = 14, PLAZO = 1.2;              // m caminados para rehacer; ms por cuadro
const CERCA = 120, LEJOS = 250;            // m: antenas, platos y chimeneas; cobertizos y planchas
const VERTICES = [90000, 24000];           // tope de la malla: calidad alta, liviana
// Probabilidad de INTENTAR cada agregado, por grupo (alto, medio, popular, pueblo): la de la foto, corregida por las casas donde no cabe.
export const INTENTA = {
  cobertizo: [0.37, 0.47, 0.86, 0.35],
  plancha: [0.047, 0.038, 0.118, 0.136],
  chimenea: [0.084, 0.047, 0.031, 0.068],
  plato: [0.024, 0.038, 0.094, 0.055],
  antena: [0.024, 0.019, 0.056, 0.068],
};
export const BITS = { cobertizo: 1, plancha: 2, chimenea: 4, plato: 8, antena: 16 };

const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec3 color;
varying vec3 vRel, vN, vCol; varying vec2 vXZ; varying float vU;
void main() {
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  vRel = wp - cameraPosition; vXZ = wp.xz; vCol = color; vN = normal; vU = dot(position.xz, vec2(-normal.z, normal.x) + vec2(0.71, 0.71));
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(position, 1.0));
}`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
${PROFUNDO_FRAG}
uniform vec2 uCoreSize; uniform sampler2D uShadow;
varying vec3 vRel, vN, vCol; varying vec2 vXZ; varying float vU;
void main() {
  HONDURA
  float shade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r * sombraDe(vRel);
  vec3 N = normalize(vN); if (dot(N, vRel) > 0.0) N = -N;
  vec3 amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.6);
  vec3 c = vCol * (uSunColor * max(dot(N, uSunDir), 0.0) * shade + amb * (0.9 + 0.25 * N.y));
  c = applyFog(c, cameraPosition.y, vRel, length(vRel));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const fr = (v) => v - Math.floor(v);
export const azar = (x, z, s) => fr(Math.sin(Math.round(x * 4) * 12.9898 + Math.round(z * 4) * 78.233 + s * 37.719) * 43758.5453);

// ---------- la casa como la dibuja el vertex shader de props.js (TYPE 5) ----------
// c: celda de casas (x, y, z, giro, medidas, semilla). Devuelve null si no es una casa de uno o dos pisos corriente.
export function casa(c, i) {
  const w = c[i + 3], sc = c[i + 4], v = c[i + 5];
  if (sc >= 0 || v >= 3 || (c.tipo && c.tipo[i / 6] === 1)) return null; // sin huella, de 3 pisos o más, galpón
  const T = Math.max(0, Math.floor(0.02 - w / 6.2831853)), giro = w + 6.2831853 * T, kc = Math.floor(Math.floor(T / 200) - 9.5);
  if (kc > 18.5) return null; // local a la calle
  const q = -sc, L = Math.floor(q / 1000) * 0.1, W = (q - Math.floor(q / 1000) * 1000) * 0.1;
  if (L * W < 18 || L * W > 320) return null;
  const pisos = v < 0.95 ? 0.68 + 0.16 * v / 0.94 : Math.max(1, Math.floor(v));
  let H = pisos * 2.9 + 0.3 + (pisos < 2.5 ? (fr(v * 7.31) - 0.35) * 0.9 : 0);
  let k = W < 13 ? Math.min(1.2, W / 5.4) * (0.7 + 0.55 * fr(v * 3.17)) : Math.min(2.2, W * 0.07);
  const t = kc < 0 ? 0 : kc > 14.5 ? (v >= 2 ? 3 : 5) : kc > 13.5 ? 5 : kc > 12.5 ? 1 : kc > 11.5 ? 2 : (kc % 6) + 1;
  if (t) k = Math.min(1.3, W / 5.4) * [0, 0.18, 0.42, 0.78, 1.35, 0.55, 0.28][t];
  if (c.tipo && c.tipo[i / 6] > 1) k = pendiente(c.tipo[i / 6], W); // casas_2.js cambia la pendiente
  if (kc > 12.5 && kc < 13.5) H *= 1.3;
  return { x: c[i], y: c[i + 1], z: c[i + 2], co: Math.cos(giro), si: Math.sin(giro), giro, L, W, H, k, t, v,
    hx: 3.8 * L / 7, hz: 3 * W / 5.4, lx: L / 2, lz: W / 2 }; // hx, hz: medio techo (con alero); lx, lz: medio muro
}
// Punto local de la casa (lx a lo largo, lz a lo ancho) → mundo.
export const mundo = (h, lx, lz) => [h.x + h.co * lx + h.si * lz, h.z - h.si * lx + h.co * lz];
// Altura del techo sobre el punto local lz: prisma a dos aguas, alero a h.H y cumbrera 1,4·k más arriba.
export const techo = (h, lz) => h.y + h.H + 1.4 * h.k * (1 - Math.min(1, Math.abs(lz) / h.hz));

// ---------- geometría ----------
function tri(M, a, b, c, col) {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
  for (const p of [a, b, c]) M.push(p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l, col[0], col[1], col[2]);
}
const quad = (M, a, b, c, d, col) => { tri(M, a, b, c, col); tri(M, a, c, d, col); };
// Palo vertical de sección cuadrada, sin tapas.
function palo(M, x, y0, z, r, y1, col) {
  const P = [[x - r, z], [x, z + r], [x + r, z], [x, z - r]];
  for (let i = 0; i < 4; i++) { const a = P[i], b = P[(i + 1) % 4]; quad(M, [a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], col); }
}

const ZINC = [0.27, 0.285, 0.29], OSCURO = [0.055, 0.052, 0.05], OXIDO = [0.21, 0.085, 0.032], MANCHADO = [0.15, 0.125, 0.095], CLARO = [0.48, 0.49, 0.49];
const AMARILLO = [0.40, 0.34, 0.17], VERDE = [0.045, 0.17, 0.09], MADERA = [0.17, 0.075, 0.028], FIERRO = [0.035, 0.037, 0.04], LADRILLO = [0.24, 0.085, 0.05], GALV = [0.30, 0.31, 0.32], PLATO = [0.55, 0.56, 0.55];

// Cara de la casa que mira a la calle: eje (0 = ±lx, 1 = ±lz), signo y normal en el mundo.
function frente(h, nx, nz) {
  const C = [[0, 1, h.co, -h.si], [0, -1, -h.co, h.si], [1, 1, h.si, h.co], [1, -1, -h.si, -h.co]];
  let m = C[0], d = -2; for (const c of C) { const q = c[2] * nx + c[3] * nz; if (q > d) { d = q; m = c; } }
  return { eje: m[0], s: m[1], nx: m[2], nz: m[3] };
}

export function chimenea(M, h, f, s) {
  const ancha = s(1) < 0.3, lx = f.eje ? (s(2) - 0.5) * h.lx : f.s * (h.lx - 0.6 - s(2) * 0.6), lz = f.eje ? f.s * h.hz * (0.2 + 0.25 * s(3)) : (s(3) - 0.5) * h.hz;
  const [x, z] = mundo(h, lx, lz), r = ancha ? 0.22 : 0.09, b = techo(h, Math.abs(lz) + r), top = techo(h, lz) + 0.55 + 0.6 * s(4), col = ancha ? LADRILLO : s(5) < 0.5 ? GALV : OSCURO;
  palo(M, x, b - 0.03, z, r, top, col);
  if (ancha) quad(M, [x - r * 1.3, top, z], [x, top, z + r * 1.3], [x + r * 1.3, top, z], [x, top, z - r * 1.3], OSCURO);
  else for (let i = 0; i < 4; i++) { const a = i * 1.5708, c = a + 1.5708; tri(M, [x + Math.cos(a) * 0.2, top + 0.05, z + Math.sin(a) * 0.2], [x + Math.cos(c) * 0.2, top + 0.05, z + Math.sin(c) * 0.2], [x, top + 0.19, z], col); }
  return [x, b - 0.03, z, lx, Math.abs(lz) + r];
}
export function antena(M, h, f, s) {
  const lx = f.eje ? (s(11) - 0.5) * h.lx * 1.4 : f.s * (h.lx - 0.5 - s(11)), lz = f.eje ? f.s * h.hz * 0.12 : (s(12) - 0.5) * h.hz * 0.8;
  const [x, z] = mundo(h, lx, lz), b = techo(h, Math.abs(lz) + 0.025) - 0.02, top = techo(h, lz) + 1.2 + 0.9 * s(13), a = s(14) * 6.28, ux = Math.cos(a), uz = Math.sin(a);
  palo(M, x, b, z, 0.025, top, GALV);
  quad(M, [x - ux * 0.45, top - 0.05, z - uz * 0.45], [x + ux * 0.45, top - 0.05, z + uz * 0.45], [x + ux * 0.45, top - 0.01, z + uz * 0.45], [x - ux * 0.45, top - 0.01, z - uz * 0.45], FIERRO);
  for (const [d, l] of [[-0.4, 0.34], [0.02, 0.27], [0.42, 0.2]]) { const cx = x + ux * d, cz = z + uz * d; quad(M, [cx + uz * l, top - 0.03, cz - ux * l], [cx - uz * l, top - 0.03, cz + ux * l], [cx - uz * l, top + 0.02, cz + ux * l], [cx + uz * l, top + 0.02, cz - ux * l], FIERRO); }
  return [x, b, z, lx, Math.abs(lz) + 0.025];
}
export function plato(M, h, f, s) { // en el borde delantero del techo; mira al norponiente, hacia arriba
  const lx = f.eje ? (s(21) < 0.5 ? -1 : 1) * (h.lx - 0.45 - 0.4 * s(22)) : f.s * (h.hx - 0.2), lz = f.eje ? f.s * (h.hz - 0.3) : (s(21) < 0.5 ? -1 : 1) * (h.hz - 0.4 - 0.4 * s(22));
  const [x, z] = mundo(h, lx, lz), b = techo(h, Math.abs(lz) + 0.02) - 0.02, cy = techo(h, lz) + 0.45, r = 0.27 + 0.14 * s(23);
  const n = [-0.5, 0.62, -0.6], u = [0.77, 0, -0.64], v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  const p = (a, k) => [x + (u[0] * Math.cos(a) + v[0] * Math.sin(a)) * k + n[0] * 0.08, cy + (u[1] * Math.cos(a) + v[1] * Math.sin(a)) * k + n[1] * 0.08, z + (u[2] * Math.cos(a) + v[2] * Math.sin(a)) * k + n[2] * 0.08];
  palo(M, x, b, z, 0.02, cy, FIERRO);
  for (let i = 0; i < 8; i++) tri(M, [x + n[0] * 0.05, cy + n[1] * 0.05, z + n[2] * 0.05], p(i * 0.7854, r), p((i + 1) * 0.7854, r), PLATO);
  tri(M, p(-1.5708, r), [x + n[0] * 0.45, cy + n[1] * 0.45, z + n[2] * 0.45], p(-1.3, r), FIERRO);
  return [x, b, z, lx, Math.abs(lz) + 0.02];
}
// Planchas de calamina de 0,8 m en la caída que da a la calle: cada una de su tono, del alero hacia la cumbrera.
export const ALZA = 0.035; // m sobre el techo
export function plancha(M, h, f, s) {
  const lado = f.eje ? f.s : s(31) < 0.5 ? -1 : 1, largo = h.lx * 2, n = Math.max(2, Math.min(6, Math.round(largo * (0.35 + 0.5 * s(32)) / 0.8)));
  const x0 = -h.lx + s(33) * Math.max(0, largo - n * 0.8), base = s(34), pts = [];
  for (let i = 0; i < n; i++) {
    const a = x0 + i * 0.8, b = Math.min(h.hx, a + 0.78), r = fr(base + i * 0.618), col = r < 0.34 ? OXIDO : r < 0.56 ? MANCHADO : r < 0.72 ? OSCURO : r < 0.88 ? ZINC : CLARO;
    const z0 = h.hz - 0.04, z1 = fr(base * 7 + i * 0.37) < 0.6 ? 0.04 : h.hz * (0.25 + 0.3 * fr(base * 3 + i * 0.53));
    const P = [[a, lado * z0], [b, lado * z0], [b, lado * z1], [a, lado * z1]].map(([lx, lz]) => { const [x, z] = mundo(h, lx, lz), p = [x, techo(h, lz) + ALZA, z]; pts.push([...p, lx, Math.abs(lz)]); return p; });
    quad(M, ...P, col);
  }
  return pts;
}

// ---------- cobertizo ----------
const corta = (ax, az, bx, bz, cx, cz, dx, dz) => { // ¿se cruzan los segmentos ab y cd?
  const o = (px, pz, qx, qz, rx, rz) => (qx - px) * (rz - pz) - (qz - pz) * (rx - px);
  return o(ax, az, bx, bz, cx, cz) * o(ax, az, bx, bz, dx, dz) < 0 && o(cx, cz, dx, dz, ax, az) * o(cx, cz, dx, dz, bx, bz) < 0;
};
const dentro = (P, x, z) => { let s = 0; for (let i = 0; i < 4; i++) { const a = P[i], b = P[(i + 1) % 4], q = Math.sign((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0])); if (q) { if (s && q !== s) return false; s = q; } } return true; };
function aSegmento(x, z, ax, az, bx, bz) { const ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(x - ax - ex * t, z - az - ez * t); }
const distRect = (P, x, z) => (dentro(P, x, z) ? 0 : Math.min(...P.map((a, i) => aSegmento(x, z, a[0], a[1], P[(i + 1) % 4][0], P[(i + 1) % 4][1]))));
const cruzaPoligonos = (P, Q) => P.some(([x, z]) => dentro(Q, x, z)) || Q.some(([x, z]) => dentro(P, x, z)) || P.some((a, i) => Q.some((c, j) => corta(...a, ...P[(i + 1) % 4], ...c, ...Q[(j + 1) % 4])));
export const huella = (h, m = 0) => [[h.lx + m, h.lz + m], [-h.lx - m, h.lz + m], [-h.lx - m, -h.lz - m], [h.lx + m, -h.lz - m]].map(([a, b]) => mundo(h, a, b));
export const paño = (p) => { const g = p[3], l = p[4] / 2, c = Math.cos(g) * l, s = Math.sin(g) * l; return [p[0] - c, p[2] + s, p[0] + c, p[2] - s]; };

// Elige dónde cabe: pegado al muro que mira a la calle y sin pasar el cierro. E: lo de alrededor (ver _alrededor). null si no cabe.
export function sitio(h, f, s, E) {
  const largo = f.eje ? h.L : h.W, medio = f.eje ? h.lz : h.lx;
  const tx = -f.nz, tz = f.nx, ancho = Math.min(largo - 0.3, 2.7 + 2.2 * s(41)); if (ancho < 2.2) return null;
  for (const corre of [s(42) < 0.5 ? 1 : -1, s(42) < 0.5 ? -1 : 1, 0]) {
    const u = corre * (largo - ancho) / 2, fx = h.x + f.nx * (medio + 0.02) + tx * u, fz = h.z + f.nz * (medio + 0.02) + tz * u;
    // hasta dónde llega el terreno de la casa: el primer cierro que cruza cada uno de tres rayos hacia la calle
    let fondo = 99;
    for (const q of [-0.5, 0, 0.5]) {
      const ax = fx + tx * q * ancho, az = fz + tz * q * ancho; let d = 99;
      for (const p of E.cierros) {
        const [cx, cz, dx, dz] = p.s, ex = dx - cx, ez = dz - cz, den = f.nx * ez - f.nz * ex; if (Math.abs(den) < 1e-6) continue;
        const t = ((cx - ax) * ez - (cz - az) * ex) / den, k = ((cx - ax) * f.nz - (cz - az) * f.nx) / den;
        if (t > 0 && k >= -0.06 && k <= 1.06 && t < d) d = t;
      }
      fondo = Math.min(fondo, d);
      if (d > 9) { fondo = 99; break; }
    }
    if (fondo > 9) continue;
    const prof = Math.min(fondo - 0.2, 4.6); if (prof < 1.4) continue;
    const P = [[fx - tx * ancho / 2, fz - tz * ancho / 2], [fx + tx * ancho / 2, fz + tz * ancho / 2], [fx + tx * ancho / 2 + f.nx * prof, fz + tz * ancho / 2 + f.nz * prof], [fx - tx * ancho / 2 + f.nx * prof, fz - tz * ancho / 2 + f.nz * prof]];
    if (E.casas.some((o) => (o.x !== h.x || o.z !== h.z) && Math.hypot(o.x - h.x, o.z - h.z) < 40 && cruzaPoligonos(P, huella(o, 0.12)))) continue;
    if (E.cierros.some((p) => { const [cx, cz, dx, dz] = p.s; return dentro(P, cx, cz) || dentro(P, dx, dz) || P.some((a, i) => corta(a[0], a[1], P[(i + 1) % 4][0], P[(i + 1) % 4][1], cx, cz, dx, dz)); })) continue;
    if (E.arboles.some((a) => distRect(P, a[0], a[1]) < 0.7)) continue;
    if (E.locales.some((a) => distRect(P, a[0], a[1]) < 6)) continue; // no tapar el letrero de un local
    let enCalle = false; // rejilla de medio metro, más o menos, sobre todo el techo
    for (let a = 0; a <= 8 && !enCalle; a++) for (let b = 0; b <= 8 && !enCalle; b++) { const u = (a / 8 - 0.5) * ancho, w = (b / 8) * prof; enCalle = E.calle(fx + tx * u + f.nx * w, fz + tz * u + f.nz * w); }
    if (enCalle) continue;
    const suelo = P.map(([x, z]) => E.alto(x, z)), min = Math.min(...suelo), max = Math.max(...suelo); if (max - min > 0.55) continue;
    const atras = Math.min(h.y + h.H - 0.07, max + 2.78), delante = atras - 0.22 - 0.12 * s(43); if (delante - max < 2.12) continue;
    return { P, atras, delante, suelo, ancho, prof };
  }
  return null;
}
export function cobertizo(M, S, s) {
  const { P, atras, delante, suelo } = S, [a, b, c, d] = P, r = s(44), col = r < 0.34 ? ZINC : r < 0.60 ? OSCURO : r < 0.70 ? OXIDO : r < 0.80 ? AMARILLO : r < 0.92 ? CLARO : VERDE;
  const A = [a[0], atras, a[1]], B = [b[0], atras, b[1]], C = [c[0], delante, c[1]], D = [d[0], delante, d[1]], poste = s(45) < 0.6 ? FIERRO : s(45) < 0.8 ? CLARO : MADERA;
  const dentroDe = (p, q, t) => p + (q - p) * t, pie = (i, de, hacia) => [dentroDe(de[0], hacia[0], 0.06), dentroDe(de[1], hacia[1], 0.06)];
  const pd = pie(3, d, c), pc = pie(2, c, d);
  palo(M, pd[0], suelo[3] - 0.08, pd[1], 0.05, delante, poste); palo(M, pc[0], suelo[2] - 0.08, pc[1], 0.05, delante, poste);
  if (s(46) < 0.27) { // a dos aguas, con el frontón de madera a la calle
    const alza = Math.min(0.75, 0.18 * S.ancho), m1 = [(a[0] + b[0]) / 2, atras + alza, (a[1] + b[1]) / 2], m2 = [(c[0] + d[0]) / 2, delante + alza, (c[1] + d[1]) / 2];
    const teja = r < 0.5 ? OSCURO : r < 0.75 ? MADERA : OXIDO;
    quad(M, [A[0], delante + 0.02, A[2]], m1, m2, D, teja); quad(M, m1, [B[0], delante + 0.02, B[2]], C, m2, teja);
    const base = delante - 0.1;
    quad(M, [D[0], base, D[2]], [C[0], base, C[2]], C, D, MADERA);
    const e = (t) => [dentroDe(d[0], c[0], t), dentroDe(d[1], c[1], t)], mid = e(0.5), i0 = e(0.47), i1 = e(0.53);
    quad(M, [i0[0], delante, i0[1]], [i1[0], delante, i1[1]], [i1[0], delante + alza, i1[1]], [i0[0], delante + alza, i0[1]], MADERA);
    for (const t of [0, 1]) { const p = e(t), q = e(t ? 0.92 : 0.08); tri(M, [p[0], delante, p[1]], [q[0], delante, q[1]], [mid[0], delante + alza, mid[1]], MADERA); }
    return;
  }
  const g = 0.05;
  quad(M, A, B, C, D, col);
  quad(M, [A[0], atras - g, A[2]], [D[0], delante - g, D[2]], [C[0], delante - g, C[2]], [B[0], atras - g, B[2]], [col[0] * 0.5, col[1] * 0.5, col[2] * 0.5]);
  for (const [p, q] of [[D, C], [A, D], [C, B]]) quad(M, [p[0], p[1] - 0.14, p[2]], [q[0], q[1] - 0.14, q[2]], q, p, poste);
}

// Lo que lleva una casa: pone la geometría en M (cerca: antenas, platos y chimeneas; lejos: cobertizos y planchas).
// Devuelve los bits puestos. E.calleDe(x, z) → [nx, nz] hacia la calle, o null.
export function quiere(h, g, liviano) {
  const si = (k, n) => azar(h.x, h.z, n) < INTENTA[k][g];
  const q = { cobertizo: si('cobertizo', 101), plancha: si('plancha', 102), chimenea: si('chimenea', 103), plato: si('plato', 104), antena: !liviano && si('antena', 105) };
  return q.cobertizo || q.plancha || q.chimenea || q.plato || q.antena ? q : null;
}
export function poner(h, g, E, cerca, lejos, pruebas = null) {
  const s = (n) => azar(h.x, h.z, n);
  const q = quiere(h, g, E.liviano); if (!q) return 0;
  // un punto con nombre (local, consultorio, colegio, iglesia) dentro de la huella o pegado a ella: no es una casa que intervenir
  if (E.locales.some(([x, z]) => { const dx = x - h.x, dz = z - h.z; return Math.abs(h.co * dx - h.si * dz) < h.lx + 3 && Math.abs(h.si * dx + h.co * dz) < h.lz + 3; })) return 0;
  const n = E.calleDe(h.x, h.z); if (!n) return 0; // sin calle cerca no se ve desde ninguna parte
  const f = frente(h, n[0], n[1]); let bits = 0;
  if (q.cobertizo) { const S = sitio(h, f, s, E); if (S) { cobertizo(lejos, S, s); bits |= 1; if (pruebas) pruebas.push({ tipo: 'cobertizo', h, S }); } }
  const anota = (tipo, p) => pruebas && pruebas.push({ tipo, h, p });
  if (q.plancha) { anota('plancha', plancha(lejos, h, f, s)); bits |= 2; }
  if (q.chimenea) { anota('chimenea', chimenea(cerca, h, f, s)); bits |= 4; }
  if (q.plato) { anota('plato', plato(cerca, h, f, s)); bits |= 8; }
  if (q.antena) { anota('antena', antena(cerca, h, f, s)); bits |= 16; }
  return bits;
}

export async function cargaGrupos() {
  const r = await fetch(new URL('../data/casas_vivas.bin', import.meta.url)); if (!r.ok) return null;
  const b = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), v = new DataView(b);
  const i0 = v.getInt16(0, true), j0 = v.getInt16(2, true), w = v.getUint16(4, true), h = v.getUint16(6, true), C = v.getUint16(8, true), a = new Uint8Array(b, 10);
  return (x, z) => { const i = Math.floor(x / C) - i0, j = Math.floor(z / C) - j0; return i < 0 || j < 0 || i >= w || j >= h ? 3 : a[j * w + i]; };
}

export class CasasVivas {
  constructor({ hf, env, shadowTex, manifest, props, liviano }) {
    this.hf = hf; this.props = props; this.liviano = liviano;
    this.cerca = liviano ? CERCA / 2 : CERCA; this.lejos = liviano ? LEJOS / 2 : LEJOS; this.max = VERTICES[liviano ? 1 : 0];
    const uniforms = { ...env, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) }, uShadow: { value: shadowTex } };
    const geo = new THREE.BufferGeometry(), at = (n) => { const a = new THREE.BufferAttribute(new Float32Array(this.max * 3), 3); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, a); return a; };
    this.at = [at('position'), at('normal'), at('color')]; geo.setDrawRange(0, 0);
    this.malla = new THREE.Mesh(geo, new THREE.ShaderMaterial({ defines: { PROFUNDO: 1 }, uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }));
    this.malla.frustumCulled = false; this.malla.visible = false; this.group = new THREE.Group(); this.group.add(this.malla);
    this.celdas = new WeakMap(); this.propias = new Map(); this.obra = null; this.cx = this.cz = 1e9; this.sello = ''; this.cuando = 0; this.ms = 0; this.stats = { casas: 0, con: 0, tris: 0, ms: 0 };
    this.atras = [0, 1, 2].map(() => new Float32Array(this.max * 3));
    this.zonas = new Map(); this.locales = new Map(); this.indice = null; this.grupo = null; this.excluir = new Map();
    for (let i = 0; i < DE_FICHA.length; i += 2) this.excluir.set(Math.floor(DE_FICHA[i] / 32) + ',' + Math.floor(DE_FICHA[i + 1] / 32), [DE_FICHA[i], DE_FICHA[i + 1]]);
    cargaGrupos().then((g) => { this.grupo = g; }).catch((e) => console.warn('[casas vivas]', e));
  }

  // Los puntos con nombre de los letreros: en esas casas no va nada, y delante de ellos no va cobertizo.
  _pide(x, z) {
    const P = 4096, R = this.lejos + 20, ruta = (f) => new URL(rutaZona('pois', `${f}.json`), import.meta.url), lee = (f) => fetch(ruta(f)).then((r) => (r.ok ? r.json() : [])).catch(() => []);
    this.indice ||= lee('index').then((l) => { this.hay = sumaPoniente(new Set(l), 'pois'); });
    if (!this.hay) return false;
    let listo = true;
    for (let i = Math.floor((x - R) / P); i <= Math.floor((x + R) / P); i++) for (let j = Math.floor((z - R) / P); j <= Math.floor((z + R) / P); j++) {
      const k = i + '_' + j; if (!this.hay.has(k)) continue;
      const e = this.zonas.get(k); if (e === true) continue; listo = false; if (e === false) continue;
      this.zonas.set(k, false);
      lee(k).then((l) => { for (const [, , a, b] of l) { const X = a + i * P, Z = b + j * P, c = Math.floor(X / 64) + ',' + Math.floor(Z / 64); let q = this.locales.get(c); if (!q) this.locales.set(c, (q = [])); q.push([X, Z]); } this.zonas.set(k, true); });
    }
    return listo;
  }

  // Celda del juego ya armada, o armada igual que en el juego y guardada aparte.
  *_celda(ti, ix, iz) {
    const t = this.props.types[ti], k = ix * 65536 + iz, c = t.cache.get(k) || this.propias.get(ti + ':' + k); if (c) return c;
    const n = this.props._realCell(ti, ix, iz); if (!SIN_CASAS2 && ti === 5 && n.length) n.tipo = this.props._tipos?.(n); this.propias.set(ti + ':' + k, n); yield; return n;
  }
  // Lo que rodea a una celda de casas: casas vecinas, paños de cierro, troncos y locales.
  *_alrededor(ix, iz) {
    const P = this.props, C = P.types[5].cell, casas = [], cierros = [], arboles = [], locales = [];
    const x0 = ix * C - 12, z0 = iz * C - 12, x1 = (ix + 1) * C + 12, z1 = (iz + 1) * C + 12;
    const self = this, cada = function* (ti, m, f) { const T = P.types[ti].cell; for (let i = Math.floor((x0 - m) / T); i <= Math.floor((x1 + m) / T); i++) for (let j = Math.floor((z0 - m) / T); j <= Math.floor((z1 + m) / T); j++) { const c = yield* self._celda(ti, i, j); if (c) for (let k = 0; k < c.length; k += 6) f(c, k); } };
    yield* cada(5, 8, (c, k) => { const sc = c[k + 4]; if (sc >= 0) return; const q = -sc, g = c[k + 3]; casas.push({ x: c[k], z: c[k + 2], co: Math.cos(g), si: Math.sin(g), lx: Math.floor(q / 1000) * 0.05, lz: (q % 1000) * 0.05 }); });
    yield* cada(8, 0, (c, k) => { if (c[k] > x0 - 4 && c[k] < x1 + 4 && c[k + 2] > z0 - 4 && c[k + 2] < z1 + 4) cierros.push({ s: paño([c[k], c[k + 1], c[k + 2], c[k + 3], c[k + 4]]) }); });
    for (const ti of [3, 6, 9]) yield* cada(ti, 0, (c, k) => { if (ti === 3 && P.mata0 !== undefined && c[k + 5] >= P.mata0) return; arboles.push([c[k], c[k + 2]]); }); // las matas del antejardín no son árboles
    for (let i = Math.floor((x0 - 8) / 64); i <= Math.floor((x1 + 8) / 64); i++) for (let j = Math.floor((z0 - 8) / 64); j <= Math.floor((z1 + 8) / 64); j++) { const l = this.locales.get(i + ',' + j); if (l) locales.push(...l); }
    return this._entorno(casas, cierros, arboles, locales);
  }
  _entorno(casas, cierros, arboles, locales) {
    const S = this.props.streets, V = this.props.veredas, hf = this.hf;
    return { casas, cierros, arboles, locales, liviano: this.liviano, alto: (x, z) => hf.height(x, z, true),
      calle: (x, z) => !!(S && S.pisa(x, z, 0.6)) || !!(V && V.en(x, z)),
      calleDe: (x, z) => { const k = S && S.nearest(x, z, 45); return k ? [-k.nx, -k.nz] : null; } };
  }

  // Geometría de una celda de casas: { cerca, lejos, casas, con }. En pasos: cede después de cada casa.
  *_arma(c, ix, iz) {
    const cerca = [], lejos = []; let E = null, casas = 0, con = 0;
    for (let i = 0; i < c.length; i += 6) {
      const h = casa(c, i); if (!h || this._apartada(h)) continue;
      casas++;
      const g = this.grupo(h.x, h.z); if (!quiere(h, g, this.liviano)) continue;
      E ||= yield* this._alrededor(ix, iz);
      if (poner(h, g, E, cerca, lejos)) con++;
      yield;
    }
    return { cerca: Float32Array.from(cerca), lejos: Float32Array.from(lejos), casas, con };
  }
  // Una pasada completa sobre las celdas cercanas, de adentro hacia afuera.
  *_pasada(x, z, sello) {
    const P = this.props, t = P.types[5], C = t.cell, R = Math.ceil(this.lejos / C), cx = Math.floor(x / C), cz = Math.floor(z / C), l = [];
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) { const d = Math.hypot((cx + dx + 0.5) * C - x, (cz + dz + 0.5) * C - z); if (d < this.lejos) l.push([d, cx + dx, cz + dz]); }
    l.sort((a, b) => a[0] - b[0]);
    const O = { n: 0, casas: 0, con: 0, x, z, P: this.atras[0], N: this.atras[1], C: this.atras[2] };
    yield;
    for (let k = 0; k < l.length; k++) {
      const [d, ix, iz] = l[k], c = t.cache.get(ix * 65536 + iz); if (!c || !c.length) continue;
      let G = this.celdas.get(c);
      if (!G || G.sello !== sello) { G = yield* this._arma(c, ix, iz); G.sello = sello; this.celdas.set(c, G); }
      O.casas += G.casas; O.con += G.con;
      this._suma(O, G.lejos); if (d < this.cerca) this._suma(O, G.cerca);
      if (!(k & 31)) yield;
    }
    return O;
  }

  _apartada(h) { // con ficha o relevada a mano
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const p = this.excluir.get((Math.floor(h.x / 32) + i) + ',' + (Math.floor(h.z / 32) + j)); if (p && Math.hypot(p[0] - h.x, p[1] - h.z) < 6) return true; }
    // Se mira el mapa de relevados sin usar at(), que anota a quién le tocó cada uno.
    const R = this.props.relevados, l = R && R.map; if (!l) return false;
    const m = Math.max(h.L, h.W) / 2 + 6;
    for (let cz = Math.floor((h.z - m) / 32); cz <= Math.floor((h.z + m) / 32); cz++) for (let cx = Math.floor((h.x - m) / 32); cx <= Math.floor((h.x + m) / 32); cx++) for (const o of l.get(cx * 65536 + cz) || []) {
      const ox = o.x - h.x, oz = o.z - h.z; if (Math.hypot(Math.max(Math.abs(h.co * ox - h.si * oz) - h.L / 2, 0), Math.max(Math.abs(h.si * ox + h.co * oz) - h.W / 2, 0)) <= 5) return true;
    }
    return false;
  }

  update(camera) {
    const P = this.props; if (!this.grupo || !P.real) return;
    const x = camera.position.x, z = camera.position.z, ahora = performance.now();
    if (!this._pide(x, z)) return;
    if (!this.obra) {
      // lo armado vale mientras no lleguen zonas ni veredas nuevas
      const sello = (P.zoneVersion || 0) + '/' + (P.veredas && !P.veredas.faltan(x - 250, z - 250, 500) ? 1 : 0);
      // al caminar, cuando llega algo nuevo, y cada 4 s porque el juego rehace sus celdas
      if (Math.hypot(x - this.cx, z - this.cz) < PASO && sello === this.sello && ahora - this.cuando < 4000) return;
      if (sello !== this.sello || this.propias.size > 6000) this.propias.clear();
      this.cx = x; this.cz = z; this.sello = sello;
      this.obra = this._pasada(x, z, sello);
      return;
    }
    let r;
    do r = this.obra.next(); while (!r.done && performance.now() - ahora < PLAZO);
    this.ms = Math.max(this.ms, performance.now() - ahora);
    if (r.done) this._sube(r.value);
  }
  _suma(O, M) {
    const nv = M.length / 9; if (O.n + nv > this.max) return;
    for (let i = 0, o = O.n * 3; i < M.length; i += 9, o += 3) {
      O.P[o] = M[i] - O.x; O.P[o + 1] = M[i + 1]; O.P[o + 2] = M[i + 2] - O.z;
      O.N[o] = M[i + 3]; O.N[o + 1] = M[i + 4]; O.N[o + 2] = M[i + 5]; O.C[o] = M[i + 6]; O.C[o + 1] = M[i + 7]; O.C[o + 2] = M[i + 8];
    }
    O.n += nv;
  }
  _sube(O) {
    this.malla.position.set(O.x, 0, O.z); this.malla.updateMatrixWorld();
    [O.P, O.N, O.C].forEach((a, i) => { const q = this.at[i]; q.array.set(a.subarray(0, O.n * 3)); q.clearUpdateRanges(); q.addUpdateRange(0, O.n * 3); q.needsUpdate = true; });
    this.malla.geometry.setDrawRange(0, O.n); this.malla.visible = O.n > 0;
    this.stats = { casas: O.casas, con: O.con, tris: O.n / 3, ms: this.ms };
    this.cuando = performance.now(); this.obra = null;
  }
}

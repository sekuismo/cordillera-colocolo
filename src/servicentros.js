// Bencineras, techos abiertos (marquesinas, canchas techadas, ferias) y copas de agua donde dice OpenStreetMap
// (data/servicentros/, por zona; tools/lugares/bencineras.mjs, ODbL). Las formas y colores se miraron en fotos: no hay logos,
// solo los colores de cada marca y el nombre cuando OSM lo trae; los precios son cifras inventadas parecidas a las de hoy.
// Todo lo cercano va junto en una sola malla (una llamada de dibujo) que se arma de a poco al caminar: completa de cerca,
// simple de lejos. También dice qué casas no se dibujan (quedaban bajo un techo) y dónde se abren los cierros.
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL, PROFUNDO_FRAG } from './shaders.js';

const ZONA = 4096, CELDA = 128, RENUEVA = 30, PLAZO = 2; // m, m caminados para rehacer, ms por cuadro
// Hasta dónde se ve cada cosa (m): completo, simple. Calidad alta y liviana.
const ALCANCE = { b: [[380, 1300], [200, 700]], t: [[260, 900], [140, 450]], w: [[500, 3200], [250, 2300]] };
const VERTICES = [210000, 100000];

const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec4 tinte; // rgb: color; a: luz (hasta 0,5 alumbrado de noche, sobre 0,5 cosa encendida)
varying vec3 vRel, vN, vCol; varying vec2 vXZ; varying float vLuz;
void main() {
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  vRel = wp - cameraPosition; vXZ = wp.xz; vCol = tinte.rgb * tinte.rgb; vLuz = tinte.a * 2.0; vN = normal;
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(position, 1.0));
}`;
const FRAG = /* glsl */ `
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
  if (N.y < -0.5) c += vCol * dot(uSunColor, vec3(0.333)) * 0.16; // bajo un techo llega la luz que rebota en el patio
  float noche = clamp((0.156 - uSunDir.y) / 0.19, 0.0, 1.0);
  c += vCol * min(vLuz, 1.0) * noche * 1.3;                            // alumbrado por los focos
  c = mix(c, vCol * (1.0 + 1.1 * noche), clamp(vLuz - 1.0, 0.0, 1.0));  // focos, cifras y vitrinas
  c = applyFog(c, cameraPosition.y, vRel, length(vRel));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------- piezas ----------
// Un molde es un arreglo de [x, y, z, nx, ny, nz, r, g, b, luz] por vértice, en coordenadas del mundo menos su origen.
export function tri(M, a, b, c, col, luz = 0) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1;
  for (const p of [a, b, c]) M.push(p[0], p[1], p[2], nx / l, ny / l, nz / l, col[0], col[1], col[2], luz);
}
export const quad = (M, a, b, c, d, col, luz) => { tri(M, a, b, c, col, luz); tri(M, a, c, d, col, luz); };
// Caja de centro (x, z), desde y0 hasta y1, con medio largo u a lo largo del ángulo a y medio fondo v. Sin la cara de abajo.
export function caja(M, x, z, a, u, v, y0, y1, col, luz) {
  const c = Math.cos(a), s = Math.sin(a), P = (p, q, y) => [x + p * c - q * s, y, z + p * s + q * c];
  const E = [[-u, -v], [u, -v], [u, v], [-u, v]];
  for (let i = 0; i < 4; i++) { const [p, q] = E[i], [r, t] = E[(i + 1) % 4]; quad(M, P(p, q, y0), P(r, t, y0), P(r, t, y1), P(p, q, y1), col, luz); }
  quad(M, P(-u, -v, y1), P(u, -v, y1), P(u, v, y1), P(-u, v, y1), col, luz);
}
// Palo de sección redonda de (x0, y0, z0) a (x1, y1, z1).
export function palo(M, a, b, r0, r1, col, lados = 4, luz = 0) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz) || 1, ax = dx / l, ay = dy / l, az = dz / l;
  let ux = az, uz = -ax; const ul = Math.hypot(ux, uz); if (ul < 1e-3) { ux = 1; uz = 0; } else { ux /= ul; uz /= ul; }
  const vx = ay * uz, vy = az * ux - ax * uz, vz = -ay * ux;
  const P = (p, r, t) => [p[0] + (ux * Math.cos(t) + vx * Math.sin(t)) * r, p[1] + vy * Math.sin(t) * r, p[2] + (uz * Math.cos(t) + vz * Math.sin(t)) * r];
  for (let i = 0; i < lados; i++) { const t = ((i + 0.5) / lados) * 6.2832, q = ((i + 1.5) / lados) * 6.2832; quad(M, P(a, r0, t), P(a, r0, q), P(b, r1, q), P(b, r1, t), col, luz); }
}
// Anillo de revolución (copas): de radio r0 en y0 a r1 en y1; color(i) por sector.
function anillo(M, x, z, y0, r0, y1, r1, color, n, luz) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, col = typeof color === 'function' ? color(i) : color;
    const p = (t, r, y) => [x + Math.cos(t) * r, y, z + Math.sin(t) * r];
    if (r1 > 0.01) quad(M, p(a, r0, y0), p(b, r0, y0), p(b, r1, y1), p(a, r1, y1), col, luz); else tri(M, p(a, r0, y0), p(b, r0, y0), [x, y1, z], col, luz);
  }
}

// ---------- letras de trazos (rejilla de 4 × 6), para nombres y precios ----------
const LETRAS = {
  A: '0 0 0 4 2 6 4 4 4 0|0 2 4 2', B: '0 0 0 6 3 6 4 5 4 4 3 3 0 3|3 3 4 2 4 1 3 0 0 0', C: '4 5 3 6 1 6 0 5 0 1 1 0 3 0 4 1', D: '0 0 0 6 2 6 4 4 4 2 2 0 0 0',
  E: '4 6 0 6 0 0 4 0|0 3 3 3', F: '4 6 0 6 0 0|0 3 3 3', G: '4 5 3 6 1 6 0 5 0 1 1 0 3 0 4 1 4 3 2 3', H: '0 0 0 6|4 0 4 6|0 3 4 3', I: '2 0 2 6|1 0 3 0|1 6 3 6',
  J: '4 6 4 1 3 0 1 0 0 1', K: '0 0 0 6|4 6 0 2|1 3 4 0', L: '0 6 0 0 4 0', M: '0 0 0 6 2 3 4 6 4 0', N: '0 0 0 6 4 0 4 6', O: '1 0 0 1 0 5 1 6 3 6 4 5 4 1 3 0 1 0',
  P: '0 0 0 6 3 6 4 5 4 4 3 3 0 3', Q: '1 0 0 1 0 5 1 6 3 6 4 5 4 1 3 0 1 0|2 2 4 0', R: '0 0 0 6 3 6 4 5 4 4 3 3 0 3|2 3 4 0', S: '4 5 3 6 1 6 0 5 0 4 1 3 3 3 4 2 4 1 3 0 1 0 0 1',
  T: '0 6 4 6|2 6 2 0', U: '0 6 0 1 1 0 3 0 4 1 4 6', V: '0 6 2 0 4 6', W: '0 6 1 0 2 3 3 0 4 6', X: '0 0 4 6|0 6 4 0', Y: '0 6 2 3 4 6|2 3 2 0', Z: '0 6 4 6 0 0 4 0',
  0: '0 0 0 6 4 6 4 0 0 0', 1: '1 5 2 6 2 0', 2: '0 6 4 6 4 3 0 3 0 0 4 0', 3: '0 6 4 6 4 0 0 0|1 3 4 3', 4: '0 6 0 3 4 3|4 6 4 0', 5: '4 6 0 6 0 3 4 3 4 0 0 0',
  6: '4 6 0 6 0 0 4 0 4 3 0 3', 7: '0 6 4 6 2 0', 8: '0 0 0 6 4 6 4 0 0 0|0 3 4 3', 9: '4 3 0 3 0 6 4 6 4 0 0 0', '.': '1.6 0 2.4 0', '-': '0.5 3 3.5 3', '&': '4 0 1 4 2 6 3 5 0 2 1 0 2 0 4 3',
};
export const TRAZOS = {};
for (const k in LETRAS) TRAZOS[k] = LETRAS[k].split('|').map((s) => { const n = s.split(' ').map(Number), l = []; for (let i = 0; i < n.length; i += 2) l.push([n[i], n[i + 1]]); return l; });
const limpia = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9 .&-]/g, '');
// Escribe `texto` de alto `h`, centrado; punto(u, v) lleva (metros a la derecha del centro, metros sobre la base) al mundo.
export function escribe(M, texto, h, punto, col, luz, anchoMax = 1e9) {
  const t = limpia(texto); if (!t) return;
  let e = h / 6; const total = t.length * 5.6 - 1.6; if (total * e > anchoMax) e = anchoMax / total;
  const g = e * 0.55; let u0 = -(total * e) / 2;
  for (const ch of t) {
    for (const l of TRAZOS[ch] || []) for (let i = 1; i < l.length; i++) {
      const [ax, ay] = l[i - 1], [bx, by] = l[i], d = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / d, uy = (by - ay) / d, px = -uy * g, py = ux * g, ex = ux * g * 0.7, ey = uy * g * 0.7;
      const P = (x, y) => punto(u0 + x, y + (h - 6 * e) / 2);
      quad(M, P(ax * e - ex + px, ay * e - ey + py), P(ax * e - ex - px, ay * e - ey - py), P(bx * e + ex - px, by * e + ey - py), P(bx * e + ex + px, by * e + ey + py), col, luz);
    }
    u0 += 5.6 * e;
  }
}
// Un plano vertical que mira hacia el ángulo `mira`: (u, v) con u hacia la derecha de quien lo mira.
export const plano = (x, y, z, mira) => { const rx = Math.sin(mira), rz = -Math.cos(mira); return (u, v) => [x + rx * u, y + v, z + rz * u]; };

// ---------- colores de cada marca (vistos en fotos) ----------
const BLANCO = [0.72, 0.72, 0.70], GRIS_CLARO = [0.55, 0.56, 0.57], GRIS = [0.25, 0.26, 0.27], OSCURO = [0.03, 0.032, 0.035], HORM = [0.21, 0.205, 0.19], PATIO = [0.135, 0.133, 0.128];
const ROJO = [0.55, 0.02, 0.012], AMARILLO = [0.85, 0.55, 0.0], AZUL = [0.006, 0.05, 0.32], AZUL_OSC = [0.004, 0.018, 0.11], VERDE = [0.0, 0.22, 0.085], VERDE_OSC = [0.0, 0.09, 0.045], CELESTE = [0.0, 0.20, 0.48];
const LUZ_FOCO = [0.95, 0.94, 0.86], VIDRIO = [0.05, 0.085, 0.11];
// canto: franjas [desde, hasta (parte del alto), color]; surtidor; tótem [fondo, cifras]; letra del canto y del letrero de la tienda
const MARCAS = [
  { canto: [[0, 0.3, BLANCO], [0.3, 0.55, ROJO], [0.55, 1, BLANCO]], surt: [0.4, 0.04, 0.03], totem: [BLANCO, OSCURO], letra: OSCURO, tienda: GRIS },          // sin marca u otra
  { canto: [[0, 0.1, BLANCO], [0.1, 0.24, ROJO], [0.24, 0.36, BLANCO], [0.36, 1, AMARILLO]], surt: AMARILLO, totem: [BLANCO, ROJO], letra: ROJO, tienda: AMARILLO }, // Shell
  { canto: [[0, 0.22, GRIS_CLARO], [0.22, 0.5, AZUL], [0.5, 1, GRIS_CLARO]], surt: AZUL, totem: [AZUL_OSC, BLANCO], letra: AZUL, tienda: AZUL },                 // Copec
  { canto: [[0, 0.16, CELESTE], [0.16, 0.82, VERDE], [0.82, 1, BLANCO]], surt: VERDE, totem: [VERDE_OSC, BLANCO], letra: BLANCO, tienda: VERDE },                // Aramco
  { canto: [[0, 0.16, BLANCO], [0.16, 0.34, AMARILLO], [0.34, 1, VERDE]], surt: VERDE, totem: [VERDE, BLANCO], letra: BLANCO, tienda: VERDE },                    // Petrobras
  { canto: [[0, 0.3, AMARILLO], [0.3, 1, ROJO]], surt: ROJO, totem: [ROJO, BLANCO], letra: BLANCO, tienda: ROJO },                                                // Terpel
];

// ---------- formas ----------
const pts = (a, x0, z0) => { const p = []; for (let i = 0; i < a.length; i += 2) p.push([x0 + a[i] / 10, z0 + a[i + 1] / 10]); return p; };
function dentro(p, x, z) {
  let d = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) d = !d;
  return d;
}
const triangulos = (p) => THREE.ShapeUtils.triangulateShape(p.map(([x, z]) => new THREE.Vector2(x, z)), []);
const signo = (p) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a > 0 ? 1 : -1; };
// Losa con el contorno p (ya relativo), de y0 a y1: cara de abajo, de arriba y canto en franjas.
function losa(M, p, y0, y1, abajo, luzAbajo, arriba, franjas) {
  for (const [a, b, c] of triangulos(p)) {
    tri(M, [p[a][0], y0, p[a][1]], [p[b][0], y0, p[b][1]], [p[c][0], y0, p[c][1]], abajo, luzAbajo);
    tri(M, [p[a][0], y1, p[a][1]], [p[c][0], y1, p[c][1]], [p[b][0], y1, p[b][1]], arriba);
  }
  for (let i = 0; i < p.length; i++) {
    const [ax, az] = p[i], [bx, bz] = p[(i + 1) % p.length];
    for (const [d, h, col] of franjas) { const u = y0 + (y1 - y0) * d, v = y0 + (y1 - y0) * h; quad(M, [ax, u, az], [bx, u, bz], [bx, v, bz], [ax, v, az], col, 0.22); }
  }
}
// Recorta el contorno p al cuadrado [x0, x1] × [z0, z1].
function recorta(p, x0, z0, x1, z1) {
  for (const [eje, lim, s] of [[0, x0, 1], [0, x1, -1], [1, z0, 1], [1, z1, -1]]) {
    const o = [];
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length], da = (a[eje] - lim) * s, db = (b[eje] - lim) * s;
      if (da >= 0) o.push(a);
      if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    p = o; if (p.length < 3) return null;
  }
  return p;
}
const azar = (x, z, k) => { let h = Math.imul(Math.round(x * 4), 374761393) ^ Math.imul(Math.round(z * 4), 668265263) ^ Math.imul(k + 1, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ---------- un archivo de zona ----------
export function leerZona(j, ix, iz) {
  const x0 = ix * ZONA, z0 = iz * ZONA, obj = [], tapadas = [], abre = [];
  for (const o of j.b) {
    const e = { k: 'b', m: o.b, n: o.n || '', h: o.h, T: o.T.map((p) => pts(p, x0, z0)), c: pts(o.c, x0, z0), i: [], s: o.s && { x: x0 + o.s[0] / 10, z: z0 + o.s[1] / 10, a: o.s[2], w: o.s[3] / 10, d: o.s[4] / 10 }, t: o.t && { x: x0 + o.t[0] / 10, z: z0 + o.t[1] / 10, a: o.t[2] }, p: o.p && pts(o.p, x0, z0), f: pts(o.f, x0, z0) };
    for (let i = 0; i < o.i.length; i += 4) e.i.push({ x: x0 + o.i[i] / 10, z: z0 + o.i[i + 1] / 10, a: o.i[i + 2], l: o.i[i + 3] / 10 });
    const r = e.T[0] ? e.T[0][0] : e.t ? [e.t.x, e.t.z] : null; if (!r) continue;
    e.x = r[0]; e.z = r[1]; obj.push(e);
  }
  for (const o of j.t) { const P = pts(o.P, x0, z0); obj.push({ k: 't', h: o.h, col: o.k, P, c: pts(o.c, x0, z0), x: P[0][0], z: P[0][1] }); }
  for (const w of j.w) obj.push({ k: 'w', x: x0 + w[0] / 10, z: z0 + w[1] / 10, h: w[2] / 10, r: w[3] / 10, tipo: w[4], franja: w[5], aa: w[6] });
  for (let i = 0; i < j.q.length; i += 2) tapadas.push((x0 * 16 + j.q[i]) * 1e7 + (z0 * 16 + j.q[i + 1]));
  for (const a of j.a) abre.push(pts(a, x0, z0));
  return { obj, tapadas, abre };
}

// Lo que choca de un objeto: círculos [x, z, r] y cajas [x, z, ángulo, medio largo, medio fondo], cada uno con su alto.
export function solidos(o) {
  const S = [];
  if (o.k === 'b') {
    for (const [x, z] of o.c) S.push([x, z, 0, 0.19, 0.19, 5]);
    for (const i of o.i) for (const s of [-1, 1]) S.push([i.x + Math.cos(i.a) * s * i.l * 0.3, i.z + Math.sin(i.a) * s * i.l * 0.3, i.a, 0.45, 0.27, 2]);
    if (o.s) S.push([o.s.x, o.s.z, o.s.a + Math.PI / 2, o.s.w / 2, o.s.d / 2, 3.8]);
    if (o.t) S.push([o.t.x, o.t.z, o.t.a, 0.9, 0.24, 6]);
    for (const [x, z] of o.f) S.push([x, z, 0, 0.07, 0.07, 8]);
  } else if (o.k === 't') for (const [x, z] of o.c) S.push([x, z, 0, 0.09, 0.09, o.h]);
  else if (o.tipo === 2) for (let i = 0; i < 4; i++) { const a = 0.785 + i * 1.5708; S.push([o.x + Math.cos(a) * o.r, o.z + Math.sin(a) * o.r, a, 0.1, 0.1, o.h]); }
  else { const r = Math.min(o.r * 0.55, Math.max(1.3, o.r * 0.5)) * (o.tipo === 1 ? 1.25 : 1); for (let i = 0; i < 2; i++) S.push([o.x, o.z, i * 0.785, r * 0.92, r * 0.92, o.h]); }
  return S;
}

// ---------- el molde de cada objeto ----------
function* bencinera(M, o, hf, calles, simple) { // cede a cada rato: el patio y las letras no caben en un cuadro
  const x0 = o.x, z0 = o.z, K = MARCAS[o.m], Y = (x, z) => hf.height(x, z, true);
  const rel = (p) => p.map(([x, z]) => [x - x0, z - z0]);
  let techo = -1e9; for (const p of o.T) for (const [x, z] of p) techo = Math.max(techo, Y(x, z));
  techo += o.h;
  const bajoTecho = (x, z) => o.T.some((p) => dentro(p, x, z));
  if (o.p && !simple) { // el patio, pegado al suelo, en baldosas de 2 m y sin pisar la calzada
    const P = o.p, xs = P.map((q) => q[0]), zs = P.map((q) => q[1]), G = 2, altos = new Map(); // las esquinas se comparten entre baldosas
    const alto = (x, z) => { const k = Math.round(x * 50) * 1e8 + Math.round(z * 50); let y = altos.get(k); if (y === undefined) altos.set(k, (y = Y(x, z))); return y; };
    for (let i = Math.floor(Math.min(...xs) / G); i < Math.ceil(Math.max(...xs) / G); i++) for (let j = Math.floor(Math.min(...zs) / G); j < Math.ceil(Math.max(...zs) / G); j++) {
      if (!(j & 1)) yield;
      const q = recorta(P, i * G, j * G, (i + 1) * G, (j + 1) * G); if (!q) continue;
      const cx = (i + 0.5) * G, cz = (j + 0.5) * G; if (calles && calles.pisa(cx, cz, 1.3)) continue;
      const bajo = bajoTecho(cx, cz), tono = 0.95 + 0.1 * azar(cx, cz, 1), col = [PATIO[0] * tono, PATIO[1] * tono, PATIO[2] * tono], luz = bajo ? 0.75 : 0.1;
      const v = q.map(([x, z]) => [x - x0, alto(x, z) + 0.05, z - z0]);
      for (let k = 2; k < v.length; k++) tri(M, v[0], v[k], v[k - 1], col, luz);
    }
  }
  for (const p of o.T) { // cubierta: cara de abajo blanca, canto de la marca
    yield;
    const r = rel(p);
    losa(M, r, techo, techo + 0.9, BLANCO, 0.75, GRIS_CLARO, K.canto);
    if (simple) continue;
    const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]);
    let n = 0; // focos cuadrados en la cara de abajo
    for (let x = Math.min(...xs) + 2; x < Math.max(...xs) - 1 && n < 60; x += 4) for (let z = Math.min(...zs) + 2; z < Math.max(...zs) - 1; z += 4) {
      if (!dentro(p, x, z) || !dentro(p, x + 0.6, z + 0.6) || !dentro(p, x - 0.6, z - 0.6)) continue; n++;
      const a = x - x0, b = z - z0, y = techo - 0.02; quad(M, [a - 0.3, y, b - 0.3], [a + 0.3, y, b - 0.3], [a + 0.3, y, b + 0.3], [a - 0.3, y, b + 0.3], LUZ_FOCO, 2);
    }
    if (o.n) { // el nombre en los dos lados más largos del canto
      const s = signo(p), lados = r.map((a, i) => { const b = r[(i + 1) % r.length]; return [Math.hypot(b[0] - a[0], b[1] - a[1]), a, b]; }).sort((a, b) => b[0] - a[0]).slice(0, 2);
      for (const [L, a, b] of lados) {
        if (L < 4) continue;
        const nx = ((b[1] - a[1]) / L) * s, nz = (-(b[0] - a[0]) / L) * s, mira = Math.atan2(nz, nx);
        const alto = o.m === 0 ? 0.3 : o.m === 1 ? 0.42 : 0.36; // el nombre va sobre la franja principal de la marca
        const y = techo + [0.56, 0.42, 0.5, 0.26, 0.4, 0.45][o.m];
        escribe(M, o.n, alto, plano((a[0] + b[0]) / 2 + nx * 0.03, y, (a[1] + b[1]) / 2 + nz * 0.03, mira), K.letra, 1.3, L * 0.7);
      }
    }
  }
  for (const [x, z] of o.c) caja(M, x - x0, z - z0, 0, 0.19, 0.19, Y(x, z) - 0.2, techo, BLANCO, 0.65);
  if (!simple) for (const i of o.i) { // islas de hormigón con sus surtidores
    yield;
    const y = Y(i.x, i.z), a = i.x - x0, b = i.z - z0;
    caja(M, a, b, i.a, i.l / 2, 0.6, y - 0.2, y + 0.15, HORM, 0.45);
    for (const s of [-1, 1]) {
      const px = a + Math.cos(i.a) * s * i.l * 0.3, pz = b + Math.sin(i.a) * s * i.l * 0.3;
      caja(M, px, pz, i.a, 0.42, 0.24, y + 0.15, y + 0.55, GRIS, 0.4);
      caja(M, px, pz, i.a, 0.4, 0.22, y + 0.55, y + 1.45, K.surt, 0.4);
      caja(M, px, pz, i.a, 0.45, 0.27, y + 1.45, y + 1.85, BLANCO, 0.45);
      for (const c of [-1, 1]) { // pantalla y manguera por cada cara
        const mira = i.a + c * Math.PI / 2, P = plano(px + Math.cos(mira) * 0.245, y, pz + Math.sin(mira) * 0.245, mira);
        quad(M, P(-0.22, 1.02), P(0.22, 1.02), P(0.22, 1.34), P(-0.22, 1.34), OSCURO, 0);
        quad(M, P(-0.14, 0.62), P(-0.09, 0.62), P(-0.09, 0.98), P(-0.14, 0.98), OSCURO, 0);
        quad(M, P(0.08, 0.62), P(0.13, 0.62), P(0.13, 0.98), P(0.08, 0.98), OSCURO, 0);
      }
    }
  }
  yield;
  if (o.s) { // tienda baja con vitrina larga y letrero
    const s = o.s, a = s.x - x0, b = s.z - z0, giro = s.a + Math.PI / 2;
    let y = -1e9, bajo = 1e9;
    for (const i of [-1, 1]) for (const j of [-1, 1]) { const h = Y(s.x + Math.cos(giro) * s.w / 2 * i + Math.cos(s.a) * s.d / 2 * j, s.z + Math.sin(giro) * s.w / 2 * i + Math.sin(s.a) * s.d / 2 * j); y = Math.max(y, h); bajo = Math.min(bajo, h); }
    caja(M, a, b, giro, s.w / 2, s.d / 2, bajo - 0.3, y + 3.5, [0.62, 0.61, 0.57], 0.1);
    caja(M, a, b, giro, s.w / 2 + 0.08, s.d / 2 + 0.08, y + 3.5, y + 3.75, GRIS, 0);
    const P = plano(a + Math.cos(s.a) * (s.d / 2 + 0.03), y, b + Math.sin(s.a) * (s.d / 2 + 0.03), s.a), w = s.w / 2 - 0.3;
    quad(M, P(-w, 2.7), P(w, 2.7), P(w, 3.4), P(-w, 3.4), K.tienda, 0.5);
    quad(M, P(-w, 0.25), P(w, 0.25), P(w, 2.45), P(-w, 2.45), VIDRIO, simple ? 0.7 : 1.35);
    if (!simple) {
      const F = plano(a + Math.cos(s.a) * (s.d / 2 + 0.06), y, b + Math.sin(s.a) * (s.d / 2 + 0.06), s.a);
      for (let u = -w; u <= w + 0.01; u += (2 * w) / Math.max(2, Math.round((2 * w) / 1.5))) quad(M, F(u - 0.04, 0.2), F(u + 0.04, 0.2), F(u + 0.04, 2.5), F(u - 0.04, 2.5), GRIS_CLARO, 0.3);
      for (const [u0, u1] of [[-0.65, -0.05], [0.05, 0.65]]) quad(M, F(u0, 0.05), F(u1, 0.05), F(u1, 2.2), F(u0, 2.2), [0.09, 0.14, 0.17], 1.4);
      escribe(M, o.n || 'TIENDA', 0.42, (u, v) => F(u, v + 2.84), o.m === 1 ? ROJO : BLANCO, 1.4, w * 1.6);
    }
  }
  yield;
  if (o.t) { // tótem de precios
    const t = o.t, y = Y(t.x, t.z), a = t.x - x0, b = t.z - z0, giro = t.a, [fondo, cifra] = K.totem, H = o.m === 0 ? 5 : 6.2; // las caras miran a lo largo de la calle
    const co = Math.cos(giro), si = Math.sin(giro);
    for (const s of [-0.6, 0.6]) caja(M, a + co * s, b + si * s, giro, 0.12, 0.14, y - 0.3, y + 1.3, GRIS, 0.2);
    caja(M, a, b, giro, 0.85, 0.2, y + 1.2, y + H - 1.1, fondo, 0.55);
    caja(M, a, b, giro, 0.9, 0.23, y + H - 1.1, y + H, o.m === 1 ? AMARILLO : o.m === 2 ? AZUL : o.m === 5 ? ROJO : o.m ? VERDE : GRIS_CLARO, 0.7);
    if (!simple) for (const c of [1, -1]) {
        yield;
        const mira = giro + c * Math.PI / 2, F = plano(a + Math.cos(mira) * 0.245, y, b + Math.sin(mira) * 0.245, mira);
        if (o.n) escribe(M, o.n, 0.4, (u, v) => F(u, v + H - 0.75), o.m === 1 ? ROJO : o.m === 0 ? OSCURO : BLANCO, 1.4, 1.55);
        const filas = [['93', 0], ['95', 1], ['97', 2], ['DI', 3]];
        for (const [et, k] of filas) {
          const v = H - 1.9 - k * (H - 3) / 4, precio = String(1180 + k * 45 + Math.floor(azar(o.x, o.z, k + 11) * 40) - (k === 3 ? 330 : 0));
          escribe(M, et, 0.3, (u, w) => F(u - 0.6, w + v), o.m === 1 || o.m === 0 ? OSCURO : BLANCO, 1.1, 0.3);
          escribe(M, precio.length > 3 ? precio[0] + '.' + precio.slice(1) : precio, 0.48, (u, w) => F(u + 0.22, w + v - 0.06), cifra, 1.5, 1.0);
        }
    }
  }
  for (const [x, z] of o.f) { // asta con bandera
    const y = Y(x, z), a = x - x0, b = z - z0;
    palo(M, [a, y - 0.2, b], [a, y + 7.5, b], 0.07, 0.05, GRIS_CLARO);
    if (simple) continue;
    const g = azar(x, z, 2) * 6.28, P = (u, v) => [a + Math.cos(g) * u, y + 6.3 + v - u * 0.12, b + Math.sin(g) * u];
    if (azar(x, z, 5) < 0.6) { // chilena
      quad(M, P(0.55, 0.55), P(1.65, 0.55), P(1.65, 1.1), P(0.55, 1.1), BLANCO, 0.2);
      quad(M, P(0, 0.55), P(0.55, 0.55), P(0.55, 1.1), P(0, 1.1), AZUL, 0.2);
      quad(M, P(0, 0), P(1.65, 0), P(1.65, 0.55), P(0, 0.55), ROJO, 0.2);
      for (let k = 0; k < 5; k++) { const t = k * 1.2566 + 1.5708; tri(M, P(0.275 + Math.cos(t) * 0.17, 0.825 + Math.sin(t) * 0.17), P(0.275 + Math.cos(t + 2.51) * 0.07, 0.825 + Math.sin(t + 2.51) * 0.07), P(0.275 + Math.cos(t - 2.51) * 0.07, 0.825 + Math.sin(t - 2.51) * 0.07), BLANCO, 0.2); }
    } else quad(M, P(0, 0), P(1.65, 0), P(1.65, 1.1), P(0, 1.1), K.surt, 0.2);
  }
}

const CUBIERTAS = [[0.30, 0.32, 0.34], [0.66, 0.66, 0.63], [0.02, 0.13, 0.07], [0.015, 0.07, 0.22], [0.25, 0.045, 0.025], [0.20, 0.11, 0.05]];
function techoAbierto(M, o, hf, simple) {
  const x0 = o.x, z0 = o.z, Y = (x, z) => hf.height(x, z, true), r = o.P.map(([x, z]) => [x - x0, z - z0]);
  let y = -1e9; for (const [x, z] of o.P) y = Math.max(y, Y(x, z));
  y += o.h;
  const col = CUBIERTAS[o.col], canto = o.col === 1 ? GRIS_CLARO : [col[0] * 0.7, col[1] * 0.7, col[2] * 0.7];
  losa(M, r, y, y + (o.h > 4.5 ? 0.35 : 0.16), [col[0] * 0.6 + 0.08, col[1] * 0.6 + 0.08, col[2] * 0.6 + 0.08], 0.12, col, [[0, 1, canto]]);
  const g = o.h > 4.5 ? 0.11 : 0.07, fierro = o.col === 5 ? CUBIERTAS[5] : [0.12, 0.125, 0.135];
  for (let i = 0; i < o.c.length; i += simple && o.c.length > 8 ? 2 : 1) { const [x, z] = o.c[i]; caja(M, x - x0, z - z0, 0, g, g, Y(x, z) - 0.2, y, fierro, 0); }
  if (!simple) for (let i = 0; i < r.length; i++) { // viga bajo el borde
    const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length];
    quad(M, [ax, y - 0.22, az], [bx, y - 0.22, bz], [bx, y, bz], [ax, y, az], fierro, 0);
  }
}

const HORMIGON = [0.34, 0.32, 0.29], PINTADO = [0.66, 0.66, 0.63];
function copa(M, o, hf, simple) {
  const x = 0, z = 0, y = hf.height(o.x, o.z, true), H = o.h, R = o.r, n = simple ? 10 : 20;
  if (o.tipo === 2) { // estanque metálico sobre patas
    const th = R * 1.4, yt = y + H - th, c = azar(o.x, o.z, 3) < 0.5 ? [0.24, 0.26, 0.27] : azar(o.x, o.z, 3) < 0.75 ? [0.62, 0.63, 0.62] : [0.23, 0.09, 0.045], fierro = [0.09, 0.095, 0.1];
    const pie = (i, t) => { const a = 0.785 + i * 1.5708, r = R * (1 - 0.25 * t); return [Math.cos(a) * r, y - 0.3 + (yt - y + 0.3) * t, Math.sin(a) * r]; };
    for (let i = 0; i < 4; i++) {
      palo(M, pie(i, 0), pie(i, 1), 0.11, 0.09, fierro);
      if (!simple) for (let k = 0; k < 3; k++) { palo(M, pie(i, k / 3), pie(i + 1, (k + 1) / 3), 0.035, 0.035, fierro, 3); palo(M, pie(i, (k + 1) / 3), pie(i + 1, (k + 1) / 3), 0.04, 0.04, fierro, 3); }
    }
    anillo(M, x, z, yt, 0.05, yt, R, fierro, n); anillo(M, x, z, yt, R, yt + th, R, c, n); anillo(M, x, z, yt + th, R * 1.03, yt + th + R * 0.3, 0, c, n);
    return;
  }
  const base = Math.min(R * 0.55, Math.max(1.3, R * 0.5)), th = Math.min(R * 1.15, H * 0.3, 7.5), vuelo = Math.min(2.4, R - base + 0.4), yt = y + H - th - R * 0.14;
  const muro = azar(o.x, o.z, 21) < 0.55 ? PINTADO : HORMIGON, r0 = o.tipo === 1 ? base * 1.25 : base, r1 = o.tipo === 1 ? base * 0.8 : base;
  anillo(M, x, z, y - 0.5, r0, yt - vuelo, r1, muro, n);
  anillo(M, x, z, yt - vuelo, r1, yt, R, muro, n);
  anillo(M, x, z, yt, R, yt + th, R, muro, n);
  anillo(M, x, z, yt + th, R * 1.04, yt + th + 0.25, R * 1.04, HORMIGON, n);
  anillo(M, x, z, yt + th + 0.25, R * 1.04, yt + th + 0.25 + R * 0.14, 0, HORMIGON, n);
  if (o.franja === 1) { // franja roja y blanca arriba
    anillo(M, x, z, yt + th * 0.62, R * 1.006, yt + th * 0.82, R * 1.006, ROJO, n);
    anillo(M, x, z, yt + th * 0.82, R * 1.006, yt + th, R * 1.006, BLANCO, n);
  } else if (o.franja === 2) { // damero
    for (let k = 0; k < 2; k++) anillo(M, x, z, yt + th * (0.6 + 0.2 * k), R * 1.006, yt + th * (0.8 + 0.2 * k), R * 1.006, (i) => ((i + k) & 1 ? ROJO : BLANCO), n);
  }
  if (simple) return;
  anillo(M, x, z, y, r0 * 1.12, y + 0.35, r0 * 1.05, HORMIGON, n);
  const puerta = azar(o.x, o.z, 22) * 6.28, P = plano(Math.cos(puerta) * (r0 + 0.04), y, Math.sin(puerta) * (r0 + 0.04), puerta);
  quad(M, P(-0.45, 0), P(0.45, 0), P(0.45, 2), P(-0.45, 2), [0.07, 0.09, 0.1], 0);
  if (o.aa) for (const g of [0, Math.PI]) { // letras azules alrededor del estanque
    const alto = Math.min(th * 0.3, 1.3);
    escribe(M, 'AGUAS ANDINAS', alto, (u, v) => { const a = g - u / (R + 0.05); return [Math.cos(a) * (R + 0.05), yt + th * 0.18 + v, Math.sin(a) * (R + 0.05)]; }, AZUL, 0.2, R * 2);
  }
}
// El molde de un objeto, en coordenadas relativas a (o.x, o.z); simple: la versión de lejos.
export function* moldePaso(o, hf, calles, simple) {
  const M = [];
  if (o.k === 'b') yield* bencinera(M, o, hf, calles, simple); else if (o.k === 't') techoAbierto(M, o, hf, simple); else copa(M, o, hf, simple);
  return Float32Array.from(M);
}
export function molde(o, hf, calles, simple) { const g = moldePaso(o, hf, calles, simple); let r; while (!(r = g.next()).done); return r.value; }

export class Servicentros {
  constructor({ hf, manifest, env, shadowTex, calles, liviano }) {
    this.hf = hf; this.calles = calles; this.q = liviano ? 1 : 0; this.max = VERTICES[this.q];
    this.zonas = new Map(); this.celdas = new Map(); this.solidos = new Map(); this.tapadas = new Set(); this.abren = new Map(); this.stats = { objetos: 0, tris: 0, ms: 0 };
    const uniforms = { ...env, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) }, uShadow: { value: shadowTex } };
    const geo = new THREE.BufferGeometry(), at = (n, T, s, norm) => { const a = new THREE.BufferAttribute(new T(this.max * s), s, norm); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, a); return a; };
    this.at = [at('position', Float32Array, 3), at('normal', Int8Array, 4, true), at('tinte', Uint8Array, 4, true)]; geo.setDrawRange(0, 0);
    this.malla = new THREE.Mesh(geo, new THREE.ShaderMaterial({ defines: { PROFUNDO: 1 }, uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }));
    this.malla.frustumCulled = false; this.malla.visible = false; this.group = new THREE.Group(); this.group.add(this.malla);
    // se arma en estos, de a poco, y al terminar se copia a la malla de una vez
    this.borrador = [new Float32Array(this.max * 3), new Int8Array(this.max * 4), new Uint8Array(this.max * 4)];
    this.obra = null; this.cx = this.cz = 1e9; this.cambios = 0; this.visto = 0; this.conMolde = new Set();
    this.indice = fetch(new URL('../data/servicentros/index.json', import.meta.url)).then((r) => (r.ok ? r.json() : [])).then((l) => (this.hay = new Set(l))).catch(() => (this.hay = new Set()));
  }

  // Los datos de una zona: se piden una sola vez y quedan (son muy chicos).
  zona(key) {
    let p = this.zonas.get(key); if (p) return p;
    p = this.indice.then(() => {
      if (!this.hay.has(key)) return null;
      return fetch(new URL(`../data/servicentros/${key}.bin`, import.meta.url))
        .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json(); })
        .then((j) => this._suma(j, key));
    }).catch((e) => console.warn('[servicentros]', key, e));
    this.zonas.set(key, p); return p;
  }
  _suma(j, key) {
    const [i, k] = key.split('_').map(Number), z = leerZona(j, i, k);
    const en = (m, c, v) => { let l = m.get(c); if (!l) m.set(c, (l = [])); l.push(v); }, C = (x, y) => Math.floor(x / CELDA) * 65536 + Math.floor(y / CELDA);
    for (const o of z.obj) {
      en(this.celdas, C(o.x, o.z), o);
      for (const s of solidos(o)) en(this.solidos, C(s[0], s[1]), s);
    }
    for (const t of z.tapadas) this.tapadas.add(t);
    for (const a of z.abre) {
      const xs = a.map((q) => q[0]), zs = a.map((q) => q[1]);
      for (let u = Math.floor(Math.min(...xs) / CELDA); u <= Math.floor(Math.max(...xs) / CELDA); u++) for (let v = Math.floor(Math.min(...zs) / CELDA); v <= Math.floor(Math.max(...zs) / CELDA); v++) en(this.abren, u * 65536 + v, a);
    }
    this.cambios++;
  }
  // Las casas de una zona se reparten recién cuando se sabe cuáles quedan bajo un techo y qué cierros se abren.
  engancha(zones, props) {
    const poner = zones.onBin;
    zones.onBin = (key, d) => { const viva = zones.bins.get(key); this.zona(key).then(() => { if (zones.bins.get(key) === viva) poner(key, d); }); };
    props.tapada = (x, z) => this.tapadas.has(Math.round(x * 16) * 1e7 + Math.round(z * 16));
    props.abreCierro = (x, z, giro, largo) => {
      const ax = Math.cos(giro) * largo * 0.45, az = -Math.sin(giro) * largo * 0.45;
      for (const a of this.abren.get(Math.floor(x / CELDA) * 65536 + Math.floor(z / CELDA)) || []) if (dentro(a, x, z) || dentro(a, x + ax, z + az) || dentro(a, x - ax, z - az)) return true;
      return false;
    };
  }

  _pide(x, z) {
    const R = ALCANCE.w[this.q][1];
    for (let i = Math.floor((x - R) / ZONA); i <= Math.floor((x + R) / ZONA); i++) for (let j = Math.floor((z - R) / ZONA); j <= Math.floor((z + R) / ZONA); j++) this.zona(i + '_' + j);
  }

  // Empieza una obra: la lista de lo que se ve desde aquí, lo cercano primero.
  _lista(x, z) {
    const R = ALCANCE.w[this.q][1], cerca = [];
    for (let i = Math.floor((x - R) / CELDA); i <= Math.floor((x + R) / CELDA); i++) for (let j = Math.floor((z - R) / CELDA); j <= Math.floor((z + R) / CELDA); j++) {
      for (const o of this.celdas.get(i * 65536 + j) || []) {
        const d = Math.hypot(o.x - x, o.z - z), [a, b] = ALCANCE[o.k][this.q];
        if (d < b) cerca.push([d, o, d < a ? 0 : 1]);
      }
    }
    cerca.sort((a, b) => a[0] - b[0]);
    return { x, z, cerca, i: 0, n: 0, total: 0, paso: null, M: null, v: 0 };
  }

  update(camera) {
    if (!this.hay) return;
    const x = camera.position.x, z = camera.position.z, fin = performance.now() + PLAZO;
    if (!this.obra) { // al caminar y cuando llegan datos
      const lejos = Math.hypot(x - this.cx, z - this.cz) >= RENUEVA;
      if (!lejos && this.visto === this.cambios) return;
      if (lejos) { this._pide(x, z); this.cx = x; this.cz = z; }
      this.visto = this.cambios; this.obra = this._lista(x, z);
      return; // ordenar la lista ya gastó su parte
    }
    const O = this.obra, [P, N, C] = this.borrador;
    while (O.i < O.cerca.length) {
      const [, o, simple] = O.cerca[O.i];
      if (!O.M) {
        O.M = simple ? o.lejos : o.cerca;
        if (!O.M) {
          O.paso ||= moldePaso(o, this.hf, this.calles, !!simple);
          let r; do r = O.paso.next(); while (!r.done && performance.now() < fin);
          if (!r.done) return;
          O.paso = null; O.M = r.value; this.conMolde.add(o); if (simple) o.lejos = O.M; else o.cerca = O.M;
        }
        O.v = 0;
      }
      const M = O.M, nv = M.length / 10;
      if (O.n + nv > this.max) break;
      const dx = o.x - O.x, dz = o.z - O.z;
      while (O.v < nv) {
        const hasta = Math.min(nv, O.v + 1500);
        for (let k = O.v, m = k * 10, n = O.n + k; k < hasta; k++, m += 10, n++) {
          P[n * 3] = M[m] + dx; P[n * 3 + 1] = M[m + 1]; P[n * 3 + 2] = M[m + 2] + dz;
          N[n * 4] = M[m + 3] * 127; N[n * 4 + 1] = M[m + 4] * 127; N[n * 4 + 2] = M[m + 5] * 127;
          C[n * 4] = Math.sqrt(M[m + 6]) * 255; C[n * 4 + 1] = Math.sqrt(M[m + 7]) * 255; C[n * 4 + 2] = Math.sqrt(M[m + 8]) * 255; C[n * 4 + 3] = M[m + 9] * 127.5;
        }
        O.v = hasta;
        if (performance.now() > fin) break;
      }
      if (O.v >= nv) { O.n += nv; O.i++; O.total++; O.M = null; }
      if (performance.now() > fin) return;
    }
    for (let k = 0; k < 3; k++) {
      const a = this.at[k]; a.array.set(this.borrador[k].subarray(0, O.n * a.itemSize));
      a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, O.n) * a.itemSize); a.needsUpdate = true;
    }
    this.malla.position.set(O.x, 0, O.z); this.malla.updateMatrixWorld();
    this.malla.geometry.setDrawRange(0, O.n); this.malla.visible = O.n > 0;
    this.stats.objetos = O.total; this.stats.tris = O.n / 3; this.obra = null;
    for (const o of this.conMolde) if (Math.hypot(o.x - O.x, o.z - O.z) > 1.5 * ALCANCE[o.k][this.q][1]) { o.cerca = o.lejos = null; this.conMolde.delete(o); } // lo que quedó lejos se suelta
  }

  // Corrige (x, z) para que un cuerpo de radio r no atraviese columnas, surtidores, tiendas, tótems, pilares ni copas.
  choca(x, z, y, r = 0.33) {
    const p = this._p || (this._p = [0, 0]); p[0] = x; p[1] = z;
    const i0 = Math.floor(x / CELDA), j0 = Math.floor(z / CELDA);
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) {
      const l = this.solidos.get(i * 65536 + j); if (!l) continue;
      for (let q = 0; q < l.length; q++) {
        const s = l[q];
        if (Math.abs(s[0] - p[0]) > 20 || Math.abs(s[1] - p[1]) > 20) continue;
        const co = Math.cos(s[2]), si = Math.sin(s[2]), ox = p[0] - s[0], oz = p[1] - s[1], u = co * ox + si * oz, v = -si * ox + co * oz, hu = s[3] + r, hv = s[4] + r;
        if (Math.abs(u) >= hu || Math.abs(v) >= hv) continue;
        const suelo = this.hf.height(s[0], s[1], true);
        if (y > suelo + s[5] || y < suelo - 1.5) continue;
        let nu = u, nv = v;
        if (hu - Math.abs(u) < hv - Math.abs(v)) nu = u < 0 ? -hu : hu; else nv = v < 0 ? -hv : hv;
        p[0] = s[0] + co * nu - si * nv; p[1] = s[1] + si * nu + co * nv;
      }
    }
    return p;
  }
}

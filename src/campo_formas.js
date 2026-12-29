// Las formas de lo que arma campo.js. Un molde es una lista de vértices [x, y, z, nx, ny, nz, r, g, b, material, u, v] con x, z
// relativos a la pieza (y es la altura del mundo). No depende de three.js salvo para triangular contornos, así las herramientas
// pueden revisar en Node exactamente lo que se dibuja. Todo lo que no viene de OpenStreetMap (colores, alturas, detalles) es
// supuesto y sale de un sorteo fijo por el lugar: el mismo sitio se ve siempre igual.
import * as THREE from 'three';
import { escribe, plano } from './servicentros.js';

export const PASO_V = 12;
// Materiales que pinta el sombreador (campo.js).
export const LISO = 0, MALLA = 1, AGUA = 2, HUMO = 3, ZINC = 4, PANEL = 5, BALIZA = 6, SUELO = 7, PLASTICO = 8, MURO = 9, NICHOS = 12, PLACAS = 13, FOCO = 11;

export const azar = (x, z, k = 0) => { let h = Math.imul(Math.round(x * 4), 374761393) ^ Math.imul(Math.round(z * 4), 668265263) ^ Math.imul(k + 1, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const elige = (l, a) => l[Math.floor(a * l.length) % l.length];

const BLANCO = [0.72, 0.72, 0.70], CREMA = [0.62, 0.55, 0.40], GRIS = [0.25, 0.26, 0.27], GRIS_CLARO = [0.45, 0.46, 0.47], OSCURO = [0.035, 0.037, 0.04], HORM = [0.30, 0.29, 0.26];
const ROJO = [0.55, 0.025, 0.012], AMARILLO = [0.80, 0.50, 0.0], AZUL = [0.02, 0.09, 0.33], VERDE = [0.03, 0.16, 0.06], TIERRA = [0.23, 0.145, 0.075], RIPIO = [0.21, 0.20, 0.185];
const MADERA = [0.12, 0.065, 0.03], HOJA = [0.035, 0.085, 0.025], CIPRES = [0.014, 0.042, 0.022], MARMOL = [[0.70, 0.69, 0.65], [0.55, 0.53, 0.47], [0.42, 0.42, 0.41], [0.60, 0.48, 0.30], [0.66, 0.63, 0.55], [0.30, 0.24, 0.20]];
const FLORES = [[0.75, 0.02, 0.02], [0.85, 0.62, 0.02], [0.80, 0.78, 0.75], [0.75, 0.12, 0.30], [0.32, 0.06, 0.45], [0.85, 0.28, 0.02]];
const PINTURAS = [[0.72, 0.72, 0.70], [0.03, 0.20, 0.45], [0.03, 0.22, 0.12], [0.55, 0.03, 0.02], [0.72, 0.72, 0.70], [0.12, 0.065, 0.03]];

// ---------- piezas ----------
function vert(M, p, n, c, mat, u, v) { M.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], mat, u, v); }
function tri(M, a, b, c, col, mat = LISO, ua, ub, uc) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], l = Math.hypot(n[0], n[1], n[2]) || 1; n[0] /= l; n[1] /= l; n[2] /= l;
  vert(M, a, n, col, mat, ua ? ua[0] : 0, ua ? ua[1] : 0); vert(M, b, n, col, mat, ub ? ub[0] : 0, ub ? ub[1] : 0); vert(M, c, n, col, mat, uc ? uc[0] : 0, uc ? uc[1] : 0);
}
function quad(M, a, b, c, d, col, mat, uv) { tri(M, a, b, c, col, mat, uv && uv[0], uv && uv[1], uv && uv[2]); tri(M, a, c, d, col, mat, uv && uv[0], uv && uv[2], uv && uv[3]); }
// Caja de centro (x, z), medio largo u a lo largo del ángulo a y medio fondo v, desde y0 hasta y1. Sin la cara de abajo.
function caja(M, x, z, a, u, v, y0, y1, col, mat = LISO, tapa = col) {
  const c = Math.cos(a), s = Math.sin(a), P = (p, q, y) => [x + p * c - q * s, y, z + p * s + q * c];
  const E = [[-u, -v], [u, -v], [u, v], [-u, v]];
  for (let i = 0; i < 4; i++) { const [p, q] = E[i], [r, t] = E[(i + 1) % 4], L = Math.hypot(r - p, t - q); quad(M, P(p, q, y0), P(r, t, y0), P(r, t, y1), P(p, q, y1), col, mat, [[0, 0], [L, 0], [L, y1 - y0], [0, y1 - y0]]); }
  quad(M, P(-u, -v, y1), P(u, -v, y1), P(u, v, y1), P(-u, v, y1), tapa, mat === ZINC ? ZINC : LISO);
}
// Palo de sección de `lados` caras de a a b.
function palo(M, a, b, r0, r1, col, lados = 3, mat = LISO) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz) || 1, ax = dx / l, ay = dy / l, az = dz / l;
  let ux = az, uz = -ax; const ul = Math.hypot(ux, uz); if (ul < 1e-3) { ux = 1; uz = 0; } else { ux /= ul; uz /= ul; }
  const vx = ay * uz, vy = az * ux - ax * uz, vz = -ay * ux;
  const P = (p, r, t) => [p[0] + (ux * Math.cos(t) + vx * Math.sin(t)) * r, p[1] + vy * Math.sin(t) * r, p[2] + (uz * Math.cos(t) + vz * Math.sin(t)) * r];
  for (let i = 0; i < lados; i++) { const t = ((i + 0.5) / lados) * 6.2832, q = ((i + 1.5) / lados) * 6.2832; quad(M, P(a, r0, t), P(a, r0, q), P(b, r1, q), P(b, r1, t), col, mat); }
}
// Manto de revolución de radio r0 en y0 a r1 en y1.
function anillo(M, x, z, y0, r0, y1, r1, col, n, mat = LISO) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, p = (t, r, y) => [x + Math.cos(t) * r, y, z + Math.sin(t) * r];
    if (r1 < 0.01) tri(M, p(a, r0, y0), p(b, r0, y0), [x, y1, z], col, mat);
    else if (r0 < 0.01) tri(M, [x, y0, z], p(b, r1, y1), p(a, r1, y1), col, mat);
    else quad(M, p(a, r0, y0), p(b, r0, y0), p(b, r1, y1), p(a, r1, y1), col, mat);
  }
}
function texto(M, t, h, punto, col, anchoMax) { // letras de trazos de servicentros.js
  const T = []; escribe(T, t, h, punto, col, 0, anchoMax);
  for (let i = 0; i < T.length; i += 10) M.push(T[i], T[i + 1], T[i + 2], T[i + 3], T[i + 4], T[i + 5], T[i + 6], T[i + 7], T[i + 8], LISO, 0, 0);
}
// Ejes de una pieza girada: (u, v, y) locales al mundo relativo.
const ejes = (x, z, a) => { const c = Math.cos(a), s = Math.sin(a); return (u, v, y) => [x + u * c - v * s, y, z + u * s + v * c]; };

// ---------- vegetación de cementerio ----------
function cipres(M, x, z, y, a, simple) {
  const h = 6.5 + a * 4.5, r = 0.55 + a * 0.35, col = [CIPRES[0] * (0.8 + a * 0.5), CIPRES[1] * (0.8 + a * 0.5), CIPRES[2]];
  if (simple) { for (let i = 0; i < 2; i++) { const c = Math.cos(i * 1.57) * r, s = Math.sin(i * 1.57) * r; tri(M, [x - c, y + 0.4, z - s], [x + c, y + 0.4, z + s], [x, y + h, z], col); } return; }
  anillo(M, x, z, y, 0.13, y + 0.6, 0.12, MADERA, 4);
  anillo(M, x, z, y + 0.4, r * 0.55, y + h * 0.3, r, col, 6); anillo(M, x, z, y + h * 0.3, r, y + h * 0.68, r * 0.75, col, 6); anillo(M, x, z, y + h * 0.68, r * 0.75, y + h, 0, col, 6);
}
function palmera(M, x, z, y, a, simple) {
  const h = 7 + a * 5, top = y + h;
  anillo(M, x, z, y - 0.2, 0.34, top, 0.24, [0.14, 0.10, 0.06], simple ? 4 : 7);
  const n = simple ? 5 : 11;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * 6.2832 + a * 3, c = Math.cos(t), s = Math.sin(t), L = 2.6 + (i % 3) * 0.35, sube = (i % 2) * 0.6;
    const m = [x + c * L * 0.55, top + 0.7 + sube * 0.5, z + s * L * 0.55], f = [x + c * L, top - 0.5 + sube, z + s * L], w = 0.42, l = [-s * w, c * w];
    tri(M, [x, top, z], [m[0] + l[0], m[1], m[2] + l[1]], [m[0] - l[0], m[1], m[2] - l[1]], HOJA);
    tri(M, [m[0] + l[0], m[1], m[2] + l[1]], f, [m[0] - l[0], m[1], m[2] - l[1]], HOJA);
  }
}
function mata(M, x, z, y, r, h, col, n = 24) { // follaje: hojas sueltas repartidas en una bola baja
  for (let i = 0; i < n; i++) {
    const g = azar(x + i, z, 91) * 6.283, k = Math.sqrt(azar(x, z + i, 92)) * r * 0.85, q = azar(x + i, z + i, 93), t = Math.max(0.07, r * 0.2);
    const cx = x + Math.cos(g) * k, cz = z + Math.sin(g) * k, cy = y + h * (0.15 + 0.7 * q * (1 - 0.5 * k / r)), a = g + azar(x, z + i, 94) * 2, c = [col[0] * (0.7 + q * 0.8), col[1] * (0.7 + q * 0.7), col[2]];
    for (const p of [[cx - Math.sin(a) * t, cy - t * 0.3, cz + Math.cos(a) * t], [cx + Math.sin(a) * t, cy, cz - Math.cos(a) * t], [cx + Math.cos(a) * t * 0.5, cy + t * 0.9, cz + Math.sin(a) * t * 0.5]]) vert(M, p, [Math.cos(g) * 0.45, 0.89, Math.sin(g) * 0.45], c, LISO, 0, 0);
  }
}

// ---------- cementerio ----------
// Un mausoleo familiar: cuerpo, puerta, y arriba frontón, cruz o remate. `mira` es hacia dónde da la puerta.
function mausoleo(M, x, z, a, w, d, y, k, cruz, simple) {
  const col = elige(MARMOL, azar(x + k, z, 3)), h = 2.3 + azar(x + k, z, 4) * 1.2, F = ejes(x, z, a), oscuro = [col[0] * 0.55, col[1] * 0.55, col[2] * 0.55];
  caja(M, x, z, a, w / 2, d / 2, y - 0.3, y + h, col, MURO);
  if (simple) return;
  const t = azar(x + k, z, 5), v = d / 2 + 0.02;
  caja(M, x, z, a, w / 2 + 0.09, d / 2 + 0.09, y + h, y + h + 0.14, oscuro);
  const Y = y + h + 0.14;
  if (t < 0.55) { // frontón a dos aguas
    const g = 0.35 + t * 0.6;
    for (const s of [1, -1]) tri(M, F(-w / 2 * s, v * s, Y), F(w / 2 * s, v * s, Y), F(0, v * s, Y + g), col);
    for (const s of [1, -1]) quad(M, F(s * w / 2, -v, Y), F(0, -v, Y + g), F(0, v, Y + g), F(s * w / 2, v, Y), oscuro);
    if (cruz && t < 0.3) { caja(M, ...xz(F(0, v - 0.1, 0)), a, 0.05, 0.05, Y + g - 0.05, Y + g + 0.65, col); caja(M, ...xz(F(0, v - 0.1, 0)), a, 0.22, 0.05, Y + g + 0.32, Y + g + 0.42, col); }
  } else if (cruz && t < 0.8) { caja(M, x, z, a, 0.07, 0.07, Y, Y + 0.9, col); caja(M, x, z, a, 0.3, 0.07, Y + 0.5, Y + 0.63, col); }
  else caja(M, x, z, a, w * 0.3, d * 0.3, Y, Y + 0.3, col);
  // puerta de fierro con marco, y a veces dos columnas
  quad(M, F(-0.55, v, y), F(0.55, v, y), F(0.55, v, y + 1.95), F(-0.55, v, y + 1.95), oscuro);
  quad(M, F(-0.42, v + 0.02, y), F(0.42, v + 0.02, y), F(0.42, v + 0.02, y + 1.82), F(-0.42, v + 0.02, y + 1.82), azar(x, z + k, 6) < 0.5 ? OSCURO : [0.05, 0.07, 0.06], MALLA, [[0, 0], [0.84, 0], [0.84, 1.82], [0, 1.82]]);
  if (azar(x + k, z, 7) < 0.3) for (const s of [-1, 1]) { const p = F(s * (w / 2 - 0.18), v + 0.22, 0); anillo(M, p[0], p[2], y, 0.11, y + h, 0.09, col, 6); }
  if (azar(x + k, z, 8) < 0.35) { const p = F(0.7, v + 0.18, 0); mata(M, p[0], p[2], y + 0.05, 0.16, 0.24, elige(FLORES, azar(x + k, z, 9)), 7); }
}
const xz = (p) => [p[0], p[2]];
// Pabellón de nichos: bloque largo de 4 a 6 filas. El frente de cada lado lo pinta el sombreador (lápidas, flores).
function pabellon(M, x, z, a, L, W, Y, simple) {
  const filas = 4 + Math.floor(azar(x, z, 11) * 2.6), H = 0.2 + filas * 0.62, col = elige([[0.62, 0.60, 0.53], [0.55, 0.45, 0.30], [0.66, 0.65, 0.61], [0.42, 0.30, 0.22]], azar(x, z, 12));
  const n = Math.max(1, Math.ceil(L / 8)), F = ejes(x, z, a), cols = Math.floor(L / n / 0.92), ancho = cols * 0.92;
  for (let i = 0; i < n; i++) {
    const u = -L / 2 + (i + 0.5) * (L / n), c = F(u, 0, 0), y = Y(u, 0);
    caja(M, c[0], c[2], a, L / n / 2, W / 2, y - 0.4, y + H, col, MURO);
    if (!simple) caja(M, c[0], c[2], a, L / n / 2 + 0.02, W / 2 + 0.16, y + H, y + H + 0.16, [col[0] * 0.6, col[1] * 0.6, col[2] * 0.6]);
    if (!cols) continue;
    for (const s of [1, -1]) {
      const v = (W / 2 + 0.015) * s, p = (du, h) => F(u + du * s, v, y + h), base = (i * 31 + (s > 0 ? 0 : 977)) * 0.92;
      quad(M, p(-ancho / 2, 0.14), p(ancho / 2, 0.14), p(ancho / 2, 0.14 + filas * 0.62), p(-ancho / 2, 0.14 + filas * 0.62), col, NICHOS, [[base, 0], [base + ancho, 0], [base + ancho, filas * 0.62], [base, filas * 0.62]]);
    }
  }
}
// Una tumba en tierra: montículo, cruz, a veces rejita pintada, flores y remolino.
function tumba(M, x, z, a, y, lejos) {
  const F = ejes(x, z, a), r = azar(x, z, 21), cruz = elige([BLANCO, BLANCO, MADERA, [0.10, 0.20, 0.45], BLANCO, HORM], azar(x, z, 22)), alto = 0.75 + azar(x, z, 23) * 0.45;
  const c = F(-0.95, 0, 0);
  if (lejos) { quad(M, F(-0.95, -0.28, y + alto * 0.68), F(-0.95, 0.28, y + alto * 0.68), F(-0.95, 0.28, y + alto * 0.82), F(-0.95, -0.28, y + alto * 0.82), cruz); quad(M, F(-0.95, -0.05, y), F(-0.95, 0.05, y), F(-0.95, 0.05, y + alto), F(-0.95, -0.05, y + alto), cruz); return; }
  const tierra = r < 0.5 ? [0.20, 0.12, 0.06] : r < 0.75 ? [0.34, 0.31, 0.27] : [0.55, 0.53, 0.48];
  caja(M, ...xz([x, 0, z]), a, 0.85, 0.36, y - 0.1, y + 0.14, tierra);
  quad(M, F(-0.95, -0.045, y), F(-0.95, 0.045, y), F(-0.95, 0.045, y + alto), F(-0.95, -0.045, y + alto), cruz);
  quad(M, F(-0.95, -0.27, y + alto * 0.66), F(-0.95, 0.27, y + alto * 0.66), F(-0.95, 0.27, y + alto * 0.66 + 0.09), F(-0.95, -0.27, y + alto * 0.66 + 0.09), cruz);
  if (azar(x, z, 24) < 0.28) { // rejita
    const col = elige(PINTURAS, azar(x, z, 25)), E = [[-1.08, -0.52], [0.98, -0.52], [0.98, 0.52], [-1.08, 0.52]];
    for (let i = 0; i < 4; i++) { const [p, q] = E[i], [s, t] = E[(i + 1) % 4]; quad(M, F(p, q, y), F(s, t, y), F(s, t, y + 0.42), F(p, q, y + 0.42), col, MALLA, [[0, 0.06], [Math.hypot(s - p, t - q), 0.06], [Math.hypot(s - p, t - q), 0.48], [0, 0.48]]); quad(M, F(p, q, y + 0.42), F(s, t, y + 0.42), F(s, t, y + 0.47), F(p, q, y + 0.47), col); }
  }
  for (let i = 0; i < 2; i++) { if (azar(x, z, 26 + i) > 0.62) continue; const p = F(-0.6 + i * 0.75, azar(x, z, 28 + i) * 0.4 - 0.2, 0), col = elige(FLORES, azar(x, z, 30 + i)); tri(M, [p[0] - 0.13, y + 0.16, p[2]], [p[0] + 0.13, y + 0.16, p[2]], [p[0], y + 0.42, p[2]], col); tri(M, [p[0], y + 0.16, p[2] - 0.13], [p[0], y + 0.16, p[2] + 0.13], [p[0], y + 0.42, p[2]], col); }
  if (azar(x, z, 32) < 0.13) { // remolino
    const p = F(-0.75, 0.4, y + 0.85); palo(M, [p[0], y, p[2]], p, 0.012, 0.012, GRIS_CLARO, 3);
    for (let i = 0; i < 4; i++) { const t = i * 1.5708, q = t + 0.9, P = (g, l) => F(-0.73, 0.4 + Math.cos(g) * l, y + 0.85 + Math.sin(g) * l); tri(M, P(0, 0), P(t, 0.17), P(q, 0.11), elige(FLORES, (i + azar(x, z, 33) * 6) / 6 % 1)); }
  }
}
// Suelo drapeado de un rectángulo girado.
function pano(M, hf, o, x, z, a, L, W, col, mat, alza, paso = 4) {
  const F = ejes(x, z, a), nu = Math.max(1, Math.ceil(L / paso)), nv = Math.max(1, Math.ceil(W / paso));
  const P = (i, j) => { const p = F(-L / 2 + (L * i) / nu, -W / 2 + (W * j) / nv, 0); p[1] = hf.height(o.x + p[0], o.z + p[2], true) + alza; return p; };
  const U = (i, j) => [(L * i) / nu, (W * j) / nv];
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) quad(M, P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), col, mat, [U(i, j), U(i, j + 1), U(i + 1, j + 1), U(i + 1, j)]);
}
function* cementerio(M, o, hf, nivel) {
  const simple = nivel > 0, lejos = nivel > 1, judio = o.j;
  let n = 0;
  for (const it of o.i) {
    const [t, X, Z, a, L, W] = it, x = X - o.x, z = Z - o.z, Y = (u, v) => hf.height(X + u * Math.cos(a) - v * Math.sin(a), Z + u * Math.sin(a) + v * Math.cos(a), true);
    if (++n % 4 === 0) yield;
    if (t === 5) { if (!lejos || azar(X, Z, 2) < 0.6) cipres(M, x, z, hf.height(X, Z, true), azar(X, Z, 1), simple); }
    else if (t === 6) palmera(M, x, z, hf.height(X, Z, true), azar(X, Z, 1), simple);
    else if (t === 0) pabellon(M, x, z, a, L, W, Y, lejos);
    else if (t === 1) { // fila(s) de mausoleos
      const filas = W >= 4.6 ? 2 : 1, un = Math.max(1, Math.floor(L / 2.5)), F = ejes(x, z, a), d = Math.min(2.6, W / filas - 0.5);
      if (lejos) { const y = hf.height(X, Z, true); caja(M, x, z, a, L / 2, W / 2 - 0.4, y - 0.4, y + 2.6, elige(MARMOL, azar(X, Z, 3)), MURO); continue; }
      for (let i = 0; i < un; i++) for (let f = 0; f < filas; f++) {
        if (azar(X + i, Z + f, 13) < 0.07) continue;
        const u = -L / 2 + (i + 0.5) * (L / un), v = filas === 2 ? (f ? 1 : -1) * (W / 4 + 0.05) : 0, p = F(u, v, 0), y = hf.height(o.x + p[0], o.z + p[2], true);
        mausoleo(M, p[0], p[2], filas === 2 && !f ? a + Math.PI : a, Math.min(2.3, L / un - 0.2), d, y, i * 7 + f, !judio, simple);
      }
    } else if (t === 4) mausoleo(M, x, z, a, Math.max(1.4, L - 0.2), Math.max(1.4, W - 0.2), hf.height(X, Z, true), 0, !judio, lejos);
    else if (t === 2 || t === 8) { // patio en tierra: filas de tumbas
      pano(M, hf, o, x, z, a, L, W, t === 8 ? [0.26, 0.21, 0.14] : TIERRA, SUELO, 0.05, lejos ? 16 : simple ? 7 : 4);
      if (lejos) continue;
      const nu = Math.floor(L / 2.6), nv = Math.floor(W / 1.55), F = ejes(x, z, a);
      for (let i = 0; i < nu; i++) { if (i % 2) yield; for (let j = 0; j < nv; j++) {
        const u = (i - (nu - 1) / 2) * 2.6, v = (j - (nv - 1) / 2) * 1.55, p = F(u, v, 0), wx = o.x + p[0], wz = o.z + p[2];
        if (azar(wx, wz, 20) < (t === 8 ? 0.15 : 0.12) || (simple && (i + j) % 2)) continue;
        const y = hf.height(wx, wz, true);
        if (t === 8) { const col = elige([MARMOL[2], MARMOL[0], [0.06, 0.06, 0.065]], azar(wx, wz, 34)); caja(M, ...xz(F(u - 0.9, v, 0)), a, 0.08, 0.32, y - 0.1, y + 0.8 + azar(wx, wz, 35) * 0.3, col); if (!simple) caja(M, p[0], p[2], a, 0.82, 0.4, y - 0.1, y + 0.16, col); }
        else tumba(M, p[0], p[2], a, y, simple);
      } }
    } else if (t === 3) { // cuartel de placas a ras de suelo
      if (lejos) continue;
      pano(M, hf, o, x, z, a, L, W, [0.30, 0.29, 0.27], PLACAS, 0.09);
      if (simple) continue;
      const F = ejes(x, z, a);
      for (let i = 0; i < L * W / 9; i++) { // floreros con flores, de a ratos
        const u = (Math.floor(azar(X + i, Z, 36) * Math.floor(L / 2.4)) + 0.5) * 2.4 - L / 2 + 0.38, v = (Math.floor(azar(X, Z + i, 37) * Math.floor(W / 1.5)) + 0.5) * 1.5 - W / 2, p = F(u, v, 0), y = hf.height(o.x + p[0], o.z + p[2], true);
        mata(M, p[0], p[2], y + 0.06, 0.18, 0.36, elige(FLORES, azar(X + i, Z, 38)), 7);
      }
    }
  }
}

// ---------- muros y portadas ----------
export const ALTO_MURO = [2.8, 2.0, 2.2, 2.4, 2.4, 3.0];
// Paños de una polilínea, de a lo más `max` metros: [ax, az, bx, bz].
export function panos(p, max = 4) {
  const out = [];
  for (let i = 0; i + 3 < p.length; i += 2) {
    const n = Math.max(1, Math.ceil(Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]) / max));
    for (let k = 0; k < n; k++) out.push([p[i] + ((p[i + 2] - p[i]) * k) / n, p[i + 1] + ((p[i + 3] - p[i + 1]) * k) / n, p[i] + ((p[i + 2] - p[i]) * (k + 1)) / n, p[i + 1] + ((p[i + 3] - p[i + 1]) * (k + 1)) / n]);
  }
  return out;
}
function* muro(M, o, hf, nivel) {
  const e = o.e, simple = nivel > 0, H = ALTO_MURO[e];
  const colMuro = elige([[0.66, 0.62, 0.50], [0.70, 0.69, 0.64], [0.62, 0.52, 0.32], [0.68, 0.66, 0.58]], azar(Math.floor(o.x / 400), Math.floor(o.z / 400), 14));
  let n = 0, s0 = 0;
  for (const linea of o.s) for (const [ax, az, bx, bz] of panos(linea, simple ? 12 : 4)) {
    if (++n % 8 === 0) yield;
    const x0 = ax - o.x, z0 = az - o.z, x1 = bx - o.x, z1 = bz - o.z, L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.3) continue;
    const ya = hf.height(ax, az, true), yb = hf.height(bx, bz, true), a = Math.atan2(z1 - z0, x1 - x0), px = -(z1 - z0) / L, pz = (x1 - x0) / L, u0 = s0; s0 += L;
    // cara vertical desde h0 hasta h1, corrida `d` metros del eje
    const cara = (h0, h1, col, mat, d = 0) => quad(M, [x0 + px * d, ya + h0, z0 + pz * d], [x1 + px * d, yb + h0, z1 + pz * d], [x1 + px * d, yb + h1, z1 + pz * d], [x0 + px * d, ya + h1, z0 + pz * d], col, mat, [[u0, h0], [u0 + L, h0], [u0 + L, h1], [u0, h1]]);
    const grueso = (h0, h1, g, col, mat) => { cara(h0, h1, col, mat, g); cara(h0, h1, col, mat, -g); quad(M, [x0 + px * g, ya + h1, z0 + pz * g], [x1 + px * g, yb + h1, z1 + pz * g], [x1 - px * g, yb + h1, z1 - pz * g], [x0 - px * g, ya + h1, z0 - pz * g], col); };
    const poste = (h, r, col) => { if (!simple) caja(M, x0, z0, a, r, r, ya - 0.3, ya + h, col); };
    if (e === 0) { grueso(-0.5, H - 0.14, 0.14, colMuro, MURO); if (!simple) { grueso(H - 0.14, H + 0.04, 0.2, [colMuro[0] * 0.65, colMuro[1] * 0.6, colMuro[2] * 0.55], LISO); caja(M, x0, z0, a, 0.24, 0.22, ya - 0.3, ya + H + 0.18, colMuro, MURO); } }
    else if (e === 5) { grueso(-0.5, H - 0.4, 0.12, HORM, MURO); if (!simple) { poste(H, 0.09, HORM); for (const h of [H - 0.22, H - 0.02]) cara(h, h + 0.03, GRIS, LISO); } }
    else if (e === 1) { grueso(-0.5, 0.6, 0.15, colMuro, MURO); cara(0.6, H, [0.03, 0.05, 0.04], MALLA); poste(H + 0.1, 0.14, colMuro); if (!simple) cara(H - 0.06, H, OSCURO, LISO); }
    else if (e === 2 || e === 3) { cara(0, e === 3 ? H - 0.3 : H, [0.12, 0.125, 0.13], MALLA); poste(H + 0.05, 0.035, GRIS); if (!simple) { cara((e === 3 ? H - 0.3 : H) - 0.05, e === 3 ? H - 0.3 : H, GRIS, LISO); if (e === 3) for (const h of [H - 0.15, H]) cara(h, h + 0.02, GRIS, LISO); } }
    else { const col = elige([[0.45, 0.46, 0.47], [0.05, 0.20, 0.12], [0.05, 0.14, 0.34], [0.68, 0.68, 0.66], [0.36, 0.34, 0.31]], azar(Math.floor(o.x / 90), Math.floor(o.z / 90), 15)); cara(0.03, H, col, ZINC); poste(H, 0.05, MADERA); }
  }
}
function portada(M, o, hf) {
  const a = o.a, F = ejes(0, 0, a), w = o.w / 2, y = Math.max(hf.height(o.x, o.z, true), hf.height(o.x + Math.cos(a) * w, o.z + Math.sin(a) * w, true));
  const parque = o.t === 1, col = parque ? [0.40, 0.33, 0.24] : [0.66, 0.61, 0.48], oscuro = [col[0] * 0.62, col[1] * 0.6, col[2] * 0.55], H = 4.4;
  const lados = o.c ? [-1, 1] : [];
  for (const s of lados) { const p = F(s * (w + 0.45), 0, 0); caja(M, p[0], p[2], a, 0.45, 0.45, y - 1, y + H, col, MURO); caja(M, p[0], p[2], a, 0.56, 0.56, y + H, y + H + 0.2, oscuro); if (!parque) { caja(M, p[0], p[2], a, 0.56, 0.56, y - 0.5, y + 0.5, oscuro); if (!o.j) { caja(M, p[0], p[2], a, 0.07, 0.07, y + H + 0.2, y + H + 1.05, col); caja(M, p[0], p[2], a, 0.26, 0.07, y + H + 0.68, y + H + 0.82, col); } } }
  if (lados.length) {
    const base = y + 3.55, alto = y + H - 0.05;
    caja(M, 0, 0, a, w, 0.28, base, alto, col, MURO); // dintel
    if (!parque) { for (const s of [1, -1]) tri(M, F(-w * s, 0.28 * s, alto), F(w * s, 0.28 * s, alto), F(0, 0.28 * s, alto + 1.1), col, MURO); for (const s of [1, -1]) quad(M, F(s * w, -0.3, alto), F(0, -0.3, alto + 1.13), F(0, 0.3, alto + 1.13), F(s * w, 0.3, alto), oscuro); }
    if (o.n) for (const s of [1, -1]) { const mira = a + (s * Math.PI) / 2, p = F(0, s * 0.31, 0), P = plano(p[0], base + (alto - base - 0.34) / 2, p[2], mira); texto(M, o.n, 0.34, (u, v) => P(u, v), parque ? BLANCO : OSCURO, o.w - 0.4); }
    for (const s of lados) { // hojas de reja abiertas hacia adentro
      const p = (t, h) => F(s * (w - 0.05), -t * (w * 0.8), y + h); // −v es hacia adentro
      quad(M, p(0, 0.1), p(1, 0.1), p(1, 2.7), p(0, 2.7), OSCURO, MALLA, [[0, 0], [w * 0.8, 0], [w * 0.8, 2.6], [0, 2.6]]);
      for (const h of [0.15, 1.4, 2.7]) quad(M, p(0, h - 0.04), p(1, h - 0.04), p(1, h + 0.04), p(0, h + 0.04), OSCURO);
    }
  }
}

// ---------- antenas ----------
function antena(M, o, hf, simple) {
  const y = hf.height(o.x, o.z, true) + (o.y || 0), h = o.h, f = o.f, r = o.r;
  const lamparita = (yy) => caja(M, 0, 0, 0, 0.1, 0.1, yy, yy + 0.22, [0.9, 0.02, 0.0], BALIZA);
  const paneles = (yy, radio, n, largo) => { // paneles blancos angostos en triángulo, con sus brazos
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.2832 + azar(o.x, o.z, 45) * 2, c = Math.cos(a), s = Math.sin(a);
      palo(M, [0, yy, 0], [c * radio, yy, s * radio], 0.04, 0.04, GRIS, 3);
      for (const lado of n > 3 ? [0] : [-0.45, 0.45]) caja(M, c * radio - s * lado, s * radio + c * lado, a, 0.07, 0.15, yy - largo / 2, yy + largo / 2, [0.74, 0.74, 0.72]);
    }
    for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.2832 + azar(o.x, o.z, 45) * 2, b = a + 2.0944; palo(M, [Math.cos(a) * radio, yy, Math.sin(a) * radio], [Math.cos(b) * radio, yy, Math.sin(b) * radio], 0.035, 0.035, GRIS, 3); }
  };
  const parabola = (yy, a, d, radio) => { const c = Math.cos(a), s = Math.sin(a), n = 8, C = [c * d, yy, s * d], P = (i, e, k) => [C[0] - s * Math.cos(i) * radio * k + c * e, yy + Math.sin(i) * radio * k, C[2] + c * Math.cos(i) * radio * k + s * e]; for (let i = 0; i < n; i++) { const p = (i / n) * 6.2832, q = ((i + 1) / n) * 6.2832; tri(M, P(p, 0.14, 1), P(q, 0.14, 1), [C[0] + c * 0.14, yy, C[2] + s * 0.14], [0.6, 0.61, 0.6]); quad(M, P(p, 0.14, 1), P(q, 0.14, 1), P(q, 0, 0.45), P(p, 0, 0.45), GRIS_CLARO); } };
  if (f === 0 || f === 1) { // celosía triangular o cuadrada, con franjas rojas y blancas
    const n = f === 0 ? 3 : 4, rb = Math.max(0.75, h * 0.055), rt = 0.5, tramos = Math.max(6, Math.round(h / 3)), bandas = 7;
    const P = (i, t) => { const a = ((i % n) / n) * 6.2832 + azar(o.x, o.z, 46), k = rb + (rt - rb) * Math.min(1, t * 1.35); return [Math.cos(a) * k, y - 0.2 + t * (h + 0.2), Math.sin(a) * k]; };
    for (let j = 0; j < tramos; j++) {
      const t0 = j / tramos, t1 = (j + 1) / tramos, col = Math.floor(t0 * bandas + 0.01) % 2 ? [0.72, 0.72, 0.70] : ROJO;
      for (let i = 0; i < n; i++) {
        palo(M, P(i, t0), P(i, t1), 0.1, 0.09, col, 3);
        if (simple) continue;
        palo(M, P(i, t0), P(i + 1, t1), 0.028, 0.028, col, 3); palo(M, P(i, t1), P(i + 1, t1), 0.028, 0.028, col, 3);
        if (j % 2) palo(M, P(i + 1, t0), P(i, t1), 0.028, 0.028, col, 3);
      }
    }
    palo(M, [0, y + h, 0], [0, y + h + 1.6, 0], 0.05, 0.03, GRIS, 3);
    paneles(y + h - 1.1, 1.15, 3, 2.1);
    if (r) paneles(y + h - 4.2, 1.3, 3, 1.6);
    parabola(y + h * 0.78, azar(o.x, o.z, 47) * 6.28, 0.75, 0.42);
    if (azar(o.x, o.z, 48) < 0.5) parabola(y + h * 0.66, azar(o.x, o.z, 49) * 6.28, 0.85, 0.3);
    lamparita(y + h + 1.6);
  } else if (f === 2) { // monoposte gris
    const col = [0.33, 0.34, 0.35];
    anillo(M, 0, 0, y - 0.2, Math.max(0.3, h * 0.016), y + h, 0.17, col, simple ? 6 : 10);
    anillo(M, 0, 0, y - 0.1, 0.55, y + 0.25, 0.5, HORM, 8);
    paneles(y + h - 1.0, 0.85, 3, 2.0);
    if (r) paneles(y + h - 3.7, 0.75, 3, 1.5);
    parabola(y + h - 5.4, azar(o.x, o.z, 47) * 6.28, 0.45, 0.33);
    lamparita(y + h + 0.1);
  } else if (f === 3) { // poste de iluminación con corona de focos
    const col = [0.36, 0.37, 0.38];
    anillo(M, 0, 0, y - 0.3, 0.28, y + h, 0.13, col, 8);
    anillo(M, 0, 0, y + h - 0.12, 1.0, y + h + 0.02, 1.0, col, 10);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832, c = Math.cos(a), s = Math.sin(a); palo(M, [0, y + h - 0.05, 0], [c, y + h - 0.05, s], 0.03, 0.03, col, 3); caja(M, c * 1.1, s * 1.1, a, 0.12, 0.24, y + h - 0.42, y + h - 0.1, GRIS); quad(M, [c * 1.23 - s * 0.2, y + h - 0.4, s * 1.23 + c * 0.2], [c * 1.23 + s * 0.2, y + h - 0.4, s * 1.23 - c * 0.2], [c * 1.23 + s * 0.2, y + h - 0.13, s * 1.23 - c * 0.2], [c * 1.23 - s * 0.2, y + h - 0.13, s * 1.23 + c * 0.2], [0.75, 0.73, 0.62], FOCO); }
  } else { // mástil chico en una azotea
    palo(M, [0, y - 0.3, 0], [0, y + h, 0], 0.07, 0.04, GRIS_CLARO, 4);
    paneles(y + h - 0.7, 0.45, 3, 1.1);
    if (h > 5) parabola(y + h * 0.5, azar(o.x, o.z, 47) * 6.28, 0.3, 0.25);
  }
  if (o.b !== undefined) { // caseta y reja de malla al pie
    const F = ejes(0, 0, o.b), g = hf.height(o.x, o.z, true), c = F(2.1, -1.6, 0);
    caja(M, c[0], c[2], o.b, 1.1, 0.9, g - 0.4, g + 2.3, [0.60, 0.60, 0.56], MURO, GRIS_CLARO);
    if (!simple) { const d = F(2.1, -0.68, 0), P = plano(d[0], g, d[2], o.b + 1.5708); quad(M, P(-0.4, 0), P(0.4, 0), P(0.4, 1.9), P(-0.4, 1.9), GRIS); }
    const E = [[-3.5, -3.5], [3.5, -3.5], [3.5, 3.5], [-3.5, 3.5]];
    for (let i = 0; i < 4; i++) {
      const p = F(...E[i], 0), q = F(...E[(i + 1) % 4], 0), yp = hf.height(o.x + p[0], o.z + p[2], true), yq = hf.height(o.x + q[0], o.z + q[2], true);
      quad(M, [p[0], yp, p[2]], [q[0], yq, q[2]], [q[0], yq + 2.1, q[2]], [p[0], yp + 2.1, p[2]], GRIS_CLARO, MALLA, [[0, 0], [7, 0], [7, 2.1], [0, 2.1]]);
      palo(M, [p[0], yp - 0.2, p[2]], [p[0], yp + 2.2, p[2]], 0.045, 0.045, GRIS, 4);
    }
  }
}

// ---------- subestaciones ----------
function aislador(M, x, z, y0, y1, r, col) { const n = Math.max(3, Math.round((y1 - y0) / 0.22)); for (let i = 0; i < n; i++) anillo(M, x, z, y0 + ((y1 - y0) * i) / n, r, y0 + ((y1 - y0) * (i + 0.7)) / n, r * 0.55, col, 6); }
function* subestacion(M, o, hf, simple) {
  const fierro = [0.17, 0.18, 0.19], loza = [0.14, 0.045, 0.02], cuerpo = [0.22, 0.25, 0.26];
  for (const [t, X, Z, a] of o.i) {
    yield;
    const x = X - o.x, z = Z - o.z, F = ejes(x, z, a), y = hf.height(X, Z, true);
    if (t === 0) { // pórtico de celosía
      for (const s of [-4, 4]) {
        const b = F(s, 0, 0);
        if (simple) { palo(M, [b[0], y, b[2]], [b[0], y + 9.5, b[2]], 0.28, 0.18, fierro, 3); continue; }
        const P = (i, t) => F(s + (i & 1 ? 1 : -1) * (0.45 - 0.25 * t), (i & 2 ? 1 : -1) * (0.45 - 0.25 * t), y - 0.2 + 9.7 * t), orden = [0, 1, 3, 2];
        for (let i = 0; i < 4; i++) palo(M, P(orden[i], 0), P(orden[i], 1), 0.05, 0.05, fierro, 3);
        for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) palo(M, P(orden[i], j / 4), P(orden[(i + 1) % 4], (j + 1) / 4), 0.025, 0.025, fierro, 3);
      }
      for (const [h, v] of [[9.5, 0.16], [8.9, -0.16]]) palo(M, F(-4, v, y + h), F(4, v, y + h), 0.06, 0.06, fierro, 3);
      if (!simple) for (let i = 0; i < 6; i++) palo(M, F(-4 + i * 1.33, 0.16, y + 9.5), F(-4 + (i + 1) * 1.33, -0.16, y + 8.9), 0.025, 0.025, fierro, 3);
      for (const u of [-2.4, 0, 2.4]) { const p = F(u, 0, 0); aislador(M, p[0], p[2], y + 7.7, y + 8.9, 0.14, loza); if (!simple) palo(M, F(u, 0, y + 7.7), F(u, 2.4, y + 4.6), 0.015, 0.015, GRIS, 3); }
    } else if (t === 1) { // transformador con radiadores
      caja(M, x, z, a, 2.1, 1.6, y - 0.3, y + 0.35, HORM);
      caja(M, x, z, a, 1.45, 0.95, y + 0.35, y + 3.0, cuerpo);
      if (simple) continue;
      for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const c = F(-1.2 + i * 0.3, s * 1.2, 0); caja(M, c[0], c[2], a, 0.045, 0.24, y + 0.8, y + 2.65, [0.27, 0.30, 0.31]); }
      for (const u of [-0.8, 0, 0.8]) { const p = F(u, -0.35, 0); aislador(M, p[0], p[2], y + 3.0, y + 4.3, 0.2, loza); palo(M, F(u, -0.35, y + 4.3), F(u, -0.35, y + 4.6), 0.04, 0.04, GRIS_CLARO, 4); }
      palo(M, F(-1.3, 0.55, y + 3.6), F(1.3, 0.55, y + 3.6), 0.34, 0.34, cuerpo, 8);
      for (const u of [-0.9, 0.9]) palo(M, F(u, 0.55, y + 3.0), F(u, 0.55, y + 3.45), 0.08, 0.08, cuerpo, 4);
    } else if (t === 2) { // caseta de control
      caja(M, x, z, a, 3, 2, y - 0.5, y + 3.2, [0.64, 0.63, 0.58], MURO, GRIS);
      caja(M, x, z, a, 3.1, 2.1, y + 3.2, y + 3.35, GRIS);
      if (!simple) { const d = F(0, 2.02, 0), P = plano(d[0], y, d[2], a + 1.5708); quad(M, P(-0.5, 0), P(0.5, 0), P(0.5, 2.1), P(-0.5, 2.1), GRIS); for (const u of [-2, 1.4]) quad(M, P(u, 1.1), P(u + 0.9, 1.1), P(u + 0.9, 2.1), P(u, 2.1), [0.05, 0.085, 0.11]); }
    } else { // interruptores sobre sus soportes, con barra
      for (const u of [-1.5, 0, 1.5]) {
        const p = F(u, 0, 0);
        palo(M, [p[0], y - 0.2, p[2]], [p[0], y + 2.3, p[2]], 0.11, 0.11, fierro, 4);
        if (!simple) caja(M, p[0], p[2], a, 0.25, 0.25, y + 2.3, y + 2.5, fierro);
        aislador(M, p[0], p[2], y + 2.5, y + 4.1, 0.17, loza);
      }
      palo(M, F(-1.9, 0, y + 4.15), F(1.9, 0, y + 4.15), 0.05, 0.05, GRIS_CLARO, 4);
    }
  }
}

// ---------- plantas solares ----------
function* solares(M, o, hf, simple) {
  let n = 0;
  for (const [X, Z, a, L, W, sigue] of o.i) {
    if (++n % 3 === 0) yield;
    const x = X - o.x, z = Z - o.z;
    // Las de seguimiento (un eje, norte-sur) quedan inclinadas hacia el oriente, como en la mañana; las fijas, hacia el norte.
    let c = Math.cos(a), s = Math.sin(a);
    if (sigue ? s > 0 : c < 0) { c = -c; s = -s; } // fijas: el eje va al este; de seguimiento: al norte
    const alfa = sigue ? 0.42 : 0.5, co = Math.cos(alfa) * W / 2, si = Math.sin(alfa) * W / 2, centro = sigue ? 1.55 : 0.65 + Math.sin(alfa) * W / 2;
    // (px, pz): hacia donde mira el panel
    const px = s, pz = -c;
    const m = Math.max(1, Math.ceil(L / (simple ? 16 : 7)));
    for (let i = 0; i < m; i++) {
      const u0 = -L / 2 + (L * i) / m, u1 = -L / 2 + (L * (i + 1)) / m, y0 = hf.height(X + c * u0, Z + s * u0, true) + centro, y1 = hf.height(X + c * u1, Z + s * u1, true) + centro;
      const bajo0 = [x + c * u0 + px * co, y0 - si, z + s * u0 + pz * co], bajo1 = [x + c * u1 + px * co, y1 - si, z + s * u1 + pz * co], alto1 = [x + c * u1 - px * co, y1 + si, z + s * u1 - pz * co], alto0 = [x + c * u0 - px * co, y0 + si, z + s * u0 - pz * co];
      quad(M, bajo0, bajo1, alto1, alto0, [0.007, 0.012, 0.036], PANEL, [[u0 + L / 2, 0], [u1 + L / 2, 0], [u1 + L / 2, W], [u0 + L / 2, W]]);
      if (simple) continue;
      const baja = (p) => [p[0] - px * 0.03, p[1] - 0.05, p[2] - pz * 0.03];
      quad(M, baja(alto0), baja(alto1), baja(bajo1), baja(bajo0), [0.26, 0.27, 0.29]);
      for (const u of [(u0 + u1) / 2]) { const gx = x + c * u, gz = z + s * u, y = hf.height(X + c * u, Z + s * u, true); palo(M, [gx, y - 0.2, gz], [gx, y + centro - 0.06, gz], 0.06, 0.06, GRIS_CLARO, 3); }
    }
  }
}

// ---------- invernaderos ----------
function* invernadero(M, o, hf, simple) {
  for (const [X, Z, a, L, W] of o.i) {
    yield;
    const x = X - o.x, z = Z - o.z, F = ejes(x, z, a), m = Math.max(1, Math.ceil(L / (simple ? 16 : 4))), col = azar(X, Z, 51) < 0.75 ? [0.46, 0.51, 0.52] : [0.36, 0.43, 0.39];
    const lado = 2.0, alto = Math.min(4.2, 2.6 + W * 0.17), arco = simple ? [[-1, 0], [-0.55, 0.78], [0.55, 0.78], [1, 0]] : [[-1, 0], [-0.87, 0.5], [-0.5, 0.866], [0, 1], [0.5, 0.866], [0.87, 0.5], [1, 0]];
    const perfil = [[-1, -0.3 - lado], ...arco.map(([v, h]) => [v, h * (alto - lado)]), [1, -0.3 - lado]];
    const Y = (u) => hf.height(X + u * Math.cos(a), Z + u * Math.sin(a), true) + lado;
    for (let i = 0; i < m; i++) {
      const u0 = -L / 2 + (L * i) / m, u1 = -L / 2 + (L * (i + 1)) / m, y0 = Y(u0), y1 = Y(u1);
      for (let k = 0; k + 1 < perfil.length; k++) { const [v, h] = perfil[k], [w, g] = perfil[k + 1]; quad(M, F(u0, (v * W) / 2, y0 + h), F(u1, (v * W) / 2, y1 + h), F(u1, (w * W) / 2, y1 + g), F(u0, (w * W) / 2, y0 + g), col, PLASTICO, [[u0, k], [u1, k], [u1, k + 1], [u0, k + 1]]); }
    }
    for (const u of [-L / 2, L / 2]) { // cabezales
      const y = Y(u);
      for (let k = 0; k + 1 < perfil.length; k++) { const [v, h] = perfil[k], [w, g] = perfil[k + 1]; tri(M, F(u, 0, y - lado - 0.3), F(u, (v * W) / 2, y + h), F(u, (w * W) / 2, y + g), [col[0] * 0.9, col[1] * 0.9, col[2] * 0.9], PLASTICO); }
      if (!simple) { const s = u < 0 ? -0.02 : 0.02; quad(M, F(u + s, -0.9, y - lado), F(u + s, 0.9, y - lado), F(u + s, 0.9, y - lado + 2.2), F(u + s, -0.9, y - lado + 2.2), [0.12, 0.14, 0.13]); }
    }
  }
}

// ---------- silos, estanques y chimeneas ----------
function escalera(M, x, z, ang, r, y0, y1) {
  const c = Math.cos(ang), s = Math.sin(ang), P = (l, y) => [x + c * (r + 0.12) - s * l, y, z + s * (r + 0.12) + c * l];
  for (const l of [-0.22, 0.22]) palo(M, P(l, y0), P(l, y1 + 1), 0.03, 0.03, GRIS, 3);
  for (let y = y0 + 0.4; y < y1; y += 0.4) palo(M, P(-0.22, y), P(0.22, y), 0.015, 0.015, GRIS, 3);
}
function cilindro(M, o, hf, simple) {
  const y = hf.height(o.x, o.z, true), R = o.r, h = o.h, n = simple ? 10 : Math.min(28, Math.max(12, Math.round(R * 4))), silo = o.t === 0;
  const col = silo ? elige([[0.46, 0.48, 0.50], [0.55, 0.55, 0.54], [0.46, 0.48, 0.50], [0.62, 0.60, 0.55]], (o.c + 0.5) / 4) : elige([[0.72, 0.72, 0.70], [0.72, 0.72, 0.70], [0.52, 0.55, 0.57], [0.20, 0.33, 0.27]], (o.c + 0.5) / 4);
  const osc = [col[0] * 0.75, col[1] * 0.75, col[2] * 0.75];
  anillo(M, 0, 0, y - 0.6, R, y + h, R, col, n, silo ? ZINC : LISO);
  if (silo) { anillo(M, 0, 0, y + h, R * 1.02, y + h + R * 0.45, R * 0.12, [col[0] * 0.9, col[1] * 0.9, col[2] * 0.9], n); anillo(M, 0, 0, y + h + R * 0.45, R * 0.12, y + h + R * 0.45 + 0.35, R * 0.1, osc, 6); anillo(M, 0, 0, y + h + R * 0.45 + 0.35, R * 0.1, y + h + R * 0.45 + 0.36, 0, osc, 6); }
  else anillo(M, 0, 0, y + h, R, y + h + Math.min(0.4, R * 0.06), 0, osc, n);
  if (simple) return;
  anillo(M, 0, 0, y - 0.3, R + 0.25, y + 0.2, R + 0.18, HORM, n);
  for (let k = 1; k * 2.2 < h; k++) anillo(M, 0, 0, y + k * 2.2, R * 1.008, y + k * 2.2 + 0.08, R * 1.008, osc, n);
  const g = azar(o.x, o.z, 33) * 6.28;
  escalera(M, 0, 0, g, R, y, y + h);
  if (!silo && R > 1.6) for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, P = (t, yy) => [Math.cos(t) * (R - 0.08), yy, Math.sin(t) * (R - 0.08)]; palo(M, P(a, y + h), P(a, y + h + 1), 0.025, 0.025, GRIS, 3); palo(M, P(a, y + h + 1), P(b, y + h + 1), 0.025, 0.025, GRIS, 3); }
}
function cubo(M, o, hf, simple) { // silo o estanque de planta rectangular
  const y = hf.height(o.x, o.z, true), h = o.h, col = o.t === 0 ? [0.46, 0.48, 0.50] : [0.60, 0.62, 0.61];
  caja(M, 0, 0, o.a, o.u, o.v, y - 0.6, y + h, col, o.t === 0 ? ZINC : MURO, [col[0] * 0.7, col[1] * 0.7, col[2] * 0.7]);
  if (simple) return;
  caja(M, 0, 0, o.a, o.u + 0.1, o.v + 0.1, y + h, y + h + 0.18, [col[0] * 0.6, col[1] * 0.6, col[2] * 0.6]);
  escalera(M, 0, 0, o.a, o.u, y, y + h);
}
function chimenea(M, o, hf, simple) {
  const y = hf.height(o.x, o.z, true), H = o.h, R = o.r, n = simple ? 8 : 16, acero = azar(o.x, o.z, 34) < 0.4;
  const col = acero ? [0.36, 0.37, 0.39] : [0.42, 0.39, 0.34], rr = (t) => R * (1 - (acero ? 0 : 0.3) * t);
  const franjas = o.f & 1, desde = franjas ? 0.66 : 1;
  anillo(M, 0, 0, y - 0.5, R, y + H * desde, rr(desde), col, n);
  if (franjas) for (let k = 0; k < 5; k++) { const a = desde + (k * (1 - desde)) / 5, b = desde + ((k + 1) * (1 - desde)) / 5; anillo(M, 0, 0, y + H * a, rr(a), y + H * b, rr(b), k % 2 ? [0.72, 0.72, 0.70] : ROJO, n); }
  anillo(M, 0, 0, y + H, rr(1), y + H, rr(1) * 0.7, OSCURO, n);
  if (!simple) { anillo(M, 0, 0, y - 0.3, R + 0.4, y + 0.6, R + 0.25, HORM, n); escalera(M, 0, 0, azar(o.x, o.z, 33) * 6.28, rr(0.5), y, y + H - 1); }
  if (H >= 30) caja(M, rr(1), 0, 0, 0.12, 0.12, y + H, y + H + 0.3, [0.9, 0.02, 0.0], BALIZA);
  if (o.f & 2) for (let i = 0; i < 6; i++) { // humo tenue
    const s = R * (0.9 + i * 0.55), cx = i * i * 0.35 + i * 0.6, cy = y + H + 0.8 + i * 1.6, cz = (azar(o.x + i, o.z, 35) - 0.5) * i;
    const P = [[cx + s, cy, cz], [cx, cy, cz + s], [cx - s, cy, cz], [cx, cy, cz - s]];
    for (let k = 0; k < 4; k++) { tri(M, P[k], P[(k + 1) % 4], [cx, cy + s * 0.8, cz], [0.55, 0.55, 0.56], HUMO, [i, 0], [i, 0], [i, 0]); tri(M, P[(k + 1) % 4], P[k], [cx, cy - s * 0.8, cz], [0.5, 0.5, 0.52], HUMO, [i, 0], [i, 0], [i, 0]); }
  }
}

// ---------- obras ----------
function* obra(M, o, hf, simple) {
  for (const [t, X, Z, a, h] of o.i) {
    yield;
    const x = X - o.x, z = Z - o.z, F = ejes(x, z, a), y = hf.height(X, Z, true);
    if (t === 0) { // tierra removida
      const n = 9, P = (i, k, yy) => { const g = (i / n) * 6.2832, r = h * k * (0.75 + 0.45 * azar(X + i % n, Z, 71)), px = x + Math.cos(g) * r, pz = z + Math.sin(g) * r; return [px, hf.height(o.x + px, o.z + pz, true) + yy, pz]; };
      const cima = [x, y + h * 0.55, z], col = [TIERRA[0] * (0.85 + azar(X, Z, 72) * 0.4), TIERRA[1], TIERRA[2]];
      for (let i = 0; i < n; i++) { quad(M, P(i, 1, -0.1), P(i + 1, 1, -0.1), P(i + 1, 0.5, h * 0.36), P(i, 0.5, h * 0.36), col, SUELO); tri(M, P(i, 0.5, h * 0.36), P(i + 1, 0.5, h * 0.36), cima, col, SUELO); }
    } else if (t === 1) { // contenedor
      const col = elige([[0.04, 0.13, 0.30], [0.40, 0.04, 0.02], [0.55, 0.56, 0.55], [0.03, 0.18, 0.11]], (h + 0.5) / 4);
      caja(M, x, z, a, 3.05, 1.22, y, y + 2.6, col, ZINC);
    } else { // grúa torre amarilla
      const H = h || 34, amar = AMARILLO, L = Math.min(34, H * 0.9);
      if (!simple) caja(M, x, z, a, 1.7, 1.7, y - 0.3, y + 0.5, HORM);
      const P = (i, yy) => F((i & 1 ? 0.7 : -0.7), (i & 2 ? 0.7 : -0.7), yy), orden = [0, 1, 3, 2], m = Math.round(H / 2.4);
      for (let i = 0; i < 4; i++) palo(M, P(orden[i], y), P(orden[i], y + H), 0.09, 0.09, amar, 3);
      if (!simple) for (let j = 0; j < m; j++) for (let i = 0; i < 4; i++) palo(M, P(orden[i], y + (H * j) / m), P(orden[(i + 1) % 4], y + (H * (j + 1)) / m), 0.04, 0.04, amar, 3);
      const yb = y + H;
      for (const [v, dh] of [[-0.45, 0], [0.45, 0], [0, 0.9]]) palo(M, F(-11, v, yb + dh), F(L, v, yb + dh), 0.07, 0.07, amar, 3);
      if (!simple) for (let u = -11; u < L - 1; u += 2.2) { for (const v of [-0.45, 0.45]) { palo(M, F(u, v, yb), F(u + 1.1, 0, yb + 0.9), 0.035, 0.035, amar, 3); palo(M, F(u + 1.1, 0, yb + 0.9), F(u + 2.2, v, yb), 0.035, 0.035, amar, 3); } }
      palo(M, F(0, 0, yb), F(0, 0, yb + 5), 0.12, 0.08, amar, 4);
      for (const u of [L * 0.66, -10]) palo(M, F(0, 0, yb + 5), F(u, 0, yb + 0.9), 0.025, 0.025, OSCURO, 3);
      const k = F(-9.5, 0, 0); caja(M, k[0], k[2], a, 1.4, 0.7, yb - 1.3, yb - 0.1, HORM);
      const cab = F(1.2, 0.9, 0); caja(M, cab[0], cab[2], a, 0.7, 0.6, yb - 1.9, yb - 0.3, [0.66, 0.66, 0.63]);
      if (!simple) { const u = L * 0.55; palo(M, F(u, 0, yb), F(u, 0, yb - H * 0.45), 0.02, 0.02, OSCURO, 3); caja(M, ...xz(F(u, 0, 0)), a, 0.22, 0.16, yb - H * 0.45 - 0.4, yb - H * 0.45, AMARILLO); }
    }
  }
}

// ---------- suelo, tranques y canales ----------
const adentro = (p, x, z) => { let d = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) d = !d; return d; };
function* terreno(M, o, hf, calles, simple) { // ripio de subestación, tierra de obra
  const g = o.g, sin = new Set(o.no), P = o.P, col = o.c === 0 ? RIPIO : [0.27, 0.18, 0.10];
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < P.length; i += 2) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); z0 = Math.min(z0, P[i + 1]); z1 = Math.max(z1, P[i + 1]); }
  if (o.caja) { x0 = Math.max(x0, o.caja[0]); z0 = Math.max(z0, o.caja[1]); x1 = Math.min(x1, o.caja[2]); z1 = Math.min(z1, o.caja[3]); }
  const alturas = new Map(), Y = (i, j) => { const k = i * 65536 + j; let y = alturas.get(k); if (y === undefined) alturas.set(k, (y = hf.height(i * g, j * g, true) + 0.07)); return y; };
  let n = 0;
  // cada cuadro del suelo va en la pieza donde cae su centro
  for (let i = Math.floor(x0 / g); i * g < x1; i++) for (let j = Math.floor(z0 / g); j * g < z1; j++) {
    if (o.caja && (i * g + g / 2 < o.caja[0] || i * g + g / 2 >= o.caja[2] || j * g + g / 2 < o.caja[1] || j * g + g / 2 >= o.caja[3])) continue;
    const cx = (i + 0.5) * g, cz = (j + 0.5) * g;
    if (!adentro(P, cx, cz) || sin.has(i + ',' + j) || (calles && calles.pisa(cx, cz, g * 0.75))) continue;
    if (++n % 24 === 0) yield;
    const V = (a, b) => [a * g - o.x, Y(a, b), b * g - o.z];
    quad(M, V(i, j), V(i, j + 1), V(i + 1, j + 1), V(i + 1, j), col, SUELO);
  }
}
function tranque(M, o, hf, simple) {
  const P = o.P, n = P.length / 2, pts = Array.from({ length: n }, (_, i) => new THREE.Vector2(P[2 * i] - o.x, P[2 * i + 1] - o.z));
  const orden = Array.from({ length: n }, (_, i) => hf.height(P[2 * i], P[2 * i + 1], true)).sort((a, b) => a - b);
  // Espejo a nivel; donde el relieve del juego asoma (su celda es gruesa) el agua lo cubre apenas.
  const nivel = Math.min(orden[0] + 2.5, orden[Math.floor(n * 0.6)]) + 0.12;
  const col = o.t === 1 ? [0.085, 0.06, 0.028] : o.t === 2 ? [0.05, 0.075, 0.08] : [0.05, 0.085, 0.06];
  const V = (x, z) => [x, Math.max(nivel, hf.height(o.x + x, o.z + z, true) + 0.12), z];
  const pila = THREE.ShapeUtils.triangulateShape(pts, []).map((t) => t.map((i) => [pts[i].x, pts[i].y])), max = simple ? 30 : 8;
  for (let v = 0; pila.length && v < 6000; v++) {
    const [a, b, c] = pila.pop(), l = [Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - b[0], c[1] - b[1]), Math.hypot(a[0] - c[0], a[1] - c[1])], m = Math.max(...l);
    if (m <= max) { tri(M, V(...a), V(...c), V(...b), col, AGUA); continue; }
    const k = l.indexOf(m), T = [a, b, c], p = T[k], q = T[(k + 1) % 3], r = T[(k + 2) % 3], h = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    pila.push([p, h, r], [h, q, r]);
  }
  let ar = 0; for (let i = 0, j = n - 1; i < n; j = i++) ar += pts[j].x * pts[i].y - pts[i].x * pts[j].y;
  const s = ar > 0 ? 1 : -1;
  const normal = (i) => { const a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n]; let x = (b.y - a.y) + (c.y - b.y), z = -(b.x - a.x) - (c.x - b.x); const l = Math.hypot(x, z) || 1; return [(x / l) * s, (z / l) * s]; };
  const N = pts.map((_, i) => normal(i)), borde = o.t === 2 ? HORM : [0.135, 0.095, 0.052];
  for (let i = 0; i < n; i++) { // pretil de tierra
    const j = (i + 1) % n, largo = Math.hypot(pts[j].x - pts[i].x, pts[j].y - pts[i].y), m = Math.max(1, Math.ceil(largo / (simple ? 30 : 10)));
    for (let k = 0; k < m; k++) {
      const B = (t, d, alza) => { const x = pts[i].x + (pts[j].x - pts[i].x) * t + (N[i][0] + (N[j][0] - N[i][0]) * t) * d, z = pts[i].y + (pts[j].y - pts[i].y) * t + (N[i][1] + (N[j][1] - N[i][1]) * t) * d, g = hf.height(o.x + x, o.z + z, true); return [x, alza === null ? Math.min(g - 0.15, nivel) : Math.max(nivel, g) + alza, z]; };
      const a = k / m, b = (k + 1) / m;
      quad(M, B(a, 0, 0), B(b, 0, 0), B(b, 0.6, 0.4), B(a, 0.6, 0.4), borde, SUELO);
      quad(M, B(a, 0.6, 0.4), B(b, 0.6, 0.4), B(b, 2.0, null), B(a, 2.0, null), borde, SUELO);
    }
  }
}
function* canal(M, o, hf, simple) {
  const p = [];
  for (let i = 0; i + 3 < o.p.length; i += 2) { const n = Math.max(1, Math.ceil(Math.hypot(o.p[i + 2] - o.p[i], o.p[i + 3] - o.p[i + 1]) / (simple ? 8 : 3))); for (let k = i ? 1 : 0; k <= n; k++) p.push([o.p[i] + ((o.p[i + 2] - o.p[i]) * k) / n, o.p[i + 1] + ((o.p[i + 3] - o.p[i + 1]) * k) / n]); }
  const w = o.w / 2, agua = o.t ? [0.11, 0.10, 0.09] : [0.075, 0.066, 0.028], tierra = [0.125, 0.09, 0.05];
  // El agua va a nivel de lado a lado, sobre lo más alto del corte: en ladera queda un borde más alto hacia abajo.
  const F = p.map(([x, z], i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l; let y = -1e9; for (const d of [-w, 0, w]) y = Math.max(y, hf.height(x + nx * d, z + nz * d, true)); return { x, z, nx, nz, y: y + 0.08 }; });
  const V = (f, d, alza) => [f.x + f.nx * d - o.x, f.y + alza, f.z + f.nz * d - o.z];
  const P = (f, d) => { const x = f.x + f.nx * d, z = f.z + f.nz * d; return [x - o.x, Math.min(f.y - 0.1, hf.height(x, z, true) - 0.08), z - o.z]; };
  for (let i = 0; i + 1 < F.length; i++) {
    if (i % 4 === 3) yield;
    const a = F[i], b = F[i + 1];
    quad(M, V(a, -w, 0), V(b, -w, 0), V(b, w, 0), V(a, w, 0), agua, AGUA);
    for (const s of [-1, 1]) { // bordes levantados de tierra
      quad(M, V(a, s * w, -0.08), V(b, s * w, -0.08), V(b, s * (w + 0.3), 0.26), V(a, s * (w + 0.3), 0.26), tierra, SUELO);
      quad(M, V(a, s * (w + 0.3), 0.26), V(b, s * (w + 0.3), 0.26), P(b, s * (w + 0.95)), P(a, s * (w + 0.95)), tierra, SUELO);
      if (simple) continue;
      const r = azar(a.x, a.z, 81 + s);
      if (r < 0.7) { // zarzamora y maleza
        const q = V(a, s * (w + 0.5 + r * 0.5), 0.05), zarza = r < 0.35, g = zarza ? 0.55 + r : 0.3 + r * 0.3;
        mata(M, q[0], q[2], q[1] - 0.15, g, g * (zarza ? 1.25 : 1.5), zarza ? [0.022, 0.052, 0.016] : [0.085, 0.10, 0.028], zarza ? 80 : 36);
      }
    }
  }
}

// El molde de un objeto, en coordenadas relativas a (o.x, o.z). nivel 0: completo; 1: simple; 2: apenas. Cede a cada rato.
export function* moldear(o, hf, calles, nivel) {
  const M = [], s = nivel > 0;
  switch (o.k) {
    case 'A': antena(M, o, hf, s); break;
    case 'M': yield* muro(M, o, hf, nivel); break;
    case 'P': portada(M, o, hf); break;
    case 'C': yield* cementerio(M, o, hf, nivel); break;
    case 'S': yield* subestacion(M, o, hf, s); break;
    case 'F': yield* solares(M, o, hf, s); break;
    case 'N': yield* invernadero(M, o, hf, s); break;
    case 'T': cilindro(M, o, hf, s); break;
    case 'B': cubo(M, o, hf, s); break;
    case 'H': chimenea(M, o, hf, s); break;
    case 'O': yield* obra(M, o, hf, s); break;
    case 'Y': yield* terreno(M, o, hf, calles, s); break;
    case 'W': tranque(M, o, hf, s); break;
    case 'Z': yield* canal(M, o, hf, s); break;
  }
  return M;
}

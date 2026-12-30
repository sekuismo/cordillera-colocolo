// Las formas de los edificios de uso público (equipamiento.js): colegios, templos, tiendas grandes, bomberos, carabineros,
// salud, municipales, universidades y gimnasios. El contorno es el de OpenStreetMap; colores, ventanas, rejas, alturas sin
// dato y adornos son supuestos según cómo se ven en Santiago. Solo colores y nombres, nunca logos.
// Un molde es un arreglo de [x, y, z, nx, ny, nz, r, g, b, luz, u, v, largo, código] por vértice, relativo a (o.x, o.z).
import * as THREE from 'three';
import { caja, palo, TRAZOS } from './servicentros.js';
import { esColegio, muro as muroHistoria, jardineras } from './consolidada.js';

export const CLASES = ['colegio', 'templo', 'bomberos', 'policia', 'salud', 'tienda', 'publico', 'universidad', 'deporte'];
const COLEGIO = 0, TEMPLO = 1, BOMBEROS = 2, POLICIA = 3, SALUD = 4, TIENDA = 5, PUBLICO = 6, UNIVERSIDAD = 7, DEPORTE = 8;

// ---------- colores ----------
const BLANCO = [0.66, 0.66, 0.63], CREMA = [0.62, 0.55, 0.38], GRIS_CLARO = [0.45, 0.46, 0.47], GRIS = [0.22, 0.23, 0.24], OSCURO = [0.035, 0.037, 0.04];
const HORM = [0.30, 0.29, 0.27], LADRILLO = [0.29, 0.085, 0.04], MADERA = [0.14, 0.06, 0.025], VIDRIO = [0.05, 0.085, 0.11];
const AZUL = [0.016, 0.07, 0.24], AMARILLO = [0.68, 0.45, 0.04], VERDE = [0.022, 0.14, 0.055], ROJO = [0.27, 0.008, 0.009], NARANJA = [0.55, 0.15, 0.02];
const CELESTE = [0.11, 0.30, 0.46], MORADO = [0.12, 0.025, 0.18], NEGRO = [0.012, 0.012, 0.014];
// Acentos (antepechos, barandas, portones): el sombreador los toma por número.
// Los de colegio van apagados, como la pintura al sol: en las fotos de calle casi no hay franjas de color fuerte.
const PIZARRA = [0.075, 0.125, 0.20], TEJA = [0.25, 0.085, 0.05], MUSGO = [0.07, 0.13, 0.085], OCRE = [0.46, 0.32, 0.14], BEIGE = [0.40, 0.35, 0.26], HUESO = [0.47, 0.46, 0.42];
export const ACENTOS = [AZUL, AMARILLO, VERDE, ROJO, NARANJA, CELESTE, MORADO, NEGRO, GRIS, BLANCO, LADRILLO, CREMA, HORM, MADERA, PIZARRA, TEJA, MUSGO, OCRE, BEIGE, HUESO];
const A_PIZARRA = 14, A_TEJA = 15, A_MUSGO = 16, A_OCRE = 17, A_BEIGE = 18, A_HUESO = 19;
const A_AZUL = 0, A_AMARILLO = 1, A_VERDE = 2, A_ROJO = 3, A_NARANJA = 4, A_CELESTE = 5, A_NEGRO = 7, A_GRIS = 8, A_BLANCO = 9;
// Estilos de muro (equipamiento.js)
export const LISO = 0, CORRIDAS = 1, CORREDOR = 2, FRANJAS = 3, VENTANAS = 4, ALTAS = 5, PANEL = 6, VIDRIADO = 7, PORTON = 8, REJA = 9, MURAL = 10, LADRILLOS = 11, ALBANIL = 12, NAVE = 13, GRAFITI = 14, ALAMBRE = 15;

// Marca: [acento, color de la franja, letra de la franja]. Supuesto: colores generales que se recuerdan de cada cadena.
const MARCAS = [
  [A_GRIS, GRIS_CLARO, OSCURO], // sin marca
  [A_AZUL, AZUL, AMARILLO],     // Lider
  [A_ROJO, ROJO, BLANCO],       // Santa Isabel
  [A_ROJO, ROJO, BLANCO],       // Unimarc
  [A_VERDE, VERDE, BLANCO],     // Tottus
  [A_VERDE, VERDE, BLANCO],     // Jumbo
  [A_AZUL, AZUL, BLANCO],       // Sodimac
  [A_VERDE, VERDE, AMARILLO],   // Easy
  [A_VERDE, VERDE, BLANCO],     // Falabella
  [A_CELESTE, CELESTE, BLANCO], // Paris
  [A_NEGRO, NEGRO, BLANCO],     // Ripley
  [A_ROJO, ROJO, AMARILLO],     // Ekono
  [A_AMARILLO, AMARILLO, ROJO], // aCuenta
];

export const azar = (x, z, k) => { let h = Math.imul(Math.round(x * 4), 374761393) ^ Math.imul(Math.round(z * 4), 668265263) ^ Math.imul(k + 1, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// Fondo y letra del nombre de un colegio: letra clara sobre los acentos oscuros, oscura sobre los claros.
const placa = (ac) => (ac === A_BEIGE || ac === A_HUESO || ac === A_OCRE ? [BLANCO, PIZARRA] : [ACENTOS[ac], BLANCO]);
const uno = (l, r) => l[Math.floor(r * l.length) % l.length];

// ---------- piezas ----------
function vert(M, p, n, col, luz, u, v, L, cod) { M.push(p[0], p[1], p[2], n[0], n[1], n[2], col[0], col[1], col[2], luz, u, v, L, cod); }
function tri(M, a, b, c, col, luz = 0) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1, n = [nx / l, ny / l, nz / l];
  for (const p of [a, b, c]) vert(M, p, n, col, luz, 0, 0, 0, 0);
}
const quad = (M, a, b, c, d, col, luz) => { tri(M, a, b, c, col, luz); tri(M, a, c, d, col, luz); };
// Las piezas de servicentros.js (10 números por vértice) pasadas a las de acá.
function trae(M, f) { const t = []; f(t); for (let i = 0; i < t.length; i += 10) { for (let k = 0; k < 10; k++) M.push(t[i + k]); M.push(0, 0, 0, 0); } }
const bloque = (M, x, z, a, u, v, y0, y1, col, luz = 0) => trae(M, (t) => caja(t, x, z, a, u, v, y0, y1, col, luz));
const vara = (M, a, b, r0, r1, col, lados = 4, luz = 0) => trae(M, (t) => palo(t, a, b, r0, r1, col, lados, luz));

// Paño de muro de (ax, az) a (bx, bz), de y0 a y1, con su estilo. base: cota del piso; u0 y L: dónde va dentro del muro.
// Se corta cada 8 m: la profundidad logarítmica va por vértice.
function pano(M, ax, az, bx, bz, y0, y1, col, estilo, acento, base, luz = 0, u0 = 0, L = 0) {
  const l = Math.hypot(bx - ax, bz - az); if (l < 0.02 || y1 - y0 < 0.01) return;
  L ||= l;
  const n = Math.ceil(l / 8), nor = [(bz - az) / l, 0, -(bx - ax) / l], cod = estilo + 32 * acento;
  for (let i = 0; i < n; i++) {
    const s = i / n, t = (i + 1) / n, p = [ax + (bx - ax) * s, az + (bz - az) * s], q = [ax + (bx - ax) * t, az + (bz - az) * t], us = u0 + l * s, ut = u0 + l * t;
    const v = [[p[0], y0, p[1], us, y0], [q[0], y0, q[1], ut, y0], [q[0], y1, q[1], ut, y1], [p[0], y1, p[1], us, y1]];
    for (const k of [0, 1, 2, 0, 2, 3]) vert(M, v[k], nor, col, luz, v[k][3], v[k][4] - base, L, cod);
  }
}

const esc = (t) => t.normalize('NFD').replace(/n\u0303/gi, 'Ñ').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-ZÑ0-9 .&-]/g, '').replace(/\s+/g, ' ').trim();
// Texto de alto h centrado; punto(u, v) lleva (metros a la derecha, metros sobre la base) al mundo.
function escribe(M, t, h, punto, col, anchoMax, luz = 0.3) {
  if (!t) return;
  let e = h / 6; const total = t.length * 5.6 - 1.6; if (total * e > anchoMax) e = anchoMax / total;
  const g = e * 0.55; let u0 = -(total * e) / 2;
  const raya = (ax, ay, bx, by) => {
    const d = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / d, uy = (by - ay) / d, px = -uy * g, py = ux * g, ex = ux * g * 0.7, ey = uy * g * 0.7;
    const P = (x, y) => punto(u0 + x, y + (h - 6 * e) / 2);
    quad(M, P(ax * e - ex + px, ay * e - ey + py), P(ax * e - ex - px, ay * e - ey - py), P(bx * e + ex - px, by * e + ey - py), P(bx * e + ex + px, by * e + ey + py), col, luz);
  };
  for (const ch of t) {
    for (const l of TRAZOS[ch === 'Ñ' ? 'N' : ch] || []) for (let i = 1; i < l.length; i++) raya(...l[i - 1], ...l[i]);
    if (ch === 'Ñ') raya(0.5, 7.1, 3.5, 7.4);
    u0 += 5.6 * e;
  }
}
// Parte un nombre en a lo más dos líneas parejas.
function lineas(t, max) {
  if (t.length <= max) return [t];
  const p = t.split(' '); let mejor = [t];
  for (let i = 1, m = 1e9; i < p.length; i++) { const a = p.slice(0, i).join(' '), b = p.slice(i).join(' '), v = Math.max(a.length, b.length); if (v < m) { m = v; mejor = [a, b]; } }
  return mejor;
}
// Plano vertical que mira hacia (nx, nz): u hacia la derecha de quien lo mira.
const plano = (x, y, z, nx, nz) => (u, v) => [x + nz * u, y + v, z - nx * u];
// Letrero: tablero con el nombre, centrado en (x, z), con la base en y, mirando hacia (nx, nz).
function letrero(M, texto, x, y, z, nx, nz, ancho, fondo, letra, alto = 0.34) {
  const l = lineas(esc(texto), 20); if (!l[0]) return 0;
  const w = Math.min(ancho, Math.max(...l.map((s) => s.length)) * alto * 0.82 + 0.7), h = l.length * alto * 1.45 + alto * 0.5;
  const P = plano(x + nx * 0.07, y, z + nz * 0.07, nx, nz);
  quad(M, P(-w / 2, 0), P(w / 2, 0), P(w / 2, h), P(-w / 2, h), fondo, 0.3);
  const Q = plano(x + nx * 0.09, y, z + nz * 0.09, nx, nz);
  l.forEach((s, i) => escribe(M, s, alto, (u, v) => Q(u, v + h - (i + 1) * alto * 1.45), letra, w - 0.3, 0.4));
  return h;
}
function cruz(M, x, y, z, nx, nz, h, col) {
  const a = Math.atan2(nx, -nz);
  bloque(M, x, z, a, h * 0.055, h * 0.055, y, y + h, col, 0.6);
  bloque(M, x, z, a, h * 0.3, h * 0.05, y + h * 0.62, y + h * 0.73, col, 0.6);
}
function bandera(M, x, y, z, giro, tipo, col) {
  vara(M, [x, y - 0.3, z], [x, y + 7.2, z], 0.07, 0.045, GRIS_CLARO);
  const P = (u, v) => [x + Math.cos(giro) * u, y + 6.0 + v - u * 0.14, z + Math.sin(giro) * u];
  if (tipo === 0) {
    quad(M, P(0.55, 0.55), P(1.65, 0.55), P(1.65, 1.1), P(0.55, 1.1), BLANCO, 0.2);
    quad(M, P(0, 0.55), P(0.55, 0.55), P(0.55, 1.1), P(0, 1.1), AZUL, 0.2);
    quad(M, P(0, 0), P(1.65, 0), P(1.65, 0.55), P(0, 0.55), ROJO, 0.2);
    for (let k = 0; k < 5; k++) { const t = k * 1.2566 + 1.5708; tri(M, P(0.275 + Math.cos(t) * 0.17, 0.825 + Math.sin(t) * 0.17), P(0.275 + Math.cos(t + 2.51) * 0.07, 0.825 + Math.sin(t + 2.51) * 0.07), P(0.275 + Math.cos(t - 2.51) * 0.07, 0.825 + Math.sin(t - 2.51) * 0.07), BLANCO, 0.2); }
  } else quad(M, P(0, 0), P(1.5, 0), P(1.5, 1), P(0, 1), col, 0.2);
}

// Techo plano: triángulos del contorno, partidos hasta que ningún lado pase de 10 m.
function plancha(M, p, y, col, luz = 0) {
  const t = THREE.ShapeUtils.triangulateShape(p.map(([x, z]) => new THREE.Vector2(x, z)), []);
  const pone = (a, b, c, k) => {
    const l = [Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - b[0], c[1] - b[1]), Math.hypot(a[0] - c[0], a[1] - c[1])], m = Math.max(...l);
    if (m > 10 && k < 7) { const i = l.indexOf(m), [q, r, s] = [[a, b, c], [b, c, a], [c, a, b]][i], h = [(q[0] + r[0]) / 2, (q[1] + r[1]) / 2]; pone(q, h, s, k + 1); pone(h, r, s, k + 1); return; }
    tri(M, [a[0], y, a[1]], [c[0], y, c[1]], [b[0], y, b[1]], col, luz);
  };
  for (const [a, b, c] of t) pone(p[a], p[b], p[c], 0);
}

// El rectángulo del contorno alineado con (ex, ez): centro, medios largos a lo largo y a través, y qué parte llena.
function marco(p, ex, ez, A) {
  let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
  for (const [x, z] of p) { const u = x * ex + z * ez, v = -x * ez + z * ex; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  const u = (u0 + u1) / 2, v = (v0 + v1) / 2;
  return { cx: u * ex - v * ez, cz: u * ez + v * ex, ex, ez, u: (u1 - u0) / 2, v: (v1 - v0) / 2, lleno: A / Math.max(1, (u1 - u0) * (v1 - v0)) };
}
// Techo a dos aguas (o curvo) sobre el marco, con la cumbrera a lo largo de (ex, ez). Los frontones van del color del muro.
function cubierta(M, R, y, alto, col, muro, curvo, alero = 0.3) {
  const { cx, cz, ex, ez } = R, P = (u, v, h) => [cx + u * ex - v * ez, y + h, cz + u * ez + v * ex];
  const perfil = [], n = curvo ? 8 : 2;
  for (let i = 0; i <= n; i++) { const t = (i / n) * 2 - 1; perfil.push([t * (R.v + alero), curvo ? alto * (1 - t * t) : alto * (1 - Math.abs(t))]); }
  const largo = R.u + alero, m = Math.max(1, Math.ceil((2 * largo) / 8));
  for (let k = 0; k < m; k++) {
    const a = -largo + (2 * largo * k) / m, b = -largo + (2 * largo * (k + 1)) / m;
    for (let i = 0; i < n; i++) quad(M, P(a, perfil[i][0], perfil[i][1]), P(b, perfil[i][0], perfil[i][1]), P(b, perfil[i + 1][0], perfil[i + 1][1]), P(a, perfil[i + 1][0], perfil[i + 1][1]), col, 0);
  }
  for (const u of [-R.u, R.u]) for (let i = 0; i < n; i++) {
    const [v0, h0] = perfil[i], [v1, h1] = perfil[i + 1];
    quad(M, P(u, v0, -0.02), P(u, v1, -0.02), P(u, v1, Math.max(0, h1 - 0.04)), P(u, v0, Math.max(0, h0 - 0.04)), muro, 0);
  }
}

// ---------- un edificio ----------
const TECHOS = [[0.27, 0.28, 0.29], [0.42, 0.43, 0.43], [0.23, 0.055, 0.035], [0.20, 0.11, 0.06], [0.05, 0.12, 0.09]];
// Lados del contorno en sentido directo: [ax, az, bx, bz, nx, nz, L].
export function lados(p) {
  let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j][0] * p[i][1] - p[i][0] * p[j][1];
  const g = s > 0 ? 1 : -1;
  return p.map(([ax, az], i) => { const [bx, bz] = p[(i + 1) % p.length], L = Math.hypot(bx - ax, bz - az) || 1; return g > 0 ? [ax, az, bx, bz, (bz - az) / L, -(bx - ax) / L, L] : [bx, bz, ax, az, -(bz - az) / L, (bx - ax) / L, L]; });
}
const dentroDe = (p, x, z) => { let d = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) d = !d; return d; };

// El molde de un edificio. simple: la versión de lejos. calles.pisa: para no poner nada en la calzada. Cede a cada rato.
export function* moldePaso(o, hf, calles, simple) {
  const M = [], x0 = o.x, z0 = o.z, p = o.P.map(([x, z]) => [x - x0, z - z0]);
  const Y = (x, z) => hf.height(x + x0, z + z0, true);
  let alto = -1e9, bajo = 1e9, A = 0;
  for (const [x, z] of p) { const h = Y(x, z); alto = Math.max(alto, h); bajo = Math.min(bajo, h); }
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) A += p[j][0] * p[i][1] - p[i][0] * p[j][1];
  A = Math.abs(A / 2);
  const base = Math.min(alto, bajo + 1.6), H = o.H, tope = base + H, pie = bajo - 0.4;
  const E = lados(p), F = E[Math.min(o.f, E.length - 1)], [ax, az, bx, bz, nx, nz, L] = F;
  const tx = (bx - ax) / L, tz = (bz - az) / L, mx = (ax + bx) / 2, mz = (az + bz) / 2;
  const r1 = azar(x0, z0, 1), r2 = azar(x0, z0, 2), r3 = azar(x0, z0, 3), r4 = azar(x0, z0, 4);
  const C = o.cls, tp = o.tp, marca = MARCAS[o.marca] || MARCAS[0];

  // colores y estilo de cada lado
  let muro = BLANCO, ac = A_GRIS, de = () => [VENTANAS, muro], techo = null /* plano */, dos = 0 /* alto de la cubierta */, curvo = false, ridge = null, franja = null, pretil = 0.35;
  const paralelo = (e) => e[4] * nx + e[5] * nz; // 1: mira como el frente; −1: al revés
  if (C === COLEGIO) {
    if (tp === 1) { muro = uno([[0.60, 0.47, 0.22], [0.36, 0.47, 0.54], [0.54, 0.34, 0.25], [0.42, 0.48, 0.32], CREMA, BLANCO], r1); ac = uno([A_TEJA, A_PIZARRA, A_MUSGO, A_OCRE], r2); de = () => [VENTANAS, muro]; }
    else {
      muro = r1 < 0.45 ? BLANCO : r1 < 0.72 ? CREMA : r1 < 0.82 ? [0.55, 0.42, 0.22] : r1 < 0.92 ? LADRILLO : GRIS_CLARO;
      ac = muro === LADRILLO ? uno([A_BEIGE, A_HUESO, A_GRIS], r2) : uno([A_BEIGE, A_BEIGE, A_HUESO, A_HUESO, A_PIZARRA, A_PIZARRA, A_TEJA, A_TEJA, A_MUSGO, A_OCRE], r2);
      const corridas = azar(x0, z0, 7) < 0.6;
      de = (e) => (e[6] < 6 ? [muro === LADRILLO ? LADRILLOS : LISO, muro] : o.pisos >= 2 && paralelo(e) < -0.6 && e[6] > 14 ? [CORREDOR, muro] : [corridas ? CORRIDAS : muro === LADRILLO ? ALBANIL : VENTANAS, muro]);
    }
    if (Math.hypot(x0 - 12070, z0 - 50540) < 95) { dos = 0.09; techo = [0.035, 0.115, 0.27]; ridge = 'largo'; } // la Escuela Consolidada Dávila: techos azules, como se ven desde el aire
    else if (o.pisos <= 2 && r3 < 0.55) { dos = 0.09; techo = uno(TECHOS, r4); ridge = 'largo'; } else pretil = 0.45;
  } else if (C === TEMPLO) {
    ac = A_NEGRO; ridge = 'frente';
    if (tp === 2) { muro = r1 < 0.6 ? [0.68, 0.65, 0.57] : BLANCO; dos = 0.24; techo = uno([TECHOS[0], [0.11, 0.07, 0.05], TECHOS[3]], r2); de = () => [ALTAS, muro]; }
    else if (tp === 3) { muro = r1 < 0.5 ? CREMA : BLANCO; dos = 0.12; techo = uno(TECHOS, r2); de = () => [LISO, muro]; }
    else if (tp === 1) { muro = r1 < 0.45 ? LADRILLO : r1 < 0.7 ? [0.50, 0.43, 0.28] : BLANCO; dos = 0.32; techo = uno([TECHOS[2], TECHOS[0], TECHOS[3]], r2); de = () => [muro === LADRILLO ? NAVE : ALTAS, muro]; }
    else if (tp === 4) { muro = BLANCO; dos = 0; de = () => [ALTAS, muro]; }
    else {
      muro = uno([LADRILLO, [0.38, 0.37, 0.35], BLANCO, CREMA, [0.32, 0.50, 0.62], [0.68, 0.45, 0.22], [0.50, 0.20, 0.12]], r1); dos = 0.3; techo = uno(TECHOS, r2);
      de = (e) => [muro === LADRILLO ? LADRILLOS : LISO, muro];
    }
  } else if (C === BOMBEROS) {
    muro = uno([ROJO, ROJO, [0.012, 0.06, 0.22], CREMA, HORM], r1); ac = muro === ROJO ? A_BLANCO : A_ROJO; de = () => [VENTANAS, muro];
  } else if (C === POLICIA) {
    muro = r1 < 0.65 ? BLANCO : CREMA; ac = A_VERDE; franja = [1.0, 1.5, VERDE]; de = () => [VENTANAS, muro];
    if (o.pisos === 1) { dos = 0.18; techo = r2 < 0.5 ? TECHOS[4] : TECHOS[0]; ridge = 'largo'; }
  } else if (C === SALUD) {
    muro = r1 < 0.7 ? BLANCO : r1 < 0.85 ? GRIS_CLARO : CREMA; ac = uno([A_CELESTE, A_AZUL, A_VERDE, A_GRIS, A_ROJO], r2);
    de = () => [tp === 1 || o.pisos >= 3 ? FRANJAS : VENTANAS, muro]; franja = tp === 0 ? [H - 0.55, H, ACENTOS[ac]] : null; pretil = 0.5;
  } else if (C === TIENDA) {
    muro = r1 < 0.6 ? [0.67, 0.67, 0.65] : r1 < 0.85 ? GRIS_CLARO : CREMA; ac = marca[0];
    if (tp === 1 || tp === 3) { muro = r1 < 0.4 ? BLANCO : r1 < 0.75 ? CREMA : [0.34, 0.33, 0.32]; de = () => [PANEL, muro]; franja = o.marca ? [H - 1.2, H, marca[1]] : null; }
    else { de = () => [PANEL, muro]; franja = [Math.max(3.4, H - (H > 6.5 ? 1.7 : 1.1)), H, marca[1]]; }
    pretil = 0.6;
  } else if (C === PUBLICO) {
    ac = uno([A_AZUL, A_VERDE, A_ROJO, A_GRIS], r2);
    if (tp === 1) { muro = uno([BLANCO, CREMA, LADRILLO, [0.55, 0.42, 0.18]], r1); dos = 0.24; techo = uno(TECHOS, r3); ridge = 'frente'; de = () => [muro === LADRILLO ? LADRILLOS : VENTANAS, muro]; }
    else if (tp === 2) { muro = uno([CREMA, BLANCO, [0.50, 0.20, 0.10], [0.20, 0.34, 0.20]], r1); dos = 0.2; curvo = r3 < 0.4; techo = uno(TECHOS, r4); ridge = 'largo'; de = () => [PANEL, muro]; }
    else { muro = r1 < 0.4 ? CREMA : r1 < 0.65 ? BLANCO : r1 < 0.85 ? LADRILLO : HORM; de = () => [muro === LADRILLO ? ALBANIL : tp === 3 ? FRANJAS : VENTANAS, muro]; pretil = 0.55; }
  } else if (C === UNIVERSIDAD) {
    muro = r1 < 0.3 ? BLANCO : r1 < 0.55 ? HORM : r1 < 0.8 ? LADRILLO : CREMA; ac = A_GRIS; de = () => [muro === LADRILLO ? ALBANIL : r2 < 0.5 ? CORRIDAS : FRANJAS, muro]; pretil = 0.5;
  } else {
    muro = uno([GRIS_CLARO, BLANCO, CREMA, [0.012, 0.06, 0.22], [0.40, 0.09, 0.05]], r1); ac = uno([A_AZUL, A_ROJO, A_VERDE], r2);
    dos = 0.2; curvo = r3 < 0.65; techo = uno(TECHOS, r4); ridge = 'largo'; de = () => [PANEL, muro]; franja = [H - 1.0, H - 0.5, ACENTOS[ac]];
  }

  // la cubierta: solo si el contorno se parece a un rectángulo
  let R = null;
  if (dos) {
    let larga = E[0]; for (const e of E) if (e[6] > larga[6]) larga = e;
    if (ridge === 'frente') R = marco(p, -nx, -nz, A);
    else R = marco(p, (larga[2] - larga[0]) / larga[6], (larga[3] - larga[1]) / larga[6], A);
    if (R.lleno < 0.8 || R.v > 16 && !curvo && ridge !== 'largo') R = null;
  }
  const sube = R ? Math.min(curvo ? 4.5 : C === TEMPLO ? (tp === 1 ? 5.5 : 3) : 2.6, dos * 2 * R.v * (curvo ? 0.8 : 1)) : 0;
  const alza = R ? 0 : pretil;

  // muros: zócalo hasta el piso, el paño con sus vanos, la franja y el pretil
  for (const e of E) {
    const [x1, z1, x2, z2, , , l] = e, [estilo, col] = de(e), liso = l < 2.4 && estilo !== PANEL;
    pano(M, x1, z1, x2, z2, pie, base + 0.02, [col[0] * 0.55, col[1] * 0.55, col[2] * 0.55], LISO, ac, base);
    if (franja) {
      const [y1, y2, fc] = franja;
      pano(M, x1, z1, x2, z2, base, base + y1, col, liso ? LISO : estilo, ac, base);
      pano(M, x1, z1, x2, z2, base + y1, base + y2, fc, LISO, ac, base, 0.25);
      pano(M, x1, z1, x2, z2, base + y2, tope + alza, col, LISO, ac, base);
    } else {
      pano(M, x1, z1, x2, z2, base, tope, col, liso ? LISO : estilo, ac, base);
      if (alza) pano(M, x1, z1, x2, z2, tope, tope + alza, C === COLEGIO && r3 > 0.75 ? ACENTOS[ac] : col, LISO, ac, base);
    }
    yield;
  }
  if (R) cubierta(M, R, tope, sube, techo, muro, curvo);
  else plancha(M, p, tope + 0.02, C === TIENDA || C === SALUD ? GRIS_CLARO : techo || [0.24, 0.235, 0.22]);
  yield;

  // ---------- la entrada ----------
  // A lo ancho del frente: t en metros desde el medio; fuera: distancia hacia la calle.
  const pt = (t, sale, y) => [mx + tx * t + nx * sale, y, mz + tz * t + nz * sale];
  const vano = (t, w, y0, y1, col, estilo = LISO, sale = 0.05, luz = 0.1) => pano(M, ...xz(pt(t - w / 2, sale, 0)), ...xz(pt(t + w / 2, sale, 0)), base + y0, base + y1, col, estilo, ac, base + y0, luz);
  const xz = (q) => [q[0], q[2]];
  // las normales de pano salen de (b − a); el frente va de a a b en sentido directo, así que miran hacia afuera
  const giro = Math.atan2(tz, tx);
  const alero = (t, w, y, vuelo, col) => bloque(M, mx + tx * t + nx * vuelo / 2, mz + tz * t + nz * vuelo / 2, giro, w / 2, vuelo / 2, base + y, base + y + 0.18, col, 0.5);
  const nombre = o.n;
  const hayLetras = !simple && !!nombre;

  if (C === COLEGIO) {
    const w = Math.min(3, L - 0.6);
    if (w > 1) {
      vano(0, w + 0.24, 0, 2.75, ACENTOS[ac]); vano(0, w - 0.1, 0, 2.55, [0.06, 0.07, 0.08], VIDRIADO, 0.08);
      if (!simple) alero(0, w + 1.2, 2.95, 1.2, HORM);
    }
    if (hayLetras && o.main) letrero(M, nombre, ...xz3(pt(0, 0.02, 0), base + 3.25), nx, nz, Math.min(L - 0.4, 11), ...placa(ac));
  } else if (C === TEMPLO) {
    const col = tp === 2 ? MADERA : uno([MADERA, AZUL, [0.2, 0.03, 0.02], VERDE], r3);
    const w = Math.min(tp === 1 || tp === 2 ? 2.4 : 1.3, L * 0.5);
    vano(0, w + 0.3, 0, 2.75, tp === 2 ? BLANCO : [0.12, 0.11, 0.1]); vano(0, w, 0, 2.55, col, LISO, 0.08);
    if (!simple) vano(0, 0.05, 0, 2.5, NEGRO, LISO, 0.1);
    if (tp === 0 && L > 4.2) for (const s of r4 < 0.3 ? [-1] : [-1, 1]) {
      const t = s * Math.min(L / 2 - 0.9, w / 2 + 1.3);
      vano(t, 1.2, 0.95, 2.35, BLANCO, LISO, 0.04); vano(t, 1.04, 1.03, 2.27, VIDRIO, LISO, 0.07, 1.1);
      if (!simple) for (let k = -2; k <= 2; k++) vano(t + k * 0.22, 0.035, 1.0, 2.3, NEGRO, LISO, 0.1);
    }
    if ((tp === 1 || tp === 2) && !simple && L > 7) for (const s of [-1, 1]) { const t = s * (L / 2 - 1.6); vano(t, 0.9, 1.1, 3.4, VIDRIO, LISO, 0.05, 1.1); }
    if (tp === 1 && H > 5) { // ojo de buey sobre la puerta
      const r = Math.min(0.9, L * 0.09), y = base + Math.min(H - r - 0.3, 4.9), P = plano(...pt(0, 0.07, y), nx, nz);
      for (let i = 0; i < 10; i++) { const a = i * 0.6283, b = a + 0.6283; tri(M, P(0, 0), P(Math.cos(a) * r, Math.sin(a) * r), P(Math.cos(b) * r, Math.sin(b) * r), VIDRIO, 1.1); tri(M, P(Math.cos(a) * r, Math.sin(a) * r), P(Math.cos(a) * (r + 0.18), Math.sin(a) * (r + 0.18)), P(Math.cos(b) * (r + 0.18), Math.sin(b) * (r + 0.18)), BLANCO, 0.2); tri(M, P(Math.cos(a) * r, Math.sin(a) * r), P(Math.cos(b) * (r + 0.18), Math.sin(b) * (r + 0.18)), P(Math.cos(b) * r, Math.sin(b) * r), BLANCO, 0.2); }
    }
    const cimaY = R && ridge === 'frente' ? tope + sube : tope + alza;
    const conCruz = tp === 0 || tp === 1;
    if (conCruz) { // en el vértice del hastial
      const q = pt(0, -0.12, 0); cruz(M, q[0], cimaY - 0.05, q[2], nx, nz, tp === 1 ? 1.9 : 1.15, muro === BLANCO || muro === CREMA ? ROJO : BLANCO);
      if (R && tp === 0 && !simple) cruz(M, ...xz3(pt(0, 0.1, 0), tope + Math.min(sube * 0.2, 0.6)), nx, nz, Math.min(0.95, sube * 0.65), muro === BLANCO || muro === CREMA ? MADERA : BLANCO);
    }
    if (hayLetras && o.main) letrero(M, tp === 2 ? 'La Iglesia de Jesucristo de los Santos de los Últimos Días' : nombre, ...xz3(pt(tp === 1 || tp === 2 ? L * 0.22 * (L > 9 ? 1 : 0) : 0, 0.03, 0), base + (tp === 3 ? 2.0 : 2.85)), nx, nz, Math.min(L * (tp === 0 ? 0.94 : 0.6), 8), tp === 0 ? BLANCO : [0.5, 0.48, 0.42], OSCURO, tp === 0 ? 0.24 : 0.22);
    if (tp === 1 && o.main && L > 6 && A > 140) torre(M, o, pt(-L / 2 + 1.7, -1.75, 0), pie, base, tope + Math.max(sube, 1) + 2.4, giro, muro, techo || TECHOS[0], nx, nz, r4);
  } else if (C === BOMBEROS) {
    const n = L > 14.5 ? 3 : L > 9.5 ? 2 : L > 4.4 ? 1 : 0, w = Math.min(3.9, (L - 1) / Math.max(1, n) - 0.5), ph = Math.min(4.3, H - 0.5);
    for (let k = 0; k < n; k++) {
      const t = (k - (n - 1) / 2) * (w + 0.45);
      vano(t, w + 0.24, 0, ph + 0.12, muro === ROJO ? BLANCO : ROJO); vano(t, w, 0, ph, muro === ROJO ? [0.55, 0.02, 0.012] : [0.40, 0.02, 0.01], PORTON, 0.09);
      if (!simple && o.main) { // bolardos y la salida marcada en el suelo
        for (const s of [-1, 1]) { const q = pt(t + s * (w / 2 + 0.22), 0.9, 0); if (!calles?.pisa(q[0] + x0, q[2] + z0, 0.3)) { const y = Y(q[0], q[2]); vara(M, [q[0], y - 0.1, q[2]], [q[0], y + 0.85, q[2]], 0.09, 0.09, AMARILLO, 5); } }
        for (let d = 1.3; d < 6.5; d += 1.1) {
          const a = pt(t - w / 2, d, 0), b = pt(t + w / 2, d + 0.55, 0); if (calles?.pisa(a[0] + x0, a[2] + z0, 0.2) || calles?.pisa(b[0] + x0, b[2] + z0, 0.2)) break;
          const c = pt(t + w / 2, d, 0), e = pt(t - w / 2, d + 0.55, 0), sy = (q) => [q[0], Y(q[0], q[2]) + 0.07, q[2]];
          quad(M, sy(a), sy(c), sy(b), sy(e), AMARILLO, 0.1);
        }
      }
    }
    if (hayLetras && o.main) letrero(M, nombre, ...xz3(pt(0, 0.02, 0), tope - 0.95), nx, nz, L - 0.5, BLANCO, ROJO, 0.32);
    else if (!simple && o.main) letrero(M, 'Bomberos', ...xz3(pt(0, 0.02, 0), tope - 0.75), nx, nz, L - 0.5, BLANCO, ROJO, 0.32);
    if (o.main && !simple) bloque(M, ...xz(pt(0, -1.2, 0)), giro, 0.35, 0.35, tope + alza, tope + alza + 0.7, AMARILLO, 0.2); // sirena
  } else if (C === POLICIA) {
    vano(0, Math.min(1.7, L * 0.5), 0, 2.5, VERDE); vano(0, Math.min(1.45, L * 0.45), 0, 2.35, [0.05, 0.07, 0.08], VIDRIADO, 0.08);
    if (!simple) {
      alero(0, Math.min(3.4, L), 2.6, 1.3, VERDE);
      if (o.main) { letrero(M, 'Carabineros de Chile', ...xz3(pt(0, 0.04, 0), base + 2.82), nx, nz, L - 0.3, VERDE, BLANCO, 0.3); if (nombre) letrero(M, nombre, ...xz3(pt(0, 0.05, 0), base + 1.62), nx, nz, 0, VERDE, BLANCO, 0.2); }
    }
  } else if (C === SALUD) {
    const w = Math.min(tp === 1 ? 5 : 2.8, L * 0.6);
    vano(0, w, 0, 2.7, [0.05, 0.08, 0.1], VIDRIADO);
    alero(0, Math.min(w + 3, L), 2.85, 2.4, BLANCO);
    if (!simple) {
      for (const s of [-1, 1]) { const q = pt(s * Math.min(w / 2 + 1.3, L / 2 - 0.2), 2.2, 0); if (!calles?.pisa(q[0] + x0, q[2] + z0, 0.2)) vara(M, [q[0], Y(q[0], q[2]) - 0.1, q[2]], [q[0], base + 2.86, q[2]], 0.07, 0.07, GRIS); }
      // rampa a un lado de la puerta, con su baranda
      const largo = Math.min(4.5, L / 2 - w / 2 - 0.2), r0 = w / 2;
      if (largo > 1.5 && !calles?.pisa(pt(r0 + largo, 1.4, 0)[0] + x0, pt(r0 + largo, 1.4, 0)[2] + z0, 0.3)) {
        quad(M, pt(r0, 0.05, base + 0.22), pt(r0 + largo, 0.05, Y(...xz(pt(r0 + largo, 0.05, 0))) + 0.03), pt(r0 + largo, 1.4, Y(...xz(pt(r0 + largo, 1.4, 0))) + 0.03), pt(r0, 1.4, base + 0.22), HORM, 0.2);
        const y1 = Y(...xz(pt(r0 + largo, 1.4, 0)));
        vara(M, pt(r0, 1.4, base + 1.1), pt(r0 + largo, 1.4, y1 + 0.9), 0.035, 0.035, GRIS_CLARO);
        for (const [t, y] of [[r0, base], [r0 + largo / 2, (base + y1) / 2], [r0 + largo, y1]]) vara(M, pt(t, 1.4, y - 0.1), pt(t, 1.4, y + 1.02), 0.03, 0.03, GRIS_CLARO);
      }
    }
    if (o.main && !simple) letrero(M, nombre || (tp === 1 ? 'Hospital' : 'Centro de salud'), ...xz3(pt(0, 0.04, 0), base + (tp === 1 ? Math.min(H - 1.6, 3.4) : 3.15)), nx, nz, Math.min(L - 0.3, 12), ac === A_GRIS ? AZUL : ACENTOS[ac], BLANCO, tp === 1 ? 0.55 : 0.34);
  } else if (C === TIENDA) {
    const w = Math.min(tp === 1 || tp === 3 ? 14 : 9, L * 0.55), h = Math.min(tp === 1 ? 6 : 3.3, H - 1.2);
    if (w > 1.5) {
      vano(0, w, 0, h, [0.07, 0.11, 0.14], VIDRIADO, 0.06, 1.05);
      alero(0, w + 1.6, h, 2.2, franja ? franja[2] : marca[1]);
    }
    const nom = nombre || '';
    if (nom && o.main) {
      if (franja && franja[1] - franja[0] > 0.7) { // en la franja, con las letras grandes
        const alt = Math.min(1.1, (franja[1] - franja[0]) * 0.7), P = plano(...pt(0, 0.08, base + franja[0] + (franja[1] - franja[0] - alt) / 2), nx, nz);
        escribe(M, esc(nom), alt, P, marca[2] === franja[2] ? BLANCO : o.marca ? marca[2] : OSCURO, L * 0.8, 0.9);
      } else letrero(M, nom, ...xz3(pt(0, 0.04, 0), base + h + 0.5), nx, nz, L * 0.8, marca[1], marca[2], 0.6);
    }
    if (!simple && o.main && L > 14 && tp === 0) for (let k = 0; k < 6; k++) { // carros en fila junto a la puerta
      const t = w / 2 + 0.6 + k * 0.32; if (t > L / 2 - 0.3) break;
      const q = pt(t, 0.75, 0); if (calles?.pisa(q[0] + x0, q[2] + z0, 0.3)) break;
      const y = Y(q[0], q[2]); bloque(M, q[0], q[2], giro, 0.13, 0.42, y + 0.45, y + 0.95, GRIS_CLARO, 0.3); vara(M, [q[0], y, q[2]], [q[0], y + 0.45, q[2]], 0.03, 0.03, GRIS);
    }
  } else if (C === PUBLICO || C === UNIVERSIDAD) {
    const w = Math.min(tp === 2 ? 4 : C === UNIVERSIDAD ? 3.6 : 2.2, L * 0.55);
    if (tp === 2 && C === PUBLICO) vano(0, w, 0, 3.1, OSCURO); else { vano(0, w + 0.3, 0, 2.85, ACENTOS[ac]); vano(0, w, 0, 2.65, [0.05, 0.08, 0.1], VIDRIADO, 0.08); }
    if (!simple && !(C === PUBLICO && tp === 1)) alero(0, Math.min(w + 1.6, L), 2.9, 1.5, C === PUBLICO && tp === 2 ? ACENTOS[ac] : GRIS_CLARO);
    if (hayLetras && o.main) letrero(M, nombre, ...xz3(pt(0, 0.04, 0), base + 3.2), nx, nz, Math.min(L - 0.4, 10), tp === 2 ? ACENTOS[ac] : [0.45, 0.43, 0.38], tp === 2 ? BLANCO : OSCURO);
  } else {
    const w = Math.min(3.4, L * 0.5);
    vano(0, w + 0.3, 0, 3, ACENTOS[ac]); vano(0, w, 0, 2.8, [0.05, 0.08, 0.1], VIDRIADO, 0.08);
    if (hayLetras && o.main) letrero(M, nombre, ...xz3(pt(0, 0.04, 0), base + 3.3), nx, nz, Math.min(L - 0.4, 12), ACENTOS[ac], BLANCO, 0.42);
  }
  yield;
  // ---------- lo que va en el terreno (solo el principal) ----------
  if (o.spire) { const [x, z] = [o.spire[0] - x0, o.spire[1] - z0], enTecho = dentroDe(p, x, z), y = enTecho ? tope : Y(x, z), hh = (enTecho ? 9 : 12) + azar(x0, z0, 9) * 5; // pináculo de los mormones
    bloque(M, x, z, giro, 0.75, 0.75, y - 0.3, y + hh * 0.34, BLANCO, 0.5); bloque(M, x, z, giro, 0.5, 0.5, y + hh * 0.34, y + hh * 0.52, BLANCO, 0.5);
    vara(M, [x, y + hh * 0.52, z], [x, y + hh, z], 0.42, 0.03, BLANCO, 4, 0.6);
  }
  if (!simple) {
    for (let i = 0; i < o.mastiles.length; i++) {
      const x = o.mastiles[i][0] - x0, z = o.mastiles[i][1] - z0;
      bandera(M, x, Y(x, z), z, giro + ((x - mx) * tx + (z - mz) * tz < 0 ? Math.PI : 0) + 0.25, // flamea hacia afuera, sin tapar el letrero
         C === BOMBEROS ? [0, 1, 1][i] : 0, i === 1 ? ROJO : AZUL);
    }
    if (o.antena) { // torre de celosía detrás del cuartel
      const [x, z] = [o.antena[0] - x0, o.antena[1] - z0], y = Y(x, z), h = 14 + azar(x0, z0, 13) * 6, pie = (i, t) => { const a = 0.785 + i * 1.5708, r = 1.1 - 0.75 * t; return [x + Math.cos(a) * r, y - 0.2 + h * t, z + Math.sin(a) * r]; };
      for (let i = 0; i < 4; i++) {
        vara(M, pie(i, 0), pie(i, 1), 0.06, 0.04, ROJO, 3);
        for (let k = 0; k < 5; k++) { vara(M, pie(i, k / 5), pie(i + 1, (k + 1) / 5), 0.022, 0.022, GRIS_CLARO, 3); vara(M, pie(i, (k + 1) / 5), pie(i + 1, (k + 1) / 5), 0.022, 0.022, GRIS_CLARO, 3); }
        yield;
      }
      vara(M, [x, y + h, z], [x, y + h + 3, z], 0.035, 0.02, BLANCO, 3);
    }
    if (o.totem) {
      const t = o.totem, x = t.x - x0, z = t.z - z0, y = Y(x, z), a = t.a + Math.PI / 2, h = tp === 1 ? 9 : 6.5, fondo = o.marca ? marca[1] : BLANCO;
      vara(M, [x, y - 0.3, z], [x, y + h - 2.2, z], 0.2, 0.2, GRIS, 4);
      bloque(M, x, z, a, 0.95, 0.18, y + h - 2.3, y + h, fondo, 0.7);
      for (const s of [1, -1]) {
        const fx = Math.cos(t.a) * s, fz = Math.sin(t.a) * s, l = lineas(esc(nombre || (tp === 2 ? 'Ferretería' : tp === 1 ? 'Mall' : 'Supermercado')), 8);
        l.forEach((w, i) => escribe(M, w, 0.48, plano(x + fx * 0.2, y + h - 0.85 - i * 0.7 - (l.length > 1 ? 0 : 0.35), z + fz * 0.2, fx, fz), o.marca ? marca[2] : OSCURO, 1.7, 0.9));
      }
    }
    yield;
    if (o.reja) yield* reja(M, o, hf, { ac, muro, base, pt, nx, nz, mx, mz, tx, tz, nombre });
  }
  return Float32Array.from(M);
}
const xz3 = (q, y) => [q[0], y, q[2]];

function torre(M, o, q, pie, base, cima, giro, muro, techo, nx, nz, r) {
  const [x, , z] = q, m = 1.6, c = muro;
  bloque(M, x, z, giro, m, m, pie, cima, c, 0.1);
  for (const s of [-1, 1]) for (const [dx, dz] of [[nx, nz], [-nz, nx]]) { // vanos oscuros arriba, en las cuatro caras
    const fx = dx * s, fz = dz * s, P = plano(x + fx * (m + 0.04), cima - 2.0, z + fz * (m + 0.04), fx, fz);
    quad(M, P(-0.45, 0), P(0.45, 0), P(0.45, 1.3), P(-0.45, 1.3), OSCURO, 0);
  }
  bloque(M, x, z, giro, m + 0.18, m + 0.18, cima, cima + 0.25, HORM, 0.2);
  const h = 3.5 + r * 3, y = cima + 0.25, e = (i) => { const a = giro + 0.785 + i * 1.5708; return [x + Math.cos(a) * m * 1.35, y, z + Math.sin(a) * m * 1.35]; };
  for (let i = 0; i < 4; i++) tri(M, e(i), e(i + 1), [x, y + h, z], techo);
  cruz(M, x, y + h - 0.15, z, nx, nz, 1.4, BLANCO);
}

// Reja o muro del terreno: paños de 3 m que siguen el suelo, con pilares; el portón va frente a la puerta.
function* reja(M, o, hf, K) {
  const x0 = o.x, z0 = o.z, C = o.cls, Y = (x, z) => hf.height(x + x0, z + z0, true);
  const visto = C === COLEGIO && esColegio(x0, z0); // el de la historia: consolidada.js
  const jardin = C === COLEGIO && o.tp === 1, rc = visto ? 1 : azar(x0, z0, 6), mural = C === COLEGIO && !jardin && rc < 0.15;
  const tapia = C === COLEGIO && !mural && rc < (jardin ? 0.35 : 0.6); // muro ciego: es lo que más se ve frente a un colegio
  const col = visto ? BLANCO : C === COLEGIO ? uno([NEGRO, NEGRO, MUSGO, BLANCO, GRIS, ACENTOS[K.ac]], azar(x0, z0, 8)) : C === POLICIA ? VERDE : C === TEMPLO ? (o.tp === 2 ? GRIS : NEGRO) : C === PUBLICO ? ACENTOS[K.ac] : GRIS;
  const h = C === COLEGIO ? (jardin ? 1.8 : 2.4) : 1.9, zoc = mural ? 0 : C === TEMPLO || jardin ? 0.25 : 0.55;
  const muroC = K.muro === LADRILLO ? LADRILLO : C === COLEGIO ? (tapia ? uno([BLANCO, CREMA, HUESO, LADRILLO, HORM, K.muro], azar(x0, z0, 9)) : K.muro) : HORM;
  // dónde cae el portón: el punto de la reja más cercano a la línea que sale de la puerta
  const K2 = visto && { pano, bloque, Y, GRAFITI, LISO, MALLA: ALAMBRE, PANEL, x0, z0 };
  if (visto) jardineras(M, K2);
  let porton = null, md = 1e9;
  for (const s of o.reja) {
    const ax = s[0] - x0, az = s[1] - z0, bx = s[2] - x0, bz = s[3] - z0, l = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / l, dz = (bz - az) / l;
    for (let t = 1.7; t <= l - 1.7; t += 0.5) {
      const x = ax + dx * t, z = az + dz * t, u = (x - K.mx) * K.tx + (z - K.mz) * K.tz, v = (x - K.mx) * K.nx + (z - K.mz) * K.nz;
      const d = Math.abs(u) + (v < 0 ? 40 : v * 0.2);
      if (d < md) { md = d; porton = { s, t, x, z, dx, dz }; }
    }
  }
  for (const s of o.reja) {
    const ax = s[0] - x0, az = s[1] - z0, bx = s[2] - x0, bz = s[3] - z0, l = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / l, dz = (bz - az) / l;
    const cortes = porton && porton.s === s ? [[0, porton.t - 1.6], [porton.t + 1.6, l]] : [[0, l]];
    for (const [a, b] of cortes) {
      if (visto) { if (b - a > 0.3) muroHistoria(M, K2, s, a, b); yield; continue; }
      const n = Math.ceil((b - a) / 3); if (b - a < 0.3) continue;
      for (let i = 0; i < n; i++) {
        const u = a + ((b - a) * i) / n, v = a + ((b - a) * (i + 1)) / n, px = ax + dx * u, pz = az + dz * u, qx = ax + dx * v, qz = az + dz * v;
        const y0 = Y(px, pz), y1 = Y(qx, qz), base = Math.min(y0, y1), alto = Math.max(y0, y1);
        if (mural) pano(M, px, pz, qx, qz, base - 0.3, alto + h, K.muro, MURAL, K.ac, base, 0, u);
        else if (tapia) {
          pano(M, px, pz, qx, qz, base - 0.3, alto + 0.45, [muroC[0] * 0.6, muroC[1] * 0.58, muroC[2] * 0.56], LISO, K.ac, base);
          pano(M, px, pz, qx, qz, alto + 0.45, alto + h, muroC, muroC === LADRILLO ? LADRILLOS : LISO, K.ac, base);
        } else {
          if (zoc) pano(M, px, pz, qx, qz, base - 0.3, alto + zoc, muroC, muroC === LADRILLO ? LADRILLOS : LISO, K.ac, base);
          pano(M, px, pz, qx, qz, alto + zoc, alto + h, col, REJA, K.ac, alto + zoc, 0, u, h - zoc);
        }
        bloque(M, px, pz, Math.atan2(dz, dx), 0.11, 0.11, y0 - 0.3, alto + h + 0.08, mural ? col : muroC, 0.2);
      }
      yield;
    }
  }
  if (porton) {
    const { x, z, dx, dz } = porton, y = Y(x, z), giro = Math.atan2(dz, dx), alto = C === COLEGIO ? 2.7 : 2.2;
    let fx = dz, fz = -dx; if (fx * K.nx + fz * K.nz < 0) { fx = -fx; fz = -fz; }
    for (const s of [-1, 1]) bloque(M, x + dx * s * 1.6, z + dz * s * 1.6, giro, 0.22, 0.22, y - 0.3, y + alto, visto ? [0.215, 0.165, 0.125] : mural || C === COLEGIO ? col : muroC, 0.4);
    if (visto) for (const s of [-1, 1]) bloque(M, x + dx * s * 1.6, z + dz * s * 1.6, giro, 0.3, 0.3, y + alto - 0.02, y + alto + 0.16, [0.36, 0.27, 0.16], 0.3);
    for (const s of [-1, 1]) { // dos hojas, una entreabierta no: cerradas pero se puede pasar (no chocan)
      const a = [x + dx * s * 1.38, z + dz * s * 1.38], b = [x + dx * s * 0.75 - fx * 0.6, z + dz * s * 0.75 - fz * 0.6];
      pano(M, ...(s < 0 ? [...a, ...b] : [...b, ...a]), y + 0.08, y + h - 0.1, col, REJA, K.ac, y + 0.08, 0, 0, h - 0.18);
    }
    if (C === COLEGIO) { // travesaño con el nombre sobre el portón
      bloque(M, x, z, giro, 1.85, 0.12, y + alto, y + alto + 0.12, col, 0.3);
      if (K.nombre && (x - K.mx) * K.nx + (z - K.mz) * K.nz > 5) letrero(M, K.nombre, x, y + alto + 0.12, z, fx, fz, 5.5, ...placa(K.ac), 0.27);
    }
  }
}

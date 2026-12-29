// Las mallas de la gente (gente.js), todas por código. Cada pieza es un tubo de anillos cortado en parches de 6 × 4 cuadros:
// así todas comparten la misma lista de índices y la gente entera sale en una sola orden de dibujo.
// Persona en reposo de 1,70 m, mirando hacia +z, con los brazos caídos.

export const CU = 6, CV = 4, NVP = (CU + 1) * (CV + 1), TRIP = CU * CV * 2; // cuadros por parche, vértices y triángulos

// Huesos
export const H = { pelvis: 0, pecho: 1, cabeza: 2, musloI: 3, canillaI: 4, pieI: 5, musloD: 6, canillaD: 7, pieD: 8, brazoI: 9, antebrazoI: 10, brazoD: 11, antebrazoD: 12, suelo: 13, perro: 14, pata0: 15, escoba: 19, colgado: 20 };
// Materiales (el color final lo decide el sombreador según cómo va vestida cada persona)
export const M = { piel: 0, torso: 1, pierna: 2, zapato: 3, pelo: 5, cara: 6, brazo: 7, falda: 8, cosa: 9, negro: 10, metal: 11, casco: 12, gorro: 13, perro: 14, mercaderia: 15, pano: 16, mano: 17 };

const lerp = (a, b, t) => a + (b - a) * t;
const unit = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };

class Lienzo {
  constructor() { this.d = []; this.n = 0; }
  // f(i, j): vértice de la columna i (0..K, da la vuelta) y el anillo j (0..R): { p, h, h2, w, m, s, u }. K múltiplo de 6.
  tubo(K, R, f, { dentro, n } = {}) {
    const V = [];
    for (let j = 0; j <= R; j++) { V.push([]); for (let i = 0; i <= K; i++) V[j].push(f(i % K, j)); }
    const centro = V.map((fila) => { const c = [0, 0, 0]; for (let i = 0; i < K; i++) for (let k = 0; k < 3; k++) c[k] += fila[i].p[k] / K; return c; });
    const N = V.map((fila, j) => fila.map((v, i) => {
      if (n) return n;
      const a = fila[(i + 1) % K].p, b = fila[(i + K - 1) % K].p, c = V[Math.min(R, j + 1)][i].p, d = V[Math.max(0, j - 1)][i].p;
      const u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], w = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
      let q = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const de = dentro || centro[j], f0 = [v.p[0] - de[0], v.p[1] - de[1], v.p[2] - de[2]];
      if (Math.hypot(...q) < 1e-9) q = f0[0] || f0[1] || f0[2] ? f0 : [0, j ? -1 : 1, 0]; // anillo cerrado en un punto
      if (Math.hypot(...f0) > 1e-4 && q[0] * f0[0] + q[1] * f0[1] + q[2] * f0[2] < 0) q = [-q[0], -q[1], -q[2]];
      if (!dentro && Math.hypot(...f0) <= 1e-4) { const o = centro[j ? j - 1 : 1]; q = [centro[j][0] - o[0], centro[j][1] - o[1], centro[j][2] - o[2]]; }
      return unit(...q);
    }));
    const primero = this.n;
    for (let j0 = 0; j0 < R; j0 += CV) for (let i0 = 0; i0 < K; i0 += CU) {
      for (let b = 0; b <= CV; b++) for (let a = 0; a <= CU; a++) {
        const j = Math.min(R, j0 + b), i = i0 + a, v = V[j][i], q = N[j][i];
        this.d.push(v.p[0], v.p[1], v.p[2], v.h * 32 + (v.h2 ?? v.h), q[0], q[1], q[2], v.w || 0, v.m, v.s ?? 0, v.u || 0, 0);
      }
      this.n++;
    }
    return [primero, this.n - primero];
  }
}
// Anillo: centro, medio ancho, medio fondo, ángulo de la columna (0 = +x, π/2 = al frente) y cuánto se cuadra.
const elipse = (c, rx, rz, t, q = 2) => { const co = Math.cos(t), si = Math.sin(t), e = 2 / q; return [c[0] + rx * Math.sign(co) * Math.abs(co) ** e, c[1], c[2] + rz * Math.sign(si) * Math.abs(si) ** e]; };
const angulo = (i, K) => (i / K) * 6.2831853 + 1.5707963; // la columna 0 mira al frente

// ---------- cuerpo ----------
// [y, medio ancho, medio fondo, z, grosor que suma la contextura]
const TORSO = {
  h: [[0.835, 0.070, 0.055, 0, 0.5], [0.905, 0.163, 0.104, -0.008, 1.0], [1.01, 0.143, 0.095, 0, 1.2], [1.12, 0.147, 0.100, 0.006, 1.3], [1.25, 0.170, 0.113, 0.008, 0.9], [1.355, 0.184, 0.108, -0.002, 0.7], [1.425, 0.163, 0.086, -0.01, 0.55], [1.468, 0.088, 0.064, -0.012, 0.35], [1.53, 0.048, 0.050, 0.004, 0.25]],
  m: [[0.835, 0.072, 0.055, 0, 0.5], [0.915, 0.176, 0.112, -0.012, 1.0], [1.03, 0.128, 0.086, -0.002, 1.2], [1.13, 0.128, 0.090, 0.004, 1.2], [1.245, 0.150, 0.118, 0.018, 0.8], [1.345, 0.162, 0.100, 0, 0.65], [1.42, 0.142, 0.078, -0.012, 0.5], [1.465, 0.076, 0.056, -0.012, 0.35], [1.53, 0.042, 0.045, 0.004, 0.25]],
};
const CABEZA = [[1.478, 0.020, 0.022, 0.058], [1.497, 0.054, 0.062, 0.030], [1.532, 0.068, 0.084, 0.014], [1.562, 0.074, 0.093, 0.008], [1.598, 0.078, 0.097, 0.004], [1.635, 0.079, 0.099, 0], [1.668, 0.071, 0.090, -0.002], [1.695, 0.050, 0.064, -0.004], [1.708, 0, 0, -0.004]];
const PIERNA = [[0.945, 0.070, 0.070, -0.004, 0.6], [0.83, 0.087, 0.092, 0, 0.9], [0.68, 0.070, 0.075, 0.002, 0.8], [0.535, 0.054, 0.059, 0.004, 0.45], [0.48, 0.053, 0.057, 0.006, 0.35], [0.425, 0.052, 0.055, 0, 0.35], [0.33, 0.055, 0.060, -0.014, 0.5], [0.16, 0.039, 0.042, -0.01, 0.25], [0.07, 0.039, 0.044, -0.01, 0.15]];
const BRAZO = [[0.128, 1.420, 0.022, 0.040, 0.3], [0.172, 1.392, 0.044, 0.056, 0.6], [0.199, 1.31, 0.048, 0.053, 0.7], [0.214, 1.20, 0.043, 0.045, 0.6], [0.224, 1.11, 0.037, 0.039, 0.35], [0.231, 1.04, 0.039, 0.041, 0.45], [0.236, 0.95, 0.032, 0.035, 0.3], [0.241, 0.86, 0.022, 0.028, 0.15], [0.242, 0.845, 0.020, 0.027, 0.1]];
const MANO = [[0.242, 0.865, 0.020, 0.026], [0.243, 0.825, 0.020, 0.033], [0.244, 0.775, 0.016, 0.031], [0.243, 0.730, 0.011, 0.022], [0.242, 0.708, 0, 0]];

const huesoTorso = (y) => (y < 0.99 ? [H.pelvis, H.pelvis, 0] : y < 1.16 ? [H.pelvis, H.pecho, (y - 0.99) / 0.17] : y < 1.48 ? [H.pecho, H.pecho, 0] : [H.pecho, H.cabeza, (y - 1.46) / 0.08]);

function torso(L, s, K, anillos, fem) {
  return L.tubo(K, anillos.length - 1, (i, j) => {
    const [y, rx, rz, z, sen] = anillos[j], [h, h2, w] = huesoTorso(y), t = angulo(i, K), p = elipse([0, y, z], rx, rz, t, y > 1.46 ? 2 : 2.5);
    if (fem && Math.abs(y - 1.245) < 0.03 && Math.sin(t) > 0.5) p[2] += 0.010 * (Math.abs(Math.cos(t)) > 0.2 ? 1 : 0.3);
    return { p, h, h2, w, m: y > 1.48 ? M.piel : M.torso, s: sen * (Math.sin(t) > 0 ? 1.15 : 0.85), u: y };
  });
}
function cabeza(L, K, filas) {
  return L.tubo(K, filas.length - 1, (i, j) => {
    const [y, rx, rz, z] = filas[j], p = elipse([0, y, z], rx, rz, angulo(i, K), 2.2);
    if (i === 0) p[2] += Math.abs(y - 1.562) < 0.01 ? 0.017 : Math.abs(y - 1.598) < 0.01 ? 0.006 : 0; // la nariz
    return { p, h: H.cabeza, m: M.cara, s: 0.08, u: y };
  });
}
// Una pierna (lado −1: la de x negativa). Con `zap`, el último anillo es el zapato (versiones de pocos triángulos).
function pierna(L, lado, K, filas) {
  const [muslo, canilla] = lado < 0 ? [H.musloI, H.canillaI] : [H.musloD, H.canillaD];
  return L.tubo(K, filas.length - 1, (i, j) => {
    const [y, rx, rz, z, sen] = filas[j], p = elipse([lado * lerp(0.088, 0.080, (0.93 - y) / 0.9), y, z], rx, rz, angulo(i, K));
    const v = (0.93 - y) / 0.86, w = y > 0.86 ? 0.5 : y > 0.55 ? 0 : y > 0.41 ? (0.55 - y) / 0.14 : 1;
    return { p, h: y > 0.86 ? H.pelvis : muslo, h2: y > 0.55 ? muslo : canilla, w, m: M.pierna, s: sen, u: v };
  });
}
function zapato(L, lado, K) {
  const pie = lado < 0 ? H.pieI : H.pieD, F = [[-0.062, 0.001, 0.001, 0.045], [-0.048, 0.042, 0.042, 0.046], [0.02, 0.047, 0.046, 0.044], [0.11, 0.049, 0.030, 0.030], [0.165, 0.008, 0.010, 0.018]];
  return L.tubo(K, F.length - 1, (i, j) => {
    const [z, rx, ry, y] = F[j], t = (i / K) * 6.2831853, p = [lado * 0.08 + rx * Math.cos(t), Math.max(0, y + ry * Math.sin(t)), z];
    return { p, h: pie, m: M.zapato, s: 0.1, u: p[1] };
  });
}
function brazo(L, lado, K, filas) {
  const [b, a] = lado < 0 ? [H.brazoI, H.antebrazoI] : [H.brazoD, H.antebrazoD];
  return L.tubo(K, filas.length - 1, (i, j) => {
    const [x, y, rx, rz, sen] = filas[j], p = elipse([lado * x, y, -0.006], rx, rz, angulo(i, K));
    if (j === 0) p[1] -= lado * (p[0] - lado * x) * 0.5; // la tapa del hombro cae hacia afuera
    const u = (1.42 - y) / 0.57, mano = y < 0.75;
    const h = y > 1.39 ? H.pecho : y > 1.05 ? b : a, h2 = y > 1.16 ? b : a, w = y > 1.39 ? 0.55 : y > 1.16 ? 0 : y > 1.05 ? (1.16 - y) / 0.11 : 0;
    return { p, h, h2, w, m: mano ? M.mano : M.brazo, s: sen, u };
  });
}
function mano(L, lado, K) {
  const a = lado < 0 ? H.antebrazoI : H.antebrazoD;
  return L.tubo(K, MANO.length - 1, (i, j) => {
    const [x, y, rx, rz] = MANO[j], t = angulo(i, K), p = elipse([lado * x, y, 0.002], rx, rz, t, 2.4);
    if (j === 1 && Math.sin(t) > 0.7) { p[2] += 0.012; p[0] -= lado * 0.006; } // el pulgar
    return { p, h: a, m: M.mano, s: 0.1, u: 1 };
  });
}

// ---------- pelo ----------
// Casco de pelo sobre la cabeza: cada columna baja hasta su propia línea (frente, costados, nuca).
const radioCabeza = (y) => { const F = CABEZA; if (y <= 1.50) return [0.060, 0.070, 0.0]; if (y >= 1.708) return [0, 0, -0.004]; let k = 1; while (F[k][0] < y) k++; const a = F[k - 1], b = F[k], t = (y - a[0]) / (b[0] - a[0]); return [lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t)]; };
function pelo(L, K, R, { frente = 1.668, lado = 1.615, nuca = 1.555, g = 0.012, arriba = 0.012, abre = 0, rizo = 0, largo = 0 }) {
  return L.tubo(K, R, (i, j) => {
    const t = angulo(i, K), s = Math.sin(t), y0 = s > 0 ? lerp(lado, frente, Math.min(1, s * 1.15)) : lerp(lado, nuca, -s), cima = 1.708 + arriba;
    const k = j / R, y = lerp(cima, y0, k ** 1.15), [rx, rz, cz] = radioCabeza(Math.min(y, 1.705));
    let gr = j === 0 ? 0 : g + (rizo ? rizo * ((i + j) % 2) : 0) + arriba * Math.max(0, 1 - k * 2.2) * 0.4;
    let ex = rx + gr, ez = rz + gr, z = cz;
    if (largo && y < 1.56) { const q = Math.min(1, (1.56 - y) / 0.12); ex = lerp(ex, 0.098, q); ez = lerp(ez, 0.078, q); z = lerp(cz, -0.055, q); }
    if (j === R && !largo) { ex = rx + 0.002; ez = rz + 0.002; } // el borde se pega a la cabeza
    if (abre && s < 0.2 && j > R / 2) ex += abre * (k - 0.5);
    if (j === 1 && !rizo) { ex = Math.max(ex, 0.048 + g); ez = Math.max(ez, 0.060 + g); }
    const p = elipse([0, j === 0 ? cima : y, z], j === 0 ? 0 : ex, j === 0 ? 0 : ez, t, 2.2);
    return { p, h: H.cabeza, h2: y < 1.44 ? H.pecho : H.cabeza, w: y < 1.44 ? Math.min(1, (1.44 - y) / 0.08) : 0, m: M.pelo, s: 0.05, u: y };
  }, { dentro: [0, 1.6, -0.01] });
}
// Cola o moño: un tubo corto detrás.
function mechon(L, K, filas) {
  return L.tubo(K, filas.length - 1, (i, j) => { const [y, z, r] = filas[j]; return { p: elipse([0, y, z], r, r, angulo(i, K)), h: H.cabeza, h2: y < 1.45 ? H.pecho : H.cabeza, w: y < 1.45 ? 0.6 : 0, m: M.pelo, s: 0.02, u: y }; });
}

// ---------- cosas ----------
// Tubo genérico por anillos [x, y, z, rx, rz] de un solo hueso y material.
function cosa(L, filas, { K = 6, h = H.suelo, m = M.cosa, q = 3, u } = {}) {
  return L.tubo(K, filas.length - 1, (i, j) => { const [x, y, z, rx, rz] = filas[j]; return { p: elipse([x, y, z], rx, rz, angulo(i, K) + (q > 2 ? 0.5236 : 0), q), h, m, u: u ?? y }; });
}
// Una caja: seis caras salen de un anillo cerrado arriba y abajo.
const caja = (L, x, y0, y1, z, a, b, op) => cosa(L, [[x, y0, z, 0, 0], [x, y0, z, a, b], [x, y1, z, a, b], [x, y1, z, a, b], [x, y1, z, 0, 0]], { q: 6, ...op });
// Barra de a a b.
function barra(L, a, b, r, { h = H.suelo, m = M.metal, h2, K = 6 } = {}) {
  const d = unit(b[0] - a[0], b[1] - a[1], b[2] - a[2]), o = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = unit(d[1] * o[2] - d[2] * o[1], d[2] * o[0] - d[0] * o[2], d[0] * o[1] - d[1] * o[0]), v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
  return L.tubo(K, 1, (i, j) => { const t = (i / K) * 6.2831853, c = Math.cos(t) * r, s = Math.sin(t) * r, q = j ? b : a; return { p: [q[0] + u[0] * c + v[0] * s, q[1] + u[1] * c + v[1] * s, q[2] + u[2] * c + v[2] * s], h: j && h2 !== undefined ? h2 : h, m }; });
}
// Rueda en el plano z-y.
function rueda(L, x, z, r, { h = H.suelo, K = 12, grueso = 0.022 } = {}) {
  return L.tubo(K, 4, (i, j) => {
    const t = (i / K) * 6.2831853, [dr, dx, m] = [[0.72, 0, M.metal], [0.80, 1, M.negro], [1, 0, M.negro], [0.80, -1, M.negro], [0.72, 0, M.metal]][j];
    return { p: [x + dx * grueso, r + Math.sin(t) * r * dr, z + Math.cos(t) * r * dr], h, m };
  }, { dentro: [x, r, z] });
}

function cosas(L, C) {
  const uno = (n, f) => { const a = L.n; f(); C[n] = [a, L.n - a]; };
  uno('jockey', () => { pelo(L, 12, 4, { frente: 1.66, lado: 1.645, nuca: 1.635, g: 0.016, arriba: 0.02 }); for (let k = 0; k < 1; k++) L.tubo(6, 2, (i, j) => { const t = (i / 6) * 3.1415927, r = [0.062, 0.090, 0.105][j]; return { p: [Math.cos(t) * (j ? 0.066 : 0.062), 1.662 - j * 0.004, 0.035 + Math.sin(t) * r + (j === 2 ? 0.035 : j * 0.012)], h: H.cabeza, m: M.gorro, u: 2 }; }, { n: [0, 1, 0] }); });
  uno('casco', () => { L.tubo(12, 4, (i, j) => { const [y, r] = [[1.748, 0], [1.735, 0.062], [1.70, 0.093], [1.655, 0.100], [1.648, 0.122]][j]; return { p: elipse([0, y, -0.002], r, r * 1.18, angulo(i, 12)), h: H.cabeza, m: M.casco, u: y }; }, { dentro: [0, 1.64, 0] }); });
  uno('audifonos', () => { L.tubo(6, 4, (i, j) => { const a = (j / 4) * 3.1415927, t = (i / 6) * 6.2831853; const punta = j === 0 || j === 4, r = punta ? 0.028 : 0.009; return { p: [Math.cos(a) * (0.098 + r * 0.3 * Math.cos(t)), 1.60 + Math.sin(a) * 0.130 + Math.sin(t) * r * (punta ? 1 : 1), Math.cos(t) * r], h: H.cabeza, m: M.negro }; }, { dentro: [0, 1.6, 0] }); });
  uno('mochila', () => cosa(L, [[0, 1.06, -0.15, 0, 0], [0, 1.07, -0.165, 0.105, 0.055], [0, 1.20, -0.185, 0.130, 0.075], [0, 1.37, -0.170, 0.115, 0.065], [0, 1.42, -0.13, 0, 0]], { K: 12, h: H.pecho, q: 3.5 }));
  uno('cajon', () => caja(L, 0, 0.98, 1.50, -0.28, 0.20, 0.15, { h: H.pecho, K: 12 }));
  uno('cartera', () => cosa(L, [[-0.21, 0.83, 0.01, 0, 0], [-0.215, 0.85, 0.01, 0.040, 0.105], [-0.215, 0.97, 0.01, 0.042, 0.115], [-0.21, 1.02, 0.01, 0.026, 0.10], [-0.205, 1.03, 0.01, 0, 0]], { h: H.pelvis }));
  uno('bolsa', () => { cosa(L, [[0.262, 0.46, 0.005, 0, 0], [0.262, 0.47, 0.005, 0.045, 0.095], [0.260, 0.64, 0.005, 0.038, 0.105], [0.248, 0.69, 0.005, 0.008, 0.075], [0.244, 0.76, 0.005, 0, 0]], { h: H.colgado, m: M.mercaderia, q: 5, u: 0.65 }); });
  uno('telefono', () => caja(L, -0.232, 0.66, 0.80, 0.045, 0.006, 0.037, { h: H.antebrazoI, m: M.negro }));
  uno('falda', () => L.tubo(12, 4, (i, j) => {
    const [y, rx, rz] = [[1.05, 0.140, 0.098], [0.96, 0.172, 0.116], [0.84, 0.190, 0.135], [0.70, 0.195, 0.150], [0.56, 0.205, 0.162]][j], p = elipse([0, y, -0.006], rx, rz, angulo(i, 12), 2.3);
    const lado = p[0] < -0.02 ? H.musloI : p[0] > 0.02 ? H.musloD : H.pelvis, w = j < 2 ? 0 : [0, 0, 0.45, 0.7, 0.85][j];
    return { p, h: H.pelvis, h2: lado, w: lado === H.pelvis ? 0 : w, m: M.falda, s: 1, u: y };
  }));
  uno('faldaLejos', () => L.tubo(6, 1, (i, j) => { const p = elipse([0, j ? 0.56 : 1.03, 0], j ? 0.20 : 0.15, j ? 0.16 : 0.10, angulo(i, 6)); return { p, h: H.pelvis, m: M.falda, s: 1, u: p[1] }; }));
  uno('cola', () => mechon(L, 6, [[1.63, -0.095, 0], [1.625, -0.12, 0.036], [1.54, -0.145, 0.034], [1.44, -0.135, 0.022], [1.38, -0.125, 0]]));
  uno('mono', () => mechon(L, 6, [[1.70, -0.055, 0], [1.69, -0.09, 0.040], [1.65, -0.115, 0.045], [1.61, -0.105, 0.028], [1.60, -0.08, 0]]));
  // Vendedor: paño en el suelo con lo que vende, o carrito con ruedas.
  uno('pano', () => {
    caja(L, 0, 0.0, 0.015, 0.95, 0.75, 0.48, { m: M.pano });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) caja(L, -0.51 + i * 0.34, 0.015, 0.06 + ((i + j * 3) % 3) * 0.035, 0.76 + j * 0.36, 0.10 - (i % 2) * 0.025, 0.09, { m: M.mercaderia, u: i * 0.13 + j * 0.07 });
  });
  uno('carrito', () => {
    caja(L, 0, 0.42, 0.90, 0.72, 0.36, 0.24, { m: M.metal });
    for (let i = 0; i < 4; i++) caja(L, -0.255 + i * 0.17, 0.90, 0.99, 0.72, 0.07, 0.17, { m: M.mercaderia, u: i * 0.19 });
    for (const x of [-0.37, 0.37]) rueda(L, x, 0.72, 0.21);
    for (const x of [-0.33, 0.33]) barra(L, [x, 0.90, 0.92], [x, 1.98, 0.92], 0.014);
    caja(L, 0, 1.98, 2.03, 0.72, 0.48, 0.36, { m: M.cosa });
  });
  uno('coche', () => {
    cosa(L, [[0, 0.62, 0.78, 0, 0], [0, 0.63, 0.78, 0.15, 0.23], [0, 0.82, 0.78, 0.20, 0.31], [0, 0.85, 0.78, 0.19, 0.30], [0, 0.82, 0.78, 0, 0]], { K: 12, q: 4 });
    cosa(L, [[0, 0.84, 0.92, 0.19, 0.16], [0, 0.98, 0.95, 0.185, 0.14], [0, 1.07, 0.93, 0.14, 0.11], [0, 1.11, 0.91, 0.07, 0.06], [0, 1.12, 0.90, 0, 0]], { K: 12 });
    for (const x of [-0.17, 0.17]) { barra(L, [x, 1.00, 0.33], [x, 0.66, 0.60], 0.014); barra(L, [x, 0.66, 0.60], [x, 0.14, 1.02], 0.014); barra(L, [x, 0.66, 0.66], [x, 0.14, 0.56], 0.014); rueda(L, x * 1.25, 1.02, 0.12); rueda(L, x * 1.25, 0.56, 0.12); }
    barra(L, [-0.19, 1.0, 0.33], [0.19, 1.0, 0.33], 0.018, { m: M.negro });
  });
  uno('cajonLejos', () => caja(L, 0, 0.98, 1.50, -0.28, 0.20, 0.15, { h: H.pecho }));
  uno('cocheLejos', () => { caja(L, 0, 0.60, 1.02, 0.78, 0.19, 0.30, {}); caja(L, 0, 0.0, 0.24, 0.79, 0.18, 0.24, { m: M.negro }); });
  uno('bici', () => { // al lado izquierdo (x negativa), llevada de la mano
    const x = -0.46; for (const z of [-0.36, 0.68]) rueda(L, x, z, 0.33);
    for (const [a, b] of [[[0.33, -0.36], [0.60, 0.02]], [[0.33, -0.36], [0.30, 0.10]], [[0.30, 0.10], [0.76, -0.04]], [[0.60, 0.02], [0.66, 0.48]], [[0.30, 0.10], [0.66, 0.48]], [[0.33, 0.68], [0.96, 0.44]]]) barra(L, [x, a[0], a[1]], [x, b[0], b[1]], 0.018, { m: M.cosa });
    barra(L, [x, 0.75, -0.04], [x, 0.90, -0.08], 0.012); caja(L, x, 0.89, 0.93, -0.09, 0.05, 0.11, { m: M.negro }); barra(L, [x - 0.22, 0.98, 0.44], [x + 0.22, 0.98, 0.44], 0.016, { m: M.negro });
  });
  uno('escoba', () => { barra(L, [0.02, 1.18, 0.16], [-0.05, 0.10, 0.78], 0.015, { h: H.escoba, m: M.pano }); caja(L, -0.05, 0.0, 0.12, 0.80, 0.19, 0.055, { h: H.escoba, m: M.mercaderia, u: 0.9 }); });
  uno('baston', () => { barra(L, [-0.262, 0.80, 0.11], [-0.275, 0.0, 0.20], 0.012, { h: H.antebrazoI, h2: H.suelo, m: M.negro }); });
  // Perro a la izquierda, con correa.
  const perro = (K) => {
    const x = -0.56, f = (y, z, rx, ry) => ({ y, z, rx, ry }), cuerpo = [f(0.36, -0.02, 0, 0), f(0.36, 0.0, 0.085, 0.095), f(0.35, 0.22, 0.075, 0.085), f(0.38, 0.40, 0.095, 0.12), f(0.42, 0.47, 0, 0)];
    L.tubo(K, 4, (i, j) => { const e = cuerpo[j], t = (i / K) * 6.2831853; return { p: [x + Math.cos(t) * e.rx, e.y + Math.sin(t) * e.ry, e.z], h: H.perro, m: M.perro }; });
    const cab = [f(0.42, 0.40, 0.05, 0.065), f(0.53, 0.48, 0.062, 0.062), f(0.54, 0.54, 0.048, 0.045), f(0.51, 0.62, 0.026, 0.024), f(0.51, 0.64, 0, 0)];
    L.tubo(K, 4, (i, j) => { const e = cab[j], t = (i / K) * 6.2831853, oreja = j === 1 && Math.sin(t) > 0.4 && Math.abs(Math.cos(t)) > 0.3 ? 0.05 : 0; return { p: [x + Math.cos(t) * e.rx, e.y + Math.sin(t) * e.ry + oreja, e.z], h: H.perro, m: M.perro, u: j === 4 ? 1 : 0 }; });
    [[-0.052, 0.05], [0.052, 0.05], [-0.055, 0.38], [0.055, 0.38]].forEach(([dx, z], k) => cosa(L, [[x + dx, 0.36, z, 0.030, 0.038], [x + dx, 0.0, z + 0.015, 0.018, 0.025]], { h: H.pata0 + k, m: M.perro, q: 2 }));
    barra(L, [x, 0.45, -0.01], [x, 0.56, -0.11], 0.018, { h: H.perro, m: M.perro });
    barra(L, [-0.26, 0.82, 0.02], [x, 0.47, 0.42], 0.004, { h: H.antebrazoI, h2: H.perro, m: M.negro });
  };
  uno('perro', () => perro(12)); uno('perroLejos', () => perro(6));
}

// Todo junto: { d (3 texeles RGBA por vértice), parches, piezas: { nombre: [primero, cuántos] } }. Se arma de a pasos.
export function* armaMallas() {
  const L = new Lienzo(), C = {};
  const uno = (n, f) => { const a = L.n; f(); C[n] = [a, L.n - a]; };
  for (const sx of ['h', 'm']) {
    const fem = sx === 'm', fino = fem ? 0.88 : 1;
    const br = BRAZO.map(([x, y, rx, rz, s]) => [x * (fem ? 0.9 : 1) - (fem ? 0.002 : 0), y, rx * fino, rz * fino, s]);
    const pi = PIERNA.map(([y, rx, rz, z, s]) => [y, rx * (fem && y > 0.6 ? 1.02 : fino + 0.04), rz * (fem && y > 0.6 ? 1.0 : fino + 0.04), z, s]);
    uno(sx + '0', () => {
      torso(L, sx, 12, TORSO[sx], fem); cabeza(L, 12, CABEZA);
      for (const s of [-1, 1]) { pierna(L, s, 6, pi); zapato(L, s, 6); brazo(L, s, 6, br); mano(L, s, 6); }
    });
    yield;
    uno(sx + '1', () => { // de 14 a 40 m
      torso(L, sx, 6, [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => TORSO[sx][k]), fem); cabeza(L, 6, [0, 2, 4, 6, 8].map((k) => CABEZA[k]));
      for (const s of [-1, 1]) {
        const [muslo, canilla, pie] = s < 0 ? [H.musloI, H.canillaI, H.pieI] : [H.musloD, H.canillaD, H.pieD];
        L.tubo(6, 4, (i, j) => { const [y, rx, rz, z] = [[0.93, 0.076, 0.078, 0], [0.70, 0.066, 0.07, 0], [0.48, 0.05, 0.054, 0.004], [0.08, 0.036, 0.042, -0.01], [0.012, 0.05, 0.105, 0.04]][j];
          return { p: elipse([s * 0.084, y, z], rx * (fem ? 0.94 : 1), rz, angulo(i, 6)), h: j === 0 ? H.pelvis : j < 2 ? muslo : j < 4 ? canilla : pie, h2: j === 0 ? muslo : j === 2 ? muslo : undefined, w: j === 0 || j === 2 ? 0.5 : 0, m: j === 4 ? M.zapato : M.pierna, s: j < 2 ? 0.8 : 0.3, u: j === 4 ? 0.04 : (0.93 - y) / 0.86 }; });
        brazo(L, s, 6, [br[1], br[2], br[4], br[7], [0.243 * (fem ? 0.9 : 1), 0.72, 0.014, 0.03, 0]]);
      }
    });
    yield;
  }
  // Lejos: cabeza y tronco en un parche, las dos piernas en otro y los dos brazos en otro (entre uno y otro, filas en un punto).
  uno('lejos', () => {
    L.tubo(6, 4, (i, j) => { const [y, rx, rz] = [[0.86, 0.16, 0.10], [1.40, 0.19, 0.095], [1.50, 0.060, 0.065], [1.62, 0.090, 0.105], [1.71, 0.058, 0.072]][j]; return { p: elipse([0, y, 0], rx, rz, angulo(i, 6)), h: j < 1 ? H.pelvis : j < 2 ? H.pecho : H.cabeza, m: j < 2 ? M.torso : j < 4 ? M.cara : M.pelo, s: j < 2 ? 1 : 0, u: y }; });
    // Cada miembro es un cono: ancho arriba y en punta abajo. Filas: el de un lado, dos puntos (un puente sin área) y el otro.
    const par = (f) => L.tubo(6, 4, (i, j) => f(j < 2 ? -1 : 1, j === 0 || j > 2, angulo(i, 6)));
    par((s, arriba, t) => ({ p: elipse([s * 0.085, arriba ? 0.93 : 0, 0], arriba ? 0.088 : 0, arriba ? 0.10 : 0, t), h: arriba ? (s < 0 ? H.musloI : H.musloD) : (s < 0 ? H.canillaI : H.canillaD), m: M.pierna, s: 0.6, u: arriba ? 0 : 1 }));
    par((s, arriba, t) => ({ p: elipse([s * (arriba ? 0.19 : 0.243), arriba ? 1.41 : 0.70, 0], arriba ? 0.058 : 0, arriba ? 0.065 : 0, t), h: arriba ? (s < 0 ? H.brazoI : H.brazoD) : (s < 0 ? H.antebrazoI : H.antebrazoD), m: M.brazo, s: 0.5, u: arriba ? 0 : 1.2 }));
  });
  // Pelo de cerca y de 14 a 40 m.
  const CORTES = { rapado: { g: 0.009, arriba: 0.012, nuca: 1.565 }, corto: {}, volumen: { g: 0.017, arriba: 0.03, nuca: 1.55 }, melena: { frente: 1.665, lado: 1.50, nuca: 1.485, g: 0.022, abre: 0.02 }, largo: { frente: 1.665, lado: 1.47, nuca: 1.29, g: 0.02, largo: 1 }, rizado: { frente: 1.67, lado: 1.53, nuca: 1.50, g: 0.026, arriba: 0.03, rizo: 0.014 }, calvo: { frente: 1.70, lado: 1.62, nuca: 1.555, g: 0.004, arriba: -0.03 } };
  for (const [n, o] of Object.entries(CORTES)) { uno(n, () => pelo(L, 12, o.largo || o.abre ? 8 : 4, o)); uno(n + '1', () => pelo(L, 6, 4, { ...o, rizo: 0 })); yield; }
  cosas(L, C); yield;
  return { d: new Float32Array(L.d), parches: L.n, piezas: C };
}

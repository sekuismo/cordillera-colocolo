// Las formas de canchas, juegos y máquinas (canchas.js): lo que se dibuja de cada cosa y lo que de ella detiene al jugador.
// Coordenadas del mundo, con el origen (ox, oz) restado al escribir. Sin three: solo números.
import * as F from './canchas_datos.js';

// ---------- medidas del campo de juego dentro del contorno ----------
// [largo, ancho, cuántas canchas lado a lado, ancho que le toca a cada una]
export function campo(o) {
  const { L, W, juego } = o;
  const una = (l, w) => [l, w, 1, W];
  if (o.p) return [L, W, 0, W];
  if (juego === F.FUTBOL) { const m = L >= 60 ? 2 : 0.9; return una(L - 2 * m, W - 2 * m); }
  if (juego === F.MULTI) return L > 9 && W > 6 ? una(Math.min(L - 2.4, 36), Math.min(W - 1.6, 19)) : [L, W, 0, W];
  if (juego === F.BASQUET) return L > 11 && W > 7 ? una(Math.min(L - 2.4, 28), Math.min(W - 1.4, 15)) : [L, W, 0, W];
  const varias = (l, w, hueco) => {
    const n = Math.max(1, Math.min(8, Math.floor(W / (w + hueco)))), paso = W / n, s = Math.min(1, (L - 1) / l, (paso - 0.6) / w);
    return [l * s, w * s, n, paso];
  };
  if (juego === F.TENIS) return varias(23.77, 10.97, 3.5);
  if (juego === F.PADEL) return varias(20, 10, 0.3);
  if (juego === F.VOLEY) return varias(18, 9, 2);
  return [L, W, 0, W];
}

// ---------- piezas de dibujo ----------
export const GALV = [0.36, 0.38, 0.39], BLANCO = [0.72, 0.72, 0.70], VERDE_F = [0.04, 0.17, 0.09], AZUL_F = [0.03, 0.09, 0.30], ROJO_F = [0.42, 0.03, 0.025], AMARILLO = [0.80, 0.50, 0.01], GRIS = [0.09, 0.095, 0.10], HORM = [0.28, 0.27, 0.25], MADERA = [0.20, 0.10, 0.045], BEIGE = [0.45, 0.36, 0.22];
export const SOLIDO = 0, MALLA = 1, RED = 2, VIDRIO = 3, FOCO = 4;

// M junta los vértices: [x, y, z, nx, ny, nz, r, g, b, material, u, v]
export class Molde {
  constructor() { this.a = []; this.ox = 0; this.oz = 0; }
  v(x, y, z, nx, ny, nz, c, m, u = 0, w = 0) { this.a.push(x - this.ox, y, z - this.oz, nx, ny, nz, c[0], c[1], c[2], m, u, w); }
  quad(p, q, r, s, c, m = SOLIDO, uv) { // p q r s en orden alrededor
    const ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], wx = s[0] - p[0], wy = s[1] - p[1], wz = s[2] - p[2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const P = [p, q, r, s];
    for (const i of [0, 1, 2, 0, 2, 3]) { const t = P[i], k = uv ? uv[i] : null; this.v(t[0], t[1], t[2], nx, ny, nz, c, m, k ? k[0] : 0, k ? k[1] : 0); }
  }
  // barra de sección cuadrada de a a b
  barra(a, b, g, c, m = SOLIDO) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz); if (l < 0.01) return;
    let sx = -dz, sz = dx, s = Math.hypot(sx, sz);
    if (s < 1e-4) { sx = 1; sz = 0; s = 1; }
    sx /= s; sz /= s;
    let tx = dy * sz, ty = dz * sx - dx * sz, tz = -dy * sx; const t = Math.hypot(tx, ty, tz) || 1; tx /= t; ty /= t; tz /= t;
    const h = g / 2, E = [[sx * h + tx * h, ty * h, sz * h + tz * h], [-sx * h + tx * h, ty * h, -sz * h + tz * h], [-sx * h - tx * h, -ty * h, -sz * h - tz * h], [sx * h - tx * h, -ty * h, sz * h - tz * h]];
    const en = (p, e) => [p[0] + e[0], p[1] + e[1], p[2] + e[2]];
    for (let i = 0; i < 4; i++) { const e = E[i], f = E[(i + 1) % 4]; this.quad(en(a, e), en(a, f), en(b, f), en(b, e), c, m); }
  }
  // caja orientada: centro (x, z), eje (co, si), de y0 a y1
  caja(x, z, co, si, largo, ancho, y0, y1, c, m = SOLIDO) {
    const P = (u, v, y) => [x + u * co - v * si, y, z + u * si + v * co], a = largo / 2, b = ancho / 2;
    const E = [[-a, -b], [a, -b], [a, b], [-a, b]];
    for (let i = 0; i < 4; i++) { const [u0, v0] = E[i], [u1, v1] = E[(i + 1) % 4]; this.quad(P(u0, v0, y0), P(u1, v1, y0), P(u1, v1, y1), P(u0, v0, y1), c, m); }
    this.quad(P(-a, -b, y1), P(a, -b, y1), P(a, b, y1), P(-a, b, y1), c, m);
  }
}

// un marco local: (u, v) → mundo, con la altura del suelo
const marcoDe = (o, hf) => {
  const co = Math.cos(o.a), si = Math.sin(o.a);
  const X = (u, v) => o.x + u * co - v * si, Z = (u, v) => o.z + u * si + v * co;
  return { co, si, X, Z, Y: (u, v) => hf.height(X(u, v), Z(u, v), true) };
};

const PINTURA = [BLANCO, VERDE_F, GALV];
const azar = (x, z, k) => { let h = Math.imul(Math.round(x * 4), 374761393) ^ Math.imul(Math.round(z * 4), 668265263) ^ Math.imul(k, 2246822519); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// Estructuras de una cancha: cierre con su murete, arcos, tableros, redes y focos. Es un generador: cede entre partes.
export function* cancha(M, o, hf, liviano) {
  const { X, Z, Y } = marcoDe(o, hf), P = (u, v, h) => [X(u, v), Y(u, v) + h, Z(u, v)];
  const [fl, fw, n, paso] = campo(o);
  const barra = (a, b, g, c, m) => M.barra(a, b, g, c, m);
  const pano = (u0, v0, u1, v1, h0, h1, c, m) => { // paño vertical con sus coordenadas en metros
    const l = Math.hypot(u1 - u0, v1 - v0);
    M.quad(P(u0, v0, h0), P(u1, v1, h0), P(u1, v1, h1), P(u0, v0, h1), c, m, [[0, h0], [l, h0], [l, h1], [0, h1]]);
  };
  if (o.marcas & F.CERCA) {
    const ecuestre = o.juego === F.ECUESTRE, padel = o.juego === F.PADEL, alto = o.alto, murete = o.marcas & F.MURETE ? 0.6 : 0;
    const color = o.juego === F.TENIS ? VERDE_F : padel ? GRIS : ecuestre ? BLANCO : PINTURA[Math.floor(azar(o.x, o.z, 31) * 3)];
    let k = 0;
    for (const [u0, v0, u1, v1] of F.tramosCierre(o)) {
      if (ecuestre) { barra(P(u0, v0, -0.05), P(u0, v0, alto), 0.09, color); barra(P(u0, v0, alto), P(u1, v1, alto), 0.08, color); barra(P(u0, v0, alto * 0.55), P(u1, v1, alto * 0.55), 0.07, color); continue; }
      const vidrio = padel && Math.max(Math.abs(u0), Math.abs(u1)) > o.L / 2 - 4.1;
      barra(P(u0, v0, -0.05), P(u0, v0, alto), 0.075, color); barra(P(u1, v1, -0.05), P(u1, v1, alto), 0.075, color);
      barra(P(u0, v0, alto), P(u1, v1, alto), 0.055, color);
      if (alto > 3.4 && !liviano) barra(P(u0, v0, alto * 0.55), P(u1, v1, alto * 0.55), 0.045, color);
      if (murete) { pano(u0, v0, u1, v1, -0.1, murete, HORM, SOLIDO); barra(P(u0, v0, murete), P(u1, v1, murete), 0.12, HORM); }
      if (vidrio) { pano(u0, v0, u1, v1, 0, 3, [0.30, 0.42, 0.45], VIDRIO); }
      else pano(u0, v0, u1, v1, murete, alto, color, MALLA);
      if (++k % 12 === 0) yield;
    }
  }
  yield;
  const arco = (u, v, s, ancho, alto, fondo, tubo) => { // s: hacia dónde queda el fondo (±1)
    for (const e of [-1, 1]) {
      const w = v + (e * ancho) / 2;
      barra(P(u, w, -0.05), P(u, w, alto), tubo, BLANCO);
      barra(P(u, w, alto), P(u + s * fondo * 0.45, w, alto * 0.95), tubo * 0.6, BLANCO);
      barra(P(u + s * fondo * 0.45, w, alto * 0.95), P(u + s * fondo, w, 0), tubo * 0.6, BLANCO);
      M.quad(P(u, w, 0), P(u + s * fondo, w, 0), P(u + s * fondo * 0.45, w, alto * 0.95), P(u, w, alto), BLANCO, RED, [[0, 0], [fondo, 0], [fondo * 0.45, alto], [0, alto]]);
    }
    barra(P(u, v - ancho / 2, alto), P(u, v + ancho / 2, alto), tubo, BLANCO);
    const b = fondo * 0.45, w0 = v - ancho / 2, w1 = v + ancho / 2;
    M.quad(P(u + s * b, w0, alto * 0.95), P(u + s * b, w1, alto * 0.95), P(u + s * fondo, w1, 0), P(u + s * fondo, w0, 0), BLANCO, RED, [[0, alto], [ancho, alto], [ancho, 0], [0, 0]]);
    M.quad(P(u, w0, alto), P(u, w1, alto), P(u + s * b, w1, alto * 0.95), P(u + s * b, w0, alto * 0.95), BLANCO, RED, [[0, 0], [ancho, 0], [ancho, b], [0, b]]);
  };
  const tablero = (u, v, s) => { // poste detrás de la línea, brazo y tablero sobre la cancha
    barra(P(u + s * 0.45, v, -0.05), P(u + s * 0.45, v, 3.2), 0.12, GRIS);
    barra(P(u + s * 0.45, v, 3.15), P(u - s * 0.35, v, 3.25), 0.09, GRIS);
    const t = u - s * 0.4, c = Y(u, v);
    const Q = (w, y) => [X(t, w), c + y, Z(t, w)];
    M.quad(Q(v - 0.9, 2.9), Q(v + 0.9, 2.9), Q(v + 0.9, 3.95), Q(v - 0.9, 3.95), BLANCO);
    const k = u - s * 0.75;
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832, b = ((i + 1) / 8) * 6.2832; barra([X(k + Math.cos(a) * 0.23, v + Math.sin(a) * 0.23), c + 3.05, Z(k + Math.cos(a) * 0.23, v + Math.sin(a) * 0.23)], [X(k + Math.cos(b) * 0.23, v + Math.sin(b) * 0.23), c + 3.05, Z(k + Math.cos(b) * 0.23, v + Math.sin(b) * 0.23)], 0.03, [0.7, 0.16, 0.01]); }
  };
  const red = (u, v, ancho, h0, h1) => { // red transversal
    ancho = Math.min(ancho, Math.min(paso, o.W) - 1.4); // siempre queda paso por las puntas
    const a = v - ancho / 2, b = v + ancho / 2;
    barra(P(u, a, -0.05), P(u, a, h1 + 0.05), 0.08, GRIS); barra(P(u, b, -0.05), P(u, b, h1 + 0.05), 0.08, GRIS);
    const k = Math.ceil(ancho / 2.5); // por tramos, siguiendo el suelo
    for (let i = 0; i < k; i++) { const p = a + (ancho * i) / k, q = a + (ancho * (i + 1)) / k; pano(u, p, u, q, h0, h1, BLANCO, RED); barra(P(u, p, h1), P(u, q, h1), 0.05, BLANCO); }
  };
  if (!o.p && o.L > 9 && o.W > 6) {
    if (o.juego === F.FUTBOL) {
      const g = fl >= 70 ? [7.32, 2.44, 2.0] : fl >= 40 ? [5, 2.1, 1.3] : [3, 2, 1];
      for (const s of [-1, 1]) arco((s * fl) / 2, 0, s, Math.min(g[0], fw * 0.5), g[1], Math.min(g[2], (o.L - fl) / 2 + 0.4), 0.11);
    } else if (o.juego === F.MULTI) {
      for (const s of [-1, 1]) { arco((s * fl) / 2, 0, s, Math.min(3, fw * 0.4), 2, 0.8, 0.09); tablero((s * fl) / 2, 0, s); }
    } else if (o.juego === F.BASQUET) {
      for (const s of [-1, 1]) tablero((s * fl) / 2, 0, s);
    } else if (n) {
      for (let i = 0; i < n; i++) {
        const v = (i + 0.5 - n / 2) * paso;
        if (o.juego === F.TENIS) red(0, v, fw + 0.9, 0.05, 1);
        else if (o.juego === F.PADEL) red(0, v, fw, 0.05, 0.9);
        else if (o.juego === F.VOLEY) red(0, v, fw + 0.8, 1.45, 2.43);
      }
    }
  }
  if (o.juego === F.PINGPONG && o.W > 2) {
    const y = Y(0, 0), co = Math.cos(o.a), si = Math.sin(o.a);
    M.caja(o.x, o.z, co, si, 2.74, 1.52, y + 0.7, y + 0.76, HORM); M.caja(o.x, o.z, co, si, 0.3, 1, y, y + 0.7, HORM); M.caja(o.x, o.z, co, si, 0.03, 1.5, y + 0.76, y + 0.91, GRIS);
  }
  yield;
  if (o.postes) {
    const alto = o.juego === F.FUTBOL && o.L >= 70 ? 16 : 9 + 3 * azar(o.x, o.z, 33);
    const E = [[-1, -1], [1, 1], [-1, 1], [1, -1]];
    for (let i = 0; i < 4; i++) {
      if (!((o.postes >> i) & 1)) continue;
      const u = E[i][0] * (o.L / 2 - 0.35), v = E[i][1] * (o.W / 2 - 0.35), du = -E[i][0] * 0.45, dv = -E[i][1] * 0.45;
      barra(P(u, v, -0.1), P(u, v, alto), 0.16, GALV);
      barra(P(u, v, alto), P(u + du, v + dv, alto + 0.05), 0.09, GALV);
      const c = Y(u, v), x = X(u + du, v + dv), z = Z(u + du, v + dv), g = Math.atan2(Z(0, 0) - z, X(0, 0) - x);
      M.caja(x, z, Math.cos(g), Math.sin(g), 0.28, 0.62, c + alto - 0.14, c + alto + 0.14, FOCO_COL, FOCO);
    }
  }
}
const FOCO_COL = [0.55, 0.56, 0.55];

const JUEGO = [ROJO_F, AMARILLO, AZUL_F, VERDE_F];
// Una pieza de juegos o de ejercicio.
export function pieza(M, o, hf) {
  const { co, si, X, Z, Y } = marcoDe(o, hf), y = Y(0, 0);
  const P = (u, v, h) => [X(u, v), y + h, Z(u, v)];
  const PS = (u, v, h) => [X(u, v), Y(u, v) + h, Z(u, v)]; // sigue el suelo
  const barra = (a, b, g, c) => M.barra(a, b, g, c);
  const caja = (u, v, l, a, h0, h1, c) => M.caja(X(u, v), Z(u, v), co, si, l, a, y + h0, y + h1, c);
  const c = JUEGO[o.v % 4], c2 = JUEGO[(o.v + 2) % 4], c3 = JUEGO[(o.v + 1) % 4], ini = M.a.length;
  if (o.tipo === F.TORRE) { // plataforma con techito, escalera y resbalín amarillo
    for (const u of [-1.9, -0.7]) for (const v of [-0.6, 0.6]) barra(P(u, v, -0.2), P(u, v, 2.55), 0.1, c);
    caja(-1.3, 0, 1.3, 1.3, 1.12, 1.24, c2);
    for (const v of [-0.62, 0.62]) { barra(P(-1.9, v, 1.75), P(-0.7, v, 1.75), 0.06, c3); caja(-1.3, v, 1.2, 0.05, 1.3, 1.62, c3); }
    for (const s of [-1, 1]) M.quad(P(-2.1, s * 0.85, 2.45), P(-0.5, s * 0.85, 2.45), P(-0.5, 0, 3.05), P(-2.1, 0, 3.05), c);
    for (let i = 1; i <= 4; i++) caja(-2.0 - (4 - i) * 0.16, 0, 0.2, 0.8, i * 0.24, i * 0.24 + 0.05, c2);
    const A = [[-0.65, 1.2], [0.1, 0.95], [1.5, 0.42], [2.3, 0.36]];
    for (let i = 0; i + 1 < A.length; i++) {
      const [u0, h0] = A[i], [u1, h1] = A[i + 1];
      M.quad(P(u0, -0.3, h0), P(u1, -0.3, h1), P(u1, 0.3, h1), P(u0, 0.3, h0), AMARILLO);
      for (const v of [-0.3, 0.3]) M.quad(P(u0, v, h0), P(u1, v, h1), P(u1, v, h1 + 0.17), P(u0, v, h0 + 0.17), AMARILLO);
    }
    barra(P(2.15, 0, -0.1), P(2.15, 0, 0.36), 0.1, c);
  } else if (o.tipo === F.COLUMPIO) { // marco en A con dos sillas
    for (const u of [-1.7, 1.7]) for (const v of [-0.85, 0.85]) barra(P(u, v, -0.1), P(u, 0, 2.3), 0.09, c);
    barra(P(-1.85, 0, 2.3), P(1.85, 0, 2.3), 0.1, c);
    for (const u of [-0.75, 0.75]) { for (const e of [-0.22, 0.22]) barra(P(u + e, 0, 2.28), P(u + e, 0, 0.5), 0.025, GRIS); caja(u, 0, 0.48, 0.2, 0.46, 0.52, c2); }
  } else if (o.tipo === F.BALANCIN) {
    caja(0, 0, 0.25, 0.35, -0.05, 0.45, c);
    const k = o.v & 1 ? 0.28 : -0.28;
    barra(P(-1.45, 0, 0.5 - k), P(1.45, 0, 0.5 + k), 0.13, c2);
    for (const s of [-1, 1]) barra(P(s * 1.15, 0, 0.5 + s * k * 0.8), P(s * 1.15, 0, 0.85 + s * k * 0.8), 0.05, c3);
  } else if (o.tipo === F.PASAMANOS) { // curvo, amarillo
    const H = (u) => 1.45 + 0.6 * (1 - (u / 1.45) * (u / 1.45)), U = [-1.45, -0.9, -0.3, 0.3, 0.9, 1.45];
    for (const v of [-0.33, 0.33]) {
      for (const u of [-1.45, 1.45]) barra(P(u, v, -0.1), P(u, v, H(u)), 0.075, AMARILLO);
      for (let i = 0; i + 1 < U.length; i++) barra(P(U[i], v, H(U[i])), P(U[i + 1], v, H(U[i + 1])), 0.065, AMARILLO);
    }
    for (const u of U) barra(P(u, -0.33, H(u)), P(u, 0.33, H(u)), 0.045, AMARILLO);
  } else if (o.tipo === F.ESCANO) {
    const asiento = o.v & 1 ? MADERA : HORM;
    for (const u of [-0.75, 0.75]) caja(u, 0, 0.12, 0.42, -0.1, 0.4, HORM);
    caja(0, 0, 1.8, 0.45, 0.4, 0.47, asiento); caja(0, 0.24, 1.8, 0.06, 0.62, 0.92, asiento);
    for (const u of [-0.75, 0.75]) barra(P(u, 0.24, 0.4), P(u, 0.26, 0.9), 0.06, GRIS);
  } else if (o.tipo === F.SOMBRA) { // lona tensada entre cuatro postes, de dos en dos alturas
    const col = [ROJO_F, AZUL_F, BEIGE][o.v % 3], E = [[-2.6, -2.2, 3.6], [2.6, -2.2, 3.0], [2.6, 2.2, 3.6], [-2.6, 2.2, 3.0]];
    for (const [u, v, h] of E) barra(PS(u, v, -0.1), PS(u * 1.02, v * 1.02, h), 0.1, GALV);
    M.quad(...E.map(([u, v, h]) => PS(u * 0.95, v * 0.95, h - 0.06)), col);
  } else if (o.tipo === F.BARANDA) { // baranda baja verde
    const l = o.v / 10, n = Math.max(1, Math.round(l / 0.55));
    for (const h of [0.82, 0.18]) barra(PS(-l / 2, 0, h), PS(l / 2, 0, h), 0.055, VERDE_F);
    for (let i = 0; i <= n; i++) { const u = -l / 2 + (l * i) / n; barra(PS(u, 0, -0.05), PS(u, 0, 0.9), i === 0 || i === n ? 0.07 : 0.035, VERDE_F); }
  } else { // aparatos de ejercicio: tubo azul con amarillo, o verde
    const a = o.v & 8 ? VERDE_F : AZUL_F, b = o.v & 8 ? [0.55, 0.6, 0.55] : AMARILLO;
    caja(0, 0, 0.55, 0.8, -0.05, 0.11, GRIS);
    switch (o.v & 7) {
      case 0: // caminador
        barra(P(0, -0.35, 0), P(0, -0.35, 1.5), 0.09, a); barra(P(0, 0.35, 0), P(0, 0.35, 1.5), 0.09, a); barra(P(0, -0.35, 1.5), P(0, 0.35, 1.5), 0.06, b);
        for (const v of [-0.16, 0.16]) { barra(P(0, v, 1.45), P(v, v, 0.22), 0.05, b); caja(v, v, 0.34, 0.14, 0.18, 0.23, a); }
        break;
      case 1: // timones
        barra(P(0, 0, 0), P(0, 0, 1.45), 0.12, a);
        for (const s of [-1, 1]) for (let i = 0; i < 8; i++) { const t = (i / 8) * 6.2832, q = ((i + 1) / 8) * 6.2832; barra(P(s * 0.16 , Math.cos(t) * 0.3, 1.25 + Math.sin(t) * 0.3), P(s * 0.16, Math.cos(q) * 0.3, 1.25 + Math.sin(q) * 0.3), 0.04, b); }
        break;
      case 2: // remo
        barra(P(-0.35, 0, 0.1), P(0.4, 0, 0.45), 0.09, a); caja(-0.25, 0, 0.3, 0.3, 0.42, 0.48, b); barra(P(-0.25, 0, 0), P(-0.25, 0, 0.42), 0.08, a);
        for (const v of [-0.22, 0.22]) barra(P(0.4, v, 0.1), P(0.05, v, 1.1), 0.05, b);
        break;
      case 3: // elíptica
        barra(P(0.25, 0, 0), P(0.25, 0, 1.55), 0.11, a);
        for (const v of [-0.24, 0.24]) { barra(P(0.2, v, 0.3), P(-0.1, v, 1.55), 0.045, b); barra(P(0.25, v * 0.4, 0.4), P(-0.3, v, 0.25), 0.05, a); caja(-0.3, v, 0.3, 0.13, 0.22, 0.27, b); }
        break;
      case 4: // prensa de piernas
        barra(P(-0.2, 0, 0), P(-0.2, 0, 0.55), 0.1, a); caja(-0.2, 0, 0.34, 0.36, 0.52, 0.58, b); barra(P(-0.35, 0, 0.55), P(-0.45, 0, 1.25), 0.07, a);
        barra(P(0.35, 0, 0), P(0.3, 0, 0.95), 0.1, a); barra(P(0.3, -0.25, 0.7), P(0.3, 0.25, 0.7), 0.07, b);
        break;
      default: // barras paralelas y de colgarse
        for (const v of [-0.33, 0.33]) { barra(P(-0.4, v, 0), P(-0.4, v, 1.15), 0.08, a); barra(P(0.4, v, 0), P(0.4, v, 1.15), 0.08, a); barra(P(-0.45, v, 1.15), P(0.45, v, 1.15), 0.06, b); }
        barra(P(-0.4, -0.33, 1.15), P(-0.4, -0.33, 2), 0.08, a); barra(P(-0.4, 0.33, 1.15), P(-0.4, 0.33, 2), 0.08, a); barra(P(-0.4, -0.33, 2), P(-0.4, 0.33, 2), 0.05, b);
    }
  }
  // La pieza va nivelada a la altura de su centro: en pendiente, lo que toca el suelo se alarga hasta él.
  if (o.tipo !== F.SOMBRA && o.tipo !== F.BARANDA) for (let i = ini; i < M.a.length; i += 12) if (M.a[i + 1] - y < 0.13) M.a[i + 1] = Math.min(M.a[i + 1], hf.height(M.a[i] + M.ox, M.a[i + 2] + M.oz, true) - 0.03);
}

// ---------- lo que detiene ----------
// Tramos [x0, z0, x1, z1, alto sobre el suelo, radio] de una cosa, en el mundo. Los postes son tramos de largo cero.
export function solidos(o, sale) {
  const co = Math.cos(o.a), si = Math.sin(o.a);
  const seg = (u0, v0, u1, v1, alto, r = 0.05) => sale.push(o.x + u0 * co - v0 * si, o.z + u0 * si + v0 * co, o.x + u1 * co - v1 * si, o.z + u1 * si + v1 * co, alto, r);
  const palo = (u, v, alto, r) => seg(u, v, u, v, alto, r);
  if (o.clase === F.CANCHA) {
    if (o.marcas & F.CERCA) for (const [u0, v0, u1, v1] of F.tramosCierre(o)) seg(u0, v0, u1, v1, o.alto);
    if (!o.p && o.L > 9 && o.W > 6) {
      const [fl, fw, n, paso] = campo(o);
      if (o.juego === F.FUTBOL || o.juego === F.MULTI) {
        const g = o.juego === F.MULTI ? Math.min(3, fw * 0.4) : Math.min(fl >= 70 ? 7.32 : fl >= 40 ? 5 : 3, fw * 0.5);
        for (const s of [-1, 1]) for (const e of [-1, 1]) palo((s * fl) / 2, (e * g) / 2, 2.4, 0.07);
      }
      if (o.juego === F.MULTI || o.juego === F.BASQUET) for (const s of [-1, 1]) palo((s * fl) / 2 + s * 0.45, 0, 3.2, 0.08);
      if (o.juego === F.TENIS || o.juego === F.PADEL) for (let i = 0; i < n; i++) { const v = (i + 0.5 - n / 2) * paso, w = Math.min(o.juego === F.TENIS ? fw / 2 + 0.45 : fw / 2, Math.min(paso, o.W) / 2 - 0.7); seg(0, v - w, 0, v + w, 0.9); }
    }
    if (o.postes) [[-1, -1], [1, 1], [-1, 1], [1, -1]].forEach(([a, b], i) => { if ((o.postes >> i) & 1) palo(a * (o.L / 2 - 0.35), b * (o.W / 2 - 0.35), 12, 0.09); });
  } else if (o.clase === F.PIEZA) {
    const t = o.tipo;
    if (t === F.TORRE) { seg(-2.1, 0, -0.6, 0, 2.4, 0.65); seg(-0.4, 0, 2.2, 0, 0.55, 0.3); }
    else if (t === F.COLUMPIO) for (const u of [-1.7, 1.7]) seg(u, -0.8, u, 0.8, 2.2);
    else if (t === F.BALANCIN) seg(-1.4, 0, 1.4, 0, 0.6, 0.1);
    else if (t === F.PASAMANOS) for (const u of [-1.45, 1.45]) for (const v of [-0.33, 0.33]) palo(u, v, 1.5, 0.05);
    else if (t === F.ESCANO) seg(-0.85, 0, 0.85, 0, 0.5, 0.22);
    else if (t === F.SOMBRA) for (const [u, v] of [[-2.6, -2.2], [2.6, -2.2], [2.6, 2.2], [-2.6, 2.2]]) palo(u, v, 3.6, 0.07);
    else if (t === F.BARANDA) seg(-o.v / 20, 0, o.v / 20, 0, 0.9);
    else palo(0, 0, 1.5, 0.25);
  }
}

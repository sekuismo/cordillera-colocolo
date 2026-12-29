// Las formas de lo que va en plazas y parques. Todo se escribe en un Molde; plazas.js lo copia a la malla.
// Colores, medidas y diseños son supuestos, mirando plazas de Santiago: maicillo rojizo, solerillas de cemento, pasto a medio
// secar, bancas de hormigón o de fierro y madera, faroles bajos, basureros de fierro. Sin marcas ni logos.
import * as F from './plazas_datos.js';
import { distLinea } from './plazas_armado.js';
const { azar } = F;

export const PASO_V = 12; // x, y, z, nx, ny, nz, material, r, g, b, luz o brillo, u, v → ver `_v`
export const ANCHO_V = 13;
// materiales del sombreador
export const LISO = 0, PASTO = 1, MAICILLO = 2, PASTELON = 3, ADOCRETO = 4, ASFALTO = 5, PARQUE = 6, AGUA = 7, REJA = 8, MURO = 9, VIDRIO = 10, FLORES = 11, HOJAS = 12, CIRCULO = 13, MADERA = 14;
const SUELO_DE = [MAICILLO, PASTELON, ADOCRETO, ASFALTO];

const HORMIGON = [0.33, 0.31, 0.27], SOLERILLA = [0.36, 0.34, 0.30], FIERRO = [0.035, 0.048, 0.042], VERDE_F = [0.028, 0.085, 0.055], NEGRO = [0.018, 0.018, 0.02];
const MADERAS = [[0.21, 0.105, 0.042], [0.14, 0.07, 0.032], [0.27, 0.15, 0.06]], CREMA = [0.50, 0.45, 0.33], BLANCO = [0.55, 0.54, 0.50];

export class Molde {
  constructor() { this.a = new Float32Array(16384 * ANCHO_V); this.n = 0; this.ox = 0; this.oz = 0; }
  vacia(ox, oz) { this.n = 0; this.ox = ox; this.oz = oz; }
  get vertices() { return this.n / ANCHO_V; }
  _v(x, y, z, nx, ny, nz, mat, c, luz, u, v) {
    if (this.n + ANCHO_V > this.a.length) { const a = new Float32Array(this.a.length * 2); a.set(this.a); this.a = a; }
    const a = this.a; let i = this.n;
    a[i++] = x - this.ox; a[i++] = y; a[i++] = z - this.oz; a[i++] = nx; a[i++] = ny; a[i++] = nz; a[i++] = mat;
    a[i++] = c[0]; a[i++] = c[1]; a[i++] = c[2]; a[i++] = luz; a[i++] = u; a[i++] = v;
    this.n = i;
  }
  tri(a, b, c, col, mat = LISO, luz = 0, uv = null, n = null) {
    if (!n) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; const l = Math.hypot(n[0], n[1], n[2]) || 1; n[0] /= l; n[1] /= l; n[2] /= l;
    }
    this._v(a[0], a[1], a[2], n[0], n[1], n[2], mat, col, luz, uv ? uv[0] : 0, uv ? uv[1] : 0);
    this._v(b[0], b[1], b[2], n[0], n[1], n[2], mat, col, luz, uv ? uv[2] : 0, uv ? uv[3] : 0);
    this._v(c[0], c[1], c[2], n[0], n[1], n[2], mat, col, luz, uv ? uv[4] : 0, uv ? uv[5] : 0);
  }
  quad(a, b, c, d, col, mat = LISO, luz = 0, uv = null) {
    this.tri(a, b, c, col, mat, luz, uv && [uv[0], uv[1], uv[2], uv[3], uv[4], uv[5]]);
    this.tri(a, c, d, col, mat, luz, uv && [uv[0], uv[1], uv[4], uv[5], uv[6], uv[7]]);
  }
}

// Un marco girado: (u, y, v) locales → mundo. u = (cos a, sin a), v = (−sin a, cos a): hacia donde mira.
function marco(x, y, z, a) {
  const c = Math.cos(a), s = Math.sin(a);
  return (u, h, v) => [x + u * c - v * s, y + h, z + u * s + v * c];
}
// caja en el marco P, de (u0, y0, v0) a (u1, y1, v1), sin la cara de abajo
function caja(M, P, u0, y0, v0, u1, y1, v1, col, mat = LISO, luz = 0) {
  const a = P(u0, y0, v0), b = P(u1, y0, v0), c = P(u1, y0, v1), d = P(u0, y0, v1), e = P(u0, y1, v0), f = P(u1, y1, v0), g = P(u1, y1, v1), h = P(u0, y1, v1);
  M.quad(d, c, g, h, col, mat, luz); M.quad(b, a, e, f, col, mat, luz); M.quad(a, d, h, e, col, mat, luz); M.quad(c, b, f, g, col, mat, luz); M.quad(h, g, f, e, col, mat, luz);
}
// tubo vertical de `lados` caras
function tubo(M, P, y0, y1, r0, r1, lados, col, mat = LISO, luz = 0, tapa = false) {
  for (let i = 0; i < lados; i++) {
    const a = (i / lados) * 6.2832, b = ((i + 1) / lados) * 6.2832, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
    M.quad(P(ca * r0, y0, sa * r0), P(cb * r0, y0, sb * r0), P(cb * r1, y1, sb * r1), P(ca * r1, y1, sa * r1), col, mat, luz);
    if (tapa) M.tri(P(0, y1, 0), P(ca * r1, y1, sa * r1), P(cb * r1, y1, sb * r1), col, mat, luz);
  }
}
// bola irregular: arbustos y copas de macetero
function mata(M, P, y, rx, ry, col, semilla, fina) {
  const L = fina ? 7 : 4, anillos = fina ? [[0, 0.82], [0.55, 1], [1.15, 0.72]] : [[0, 0.9], [0.8, 0.9]];
  const pt = (i, k) => { const [h, r] = anillos[k], j = 1 + (azar(semilla, (i % L) + k * 11, 1) - 0.5) * 0.45, a = (i / L) * 6.2832 + k * 0.4; return P(Math.cos(a) * rx * r * j, y + h * ry * (0.85 + 0.3 * azar(semilla, i % L, 2 + k)), Math.sin(a) * rx * r * j); };
  const punta = P(0, y + ry * (fina ? 1.5 : 1.35), 0);
  for (let i = 0; i < L; i++) {
    for (let k = 0; k + 1 < anillos.length; k++) M.quad(pt(i, k), pt(i + 1, k), pt(i + 1, k + 1), pt(i, k + 1), col, HOJAS);
    M.tri(pt(i, anillos.length - 1), pt(i + 1, anillos.length - 1), punta, col, HOJAS);
  }
}
const VERDES = [[0.035, 0.065, 0.018], [0.055, 0.085, 0.022], [0.03, 0.055, 0.025], [0.075, 0.075, 0.025], [0.09, 0.035, 0.03]];

// ---------- cosas ----------
// ctx: { y(x, z) → suelo, cerca (nivel de detalle completo), lugar: { semilla, banca, farol } , escribe }
export function cosa(M, c, ctx) {
  const x = c.x, z = c.z, y = ctx.y(x, z), P = marco(x, y, z, c.a), fina = ctx.nivel === 0, q = ctx.lugar;
  switch (c.t) {
    case F.BANCA: {
      if (q.banca === 0) { // de hormigón: dos apoyos, asiento y respaldo
        if (!fina) { caja(M, P, -0.9, 0, -0.22, 0.9, 0.46, 0.22, HORMIGON); caja(M, P, -0.9, 0.46, -0.3, 0.9, 0.88, -0.2, HORMIGON); return; }
        for (const u of [-0.68, 0.68]) { caja(M, P, u - 0.09, -0.03, -0.24, u + 0.09, 0.4, 0.2, HORMIGON); caja(M, P, u - 0.06, 0.4, -0.32, u + 0.06, 0.68, -0.24, HORMIGON); }
        caja(M, P, -0.92, 0.4, -0.22, 0.92, 0.48, 0.24, BLANCO);
        caja(M, P, -0.92, 0.62, -0.33, 0.92, 0.9, -0.24, BLANCO);
        return;
      }
      const madera = MADERAS[q.semilla % 3], fierro = q.banca === 2 ? VERDE_F : NEGRO;
      if (!fina) { caja(M, P, -0.9, 0.36, -0.22, 0.9, 0.46, 0.24, madera); caja(M, P, -0.9, 0.55, -0.3, 0.9, 0.88, -0.24, madera); for (const u of [-0.85, 0.85]) caja(M, P, u - 0.03, 0, -0.26, u + 0.03, 0.4, 0.2, fierro); return; }
      for (const u of [-0.84, 0.84]) { // patas, brazo y montante del respaldo
        caja(M, P, u - 0.03, -0.03, 0.16, u + 0.03, 0.64, 0.23, fierro); caja(M, P, u - 0.03, -0.03, -0.28, u + 0.03, 0.9, -0.22, fierro);
        caja(M, P, u - 0.035, 0.6, -0.24, u + 0.035, 0.66, 0.24, fierro); caja(M, P, u - 0.025, 0.36, -0.22, u + 0.025, 0.41, 0.18, fierro);
      }
      for (const v of [-0.19, -0.03, 0.13]) caja(M, P, -0.9, 0.42, v, 0.9, 0.46, v + 0.12, madera, MADERA);
      for (const h of [0.57, 0.73]) caja(M, P, -0.9, h, -0.27, 0.9, h + 0.12, -0.235, madera, MADERA);
      return;
    }
    case F.FAROL: {
      const alto = c.v === 1 || q.parque ? 5.4 : 3.6 + (q.semilla % 5) * 0.2, fierro = q.farol === 2 ? VERDE_F : NEGRO;
      if (!fina) { tubo(M, P, 0, alto, 0.075, 0.05, 3, fierro); caja(M, P, -0.17, alto, -0.17, 0.17, alto + 0.34, 0.17, BLANCO, VIDRIO, 1); return; }
      tubo(M, P, -0.03, 0.5, 0.13, 0.085, 6, fierro); tubo(M, P, 0.5, alto, 0.06, 0.045, 6, fierro);
      if (q.farol === 0) { // globo
        tubo(M, P, alto, alto + 0.08, 0.06, 0.12, 6, fierro);
        tubo(M, P, alto + 0.08, alto + 0.24, 0.12, 0.2, 8, BLANCO, VIDRIO, 1); tubo(M, P, alto + 0.24, alto + 0.4, 0.2, 0.11, 8, BLANCO, VIDRIO, 1, true);
      } else if (q.farol === 1) { // plato: luminaria plana con sombrero
        tubo(M, P, alto, alto + 0.14, 0.09, 0.16, 8, BLANCO, VIDRIO, 1); tubo(M, P, alto + 0.14, alto + 0.26, 0.34, 0.05, 8, fierro, LISO, 0, true);
      } else { // farol de cuatro vidrios
        caja(M, P, -0.14, alto, -0.14, 0.14, alto + 0.04, 0.14, fierro);
        tubo(M, P, alto + 0.04, alto + 0.36, 0.13, 0.21, 4, BLANCO, VIDRIO, 1); tubo(M, P, alto + 0.36, alto + 0.54, 0.27, 0.03, 4, fierro, LISO, 0, true);
      }
      return;
    }
    case F.BASURERO: {
      const col = q.semilla % 3 === 0 ? FIERRO : VERDE_F;
      if (!fina) { tubo(M, P, 0.15, 0.95, 0.19, 0.22, 4, col, LISO, 0, true); return; }
      caja(M, P, -0.03, -0.02, -0.29, 0.03, 1.05, -0.23, NEGRO); // el poste que lo sostiene
      tubo(M, P, 0.28, 0.95, 0.18, 0.23, 8, col); tubo(M, P, 0.95, 1.0, 0.25, 0.25, 8, NEGRO); tubo(M, P, 0.5, 0.94, 0.17, 0.21, 8, NEGRO, LISO, 0, false); tubo(M, P, 0.27, 0.28, 0.02, 0.18, 8, col);
      return;
    }
    case F.ARBUSTO: { const r = 0.3 + 0.25 * (c.v / 255); mata(M, P, -0.05, r, r * (0.65 + (c.v % 5) * 0.09), VERDES[c.v % (c.v % 23 === 0 ? 5 : 4)], Math.round(x * 7 + z * 3), fina); return; }
    case F.MACETERO:
      tubo(M, P, -0.03, 0.55, 0.42, 0.68, fina ? 8 : 5, HORMIGON); tubo(M, P, 0.55, 0.62, 0.72, 0.72, fina ? 8 : 5, BLANCO); tubo(M, P, 0.56, 0.57, 0.66, 0.01, fina ? 8 : 5, [0.09, 0.06, 0.04]);
      mata(M, P, 0.55, 0.45, 0.4, VERDES[1], 7, fina); return;
    case F.MEDIDOR: // nicho de medidor: un pilar de hormigón con su puertecita
      caja(M, P, -0.32, -0.03, -0.18, 0.32, 1.05, 0.18, HORMIGON); caja(M, P, -0.36, 1.05, -0.22, 0.36, 1.12, 0.22, SOLERILLA);
      if (fina) { caja(M, P, -0.22, 0.45, 0.18, 0.22, 0.92, 0.2, [0.2, 0.22, 0.23]); caja(M, P, 0.12, 0.66, 0.2, 0.16, 0.72, 0.215, NEGRO); }
      return;
    case F.LETRERO: {
      for (const u of [-0.72, 0.72]) caja(M, P, u - 0.035, -0.05, -0.035, u + 0.035, 1.7, 0.035, FIERRO);
      const fondo = [0.012, 0.075, 0.05];
      caja(M, P, -0.82, 1.1, -0.05, 0.82, 1.72, 0.05, fondo);
      if (fina && ctx.nombre && ctx.escribe) {
        const palabras = ctx.nombre.toUpperCase().split(' '), lineas = [''];
        for (const p of palabras) { const l = lineas[lineas.length - 1]; if (l && (l + ' ' + p).length > 16 && lineas.length < 3) lineas.push(p); else lineas[lineas.length - 1] = l ? l + ' ' + p : p; }
        const h = lineas.length > 2 ? 0.13 : 0.16;
        for (const cara of [1, -1]) lineas.forEach((t, i) => ctx.escribe(M, t, h, (u, v) => P(-u * cara, 1.41 + ((lineas.length - 1) / 2 - i) * h * 1.3 - h / 2 + v, 0.056 * cara), BLANCO, 1.52));
      }
      return;
    }
    case F.BEBEDERO:
      tubo(M, P, -0.02, 0.85, 0.16, 0.12, fina ? 8 : 4, HORMIGON); tubo(M, P, 0.85, 0.95, 0.12, 0.22, fina ? 8 : 4, HORMIGON); tubo(M, P, 0.94, 0.945, 0.2, 0.01, fina ? 8 : 4, [0.08, 0.1, 0.11]);
      if (fina) caja(M, P, -0.02, 0.95, -0.14, 0.02, 1.07, -0.1, [0.3, 0.31, 0.32]);
      return;
    case F.MESA:
      caja(M, P, -0.75, 0.68, -0.36, 0.75, 0.76, 0.36, HORMIGON); for (const v of [-0.68, 0.68]) caja(M, P, -0.75, 0.38, v - 0.14, 0.75, 0.45, v + 0.14, HORMIGON);
      for (const u of [-0.5, 0.5]) { caja(M, P, u - 0.08, -0.03, -0.1, u + 0.08, 0.68, 0.1, HORMIGON); if (fina) for (const v of [-0.68, 0.68]) caja(M, P, u - 0.06, -0.03, v - 0.08, u + 0.06, 0.38, v + 0.08, HORMIGON); }
      return;
    case F.ESCANO: { // banco corrido de hormigón con tablas
      const l = c.L / 2, n = Math.max(1, Math.ceil(c.L / 2.5));
      for (let i = 0; i < n; i++) {
        const u0 = -l + (i * c.L) / n, u1 = u0 + c.L / n, Q = marco(x, ctx.y(...P2(P, (u0 + u1) / 2)), z, c.a);
        caja(M, Q, u0, -0.04, -0.24, u1, 0.4, 0.22, HORMIGON); caja(M, Q, u0, 0.4, -0.3, u1, 0.47, 0.3, fina ? MADERAS[q.semilla % 3] : HORMIGON, fina ? MADERA : LISO);
      }
      return;
    }
    case F.TECHO: {
      const l = c.L / 2, w = c.W / 2, col = q.semilla % 2 ? MADERAS[1] : FIERRO;
      const nu = Math.max(1, Math.round(c.L / 3.5));
      for (let i = 0; i <= nu; i++) for (const v of [-w + 0.15, w - 0.15]) { const u = -l + 0.15 + (i * (c.L - 0.3)) / nu; caja(M, P, u - 0.07, -0.3, v - 0.07, u + 0.07, 2.6, v + 0.07, col); }
      if (c.v === 1) { // pérgola: vigas y travesaños
        for (const v of [-w + 0.15, w - 0.15]) caja(M, P, -l, 2.6, v - 0.06, l, 2.76, v + 0.06, col);
        for (let u = -l + 0.3; u < l; u += fina ? 0.55 : 1.4) caja(M, P, u - 0.035, 2.76, -w - 0.2, u + 0.035, 2.86, w + 0.2, col);
      } else {
        const techo = [[0.26, 0.09, 0.055], [0.14, 0.15, 0.15], [0.05, 0.11, 0.08]][q.semilla % 3], h = 2.6, H = 2.6 + Math.min(1.1, w * 0.45);
        M.quad(P(-l - 0.3, h, -w - 0.3), P(l + 0.3, h, -w - 0.3), P(l, H, 0), P(-l, H, 0), techo);
        M.quad(P(l + 0.3, h, w + 0.3), P(-l - 0.3, h, w + 0.3), P(-l, H, 0), P(l, H, 0), techo);
        M.tri(P(-l - 0.3, h, -w - 0.3), P(-l, H, 0), P(-l - 0.3, h, w + 0.3), techo); M.tri(P(l + 0.3, h, w + 0.3), P(l, H, 0), P(l + 0.3, h, -w - 0.3), techo);
        for (const v of [-w + 0.15, w - 0.15]) caja(M, P, -l, 2.48, v - 0.05, l, 2.6, v + 0.05, col);
      }
      return;
    }
    case F.BANO: {
      const l = c.L / 2, w = c.W / 2;
      caja(M, P, -l, -0.5, -w, l, 2.6, w, CREMA, MURO); caja(M, P, -l - 0.15, 2.6, -w - 0.15, l + 0.15, 2.74, w + 0.15, HORMIGON);
      if (fina) for (const u of [-l * 0.45, l * 0.45]) { caja(M, P, u - 0.42, 0, w, u + 0.42, 2.0, w + 0.03, [0.03, 0.09, 0.12]); caja(M, P, u - 0.2, 2.1, w, u + 0.2, 2.35, w + 0.02, NEGRO); }
      return;
    }
    case F.CANTERO: {
      const l = c.L / 2, w = c.W / 2;
      for (const [u0, v0, u1, v1] of [[-l, -w, l, -w + 0.14], [-l, w - 0.14, l, w], [-l, -w + 0.14, -l + 0.14, w - 0.14], [l - 0.14, -w + 0.14, l, w - 0.14]]) caja(M, P, u0, -0.25, v0, u1, 0.22, v1, SOLERILLA);
      M.quad(P(-l + 0.1, 0.17, -w + 0.1), P(-l + 0.1, 0.17, w - 0.1), P(l - 0.1, 0.17, w - 0.1), P(l - 0.1, 0.17, -w + 0.1), [0.08, 0.05, 0.03], FLORES, 0, [-l, -w, -l, w, l, w, l, -w]);
      return;
    }
  }
}
const P2 = (P, u) => { const q = P(u, 0, 0); return [q[0], q[2]]; };

// ---------- líneas: muros, rejas, setos, bolardos y agua ----------
// Se dibuja el tramo (ax, az)–(bx, bz), que empieza a `s` metros del principio de su línea.
export function tramo(M, l, ax, az, bx, bz, s, ctx) {
  const L = Math.hypot(bx - ax, bz - az); if (L < 0.02) return;
  const ux = (bx - ax) / L, uz = (bz - az) / L, fina = ctx.nivel === 0, nx = -uz, nz = ux;
  const n = Math.max(1, Math.ceil(L / (fina ? 2 : 4)));
  const punto = (t) => { const x = ax + (bx - ax) * t, z = az + (bz - az) * t; return [x, ctx.y(x, z), z]; };
  let a = punto(0);
  for (let i = 1; i <= n; i++) {
    const b = punto(i / n), s0 = s + (L * (i - 1)) / n, s1 = s + (L * i) / n;
    if (l.tipo === F.MURO) {
      const H = 2.4, w = 0.14, lado = (p, d, h) => [p[0] + nx * d, p[1] + h, p[2] + nz * d];
      for (const d of [-w, w]) M.quad(lado(a, d, -0.3), lado(b, d, -0.3), lado(b, d, H), lado(a, d, H), CREMA, MURO, 0, [s0, -0.3, s1, -0.3, s1, H, s0, H]);
      M.quad(lado(a, -w - 0.04, H), lado(b, -w - 0.04, H), lado(b, w + 0.04, H), lado(a, w + 0.04, H), HORMIGON);
    } else if (l.tipo === F.REJA) {
      const H = l.ancho >= 0.15 ? 2.2 : 1.0;
      M.quad([a[0], a[1], a[2]], [b[0], b[1], b[2]], [b[0], b[1] + H, b[2]], [a[0], a[1] + H, a[2]], l.ancho >= 0.15 ? NEGRO : VERDE_F, REJA, H, [s0, 0, s1, 0, s1, H, s0, H]);
    } else if (l.tipo === F.SETO) {
      const H = 0.62, w = l.ancho / 2, lado = (p, d, h) => [p[0] + nx * d, p[1] + h, p[2] + nz * d], col = VERDES[0];
      for (const d of [-w, w]) M.quad(lado(a, d, -0.05), lado(b, d, -0.05), lado(b, d * 0.75, H), lado(a, d * 0.75, H), col, HOJAS);
      M.quad(lado(a, -w * 0.75, H), lado(b, -w * 0.75, H), lado(b, w * 0.75, H), lado(a, w * 0.75, H), col, HOJAS);
    } else if (l.tipo === F.AGUA) {
      const lado = (p, d, h) => [p[0] + nx * d, p[1] + h, p[2] + nz * d];
      for (const d of [-0.18, 0.18]) M.quad(lado(a, d, -0.1), lado(b, d, -0.1), lado(b, d, 0.22), lado(a, d, 0.22), SOLERILLA);
      M.quad(lado(a, -0.18, 0.22), lado(b, -0.18, 0.22), lado(b, 0.18, 0.22), lado(a, 0.18, 0.22), SOLERILLA);
    }
    a = b;
  }
  if (l.tipo === F.BOLARDOS && ctx.nivel < 2) {
    for (let d = (1.8 - (s % 1.8)) % 1.8; d <= L; d += 1.8) {
      const x = ax + ux * d, z = az + uz * d, P = marco(x, ctx.y(x, z), z, 0);
      tubo(M, P, -0.03, 0.72, 0.075, 0.065, fina ? 6 : 3, ctx.lugar.semilla % 2 ? HORMIGON : FIERRO, LISO, 0, fina);
    }
  }
  if (l.tipo === F.REJA && fina) for (let d = (2.5 - (s % 2.5)) % 2.5; d <= L; d += 2.5) { // postes
    const x = ax + ux * d, z = az + uz * d, P = marco(x, ctx.y(x, z), z, Math.atan2(uz, ux)), H = l.ancho >= 0.15 ? 2.3 : 1.08;
    caja(M, P, -0.04, -0.05, -0.04, 0.04, H, 0.04, l.ancho >= 0.15 ? NEGRO : VERDE_F);
  }
}

// un cuadro pegado al suelo, con la luz de los faroles en cada esquina
function suelo(M, q, uv, mat, ctx) {
  const lu = q.map((p) => ctx.luz(p[0], p[2]));
  for (const i of [0, 1, 2, 0, 2, 3]) M._v(q[i][0], q[i][1], q[i][2], 0, 1, 0, mat, NEGRO, lu[i], uv[i * 2], uv[i * 2 + 1]);
}

// El sendero: su cinta y, de cerca, las solerillas a los dos lados (no donde lo cruza otro sendero ni en el círculo).
export function sendero(M, l, ax, az, bx, bz, s, ctx) {
  const L = Math.hypot(bx - ax, bz - az); if (L < 0.02) return;
  const ux = (bx - ax) / L, uz = (bz - az) / L, nx = -uz, nz = ux, w = l.ancho / 2, mat = SUELO_DE[l.tipo];
  const n = Math.max(1, Math.ceil(L / (ctx.nivel === 0 ? 2 : 5)));
  const borde = ctx.otros;
  for (let i = 0; i < n; i++) {
    const t0 = (L * i) / n, t1 = (L * (i + 1)) / n;
    const pt = (t, d) => { const x = ax + ux * t + nx * d, z = az + uz * t + nz * d; return [x, ctx.y(x, z) + 0.035, z]; };
    const nc = Math.max(1, Math.ceil(l.ancho / 1.6));
    for (let k = 0; k < nc; k++) { // a lo ancho en dos o tres, para que siga el terreno
      const d0 = -w + (l.ancho * k) / nc, d1 = -w + (l.ancho * (k + 1)) / nc;
      if (ctx.sobre(ax + ux * (t0 + t1) / 2 + nx * (d0 + d1) / 2, az + uz * (t0 + t1) / 2 + nz * (d0 + d1) / 2)) continue; // ahí manda la vereda o la calle
      suelo(M, [pt(t0, d0), pt(t1, d0), pt(t1, d1), pt(t0, d1)], [d0, s + t0, d0, s + t1, d1, s + t1, d1, s + t0], mat, ctx);
    }
  }
  if (l.tipo === F.ASFALTO || ctx.nivel > 0) return;
  // las solerillas, en piezas de 1 m: se salta la que caiga (de punta o al medio) en otro sendero, el círculo, la vereda o la calle
  const m = Math.max(1, Math.ceil(L)), C = ctx.circulo;
  for (const lado of [-1, 1]) {
    const p = (t, d, h) => { const x = ax + ux * t + nx * lado * d, z = az + uz * t + nz * lado * d; return [x, ctx.y(x, z) + h, z]; };
    for (let i = 0; i < m; i++) {
      const t0 = (L * i) / m, t1 = (L * (i + 1)) / m;
      if ([t0, (t0 + t1) / 2, t1].some((t) => { const x = ax + ux * t + nx * lado * (w + 0.05), z = az + uz * t + nz * lado * (w + 0.05); return (C && Math.hypot(x - C[0], z - C[1]) < C[2] + 0.1) || ctx.sobre(x, z) || borde.some((o) => o !== l && distLinea(o.p, x, z) < o.ancho / 2 + 0.08); })) continue;
      M.quad(p(t0, w, 0.095), p(t1, w, 0.095), p(t1, w + 0.1, 0.095), p(t0, w + 0.1, 0.095), SOLERILLA);
      M.quad(p(t0, w, 0), p(t1, w, 0), p(t1, w, 0.095), p(t0, w, 0.095), SOLERILLA);
      M.quad(p(t1, w + 0.1, 0), p(t0, w + 0.1, 0), p(t0, w + 0.1, 0.095), p(t1, w + 0.1, 0.095), SOLERILLA);
    }
  }
}

// El círculo pavimentado del centro, con su solerilla abierta donde llegan los senderos.
export function circulo(M, c, ctx) {
  const r = c.v / 10, fina = ctx.nivel === 0, N = fina ? Math.max(14, Math.round(r * 5)) : 10;
  const pt = (a, q, h) => { const x = c.x + Math.cos(a) * q, z = c.z + Math.sin(a) * q; return [x, ctx.y(x, z) + h, z]; };
  const anillos = fina ? [0, r * 0.5, r] : [0, r];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * 6.2832, b = ((i + 1) / N) * 6.2832;
    for (let k = 0; k + 1 < anillos.length; k++) {
      const q0 = anillos[k], q1 = anillos[k + 1], uv = (g, q) => [Math.cos(g) * q, Math.sin(g) * q];
      const A = pt(a, q0, 0.045), B = pt(b, q0, 0.045), C = pt(b, q1, 0.045), D = pt(a, q1, 0.045);
      suelo(M, [A, D, C, B], [...uv(a, q0), ...uv(a, q1), ...uv(b, q1), ...uv(b, q0)], CIRCULO, ctx);
    }
    if (!fina) continue;
    const m = (a + b) / 2, x = c.x + Math.cos(m) * (r + 0.05), z = c.z + Math.sin(m) * (r + 0.05);
    if (ctx.otros.some((o) => distLinea(o.p, x, z) < o.ancho / 2 + 0.1)) continue;
    M.quad(pt(a, r, 0.1), pt(b, r, 0.1), pt(b, r + 0.12, 0.1), pt(a, r + 0.12, 0.1), SOLERILLA);
    M.quad(pt(a, r + 0.12, 0), pt(a, r + 0.12, 0.1), pt(b, r + 0.12, 0.1), pt(b, r + 0.12, 0), SOLERILLA);
    M.quad(pt(a, r, 0), pt(b, r, 0), pt(b, r, 0.1), pt(a, r, 0.1), SOLERILLA);
  }
}

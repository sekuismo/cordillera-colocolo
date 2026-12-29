// Piezas para los edificios emblemáticos (hitos.js; las fichas, en hitos_fichas.js): muros, cúpulas, torres, columnatas,
// frontones, graderías, marquesinas, rejas y letras. Todo sale en triángulos sueltos de 14 números por vértice
// [x, y, z, nx, ny, nz, r, g, b, luz, u, v, largo, código], con x y z relativos al lugar e y sobre su cota.
// Los colores son de reflectancia (lineales). Sin imágenes: ventanas, arcos y ladrillos los dibuja el sombreador.
import * as THREE from 'three';
import { lados } from './equipamiento_formas.js';
import { TRAZOS } from './servicentros.js';

// Estilos de muro (hitos.js). El código lleva además la altura de piso: estilo + 32 · (2 · H).
export const LISO = 0, VENTANAS = 1, VIDRIO = 2, ARCOS = 3, ALTAS = 4, FRANJAS = 5, LAMAS = 6, LADRILLO = 7, SILLAR = 8, REJA = 9, HOJAS = 10, COBRE = 11, ASIENTOS = 12, CELOSIA = 13, TEJA = 14, OJIVAS = 15, RANURAS = 16;
export const cod = (est, H = 0) => est + 32 * Math.round(H * 2);

export const C = {
  blanco: [0.66, 0.65, 0.61], hueso: [0.48, 0.42, 0.30], crema: [0.60, 0.47, 0.24], amarillo: [0.62, 0.43, 0.12], ocre: [0.45, 0.25, 0.09], rosado: [0.52, 0.29, 0.20],
  piedra: [0.33, 0.29, 0.22], hormigon: [0.31, 0.30, 0.28], hormigonClaro: [0.45, 0.44, 0.41], gris: [0.19, 0.20, 0.21], grisClaro: [0.40, 0.41, 0.42], oscuro: [0.03, 0.033, 0.038], negro: [0.012, 0.012, 0.014],
  ladrillo: [0.29, 0.085, 0.04], ladrilloOscuro: [0.17, 0.05, 0.03], teja: [0.27, 0.075, 0.035], pizarra: [0.055, 0.065, 0.085], cobre: [0.10, 0.30, 0.21], corten: [0.20, 0.055, 0.022], zinc: [0.33, 0.35, 0.37],
  vidrio: [0.040, 0.046, 0.052], vidrioVerde: [0.06, 0.13, 0.10], verde: [0.03, 0.14, 0.05], rojo: [0.36, 0.015, 0.012], azul: [0.015, 0.07, 0.28], celeste: [0.13, 0.23, 0.31], naranja: [0.60, 0.16, 0.015], morado: [0.10, 0.025, 0.22],
  oro: [0.65, 0.45, 0.07], madera: [0.14, 0.06, 0.025], tierra: [0.30, 0.17, 0.08], agua: [0.02, 0.07, 0.10], fierro: [0.05, 0.07, 0.07],
};

const TAU = Math.PI * 2;
export const adentro = (p, x, z) => { let d = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) d = !d; return d; };
export const centroDe = (p) => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return [(x0 + x1) / 2, (z0 + z1) / 2]; };

// Saca los puntos que sobran (Douglas-Peucker), para la versión de lejos.
export function simplifica(p, tol) {
  if (p.length < 6) return p;
  const corta = (a, b, l) => {
    let m = 0, k = 0; const [ax, az] = p[a], [bx, bz] = p[b % p.length], dx = bx - ax, dz = bz - az, n = dx * dx + dz * dz || 1;
    for (let i = a + 1; i < b; i++) { const t = Math.max(0, Math.min(1, ((p[i][0] - ax) * dx + (p[i][1] - az) * dz) / n)), d = Math.hypot(p[i][0] - ax - dx * t, p[i][1] - az - dz * t); if (d > m) { m = d; k = i; } }
    if (m > tol) { corta(a, k, l); l.push(p[k]); corta(k, b, l); }
  };
  const mitad = p.length >> 1, l = [p[0]];
  corta(0, mitad, l); l.push(p[mitad]); corta(mitad, p.length, l);
  return l.length >= 3 ? l : p;
}

// Un marco mirando desde el frente: u hacia la derecha, v hacia afuera. az: rumbo hacia el que mira la fachada (0 = norte,
// 90 = oriente); se ajusta a la dirección que manda en el contorno, para que calce con sus muros.
export function marco(p, az, fijo = false) {
  let a = (az * Math.PI) / 180;
  if (!fijo) {
    let sx = 0, sy = 0;
    for (let i = 0; i < p.length; i++) { const [ax, az2] = p[i], [bx, bz] = p[(i + 1) % p.length], L = Math.hypot(bx - ax, bz - az2), g = Math.atan2(bx - ax, -(bz - az2)); sx += L * L * Math.cos(4 * g); sy += L * L * Math.sin(4 * g); }
    let g = Math.atan2(sy, sx) / 4; while (g - a > Math.PI / 4) g -= Math.PI / 2; while (a - g > Math.PI / 4) g += Math.PI / 2;
    a = g;
  }
  const nx = Math.sin(a), nz = -Math.cos(a), tx = nz, tz = -nx;
  let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
  for (const [x, z] of p) { const u = x * tx + z * tz, v = x * nx + z * nz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  const um = (u0 + u1) / 2, vm = (v0 + v1) / 2, cx = um * tx + vm * nx, cz = um * tz + vm * nz;
  const F = { nx, nz, tx, tz, cx, cz, W: u1 - u0, D: v1 - v0 };
  F.p = (u, v) => [cx + tx * u + nx * v, cz + tz * u + nz * v];
  F.p3 = (u, y, v) => [cx + tx * u + nx * v, y, cz + tz * u + nz * v];
  F.rect = (u0, u1, v0, v1) => [F.p(u0, v1), F.p(u1, v1), F.p(u1, v0), F.p(u0, v0)];
  return F;
}

// Un marco pegado a la pared más larga que mira hacia el rumbo az: u a lo largo (0 al medio), v hacia afuera. Para
// letreros y portales, que así no quedan en el aire.
export function pared(p, az) {
  const a = (az * Math.PI) / 180, dx = Math.sin(a), dz = -Math.cos(a);
  let mejor = null;
  for (const [ax, az2, bx, bz, nx, nz, L] of lados(p)) {
    const de = nx * dx + nz * dz; if (de < 0.7) continue;
    const nota = L * de + 0.15 * (((ax + bx) / 2) * dx + ((az2 + bz) / 2) * dz);
    if (!mejor || nota > mejor.nota) mejor = { nota, cx: (ax + bx) / 2, cz: (az2 + bz) / 2, nx, nz, L };
  }
  const { cx, cz, nx, nz, L } = mejor, tx = nz, tz = -nx;
  const F = { cx, cz, nx, nz, tx, tz, W: L, D: 0, p: (u, v) => [cx + tx * u + nx * v, cz + tz * u + nz * v], p3: (u, y, v) => [cx + tx * u + nx * v, y, cz + tz * u + nz * v] };
  F.rect = (u0, u1, v0, v1) => [F.p(u0, v1), F.p(u1, v1), F.p(u1, v0), F.p(u0, v0)];
  return F;
}

export class Obra {
  constructor(pie = 1) { this.M = []; this.pie = pie; this.solidos = []; this.pisos = []; } // pie: cuánto bajan los muros bajo la cota
  get tris() { return this.M.length / 42; }
  _v(p, n, col, luz, u, v, L, c) { this.M.push(p[0], p[1], p[2], n[0], n[1], n[2], col[0], col[1], col[2], luz, u, v, L, c); }
  tri(a, b, c, col, { k = 0, luz = 0, uv, L = 0 } = {}) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-6) return;
    const n = [nx / l, ny / l, nz / l], P = [a, b, c];
    for (let i = 0; i < 3; i++) this._v(P[i], n, col, luz, uv ? uv[i][0] : 0, uv ? uv[i][1] : 0, L, k);
  }
  quad(a, b, c, d, col, o = {}) {
    const uv = o.uv;
    this.tri(a, b, c, col, { ...o, uv: uv && [uv[0], uv[1], uv[2]] }); this.tri(a, c, d, col, { ...o, uv: uv && [uv[0], uv[2], uv[3]] });
  }
  // Paño vertical de a a b ([x, z]), de y0 a y1.
  muro(a, b, y0, y1, col, { est = LISO, H = 0, u0 = 0, L = 0, luz = 0 } = {}) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.05 || y1 - y0 < 0.02) return;
    L ||= l;
    this.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], col, { k: cod(est, H), luz, L, uv: [[u0, y0], [u0 + l, y0], [u0 + l, y1], [u0, y1]] });
  }
  // Tapa horizontal del contorno p (con hoyos).
  plano(p, y, col, { est = LISO, luz = 0, hoyos = [] } = {}) {
    const V = (q) => new THREE.Vector2(q[0], q[1]), t = THREE.ShapeUtils.triangulateShape(p.map(V), hoyos.map((h) => h.map(V))), todos = [p, ...hoyos].flat();
    for (const [i, j, k] of t) { const a = todos[i], b = todos[j], c = todos[k]; this.tri([a[0], y, a[1]], [c[0], y, c[1]], [b[0], y, b[1]], col, { k: cod(est), luz, uv: [[a[0], a[1]], [c[0], c[1]], [b[0], b[1]]] }); }
  }
  // Volumen con la planta p: muros y techo plano. solido: choca.
  prisma(p, y0, y1, col, { est = LISO, H = 0, techo = col, techoEst = LISO, solido = true, hoyos = [], pretil = 0, luz = 0, corrido = false } = {}) {
    const pie = y0 <= 0 ? -this.pie : y0;
    for (const anillo of [p, ...hoyos]) {
      const hoyo = anillo !== p; let u = 0;
      for (const [ax, az, bx, bz, , , L] of lados(anillo)) {
        const a = hoyo ? [bx, bz] : [ax, az], b = hoyo ? [ax, az] : [bx, bz];
        this.muro(a, b, pie, y1 + pretil, col, { est, H, luz, u0: corrido ? u : 0, L: corrido ? 0 : L }); u += L;
      }
    }
    if (techo) this.plano(p, y1, techo, { est: techoEst, hoyos });
    if (solido && y0 < 2.2) this.solidos.push({ p, hoyos: [], y: y1 }); // los patios cuentan como macizos: si no, se entra volando y no se sale
  }
  // Cornisa o faja que sobresale del contorno.
  faja(p, y0, y1, sale, col) {
    for (const [ax, az, bx, bz, nx, nz, L] of lados(p)) {
      const tx = (bx - ax) / L, tz = (bz - az) / L, a = [ax + nx * sale - tx * sale, az + nz * sale - tz * sale], b = [bx + nx * sale + tx * sale, bz + nz * sale + tz * sale];
      this.muro(a, b, y0, y1, col);
      this.quad([a[0], y1, a[1]], [b[0], y1, b[1]], [bx, y1, bz], [ax, y1, az], col);
      this.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [bx, y0, bz], [ax, y0, az], col);
    }
  }
  caja(F, u0, u1, v0, v1, y0, y1, col, o = {}) { this.prisma(F.rect(u0, u1, v0, v1), y0, y1, col, o); }
  // Cuerpo de revolución: perfil [[radio, y], …] de abajo arriba. lados: cuántos; a0 y a1, para medio cuerpo.
  torno(cx, cz, perfil, lados_, col, { est = LISO, H = 0, giro = 0, a0 = 0, a1 = TAU, solido = false, sx = 1, sz = 1, luz = 0 } = {}) {
    const P = (r, y, i) => { const a = giro + a0 + ((a1 - a0) * i) / lados_; return [cx + Math.sin(a) * r * sx, y, cz + Math.cos(a) * r * sz]; };
    let v = perfil[0][1];
    for (let j = 1; j < perfil.length; j++) {
      const [r0, y0] = perfil[j - 1], [r1, y1] = perfil[j], vs = est ? [y0, y1] : [v, v + Math.hypot(r1 - r0, y1 - y0)]; v = vs[1];
      const L = (a1 - a0) * Math.max(r0, r1), paso = L / lados_;
      for (let i = 0; i < lados_; i++) this.quad(P(r0, y0, i), P(r0, y0, i + 1), P(r1, y1, i + 1), P(r1, y1, i), col, { k: cod(est, H), luz, L, uv: [[i * paso, vs[0]], [(i + 1) * paso, vs[0]], [(i + 1) * paso, vs[1]], [i * paso, vs[1]]] });
    }
    if (solido && perfil[0][1] < 2.2) this.solidos.push({ p: Array.from({ length: 12 }, (_, i) => [cx + Math.sin((i / 12) * TAU) * perfil[0][0] * sx, cz + Math.cos((i / 12) * TAU) * perfil[0][0] * sz]), hoyos: [], y: perfil[perfil.length - 1][1] });
  }
  cilindro(cx, cz, r, y0, y1, col, n = 8, o = {}) { this.torno(cx, cz, [[r, y0 <= 0 ? -this.pie : y0], [r, y1]], n, col, o); if (o.tapa !== false) this.torno(cx, cz, [[r, y1], [0.01, y1]], n, col); }
  // Cúpula sobre tambor: radio r desde y, con alto h. punta: > 0 la afina arriba.
  cupula(cx, cz, y, r, h, col, { n = 16, pasos = 5, punta = 0, est = LISO, linterna = 0, colLinterna = C.hueso, cruz = 0 } = {}) {
    if (this.simple) { n = Math.min(n, 7); pasos = 3; linterna = 0; cruz = 0; }
    const p = [];
    for (let i = 0; i <= pasos; i++) { const t = (i / pasos) * (Math.PI / 2) * 0.97; p.push([r * Math.cos(t) ** (1 + punta * 0.6), y + h * Math.sin(t)]); }
    this.torno(cx, cz, p, n, col, { est });
    const tope = y + h;
    this.torno(cx, cz, [[p[pasos][0], p[pasos][1]], [0.01, tope]], n, col);
    if (linterna > 0) { this.torno(cx, cz, [[linterna, tope - 0.4], [linterna, tope + linterna * 1.8]], 8, colLinterna, { est: ALTAS, H: linterna * 1.8 }); this.torno(cx, cz, [[linterna * 1.25, tope + linterna * 1.8], [linterna * 0.7, tope + linterna * 2.6], [0.05, tope + linterna * 3.2]], 8, col); }
    if (cruz > 0) this.cruz(cx, tope + linterna * 3.1 - 0.2, cz, 0, 1, cruz);
  }
  // Bulbo (cúpula de cebolla) desde y, de radio r.
  bulbo(cx, cz, y, r, col, n = 12) {
    this.torno(cx, cz, [[r * 0.85, y], [r * 1.12, y + r * 0.45], [r * 1.08, y + r * 0.9], [r * 0.78, y + r * 1.45], [r * 0.35, y + r * 1.9], [r * 0.12, y + r * 2.3], [0.04, y + r * 2.7]], n, col);
  }
  cruz(x, y, z, nx, nz, h, col = C.oscuro) {
    if (this.simple) return;
    const tx = nz, tz = -nx, g = h * 0.05;
    this.vara([x, y, z], [x, y + h, z], g, col);
    this.vara([x - tx * h * 0.28, y + h * 0.68, z - tz * h * 0.28], [x + tx * h * 0.28, y + h * 0.68, z + tz * h * 0.28], g, col);
  }
  // Barra de a a b (tres dimensiones), de grosor r.
  vara(a, b, r, col, n = 4, r1 = r, o = {}) {
    let dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
    let ex = -dz, ey = 0, ez = dx; const le = Math.hypot(ex, ez); if (le < 0.01) { ex = 1; ez = 0; } else { ex /= le; ez /= le; }
    const fx = dy * ez - dz * ey, fy = dz * ex - dx * ez, fz = dx * ey - dy * ex;
    const P = (q, rr, i) => { const t = (i / n) * TAU + Math.PI / n, c = Math.cos(t) * rr, s = Math.sin(t) * rr; return [q[0] + ex * c + fx * s, q[1] + ey * c + fy * s, q[2] + ez * c + fz * s]; };
    for (let i = 0; i < n; i++) this.quad(P(a, r, i), P(a, r, i + 1), P(b, r1, i + 1), P(b, r1, i), col, o);
  }
  // Techo a dos aguas sobre el rectángulo del marco. eje 'u': cumbrera paralela a la fachada; 'v': hacia el fondo.
  aguas(F, u0, u1, v0, v1, y, h, col, { eje = 'u', muro = null, alero = 0.4, est = LISO } = {}) {
    const um = (u0 + u1) / 2, vm = (v0 + v1) / 2, k = cod(est);
    const P = eje === 'u' ? (a, b, yy) => F.p3(a, yy, b) : (a, b, yy) => F.p3(b, yy, a);
    const [a0, a1, b0, b1, bm] = eje === 'u' ? [u0, u1, v0, v1, vm] : [v0, v1, u0, u1, um];
    for (const [be, s] of [[b0 - alero, -1], [b1 + alero, 1]]) {
      const l = a1 - a0 + 2 * alero, p = Math.hypot(Math.abs(bm - be), h);
      this.quad(P(a0 - alero, be, y), P(a1 + alero, be, y), P(a1 + alero, bm, y + h), P(a0 - alero, bm, y + h), col, { k, L: l, uv: [[0, 0], [l, 0], [l, p], [0, p]] });
    }
    if (muro) for (const a of [a0, a1]) this.tri(P(a, b0, y), P(a, b1, y), P(a, bm, y + h - 0.05), muro);
  }
  // Pirámide o techo a cuatro aguas; caballete: largo de la cumbrera a lo largo de u. arriba: > 0 la deja trunca (mansarda).
  cuatroAguas(F, u0, u1, v0, v1, y, h, col, { caballete = 0, arriba = 0, alero = 0.3, est = LISO } = {}) {
    const um = (u0 + u1) / 2, vm = (v0 + v1) / 2, k = cod(est);
    const A = [F.p3(u0 - alero, y, v1 + alero), F.p3(u1 + alero, y, v1 + alero), F.p3(u1 + alero, y, v0 - alero), F.p3(u0 - alero, y, v0 - alero)];
    const du = arriba ? (u1 - u0) / 2 - arriba : caballete / 2, dv = arriba ? Math.max(0.2, (v1 - v0) / 2 - arriba) : 0;
    const B = [F.p3(um - du, y + h, vm + dv), F.p3(um + du, y + h, vm + dv), F.p3(um + du, y + h, vm - dv), F.p3(um - du, y + h, vm - dv)];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, l = Math.hypot(A[j][0] - A[i][0], A[j][2] - A[i][2]); this.quad(A[i], A[j], B[j], B[i], col, { k, L: l, uv: [[0, 0], [l, 0], [l, h], [0, h]] }); }
    if (arriba) this.quad(B[0], B[1], B[2], B[3], col);
  }
  // Frontón triangular de prof de fondo, con la cara en v.
  fronton(F, u0, u1, v, y, h, prof, col, borde = col) {
    const um = (u0 + u1) / 2, A = F.p3(u0, y, v), B = F.p3(u1, y, v), T = F.p3(um, y + h, v), a = F.p3(u0, y, v - prof), b = F.p3(u1, y, v - prof), t = F.p3(um, y + h, v - prof);
    this.tri(A, B, T, col); this.tri(a, b, t, col);
    this.quad(A, T, t, a, borde); this.quad(B, T, t, b, borde); this.quad(A, B, b, a, borde);
    // la cornisa que marca el triángulo
    for (const [p, q] of [[u0, um], [um, u1]]) this.vara(F.p3(p, p === um ? y + h : y, v + 0.1), F.p3(q, q === um ? y + h : y, v + 0.1), 0.28, borde);
  }
  // n columnas entre u0 y u1, con basa, capitel y el entablamento encima.
  columnas(F, u0, u1, v, y0, y1, n, r, col, { dintel = true, lados_ = 8 } = {}) {
    if (this.simple) lados_ = 3;
    for (let i = 0; i < n; i++) {
      const u = n === 1 ? (u0 + u1) / 2 : u0 + ((u1 - u0) * i) / (n - 1), [x, z] = F.p(u, v);
      if (this.simple) { this.torno(x, z, [[r, y0], [r, y1]], lados_, col); continue; }
      this.torno(x, z, [[r, y0], [r * 0.85, y1 - r]], lados_, col);
      this.caja(F, u - r * 1.3, u + r * 1.3, v - r * 1.3, v + r * 1.3, y1 - r, y1, col, { solido: false });
      this.caja(F, u - r * 1.3, u + r * 1.3, v - r * 1.3, v + r * 1.3, y0, y0 + r, col, { solido: false });
      if (y0 < 2) this.solidos.push({ p: F.rect(u - r, u + r, v - r, v + r), hoyos: [], y: y1 });
    }
    if (dintel) this.caja(F, u0 - r * 1.6, u1 + r * 1.6, v - r * 1.5, v + r * 1.5, y1, y1 + r * 2.2, col, { solido: false });
  }
  // Escalinata hacia el frente desde (v0) bajando hasta el suelo, de alto h; se sube caminando.
  escalinata(F, u0, u1, v0, h, col, paso = 0.42) {
    const n = this.simple ? 1 : Math.max(1, Math.round(h / 0.22));
    for (let i = 0; i < n; i++) {
      const y = h * (1 - i / n), a = v0 + paso * i, b = v0 + paso * (i + 1);
      this.caja(F, u0 - paso * i * 0.5, u1 + paso * i * 0.5, a, b, 0, y, col, { solido: false });
      this.pisos.push({ p: F.rect(u0 - paso * i * 0.5, u1 + paso * i * 0.5, a, b), y });
    }
  }
  // Reja o baranda a lo largo de la línea, de alto h. huecos: fracciones [a, b] del recorrido que quedan abiertas.
  reja(linea, y0, h, col, { cerrada = false, choca = true, huecos = [] } = {}) {
    const p = cerrada ? [...linea, linea[0]] : linea, largos = p.slice(1).map((q, i) => Math.hypot(q[0] - p[i][0], q[1] - p[i][1])), total = largos.reduce((a, b) => a + b, 0);
    let s = 0;
    for (let i = 0; i < largos.length; i++) {
      const n = Math.max(1, Math.ceil(largos[i] / 4));
      for (let k = 0; k < n; k++) {
        const a = k / n, b = (k + 1) / n, f = (s + largos[i] * (a + b) / 2) / total;
        if (huecos.some(([x, y]) => f >= x && f <= y)) continue;
        const A = [p[i][0] + (p[i + 1][0] - p[i][0]) * a, p[i][1] + (p[i + 1][1] - p[i][1]) * a], B = [p[i][0] + (p[i + 1][0] - p[i][0]) * b, p[i][1] + (p[i + 1][1] - p[i][1]) * b], l = Math.hypot(B[0] - A[0], B[1] - A[1]);
        this.quad([A[0], y0, A[1]], [B[0], y0, B[1]], [B[0], y0 + h, B[1]], [A[0], y0 + h, A[1]], col, { k: cod(REJA), L: h, uv: [[0, 0], [l, 0], [l, h], [0, h]] });
        if (choca && y0 < 2) this.solidos.push({ s: [A[0], A[1], B[0], B[1]], y: y0 + h });
      }
      s += largos[i];
    }
  }
  // Letras simples (sin logo) centradas en (u, y) sobre el plano v del marco.
  texto(F, t, u, y, v, h, col, ancho = 1e9, luz = 0.25) {
    t = t.normalize('NFD').replace(/n\u0303/gi, 'Ñ').replace(/[\u0300-\u036f]/g, '').toUpperCase();
    let e = h / 6; const total = t.length * 5.6 - 1.6; if (total * e > ancho) e = ancho / total;
    const g = e * 0.55; let x0 = u - (total * e) / 2; const yb = y + (h - 6 * e) / 2;
    for (const ch of t) {
      const tr = TRAZOS[ch === 'Ñ' ? 'N' : ch] || [], extra = ch === 'Ñ' ? [[[0.5, 7.1], [3.5, 7.4]]] : [];
      for (const l of [...tr, ...extra]) for (let i = 1; i < l.length; i++) {
        const [ax, ay] = l[i - 1], [bx, by] = l[i], d = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / d, uy = (by - ay) / d, px = -uy * g, py = ux * g, ex = ux * g * 0.7, ey = uy * g * 0.7;
        const P = (x, yy) => F.p3(x0 + x, yb + yy, v);
        this.quad(P(ax * e - ex + px, ay * e - ey + py), P(ax * e - ex - px, ay * e - ey - py), P(bx * e + ex - px, by * e + ey - py), P(bx * e + ex + px, by * e + ey + py), col, { luz });
      }
      x0 += 5.6 * e;
    }
  }
  // Letrero con fondo.
  letrero(F, t, u, y, v, h, fondo, letra, ancho) {
    const w = Math.min(ancho, t.length * h * 0.95 + h);
    this.quad(F.p3(u - w / 2, y - h * 0.3, v), F.p3(u + w / 2, y - h * 0.3, v), F.p3(u + w / 2, y + h * 1.3, v), F.p3(u - w / 2, y + h * 1.3, v), fondo, { luz: 0.15 });
    this.texto(F, t, u, y, v + 0.06, h, letra, w - h * 0.6, 0.45);
  }
}

// ---------- anillos (estadios) ----------
// El contorno tomado en n direcciones desde c: el punto más lejano de cada rayo.
export function radial(p, c, n) {
  const r = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, dx = Math.sin(a), dz = -Math.cos(a); // i = 0 al norte, creciendo hacia el oriente
    let m = 0;
    for (let k = 0; k < p.length; k++) {
      const ax = p[k][0] - c[0], az = p[k][1] - c[1], bx = p[(k + 1) % p.length][0] - c[0], bz = p[(k + 1) % p.length][1] - c[1], ex = bx - ax, ez = bz - az, den = dx * ez - dz * ex;
      if (Math.abs(den) < 1e-9) continue;
      const t = (ax * ez - az * ex) / den, s = (ax * dz - az * dx) / den;
      if (t > m && s >= -1e-6 && s <= 1 + 1e-6) m = t;
    }
    r.push([c[0] + dx * m, c[1] + dz * m]);
  }
  return r;
}
// Graderías entre el anillo de adentro (a la altura yIn) y el de afuera (yOut(a)), con muro por fuera y por dentro.
// accesos: rumbos (grados) donde queda una pasada a ras de suelo. color(a, f): asiento según rumbo y altura.
export function graderia(O, fuera, dentro_, { yIn = 1.2, yOut, color, muro, pintura = null, estMuro = VENTANAS, Hm = 4, accesos = [], luzAcceso = 3.6 }) {
  const n = fuera.length, lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const abierto = new Array(n).fill(false);
  for (const g of accesos) abierto[Math.round((g / 360) * n) % n] = true;
  let u = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, A = fuera[i], B = fuera[j], a = dentro_[i], b = dentro_[j], g = ((i + 0.5) / n) * 360, h = yOut(g), hi = yIn;
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]), pasa = abierto[i];
    const y0 = pasa ? luzAcceso : -O.pie;
    O.muro(A, B, y0, h + 1.1, pintura ? pintura(g) : muro, { est: estMuro, H: Hm, u0: u }); // pintura: color de afuera según el rumbo
    u += L;
    // los asientos en tres tramos de alto, para pintar anillos
    for (let k = 0; k < 3; k++) {
      const f0 = k / 3, f1 = (k + 1) / 3, p0 = lerp(a, A, f0), q0 = lerp(b, B, f0), p1 = lerp(a, A, f1), q1 = lerp(b, B, f1);
      let ya = hi + (h - hi) * f0, yb = hi + (h - hi) * f1;
      if (pasa) { ya = Math.max(ya, luzAcceso); yb = Math.max(yb, luzAcceso); }
      const l = Math.hypot(q1[0] - p1[0], q1[1] - p1[1]), pend = Math.hypot(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), yb - ya);
      O.quad([p0[0], ya, p0[1]], [q0[0], ya, q0[1]], [q1[0], yb, q1[1]], [p1[0], yb, p1[1]], color(g, k), { k: cod(ASIENTOS), L: l, uv: [[0, pend * k], [l, pend * k], [l, pend * (k + 1)], [0, pend * (k + 1)]] });
    }
    O.muro(a, b, pasa ? luzAcceso : -O.pie, pasa ? luzAcceso + 0.5 : hi, muro);
    if (pasa) { // las paredes de la pasada y su cielo
      for (const [p, q] of [[A, a], [B, b]]) O.muro(p, q, -O.pie, luzAcceso, muro);
    }
    // donde cambia la altura, se cierra el costado
    const k = (i + 1) % n, h2 = yOut((((k + 0.5) / n) * 360) % 360);
    if (Math.abs(h2 - h) > 0.3) O.quad([B[0], Math.min(h, h2), B[1]], [B[0], Math.max(h, h2), B[1]], [b[0], hi, b[1]], [b[0], hi - 0.01, b[1]], muro);
  }
  // Para chocar, cada tramo entre dos accesos es un volumen entero: así no quedan huecos donde caer y quedarse.
  const desde = abierto.indexOf(true);
  if (desde < 0) O.solidos.push({ p: fuera, hoyos: [dentro_], y: yOut(0) });
  else for (let i = 1, tramo = []; i <= n; i++) {
    const k = (desde + i) % n;
    if (!abierto[k]) { tramo.push(k); continue; }
    if (tramo.length) {
      const borde = [...tramo, (tramo[tramo.length - 1] + 1) % n];
      O.solidos.push({ p: [...borde.map((j) => fuera[j]), ...borde.reverse().map((j) => dentro_[j])], hoyos: [], y: Math.min(...tramo.map((j) => yOut(((j + 0.5) / n) * 360))) + 1 });
      tramo = [];
    }
  }
}
// Marquesina sobre las graderías entre los rumbos a0 y a1: techo delgado desde el borde de afuera hacia la cancha.
export function marquesina(O, fuera, dentro_, a0, a1, y, { cubre = 0.62, sube = 1.5, col, borde = col, postes = 3, colPoste = C.grisClaro, abajo = C.grisClaro }) {
  const n = fuera.length, va = (g) => (a0 <= a1 ? g >= a0 && g <= a1 : g >= a0 || g <= a1), lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  let k = 0, antes = false;
  for (let i = 0; i <= n; i++) {
    const x = i % n, j = (x + 1) % n, g = ((x + 0.5) / n) * 360, si = i < n && va(g);
    const A = lerp(fuera[x], dentro_[x], -0.04), B = lerp(fuera[j], dentro_[j], -0.04), a = lerp(fuera[x], dentro_[x], cubre), b = lerp(fuera[j], dentro_[j], cubre);
    if (si) {
      O.quad([A[0], y, A[1]], [B[0], y, B[1]], [b[0], y + sube, b[1]], [a[0], y + sube, a[1]], col);
      O.quad([A[0], y - 0.7, A[1]], [B[0], y - 0.7, B[1]], [b[0], y + sube - 0.25, b[1]], [a[0], y + sube - 0.25, a[1]], abajo);
      O.muro(a, b, y + sube - 0.3, y + sube + 0.15, borde); O.muro(A, B, y - 0.8, y + 0.15, borde);
      if (postes && k % postes === 0) { const p = lerp(fuera[x], dentro_[x], 0.02); O.vara([p[0], -O.pie, p[1]], [p[0], y + 3.5, p[1]], 0.35, colPoste); O.vara([p[0], y + 3.5, p[1]], [a[0], y + sube, a[1]], 0.14, colPoste, 3); }
      if (!antes) O.tri([A[0], y, A[1]], [a[0], y + sube, a[1]], [A[0], y - 0.7, A[1]], borde);
      k++;
    }
    antes = si;
  }
}
// Torre de luz: mástil que se afina y el panel de focos mirando hacia (hx, hz).
export function torreLuz(O, x, z, h, hx, hz, { col = C.grisClaro, ancho = 9, simple = false } = {}) {
  O.vara([x, -O.pie, z], [x, h, z], 0.9, col, simple ? 3 : 6, 0.45);
  const d = Math.hypot(hx - x, hz - z) || 1, nx = (hx - x) / d, nz = (hz - z) / d, tx = nz, tz = -nx;
  const P = (u, y, v) => [x + tx * u + nx * v, y, z + tz * u + nz * v];
  O.quad(P(-ancho / 2, h - 1.5, 0.6), P(ancho / 2, h - 1.5, 0.6), P(ancho / 2, h + 3.5, 1.6), P(-ancho / 2, h + 3.5, 1.6), C.gris);
  if (!simple) for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) {
    const u = -ancho / 2 + 0.45 + (i * (ancho - 0.9)) / 6, y = h - 1 + j * 1.5, v = 0.72 + (j * 1.5) * 0.2, w = (ancho - 0.9) / 6 - 0.35;
    O.quad(P(u, y, v), P(u + w, y, v), P(u + w, y + 1, v + 0.2), P(u, y + 1, v + 0.2), [0.75, 0.75, 0.68], { luz: 1.4 });
  }
}

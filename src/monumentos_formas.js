// Las formas de los monumentos y el mobiliario de plaza (datos en monumentos_datos.js). Todo sale en triángulos a un Molde:
// por vértice posición, normal, color (lineal), modo y cuatro números de animación. Ejes propios: x a lo ancho, y arriba,
// z hacia el frente. Nada copia una obra ni el parecido de una persona: son siluetas y formas genéricas.
import * as F from './monumentos_datos.js';
import { PASO, LISO, CHILE, GOTA, AGUA, LLAMA, REMOLINO, PANO, PAPEL, VIENTO } from './monumentos_datos.js';

const PIE = [0.30, 0.28, 0.245], PIE2 = [0.21, 0.19, 0.17], GRA = [0.17, 0.16, 0.155], GRA2 = [0.34, 0.31, 0.29], HORM = [0.36, 0.35, 0.33], HORM2 = [0.25, 0.245, 0.235];
const FIERRO = [0.028, 0.030, 0.033], GALV = [0.30, 0.31, 0.32], BLANCO = [0.66, 0.66, 0.63], NEGRO = [0.012, 0.012, 0.014], PLACA = [0.095, 0.062, 0.028], LETRA = [0.42, 0.33, 0.17];
const NARANJO = [0.75, 0.20, 0.008], AMARILLO = [0.78, 0.50, 0.01], ROJO = [0.45, 0.022, 0.018], AZUL = [0.012, 0.09, 0.40], VERDE = [0.012, 0.16, 0.055], GRIS = [0.22, 0.23, 0.24], HOJA = [0.035, 0.12, 0.018], HOJA2 = [0.075, 0.17, 0.025], TIERRA = [0.075, 0.048, 0.030];
const MATERIAL = [[0.040, 0.066, 0.050], [0.66, 0.64, 0.60], [0.24, 0.22, 0.20], [0.56, 0.55, 0.52]]; // bronce verdoso, mármol, piedra, pintada de blanco
const PINTURA = [[0.33, 0.30, 0.25], [0.23, 0.070, 0.022], [0.38, 0.37, 0.35], [0.50, 0.028, 0.018], [0.014, 0.085, 0.42], [0.80, 0.50, 0.008], [0.040, 0.066, 0.050]];
const FLOR = [[0.62, 0.02, 0.015], [0.85, 0.55, 0.01], [0.80, 0.78, 0.74], [0.25, 0.04, 0.36], [0.78, 0.12, 0.26], [0.88, 0.22, 0.01]];
const VIVOS = [[0.02, 0.30, 0.50], [0.75, 0.06, 0.05], [0.85, 0.52, 0.02], [0.05, 0.36, 0.12], [0.82, 0.80, 0.74], [0.80, 0.16, 0.34], [0.36, 0.05, 0.40], [0.85, 0.25, 0.01]];

// Un solo búfer que se reutiliza: armar una cosa no deja arreglos grandes tirados (la limpieza de memoria se notaba).
const BUF = new Float32Array(1 << 20);
export class Molde {
  constructor() { this.a = BUF; this.n = 0; this.marco(0, 0, 0, 0); this.placa = null; }
  marco(x, y, z, rumbo) { this.x = x; this.y = y; this.z = z; this.co = Math.cos(rumbo); this.si = Math.sin(rumbo); }
  w(p) { return [this.x + p[0] * this.co + p[2] * this.si, this.y + p[1], this.z - p[0] * this.si + p[2] * this.co]; }
  wn(n) { return [n[0] * this.co + n[2] * this.si, n[1], -n[0] * this.si + n[2] * this.co]; }
  v(p, n, c, modo = LISO, a0 = 0, a1 = 0, a2 = 0, a3 = 0) {
    const a = this.a, i = this.n; if (i + PASO > a.length) return;
    a[i] = p[0]; a[i + 1] = p[1]; a[i + 2] = p[2]; a[i + 3] = n[0]; a[i + 4] = n[1]; a[i + 5] = n[2]; a[i + 6] = c[0]; a[i + 7] = c[1]; a[i + 8] = c[2]; a[i + 9] = modo; a[i + 10] = a0; a[i + 11] = a1; a[i + 12] = a2; a[i + 13] = a3; this.n = i + PASO;
  }
  tri(a, b, c, col, modo = LISO, A = null, B = null, C = null) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1, N = this.wn([n[0] / l, n[1] / l, n[2] / l]);
    this.v(this.w(a), N, col, modo, ...(A || [])); this.v(this.w(b), N, col, modo, ...(B || [])); this.v(this.w(c), N, col, modo, ...(C || []));
  }
  quad(a, b, c, d, col, modo, A, B, C, D) { this.tri(a, b, c, col, modo, A, B, C); this.tri(a, c, d, col, modo, A, C, D); }
  // Caja apoyada en y0; `giro` en su propio eje. `w1, d1`: medidas arriba (para afinarla).
  caja(cx, y0, cz, w, h, d, col, giro = 0, w1 = w, d1 = d) {
    const co = Math.cos(giro), si = Math.sin(giro), P = (i, j, k) => { const x = (i * (k ? w1 : w)) / 2, z = (j * (k ? d1 : d)) / 2; return [cx + x * co + z * si, y0 + k * h, cz - x * si + z * co]; };
    const e = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
    for (let i = 0; i < 4; i++) { const [a, b] = e[i], [c, f] = e[(i + 1) % 4]; this.quad(P(a, b, 0), P(c, f, 0), P(c, f, 1), P(a, b, 1), col); }
    this.quad(P(-1, 1, 1), P(1, 1, 1), P(1, -1, 1), P(-1, -1, 1), col);
  }
  // Tubo entre dos puntos, de radio r0 a r1.
  tubo(p, q, r0, r1, n, col, tapa = true) {
    const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(...d) || 1, e = d.map((v) => v / l);
    const u0 = Math.abs(e[1]) < 0.9 ? [e[2], 0, -e[0]] : [1, 0, 0], lu = Math.hypot(...u0), u = u0.map((v) => v / lu), w = [e[1] * u[2] - e[2] * u[1], e[2] * u[0] - e[0] * u[2], e[0] * u[1] - e[1] * u[0]];
    const R = (i) => { const t = (i / n) * 6.2832, c = Math.cos(t), s = Math.sin(t); return [u[0] * c + w[0] * s, u[1] * c + w[1] * s, u[2] * c + w[2] * s]; };
    const at = (o, k, r) => [o[0] + k[0] * r, o[1] + k[1] * r, o[2] + k[2] * r];
    for (let i = 0; i < n; i++) {
      const a = R(i), b = R(i + 1), A = at(p, a, r0), B = at(p, b, r0), C = at(q, b, r1), D = at(q, a, r1), na = this.wn(a), nb = this.wn(b);
      this.v(this.w(A), na, col); this.v(this.w(B), nb, col); this.v(this.w(C), nb, col); this.v(this.w(A), na, col); this.v(this.w(C), nb, col); this.v(this.w(D), na, col);
      if (tapa && r1 > 0.012) this.tri(D, C, q, col);
    }
  }
  // Sólido por anillos [y, rx, rz, cx, cz]; `pliegue` ondula el radio (géneros), con `ondas` vueltas.
  loft(A, n, col, pliegue = 0, ondas = 7, desde = 0, hasta = 6.2832, tapa = true) {
    const P = (k, i) => { const [y, rx, rz, cx = 0, cz = 0] = A[k], t = desde + ((hasta - desde) * i) / n, m = 1 + pliegue * Math.sin(t * ondas) * (k === A.length - 1 ? 0.2 : 1); return [cx + Math.sin(t) * rx * m, y, cz + Math.cos(t) * rz * m]; };
    for (let k = 0; k + 1 < A.length; k++) for (let i = 0; i < n; i++) this.quad(P(k, i), P(k, i + 1), P(k + 1, i + 1), P(k + 1, i), col);
    if (tapa) { const q = A[A.length - 1], c = [q[3] || 0, q[0], q[4] || 0]; for (let i = 0; i < n; i++) this.tri(P(A.length - 1, i), P(A.length - 1, i + 1), c, col); }
  }
  bola(c, rx, ry, rz, n, m, col) {
    const P = (j, i) => { const a = -1.5708 + (3.1416 * j) / m, b = (6.2832 * i) / n, k = [Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b)]; return [[c[0] + k[0] * rx, c[1] + k[1] * ry, c[2] + k[2] * rz], k]; };
    const va = (p) => this.v(this.w(p[0]), this.wn(p[1]), col);
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = P(j, i), b = P(j, i + 1), d = P(j + 1, i + 1), e = P(j + 1, i); if (j) { va(a); va(b); va(d); } if (j < m - 1) { va(a); va(d); va(e); } }
  }
  // Barra delgada: dos tiras en cruz (para fierros de bicicletas y palitos).
  barra(p, q, g, col) {
    const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(...d) || 1;
    let u = Math.abs(d[1] / l) < 0.9 ? [d[2] / l, 0, -d[0] / l] : [1, 0, 0]; const lu = Math.hypot(...u) || 1; u = u.map((v) => (v / lu) * g / 2);
    const e = d.map((v) => v / l), w = [e[1] * u[2] - e[2] * u[1], e[2] * u[0] - e[0] * u[2], e[0] * u[1] - e[1] * u[0]];
    for (const k of [u, w]) this.quad([p[0] - k[0], p[1] - k[1], p[2] - k[2]], [p[0] + k[0], p[1] + k[1], p[2] + k[2]], [q[0] + k[0], q[1] + k[1], q[2] + k[2]], [q[0] - k[0], q[1] - k[1], q[2] - k[2]], col);
  }
  // Placa de bronce en la cara +z, con rayas que parecen letras; si la cosa tiene nombre, ahí se pone el letrero.
  chapa(y, z, w, h, nombre, nivel, cx = 0) {
    this.quad([cx - w / 2, y, z], [cx + w / 2, y, z], [cx + w / 2, y + h, z], [cx - w / 2, y + h, z], PLACA);
    if (nivel === 0) for (let i = 0; i < 3; i++) { const u = w * (0.36 - 0.06 * (i % 2)), v = y + h * (0.24 + 0.24 * i), g = h * 0.07; this.quad([cx - u, v, z + 0.004], [cx + u, v, z + 0.004], [cx + u, v + g, z + 0.004], [cx - u, v + g, z + 0.004], LETRA); }
    if (nombre && nivel === 0) this.placa = { p: this.w([cx, y + h / 2, z + 0.012]), n: this.wn([0, 0, 1]), w, h };
  }
}

// ---------- figuras ----------
const cabeza = (M, x, y, z, c, L) => { M.tubo([x, y - 0.17, z - 0.01], [x, y - 0.06, z], 0.055, 0.05, L ? 6 : 8, c, false); M.bola([x, y, z], 0.095, 0.12, 0.11, L ? 7 : 10, L ? 5 : 7, c); };
const brazo = (M, a, b, c, col, L) => { const n = L ? 5 : 7; M.tubo(a, b, 0.075, 0.06, n, col); M.tubo(b, c, 0.058, 0.04, n, col); if (!L) M.bola(c, 0.045, 0.055, 0.045, 6, 4, col); };
const piernas = (M, c, L, abre = 0.11) => { const n = L ? 5 : 8; for (const s of [-1, 1]) { M.tubo([s * abre, 0.06, s * 0.05], [s * 0.09, 0.5, s * 0.02], 0.07, 0.085, n, c, false); M.tubo([s * 0.09, 0.5, s * 0.02], [s * 0.09, 0.95, 0], 0.085, 0.11, n, c, false); M.caja(s * abre, 0, s * 0.05 + 0.05, 0.11, 0.08, 0.25, c); } };
const tronco = (M, c, L, y0 = 0.85) => M.loft([[y0, 0.18, 0.125], [y0 + 0.23, 0.17, 0.115], [y0 + 0.48, 0.235, 0.14], [y0 + 0.62, 0.235, 0.12], [y0 + 0.7, 0.07, 0.065]], L ? 8 : 14, c, 0.03, 5);

function figura(M, v, c, nivel) {
  const L = nivel > 0, n = L ? 10 : 18, osc = c.map((k) => k * 0.82);
  if (nivel === 2) { // de lejos: el cuerpo y la cabeza
    if (v === F.VIRGEN || v === F.FEMENINA || v === F.RELIGIOSO) M.loft([[0, 0.36, 0.34], [1.0, 0.2, 0.16], [1.5, 0.2, 0.12]], 6, c); else { M.caja(0, 0, 0, 0.28, 0.9, 0.2, c); M.caja(0, 0.85, 0, 0.42, 0.7, 0.28, c); }
    M.caja(0, 1.55, 0, 0.2, 0.25, 0.2, c); return;
  }
  if (v === F.CAPA) { // de pie con capa
    piernas(M, c, L); tronco(M, c, L); cabeza(M, 0, 1.69, 0.01, c, L);
    brazo(M, [-0.25, 1.42, 0], [-0.34, 1.13, 0.04], [-0.27, 0.92, 0.2], c, L); brazo(M, [0.25, 1.42, 0], [0.33, 1.14, 0], [0.34, 0.86, 0.03], c, L);
    M.loft([[0.3, 0.42, 0.34, 0, -0.04], [0.75, 0.36, 0.27, 0, -0.03], [1.2, 0.3, 0.19, 0, -0.01], [1.47, 0.27, 0.15]], n, osc, 0.11, 11, 1.75, 4.53, false);
  } else if (v === F.LIBRO) { // levita larga y un libro contra el pecho
    piernas(M, c, L, 0.1); M.loft([[0.48, 0.27, 0.2], [0.85, 0.2, 0.15], [1.05, 0.17, 0.12]], n, c, 0.08, 9, 0, 6.2832, false); tronco(M, c, L, 0.9); cabeza(M, 0, 1.73, 0.01, c, L);
    brazo(M, [-0.25, 1.46, 0], [-0.3, 1.16, 0.08], [-0.05, 1.22, 0.22], c, L); brazo(M, [0.25, 1.46, 0], [0.31, 1.16, -0.01], [0.3, 0.9, 0.05], c, L);
    M.caja(0.02, 1.14, 0.2, 0.22, 0.28, 0.07, osc, 0.25);
  } else if (v === F.SENTADO) {
    M.caja(0, 0, -0.08, 0.72, 0.52, 0.55, PIE2); M.caja(0, 0.52, -0.33, 0.72, 0.62, 0.1, PIE2);
    for (const s of [-1, 1]) { M.tubo([s * 0.11, 0.63, -0.1], [s * 0.14, 0.62, 0.32], 0.11, 0.085, L ? 6 : 9, c); M.tubo([s * 0.14, 0.62, 0.32], [s * 0.15, 0.06, 0.38], 0.08, 0.06, L ? 6 : 9, c, false); M.caja(s * 0.15, 0, 0.43, 0.11, 0.08, 0.24, c); }
    M.loft([[0.54, 0.22, 0.17, 0, -0.08], [0.78, 0.17, 0.12, 0, -0.12], [1.05, 0.23, 0.14, 0, -0.1], [1.18, 0.22, 0.12, 0, -0.09], [1.26, 0.07, 0.065, 0, -0.08]], L ? 8 : 14, c, 0.04, 5); cabeza(M, 0, 1.45, -0.05, c, L);
    for (const s of [-1, 1]) brazo(M, [s * 0.24, 1.14, -0.1], [s * 0.31, 0.86, -0.06], [s * 0.17, 0.73, 0.22], c, L);
  } else if (v === F.FEMENINA) {
    M.loft([[0, 0.4, 0.36], [0.35, 0.29, 0.25], [0.75, 0.2, 0.17], [1.08, 0.13, 0.1]], n, c, 0.13, 8, 0, 6.2832, false);
    M.loft([[1.05, 0.13, 0.1], [1.3, 0.19, 0.13], [1.45, 0.19, 0.1], [1.54, 0.06, 0.055]], L ? 8 : 14, c, 0.03, 5); cabeza(M, 0, 1.69, 0, c, L); M.bola([0, 1.72, -0.07], 0.1, 0.1, 0.09, 8, 5, osc);
    brazo(M, [-0.2, 1.43, 0], [-0.29, 1.19, 0.06], [-0.16, 1.02, 0.2], c, L); brazo(M, [0.2, 1.43, 0], [0.38, 1.4, 0.08], [0.45, 1.68, 0.12], c, L);
    M.loft([[0.25, 0.36, 0.33, 0, -0.06], [1.0, 0.2, 0.17, 0, -0.04], [1.45, 0.2, 0.12]], L ? 8 : 12, osc, 0.14, 9, 2.0, 4.28, false);
  } else if (v === F.VIRGEN) { // manto hasta el suelo, manos juntas
    M.loft([[0, 0.38, 0.33], [0.45, 0.28, 0.23], [0.95, 0.22, 0.17], [1.3, 0.25, 0.15], [1.47, 0.18, 0.12], [1.56, 0.07, 0.06]], n, c, 0.1, 8);
    cabeza(M, 0, 1.67, 0.03, c, L);
    M.loft([[0.4, 0.34, 0.3, 0, -0.06], [1.0, 0.27, 0.2, 0, -0.04], [1.4, 0.27, 0.16, 0, -0.02], [1.65, 0.16, 0.15, 0, -0.01], [1.8, 0.12, 0.12], [1.85, 0.02, 0.02]], L ? 10 : 16, osc, 0.07, 9, 0.85, 5.43, false);
    for (const s of [-1, 1]) brazo(M, [s * 0.2, 1.4, 0], [s * 0.24, 1.14, 0.12], [s * 0.025, 1.26, 0.24], c, L);
    if (!L) for (let i = 0; i < 9; i++) { const a = -1.9 + i * 0.475; M.bola([Math.sin(a) * 0.2, 1.72 + Math.cos(a) * 0.2, -0.04], 0.016, 0.016, 0.016, 5, 3, c); }
  } else { // religioso: hábito, capucha y una mano en alto
    M.loft([[0, 0.3, 0.27], [0.5, 0.22, 0.18], [0.98, 0.18, 0.13], [1.3, 0.24, 0.15], [1.46, 0.23, 0.12], [1.55, 0.07, 0.065]], n, c, 0.07, 9);
    cabeza(M, 0, 1.69, 0.01, c, L); M.bola([0, 1.5, -0.13], 0.15, 0.11, 0.09, 8, 5, osc); M.loft([[0.98, 0.195, 0.145], [1.03, 0.195, 0.145]], L ? 8 : 12, osc, 0, 1, 0, 6.2832, false); M.caja(0.07, 0.55, 0.16, 0.035, 0.46, 0.02, osc);
    brazo(M, [-0.23, 1.43, 0], [-0.31, 1.18, 0.05], [-0.2, 1.1, 0.27], c, L); brazo(M, [0.23, 1.43, 0], [0.35, 1.22, 0.1], [0.3, 1.5, 0.27], c, L);
    M.caja(-0.2, 1.08, 0.29, 0.16, 0.2, 0.06, osc, -0.2);
  }
}

function jinete(M, c, nivel) { // caballo con una mano levantada y jinete; largo propio unos 2,4 m
  const L = nivel > 0, n = L ? 7 : 12, m = L ? 5 : 8, osc = c.map((k) => k * 0.82);
  if (nivel === 2) { M.caja(0, 0.85, 0, 0.55, 0.65, 1.7, c); for (const z of [-0.65, 0.65]) M.caja(0, 0, z, 0.4, 0.9, 0.18, c); M.caja(0, 1.4, 0.85, 0.2, 0.75, 0.35, c); M.caja(0, 1.45, -0.1, 0.4, 0.95, 0.3, c); return; }
  M.tubo([0, 1.22, -0.62], [0, 1.2, 0], 0.34, 0.3, n, c, false); M.tubo([0, 1.2, 0], [0, 1.27, 0.55], 0.3, 0.34, n, c, false);
  M.bola([0, 1.22, -0.62], 0.34, 0.37, 0.34, n, m, c); M.bola([0, 1.27, 0.55], 0.32, 0.38, 0.3, n, m, c);
  M.tubo([0, 1.38, 0.62], [0, 1.98, 1.02], 0.23, 0.12, n, c); M.tubo([0, 2.03, 0.98], [0, 1.72, 1.36], 0.13, 0.07, m, c); M.bola([0, 1.72, 1.36], 0.07, 0.065, 0.08, 7, 4, c);
  for (const s of [-1, 1]) M.tubo([s * 0.07, 2.1, 0.98], [s * 0.1, 2.24, 0.96], 0.035, 0.005, 5, c, false);
  M.quad([0, 1.55, 0.6], [0, 2.14, 0.97], [0, 2.02, 0.82], [0, 1.5, 0.35], osc); // crin
  const pata = (p, q, r) => { M.tubo(p, q, 0.13, 0.065, m, c); M.tubo(q, r, 0.065, 0.045, m, c, false); M.tubo(r, [r[0], r[1] - 0.09, r[2] + 0.01], 0.055, 0.075, m, osc); };
  pata([-0.19, 1.12, 0.6], [-0.2, 0.58, 0.64], [-0.2, 0.09, 0.6]); pata([0.19, 1.12, 0.62], [0.2, 0.82, 1.0], [0.2, 0.45, 0.9]);
  for (const s of [-1, 1]) pata([s * 0.21, 1.15, -0.62], [s * 0.22, 0.6, -0.82 + s * 0.08], [s * 0.22, 0.09, -0.66 + s * 0.16]);
  M.tubo([0, 1.45, -0.9], [0, 1.3, -1.14], 0.07, 0.11, m, osc, false); M.tubo([0, 1.3, -1.14], [0, 0.7, -1.18], 0.11, 0.02, m, osc, false);
  M.loft([[1.5, 0.33, 0.42, 0, -0.04], [1.56, 0.2, 0.3, 0, -0.04]], n, osc); // montura y mandil
  M.loft([[1.55, 0.17, 0.13, 0, -0.05], [1.75, 0.16, 0.11, 0, -0.06], [1.98, 0.22, 0.14, 0, -0.04], [2.12, 0.22, 0.12, 0, -0.03], [2.2, 0.07, 0.065, 0, -0.02]], L ? 8 : 12, c, 0.03, 5); cabeza(M, 0, 2.37, 0, c, L);
  M.loft([[2.45, 0.11, 0.17], [2.53, 0.04, 0.14]], 8, c); // sombrero apuntado
  for (const s of [-1, 1]) { M.tubo([s * 0.14, 1.62, -0.05], [s * 0.4, 1.38, 0.22], 0.11, 0.085, m, c); M.tubo([s * 0.4, 1.38, 0.22], [s * 0.4, 0.88, 0.14], 0.085, 0.06, m, c); M.caja(s * 0.4, 0.82, 0.19, 0.11, 0.09, 0.24, osc); }
  brazo(M, [-0.24, 2.05, -0.03], [-0.34, 1.76, 0.1], [-0.12, 1.66, 0.36], c, L); brazo(M, [0.24, 2.05, -0.03], [0.42, 2.02, 0.28], [0.44, 2.3, 0.5], c, L);
  M.tubo([0.44, 2.3, 0.5], [0.47, 2.95, 0.72], 0.018, 0.006, 5, c, false); // sable en alto
  M.loft([[1.5, 0.26, 0.3, 0, -0.2], [1.95, 0.22, 0.17, 0, -0.08], [2.1, 0.22, 0.13, 0, -0.04]], L ? 6 : 10, osc, 0.12, 9, 2.1, 4.18, false); // capa
}

function pedestal(M, w, d, h, piedra, nombre, nivel) {
  const osc = piedra.map((k) => k * 0.8);
  M.caja(0, -0.5, 0, w + 0.4, 0.68, d + 0.4, osc);
  M.caja(0, 0.18, 0, w, h - 0.34, d, piedra, 0, w * 0.93, d * 0.93);
  M.caja(0, h - 0.16, 0, w + 0.12, 0.16, d + 0.12, piedra);
  M.chapa(h * 0.42, d / 2 * 0.985 + 0.015, Math.min(0.62, w * 0.7), Math.min(0.34, h * 0.25), nombre, nivel);
}

function escultura(M, o, nivel) {
  const forma = o.v % 16, c = PINTURA[o.v >> 4] || PINTURA[0], c2 = c.map((k) => k * 0.75), H = o.alto, L = nivel > 0, r = (k) => F.azar(o.x, o.z, k);
  M.caja(0, -0.4, 0, Math.min(2.4, H * 0.55), 0.56, Math.min(2.4, H * 0.55), HORM2);
  const y = 0.16, n = L ? 5 : 8;
  if (nivel === 2) { M.caja(0, y, 0, H * 0.22, H * 0.95, H * 0.16, c, r(1) * 3); M.caja(0, y + H * 0.55, 0, H * 0.4, H * 0.18, H * 0.14, c, r(1) * 3 + 0.7); return; }
  if (forma === 0) { // dos arcos entrelazados
    const k = L ? 9 : 18;
    for (const [R, giro, cx] of [[H * 0.42, 0.25, -H * 0.1], [H * 0.3, 1.75, H * 0.12]]) {
      const P = (i) => { const a = -0.55 + (i / k) * (Math.PI + 1.1); return [cx + Math.cos(a) * R * Math.cos(giro), y + R * 0.52 + Math.sin(a) * R * 1.35, Math.cos(a) * R * Math.sin(giro)]; };
      for (let i = 0; i < k; i++) M.tubo(P(i), P(i + 1), H * 0.055, H * 0.055, n, c, i === 0 || i === k - 1);
    }
  } else if (forma === 1) { // planos cruzados
    for (let i = 0; i < 3; i++) { const a = i * 1.05 + r(1) * 3, h = H * (1 - i * 0.18), w = H * (0.42 - i * 0.06); M.caja(Math.cos(a) * H * 0.06, y, Math.sin(a) * H * 0.06, w, h, H * 0.035, i === 1 ? c2 : c, a, w * (0.3 + r(2 + i) * 0.9)); }
  } else if (forma === 2) { // cubos girados en torre
    let h = y; for (let i = 0; i < 5; i++) { const l = H * (0.3 - i * 0.032); M.caja((r(i) - 0.5) * H * 0.08, h, (r(i + 9) - 0.5) * H * 0.08, l, l * 0.9, l, i % 2 ? c2 : c, i * 0.55 + r(1)); h += l * 0.9; }
  } else if (forma === 3) { // columna torcida
    const k = L ? 6 : 14; const P = (i, j) => { const a = (i / k) * 2.6 + j * 1.5708, R = H * 0.13 * (1 - (0.45 * i) / k); return [Math.sin(a) * R, y + (i / k) * H, Math.cos(a) * R]; };
    for (let i = 0; i < k; i++) for (let j = 0; j < 4; j++) M.quad(P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), j % 2 ? c2 : c);
    M.quad(P(k, 0), P(k, 1), P(k, 2), P(k, 3), c);
  } else if (forma === 4) { // esfera con su aro sobre un fuste
    M.tubo([0, y, 0], [0, y + H * 0.56, 0], H * 0.1, H * 0.045, n, c2); M.bola([0, y + H * 0.74, 0], H * 0.21, H * 0.21, H * 0.21, L ? 9 : 16, L ? 6 : 11, c);
    const k = L ? 10 : 20, P = (i) => { const a = (i / k) * 6.2832; return [Math.cos(a) * H * 0.31, y + H * 0.74 + Math.sin(a) * H * 0.12, Math.sin(a) * H * 0.28]; };
    for (let i = 0; i < k; i++) M.tubo(P(i), P(i + 1), H * 0.014, H * 0.014, 5, c2, false);
  } else if (forma === 5) { // tubos que se cruzan
    for (let i = 0; i < 6; i++) { const a = i * 1.047 + r(1), b = a + 2.3, R = H * 0.24, h = H * (0.7 + 0.3 * r(i + 2)); M.tubo([Math.sin(a) * R, y, Math.cos(a) * R], [Math.sin(b) * R * 0.9, y + h, Math.cos(b) * R * 0.9], H * 0.028, H * 0.022, n, i % 3 === 2 ? c2 : c); }
  } else if (forma === 6) { // bloque horadado: dos cuerpos irregulares unidos arriba y abajo
    const q = (k) => 1 + (r(k) - 0.5) * 0.45, m = L ? 6 : 9;
    for (const s of [-1, 1]) M.loft([[y, H * 0.14 * q(s + 3), H * 0.12 * q(4), s * H * 0.13], [y + H * 0.38, H * 0.085 * q(s + 5), H * 0.1 * q(6), s * H * 0.19], [y + H * 0.72, H * 0.1 * q(s + 7), H * 0.11 * q(8), s * H * 0.15], [y + H * 0.86, H * 0.08, H * 0.08, s * H * 0.08]], m, c, 0.06, 3);
    M.loft([[y + H * 0.72, H * 0.2, H * 0.11 * q(9), 0], [y + H * 0.9, H * 0.19 * q(10), H * 0.1, H * 0.02], [y + H, H * 0.07, H * 0.05, H * 0.04]], m, c, 0.08, 3); M.loft([[y, H * 0.26, H * 0.15], [y + H * 0.13, H * 0.17, H * 0.1]], m, c, 0.08, 3);
  } else { // cinta ondulada
    const k = L ? 9 : 22, P = (i, s) => { const t = i / k, a = t * 4.2 + r(1) * 6; return [Math.sin(a) * H * 0.22 + s * H * 0.14 * Math.cos(a * 0.7), y + t * H, Math.cos(a) * H * 0.1 + s * H * 0.14 * Math.sin(a * 0.7)]; };
    for (let i = 0; i < k; i++) M.quad(P(i, -1), P(i, 1), P(i + 1, 1), P(i + 1, -1), c);
  }
}

// ---------- animita ----------
function animita(M, o, nivel) {
  const r = (k) => F.azar(o.x, o.z, k), c = VIVOS[Math.floor(r(1) * 8)], t = VIVOS[(Math.floor(r(1) * 8) + 1 + Math.floor(r(2) * 6)) % 8], claro = c.map((k) => k * 0.6 + 0.25);
  const g = 0.85 + 0.3 * r(3), w = 0.56 * g, d = 0.46 * g, h = 0.40 * g, y0 = 0.22;
  M.caja(0, -0.3, 0, w + 0.22, y0 + 0.3, d + 0.2, HORM);
  if (nivel === 2) { M.caja(0, y0, 0, w, h, d, c); M.caja(0, y0 + h, 0, w + 0.1, 0.2, d + 0.1, t, 0, 0.05, d + 0.1); return; }
  M.caja(0, y0, 0, w, h, d, c);
  // techo a dos aguas, con la cumbrera de adelante hacia atrás
  const e = 0.07, H = 0.24 * g, Y = y0 + h, A = w / 2 + e, B = d / 2 + e;
  M.quad([-A, Y, B], [0, Y + H, B], [0, Y + H, -B], [-A, Y, -B], t); M.quad([A, Y, -B], [0, Y + H, -B], [0, Y + H, B], [A, Y, B], t);
  for (const s of [-1, 1]) M.tri([-w / 2, Y, (s * d) / 2], [w / 2, Y, (s * d) / 2], [0, Y + H * 0.86, (s * d) / 2], claro);
  M.caja(0, Y + H - 0.01, B - 0.06, 0.025, 0.17, 0.025, BLANCO); M.caja(0, Y + H + 0.09, B - 0.06, 0.09, 0.025, 0.025, BLANCO);
  const z = d / 2 + 0.004; // puertita en arco, oscura, y su marco
  const arco = (a, hh, col, zz) => { M.quad([-a, y0 + 0.02, zz], [a, y0 + 0.02, zz], [a, y0 + hh, zz], [-a, y0 + hh, zz], col); for (let i = 0; i < 6; i++) { const p = (k) => [Math.cos((k / 6) * Math.PI) * a, y0 + hh + Math.sin((k / 6) * Math.PI) * a * 0.8, zz]; M.tri([0, y0 + hh, zz], p(i), p(i + 1), col); } };
  arco(0.14 * g, 0.2 * g, claro, z); arco(0.11 * g, 0.19 * g, [0.03, 0.018, 0.012], z + 0.003);
  if (nivel === 0) { M.caja(0, y0 + 0.06, z + 0.02, 0.03, 0.17, 0.02, [0.55, 0.45, 0.2]); M.caja(0, y0 + 0.17, z + 0.02, 0.09, 0.028, 0.02, [0.55, 0.45, 0.2]); }
  // velas en la repisa
  const nv = nivel ? 3 : 4 + Math.floor(r(4) * 4);
  for (let i = 0; i < nv; i++) {
    const x = (i / (nv - 1) - 0.5) * (w + 0.1) + (r(10 + i) - 0.5) * 0.03, zz = d / 2 + 0.06 + (r(20 + i) - 0.5) * 0.04, hv = 0.06 + 0.08 * r(30 + i);
    M.tubo([x, y0, zz], [x, y0 + hv, zz], 0.017, 0.017, 5, r(40 + i) < 0.7 ? [0.72, 0.70, 0.60] : [0.6, 0.04, 0.03]);
    const Yf = y0 + hv + 0.004, f = [1.0, 0.45, 0.03], ph = [r(50 + i) * 6.28];
    M.tri([x - 0.012, Yf, zz], [x + 0.012, Yf, zz], [x, Yf + 0.045, zz], f, LLAMA, [0, ...ph], [0, ...ph], [1, ...ph]); M.tri([x, Yf, zz - 0.012], [x, Yf, zz + 0.012], [x, Yf + 0.045, zz], f, LLAMA, [0, ...ph], [0, ...ph], [1, ...ph]);
  }
  // tarros con flores a los lados
  for (const s of [-1, 1]) {
    const x = s * (w / 2 + 0.06), zz = d / 2 - 0.02;
    M.tubo([x, y0, zz], [x, y0 + 0.11, zz], 0.04, 0.05, 6, s < 0 ? GALV : [0.05, 0.12, 0.3]);
    ramo(M, x, y0 + 0.17, zz, 0.085, nivel ? 5 : 11, o, s);
  }
  if (nivel === 0) { // remolinos y banderitas
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, x = s * (w / 2 + 0.2), alto = 0.62 + 0.2 * r(60 + i), zz = -0.05 + 0.1 * r(62 + i);
      M.barra([x, -0.05, zz], [x, alto, zz], 0.012, GALV);
      const C = M.w([x, alto, zz + 0.02]), dir = M.wn([1, 0, 0]);
      for (let k = 0; k < 4; k++) { const a = k * 1.5708, col = VIVOS[(k * 2 + i * 3 + Math.floor(r(64) * 8)) % 8], v = (du, dv) => M.v(C, M.wn([0, 0, 1]), col, REMOLINO, du, dv, dir[0], dir[2]); v(0, 0); v(Math.cos(a) * 0.11, Math.sin(a) * 0.11); v(Math.cos(a + 1.1) * 0.075, Math.sin(a + 1.1) * 0.075); }
    }
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * w * 0.55, alto = Y + H + 0.14 + 0.08 * r(70 + i), zz = -d / 2 - 0.04, col = i === 1 ? [0.75, 0.05, 0.04] : VIVOS[Math.floor(r(73 + i) * 8)];
      M.barra([x, y0, zz], [x, alto, zz], 0.01, GALV); paño(M, [x, alto, zz], 0.16, 0.1, 3, 1, col, PAPEL, r(76 + i) * 6);
    }
  }
}
function ramo(M, x, y, z, R, n, o, k) {
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, q = R * Math.sqrt((i + 0.5) / n), px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q, py = y + 0.05 * F.azar(o.x, o.z, 90 + i + k) - q * 0.25;
    const col = FLOR[Math.floor(F.azar(o.x + i, o.z, k + 5) * 6)], e = 0.032;
    M.tri([px - e, py, pz - e], [px + e, py, pz - e], [px, py + 0.012, pz + e], col); M.tri([px - e, py, pz + e * 0.6], [px + e, py, pz + e * 0.6], [px, py + 0.014, pz - e], col);
    M.tri([px - e * 0.5, py - 0.05, pz], [px + e * 0.5, py - 0.05, pz], [px, py - 0.005, pz], HOJA);
  }
}

// Paño que flamea desde (x, y, z) hacia donde va el viento: y es su orilla de arriba. u, v van en la animación.
function paño(M, p, w, h, nu, nv, col, modo, fase) {
  const C = M.w(p), N = [-VIENTO[1], 0, VIENTO[0]];
  const va = (i, j) => { const u = i / nu, v = j / nv; M.v([C[0] + VIENTO[0] * w * u, C[1] - h * (1 - v), C[2] + VIENTO[1] * w * u], N, col, modo, u, v, fase, w); };
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { va(i, j); va(i + 1, j); va(i + 1, j + 1); va(i, j); va(i + 1, j + 1); va(i, j + 1); }
}

function mastil(M, o, nivel, liviano) {
  const H = o.alto, w = Math.max(1.5, Math.min(3.9, H * 0.27)), h = (w * 2) / 3, n = nivel === 0 ? 8 : 5;
  if (nivel === 0) M.caja(0, -0.3, 0, 0.55, 0.5, 0.55, HORM);
  M.tubo([0, 0, 0], [0, H, 0], 0.085, 0.045, n, nivel === 2 ? GRIS : [0.5, 0.51, 0.52]);
  if (nivel < 2) M.bola([0, H + 0.06, 0], 0.08, 0.08, 0.08, 6, 4, [0.55, 0.42, 0.12]);
  const col = [[0.8, 0.8, 0.78], AZUL, VERDE, [0.75, 0.75, 0.72], ROJO][o.v];
  paño(M, [VIENTO[0] * 0.07, H - 0.08, VIENTO[1] * 0.07], w, h, nivel === 0 ? (liviano ? 8 : 14) : nivel === 1 ? 6 : 3, nivel === 0 ? (liviano ? 4 : 8) : 2, col, o.v === F.BANDERA_CHILE ? CHILE : PANO, F.azar(o.x, o.z, 2) * 6);
}

// ---------- pileta ----------
function gotas(M, x, y, z, n, vy, abre, semilla, col = [0.62, 0.72, 0.78]) {
  for (let i = 0; i < n; i++) {
    const a = F.azar(semilla, i, 1) * 6.2832, q = abre * (0.75 + 0.25 * F.azar(semilla, i, 2)), v = vy * (0.93 + 0.07 * F.azar(semilla, i, 3)), fase = (i + F.azar(semilla, i, 4) * 0.5) / n, e = 0.035;
    const C = M.w([x, y, z]), an = [Math.cos(a) * q, v, Math.sin(a) * q, fase], va = (dx, dy, dz) => M.v([C[0] + dx, C[1] + dy, C[2] + dz], [0, 1, 0], col, GOTA, ...an);
    va(-e, 0, 0); va(e, 0, 0); va(0, e * 3.5, 0); va(0, 0, -e); va(0, 0, e); va(0, e * 3.5, 0);
  }
}
function pileta(M, o, nivel, liviano, poligono) {
  let P = []; const R = o.e / 10;
  if (o.p) for (let i = 0; i < o.p.length; i += 2) P.push([o.p[i], o.p[i + 1]]);
  else { const cuad = o.v & 2, n = cuad ? 4 : nivel === 0 ? (liviano ? 16 : 24) : 12, f = cuad ? 1.2 : 1; for (let i = 0; i < n; i++) { const a = ((i + (cuad ? 0.5 : 0)) / n) * 6.2832; P.push([Math.sin(a) * R * f, Math.cos(a) * R * f]); } }
  let area = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; area += a[0] * b[1] - b[0] * a[1]; }
  if (area < 0) P.reverse(); // en sentido antihorario en (x, z)
  const n = P.length, ancho = Math.min(0.32, R * 0.18);
  const Q = P.map((p, i) => { // contorno de adentro: cada vértice corrido por la bisectriz
    const a = P[(i + n - 1) % n], b = P[(i + 1) % n], n1 = [-(p[1] - a[1]), p[0] - a[0]], n2 = [-(b[1] - p[1]), b[0] - p[0]], l1 = Math.hypot(...n1) || 1, l2 = Math.hypot(...n2) || 1;
    let x = n1[0] / l1 + n2[0] / l2, z = n1[1] / l1 + n2[1] / l2; const l = Math.hypot(x, z) || 1, k = ancho / Math.max(0.5, l / 2); x /= l; z /= l; return [p[0] + x * k, p[1] + z * k];
  });
  const piedra = o.v & 4 ? PIE : HORM, canto = 0.48, agua = 0.34, hondo = -(o.hondo || 0.4);
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n], c = Q[(i + 1) % n], d = Q[i];
    M.quad([b[0], hondo, b[1]], [a[0], hondo, a[1]], [a[0], canto, a[1]], [b[0], canto, b[1]], piedra);
    M.quad([a[0], canto, a[1]], [d[0], canto, d[1]], [c[0], canto, c[1]], [b[0], canto, b[1]], piedra.map((k) => k * 1.12));
    if (nivel < 2) M.quad([d[0], agua - 0.1, d[1]], [c[0], agua - 0.1, c[1]], [c[0], canto, c[1]], [d[0], canto, d[1]], piedra.map((k) => k * 0.7));
  }
  const col = [0.035, 0.11, 0.125];
  for (const t of poligono(Q)) M.tri([Q[t[0]][0], agua, Q[t[0]][1]], [Q[t[1]][0], agua, Q[t[1]][1]], [Q[t[2]][0], agua, Q[t[2]][1]], col, AGUA);
  if (nivel === 2) return;
  let cx = 0, cz = 0; for (const p of Q) { cx += p[0] / n; cz += p[1] / n; }
  let libre = 1e9; for (let i = 0; i < n; i++) { const a = Q[i], b = Q[(i + 1) % n], ex = b[0] - a[0], ez = b[1] - a[1], t = Math.max(0, Math.min(1, ((cx - a[0]) * ex + (cz - a[1]) * ez) / (ex * ex + ez * ez || 1))); libre = Math.min(libre, Math.hypot(cx - a[0] - ex * t, cz - a[1] - ez * t)); }
  const k = (nivel === 0 ? 1 : 0.3) * (liviano ? 0.5 : 1), s = o.x * 7 + o.z, alta = (o.v & 1) && libre > 1;
  if (alta) { // taza alta al centro
    const h = Math.min(1.9, 0.6 + libre * 0.4), rt = Math.min(1.3, libre * 0.42), m = nivel === 0 ? 14 : 8;
    M.loft([[0, 0.34, 0.34, cx, cz], [agua + 0.1, 0.34, 0.34, cx, cz], [agua + 0.2, 0.17, 0.17, cx, cz], [h - 0.2, 0.13, 0.13, cx, cz], [h - 0.02, rt * 0.55, rt * 0.55, cx, cz], [h + 0.14, rt, rt, cx, cz], [h + 0.16, rt * 0.86, rt * 0.86, cx, cz]], m, piedra, 0, 1, 0, 6.2832, false);
    for (let i = 0; i < m; i++) { const a = (i / m) * 6.2832, b = ((i + 1) / m) * 6.2832, q = (t) => [cx + Math.sin(t) * rt * 0.86, h + 0.12, cz + Math.cos(t) * rt * 0.86]; M.tri([cx, h + 0.12, cz], q(a), q(b), col, AGUA); }
    M.tubo([cx, h, cz], [cx, h + 0.45, cz], 0.07, 0.04, 6, piedra);
    gotas(M, cx, h + 0.45, cz, Math.round(100 * k), 3.1, 0.35, s);
    for (let i = 0; i < 8; i++) { const a = i * 0.7854; gotas(M, cx + Math.sin(a) * rt * 0.95, h + 0.16, cz + Math.cos(a) * rt * 0.95, Math.round(8 * k), 0.2, 0.25, s + i, [0.55, 0.66, 0.72]); }
  } else {
    const fuerte = Math.min(6.2, 2.6 + libre * 0.7);
    gotas(M, cx, agua, cz, Math.round(140 * k), fuerte, Math.min(0.5, libre * 0.2), s);
    const m = Math.min(10, Math.max(4, Math.round(libre * 2)));
    if (libre > 0.9) for (let i = 0; i < m; i++) { const a = (i / m) * 6.2832; gotas(M, cx + Math.sin(a) * libre * 0.72, agua, cz + Math.cos(a) * libre * 0.72, Math.round(14 * k), 2.3 + libre * 0.15, libre * 0.1, s + 3 + i); }
  }
}

// ---------- bicicletas ----------
function bici(M, x, color, nivel, publica) {
  const R = 0.33, Y = 0.34, W = [-0.52, 0.52];
  if (nivel === 1) { for (const z of W) M.quad([x, Y - R, z - R * 0.8], [x, Y - R, z + R * 0.8], [x, Y + R * 0.7, z + R * 0.8], [x, Y + R * 0.7, z - R * 0.8], NEGRO); M.barra([x, 0.55, -0.5], [x, 0.62, 0.45], 0.09, color); M.barra([x, 0.4, 0], [x, 0.9, -0.2], 0.05, color); return; }
  // en las estaciones hay hasta 20 juntas: cuadro de tiras planas y ruedas de menos lados
  const tira = (p, q, g) => { const dy = q[1] - p[1], dz = q[2] - p[2], l = Math.hypot(dy, dz) || 1, a = (-dz / l) * g * 0.5, b = (dy / l) * g * 0.5; M.quad([x, p[1] - a, p[2] - b], [x, p[1] + a, p[2] + b], [x, q[1] + a, q[2] + b], [x, q[1] - a, q[2] - b], color); };
  for (const z of W) {
    const k = publica === 1 ? 7 : 10, p = (i, r) => { const a = (i / k) * 6.2832; return [x, Y + Math.sin(a) * r, z + Math.cos(a) * r]; };
    for (let i = 0; i < k; i++) M.quad(p(i, R), p(i + 1, R), p(i + 1, R - 0.055), p(i, R - 0.055), publica === 2 ? BLANCO : NEGRO);
  }
  const eje = [x, 0.32, -0.08], asiento = [x, 0.78, -0.22], cuello = [x, 0.78, 0.34], g = publica === 1 ? 0.055 : 0.032;
  if (publica === 1) {
    for (const [p, q] of [[[x, Y, -0.52], eje], [[x, Y, -0.52], asiento], [eje, asiento], [eje, cuello], [[x, 0.5, -0.14], cuello], [cuello, [x, Y, 0.52]], [cuello, [x, 0.98, 0.3]]]) tira(p, q, 0.06);
    M.quad([x - 0.24, 0.98, 0.26], [x + 0.24, 0.98, 0.26], [x + 0.24, 1.01, 0.3], [x - 0.24, 1.01, 0.3], NEGRO);
    M.quad([x - 0.05, 0.84, -0.38], [x + 0.05, 0.84, -0.38], [x + 0.05, 0.84, -0.12], [x - 0.05, 0.84, -0.12], NEGRO); M.caja(x, 0.64, 0.56, 0.3, 0.17, 0.22, GRIS);
    return;
  }
  M.barra([x, Y, -0.52], eje, g * 0.7, color); M.barra([x, Y, -0.52], asiento, g * 0.7, color); M.barra(eje, asiento, g, color); M.barra(eje, cuello, g * 1.2, color);
  M.barra(asiento, cuello, g, color); M.barra(cuello, [x, Y, 0.52], g * 0.8, color); M.barra(cuello, [x, 0.98, 0.3], 0.028, publica === 2 ? BLANCO : GRIS);
  M.barra([x - 0.24, 0.99, 0.28], [x + 0.24, 0.99, 0.28], 0.032, publica === 2 ? BLANCO : NEGRO);
  M.caja(x, 0.83, -0.25, 0.1, 0.05, 0.26, publica === 2 ? BLANCO : NEGRO); M.barra(asiento, [x, 0.85, -0.24], 0.025, GRIS);
}
function estacion(M, o, nivel) {
  const n = o.e, x0 = -((n - 1) * 0.75) / 2, hx = (n * 0.75) / 2 + 0.7;
  if (nivel === 2) { M.caja(0, 0.1, 0, n * 0.75, 0.75, 1.3, [0.5, 0.17, 0.02]); M.caja(hx - 0.2, 0, 0, 0.45, 2.1, 0.14, GRIS); return; }
  M.caja(0, -0.15, 0.55, n * 0.75, 0.21, 0.2, GRIS);
  for (let i = 0; i < n; i++) {
    const x = x0 + i * 0.75;
    M.caja(x + 0.14, 0, 0.68, 0.09, 0.78, 0.14, GRIS); if (!nivel) M.quad([x + 0.09, 0.66, 0.607], [x + 0.19, 0.66, 0.607], [x + 0.19, 0.76, 0.607], [x + 0.09, 0.76, 0.607], NARANJO);
    if (F.azar(o.x, o.z, 30 + i) < 0.68) bici(M, x, NARANJO, nivel, 1);
  }
  M.caja(hx - 0.2, 0, 0, 0.46, 1.5, 0.14, GRIS); M.caja(hx - 0.2, 1.5, 0, 0.46, 0.6, 0.14, NARANJO);
  for (const s of [1, -1]) M.quad([hx - 0.2 - s * 0.16, 0.9, s * 0.072], [hx - 0.2 + s * 0.16, 0.9, s * 0.072], [hx - 0.2 + s * 0.16, 1.36, s * 0.072], [hx - 0.2 - s * 0.16, 1.36, s * 0.072], BLANCO);
}

// ---------- el resto ----------
function puntoLimpio(M, o, nivel) {
  const tipos = [1, 2, 4, 8].filter((b) => o.v & b), n = o.e, x0 = -((n - 1) * 1.44) / 2;
  for (let i = 0; i < n; i++) {
    const x = x0 + i * 1.44, t = tipos[i % tipos.length] || 1, c = t === 1 ? VERDE : t === 2 ? AZUL : t === 4 ? AMARILLO : GRIS;
    if (t === 1) { // campana para vidrio
      const m = nivel === 2 ? 6 : nivel ? 8 : 14;
      M.loft([[-0.1, 0.55, 0.55, x], [0.2, 0.62, 0.62, x], [0.95, 0.62, 0.62, x], [1.35, 0.46, 0.46, x], [1.55, 0.18, 0.18, x], [1.62, 0.1, 0.1, x]], m, c);
      if (nivel === 0) { M.tubo([x, 1.6, 0], [x, 1.74, 0], 0.05, 0.05, 6, FIERRO); for (const s of [-1, 1]) { M.bola([x, 1.02, s * 0.62], 0.13, 0.13, 0.035, 10, 4, NEGRO); M.caja(x, 0.55, s * 0.625, 0.34, 0.24, 0.01, BLANCO); } M.loft([[0.2, 0.635, 0.635, x], [0.3, 0.635, 0.635, x]], m, c.map((v) => v * 0.55), 0, 1, 0, 6.2832, false); }
    } else {
      M.caja(x, 0.12, 0, 1.2, 1.12, 0.95, c, 0, 1.28, 1.02);
      if (nivel === 2) continue;
      M.caja(x, 1.24, 0, 1.32, 0.12, 1.06, c.map((v) => v * 0.7), 0, 1.2, 0.9); for (const s of [-0.5, 0.5]) M.caja(x + s, 0, 0.3, 0.1, 0.13, 0.1, NEGRO);
      M.quad([x - 0.32, 0.96, 0.515], [x + 0.32, 0.96, 0.515], [x + 0.32, 1.1, 0.517], [x - 0.32, 1.1, 0.517], NEGRO);
      M.quad([x - 0.22, 0.45, 0.502], [x + 0.22, 0.45, 0.502], [x + 0.22, 0.78, 0.51], [x - 0.22, 0.78, 0.51], BLANCO);
    }
  }
}
// Letras S, O, S con barras blancas sobre una cara.
function sos(M, y, z, s) {
  const g = 0.028 , raya = (x0, y0, x1, y1) => M.quad([s * x0, y + y0, z], [s * x1, y + y0, z], [s * x1, y + y1, z], [s * x0, y + y1, z], [0.8, 0.8, 0.8]);
  for (const cx of [-0.15, 0.15]) { raya(cx - 0.05, 0.08, cx + 0.05, 0.08 + g); raya(cx - 0.05, -0.014, cx + 0.05, 0.014); raya(cx - 0.05, -0.108, cx + 0.05, -0.08); raya(cx - 0.05, 0, cx - 0.05 + g, 0.09); raya(cx + 0.05 - g, -0.09, cx + 0.05, 0); }
  raya(-0.052, 0.08, 0.052, 0.108); raya(-0.052, -0.108, 0.052, -0.08); raya(-0.052, -0.09, -0.052 + g, 0.09); raya(0.052 - g, -0.09, 0.052, 0.09);
}
function telefono(M, o, nivel) {
  M.tubo([0, -0.2, 0], [0, 2.35, 0], 0.06, 0.055, nivel ? 5 : 8, NARANJO);
  if (nivel === 2) { M.caja(0, 2.3, 0, 0.55, 0.35, 0.08, AZUL); return; }
  M.caja(0, 0.95, 0.06, 0.36, 0.5, 0.22, NARANJO); M.caja(0, 1.45, 0.06, 0.4, 0.05, 0.28, NARANJO);
  M.caja(0, 1.04, 0.172, 0.24, 0.3, 0.02, GRIS); M.caja(0, 1.22, 0.186, 0.12, 0.07, 0.01, NEGRO);
  M.caja(0, 2.25, 0, 0.58, 0.4, 0.06, AZUL);
  if (nivel === 0) { sos(M, 2.45, 0.032, 1); sos(M, 2.45, -0.032, -1); }
}
function flores(M, o, nivel, poligono, y) {
  let P = []; const R = o.e / 10;
  if (o.p) for (let i = 0; i < o.p.length; i += 2) P.push([o.p[i], o.p[i + 1]]);
  else for (let i = 0; i < 10; i++) P.push([Math.sin(i * 0.6283) * R, Math.cos(i * 0.6283) * R]);
  // la tierra, en triángulos chicos para que siga el suelo
  const pila = poligono(P).map((t) => t.map((i) => P[i])), lado = nivel ? 5 : 2.2;
  for (let n = 0; pila.length && n < 500; n++) {
    const T = pila.pop(), l = T.map((p, i) => Math.hypot(T[(i + 1) % 3][0] - p[0], T[(i + 1) % 3][1] - p[1])), k = l.indexOf(Math.max(...l));
    if (l[k] > lado && n < 250) { const p = T[k], q = T[(k + 1) % 3], r = T[(k + 2) % 3], h = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; pila.push([p, h, r], [h, q, r]); continue; }
    const [a, b, c] = T.map((p) => [p[0], y(p[0], p[1]) + 0.07, p[1]]); M.tri(a, b, c, nivel === 2 ? HOJA2 : TIERRA);
  }
  if (nivel === 2) return;
  const x0 = Math.min(...P.map((p) => p[0])), x1 = Math.max(...P.map((p) => p[0])), z0 = Math.min(...P.map((p) => p[1])), z1 = Math.max(...P.map((p) => p[1]));
  const en = (x, z) => P.reduce((s, a, i) => { const b = P[(i + 1) % P.length]; return (a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0] ? !s : s; }, false);
  const paso = Math.max(nivel ? 1.1 : 0.36, Math.sqrt(((x1 - x0) * (z1 - z0)) / (nivel ? 40 : 180))), uno = Math.floor(F.azar(o.x, o.z, 4) * 6);
  let k = 0;
  for (let x = x0 + paso / 2; x < x1; x += paso) for (let z = z0 + paso / 2; z < z1; z += paso, k++) {
    const px = x + (F.azar(o.x, k, 1) - 0.5) * paso * 0.7, pz = z + (F.azar(o.z, k, 2) - 0.5) * paso * 0.7;
    if (!en(px, pz)) continue;
    const g = y(px, pz) + 0.07, h = 0.14 + 0.12 * F.azar(o.x, k, 3), e = Math.min(0.26, paso * 0.45), col = FLOR[F.azar(o.z, k, 4) < 0.75 ? uno : (uno + 2) % 6];
    M.tri([px - e * 0.6, g, pz], [px + e * 0.6, g, pz], [px, g + h * 0.8, pz], HOJA); M.tri([px, g, pz - e * 0.6], [px, g, pz + e * 0.6], [px, g + h * 0.8, pz], HOJA2);
    for (const [dx, dz, dy] of nivel ? [[0, 0, 0]] : [[0, 0, 0], [e * 0.55, e * 0.3, -0.04], [-e * 0.4, -e * 0.5, -0.03]]) { const X = px + dx, Z = pz + dz, Y = g + h + dy, r = nivel ? e * 0.8 : 0.095; M.tri([X - r, Y, Z - r * 0.6], [X + r, Y, Z - r * 0.6], [X, Y + 0.03, Z + r], col); if (!nivel) M.tri([X - r, Y + 0.02, Z + r * 0.5], [X, Y + 0.02, Z - r], [X + r, Y + 0.02, Z + r * 0.5], col); }
  }
}
function avion(M, o, nivel) {
  const L = nivel > 0, n = nivel === 2 ? 5 : L ? 7 : 12, v = o.v;
  const [largo, env, r, y] = v === 2 ? [17, 17, 1.25, 2.5] : v === 1 ? [12, 8, 0.62, 1.8] : [8.5, 10.5, 0.55, 1.6];
  const c = v === 2 ? [0.46, 0.47, 0.48] : v === 1 ? [0.24, 0.26, 0.29] : F.azar(o.x, o.z, 1) < 0.5 ? [0.06, 0.11, 0.05] : [0.55, 0.56, 0.55], c2 = c.map((k) => k * 0.8);
  const z0 = -largo / 2, z1 = largo / 2, T = (a, b, ra, rb) => M.tubo([0, y, a], [0, y, b], ra, rb, n, c, false);
  T(z0, z0 + largo * 0.35, r * 0.25, r); T(z0 + largo * 0.35, z1 - largo * 0.18, r, r); T(z1 - largo * 0.18, z1, r, v === 1 ? r * 0.12 : r * 0.55);
  if (v !== 1) M.bola([0, y, z1], r * 0.55, r * 0.55, r * 0.5, n, 5, c2);
  M.bola([0, y + r * 0.82, z1 - largo * 0.3], r * 0.48, r * 0.42, largo * 0.1, n, 5, [0.06, 0.1, 0.14]);
  const ala = (s, yy, zr, cr, env2, zp, cp, sube) => { const a = [s * r * 0.6, yy, zr], b = [s * env2, yy + sube, zp], d = [s * env2, yy + sube, zp - cp], e = [s * r * 0.6, yy, zr - cr], g = 0.09; const up = (p) => [p[0], p[1] + g, p[2]]; M.quad(up(a), up(b), up(d), up(e), c); M.quad(e, d, b, a, c2); M.quad(a, b, up(b), up(a), c2); M.quad(d, e, up(e), up(d), c2); M.quad(b, d, up(d), up(b), c2); };
  const za = v === 2 ? 2 : v === 1 ? -0.3 : 1.2, ya = v === 2 ? y + r * 0.7 : y - r * 0.3;
  for (const s of [-1, 1]) {
    ala(s, ya, za, largo * (v === 1 ? 0.33 : 0.17), env / 2, za - (v === 1 ? largo * 0.27 : largo * 0.04), largo * (v === 1 ? 0.08 : 0.09), v === 2 ? 0.1 : 0.35);
    ala(s, y + (v === 2 ? r * 0.5 : 0.1), z0 + largo * 0.15, largo * 0.11, env * 0.19, z0 + largo * 0.08, largo * 0.05, 0.05);
  }
  M.quad([0, y + r * 0.5, z0 + largo * 0.22], [0, y + r * 0.5, z0 + 0.1], [0, y + r + largo * 0.17, z0 - largo * 0.02], [0, y + r + largo * 0.17, z0 + largo * 0.07], c);
  if (v !== 1) for (const x of v === 2 ? [-3.6, 3.6] : [0]) { // hélices
    const zz = x ? za + 0.9 : z1 + r * 0.5, yy = x ? ya : y;
    if (x) M.tubo([x, yy, za - 1.8], [x, yy, zz - 0.1], 0.45, 0.52, n, c2);
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4, R = v === 2 ? 1.6 : 1.3; M.barra([x, yy, zz], [x + Math.sin(a) * R, yy + Math.cos(a) * R, zz], 0.14, NEGRO); }
    M.bola([x, yy, zz], 0.17, 0.17, 0.3, 7, 4, GALV);
  }
  for (const [x, z] of [[-env * 0.14, za - 0.6], [env * 0.14, za - 0.6], [0, z1 - largo * 0.2]]) { M.barra([x * 0.5, y - r * 0.6, z], [x, 0.32, z], 0.13, GALV); M.tubo([x - 0.12, 0.3, z], [x + 0.12, 0.3, z], 0.3, 0.3, L ? 6 : 10, NEGRO); M.tri([x - 0.12, 0.6, z], [x - 0.12, 0.3, z + 0.3], [x - 0.12, 0.3, z - 0.3], NEGRO); }
}

// Arma en M una cosa. `nivel`: 0 de cerca, 1 media distancia, 2 de lejos. `ctx`: { liviano, poligono(puntos) → triángulos,
// y(x, z) → cota relativa al marco, en ejes propios }.
export function arma(M, o, nivel, ctx) {
  const c = o.c, r = (k) => F.azar(o.x, o.z, k), liviano = ctx.liviano;
  M.placa = null;
  if (c === F.ESTATUA) {
    const s = o.v % 16, col = MATERIAL[o.v >> 4], h = F.pedestal(o), piedra = [PIE, GRA2, HORM, PIE2][Math.floor(r(2) * 4)];
    if (s === F.ECUESTRE) { pedestal(M, 1.25, 2.9, h, piedra, o.nombre, nivel); const g = Math.max(1.2, Math.min(1.7, (o.alto || 4) / 3)); escala(M, h, g, () => jinete(M, col, nivel)); } else { pedestal(M, 0.95, 0.95, h, piedra, o.nombre, nivel); const g = Math.max(1, Math.min(1.9, (o.alto ? o.alto - h : 2.1) / 1.85)); escala(M, h, g, () => figura(M, s, col, nivel)); }
  } else if (c === F.BUSTO) {
    const col = MATERIAL[o.v >> 4], h = F.pedestal(o), piedra = [PIE, GRA2, HORM, GRA][Math.floor(r(2) * 4)], osc = col.map((k) => k * 0.82), m = nivel ? 8 : 16;
    pedestal(M, 0.52, 0.46, h, piedra, o.nombre, nivel);
    if (nivel === 2) { M.caja(0, h, 0, 0.5, 0.4, 0.28, col); M.caja(0, h + 0.4, 0, 0.22, 0.3, 0.22, col); return; }
    M.loft([[h, 0.2, 0.15], [h + 0.18, 0.3, 0.17], [h + 0.36, 0.3, 0.15], [h + 0.45, 0.09, 0.085], [h + 0.52, 0.07, 0.07]], m, col, 0.04, 5);
    M.bola([0, h + 0.67, 0.01], 0.12, 0.155, 0.14, m, nivel ? 6 : 10, col);
    if (nivel === 0) { M.bola([0, h + 0.73, -0.03], 0.13, 0.11, 0.14, 12, 6, osc); M.tri([-0.025, h + 0.69, 0.14], [0, h + 0.62, 0.185], [0.025, h + 0.69, 0.14], col); for (const s of [-1, 1]) { M.quad([s * 0.02, h + 0.36, 0.16], [s * 0.13, h + 0.38, 0.15], [s * 0.07, h + 0.18, 0.18], [s * 0.01, h + 0.14, 0.18], osc); if (r(3) < 0.5) M.bola([s * 0.27, h + 0.37, 0], 0.09, 0.035, 0.09, 8, 4, osc); } }
  } else if (c === F.ESCULTURA) escultura(M, o, nivel);
  else if (c === F.PLACA) { // atril de piedra con su placa inclinada
    const piedra = r(2) < 0.5 ? PIE : HORM;
    M.caja(0, -0.3, 0, 0.66, 1.06, 0.3, piedra); M.caja(0, 0.76, 0, 0.82, 0.3, 0.4, piedra, 0, 0.82, 0.14);
    M.chapa(0.38, 0.156, 0.5, 0.32, o.nombre, nivel);
  } else if (c === F.PIEDRA) { // monolito: piedra sin labrar con placa
    const h = o.alto || 1.1 + 0.7 * r(2), w = 0.38 + 0.18 * r(3), col = [PIE, PIE2, GRA, [0.34, 0.30, 0.27]][Math.floor(r(4) * 4)], m = nivel === 2 ? 5 : 9;
    M.caja(0, -0.3, 0, w * 2.4, 0.42, w * 1.7, PIE2);
    M.loft([[0.1, w, w * 0.62], [h * 0.45, w * 1.06, w * 0.6, 0.02], [h * 0.82, w * 0.82, w * 0.5, -0.03], [h, w * 0.4, w * 0.3, 0.02]], m, col, 0.09, 3);
    if (nivel < 2) { M.caja(0, h * 0.3, w * 0.6, w * 1.05, h * 0.3, 0.06, PIE2); M.chapa(h * 0.33, w * 0.6 + 0.033, w * 0.9, h * 0.24, o.nombre, nivel); }
  } else if (c === F.MURO) {
    const piedra = [PIE, HORM, GRA2, [0.30, 0.12, 0.07]][Math.floor(r(2) * 4)];
    M.caja(0, -0.3, 0, 2.6, 1.3, 0.3, piedra); M.caja(0, 1.0, 0, 2.74, 0.1, 0.42, HORM2);
    if (nivel < 2) { M.caja(0, -0.3, 0, 2.9, 0.42, 0.85, HORM2); M.chapa(0.45, 0.156, 0.8, 0.4, o.nombre, nivel); }
  } else if (c === F.OBELISCO) {
    const H = o.alto, w = F.huella(o)[0] * 1.3, col = [GRA2, PIE, BLANCO, HORM][Math.floor(r(2) * 4)];
    M.caja(0, -0.6, 0, w * 2, 0.85, w * 2, col.map((k) => k * 0.75)); M.caja(0, 0.25, 0, w * 1.45, H * 0.11, w * 1.45, col);
    M.caja(0, 0.25 + H * 0.11, 0, w * 0.95, H * 0.78, w * 0.95, col, 0, w * 0.55, w * 0.55);
    const y = 0.25 + H * 0.89, a = w * 0.275; for (const [p, q] of [[[-a, a], [a, a]], [[a, a], [a, -a]], [[a, -a], [-a, -a]], [[-a, -a], [-a, a]]]) M.tri([p[0], y, p[1]], [q[0], y, q[1]], [0, y + H * 0.11, 0], col);
    if (nivel < 2) M.chapa(0.3 + H * 0.02, w * 0.73, w * 0.9, H * 0.065, o.nombre, nivel);
  } else if (c === F.CRUZ) {
    const H = o.alto, g = Math.max(0.08, H * 0.055), col = o.v ? FIERRO : BLANCO;
    M.caja(0, -0.6, 0, g * 4, 0.75 + Math.min(0.6, H * 0.08), g * 4, PIE);
    M.caja(0, 0, 0, g, H, g * 0.8, col); M.caja(0, H * 0.68, 0, H * 0.46, g, g * 0.82, col);
    if (o.v && nivel === 0) for (const s of [-1, 1]) M.barra([s * H * 0.15, H * 0.71, 0], [0, H * 0.84, 0], g * 0.3, col);
  } else if (c === F.GHOST) { // bicicleta pintada entera de blanco, amarrada a un poste, con flores
    if (nivel === 2) return;
    const f = M.co, s = M.si; M.marco(M.x, M.y, M.z, Math.atan2(s, f) + Math.PI / 2); // la bicicleta a lo largo del eje x
    bici(M, 0, BLANCO, 0, 2);
    M.marco(M.x, M.y, M.z, Math.atan2(s, f));
    M.tubo([0.62, -0.2, -0.12], [0.62, 1.5, -0.12], 0.035, 0.035, 6, BLANCO); M.caja(0.62, 1.5, -0.11, 0.34, 0.24, 0.03, BLANCO);
    ramo(M, 0.55, 0.16, 0.1, 0.2, nivel ? 6 : 14, o, 1); ramo(M, -0.45, 0.14, 0.16, 0.14, nivel ? 4 : 9, o, 2);
  } else if (c === F.ANIMITA) animita(M, o, nivel);
  else if (c === F.PILETA) pileta(M, o, nivel, liviano, ctx.poligono);
  else if (c === F.MASTIL) mastil(M, o, nivel, liviano);
  else if (c === F.BICI_PUB) estacion(M, o, nivel);
  else if (c === F.BICI_FIERRO) {
    const n = o.e, x0 = -((n - 1) * 0.9) / 2;
    for (let i = 0; i < n; i++) { const x = x0 + i * 0.9; if (nivel === 2) { M.caja(x, 0, 0, 0.06, 0.8, 0.7, GALV); continue; } const k = nivel ? 4 : 7; M.tubo([x, -0.1, -0.33], [x, 0.78, -0.33], 0.028, 0.028, k, GALV, false); M.tubo([x, -0.1, 0.33], [x, 0.78, 0.33], 0.028, 0.028, k, GALV, false); M.tubo([x, 0.78, -0.33], [x, 0.78, 0.33], 0.028, 0.028, k, GALV); if (nivel === 0 && F.azar(o.x, o.z, 40 + i) < 0.3) bici(M, x + 0.12, VIVOS[Math.floor(F.azar(o.x, o.z, 50 + i) * 8)].map((v) => v * 0.5), 0, 0); }
  } else if (c === F.PUNTO) puntoLimpio(M, o, nivel);
  else if (c === F.SOS) telefono(M, o, nivel);
  else if (c === F.BEBEDERO) {
    const col = r(2) < 0.5 ? [0.02, 0.09, 0.05] : HORM;
    M.tubo([0, -0.1, 0], [0, 0.82, 0], 0.11, 0.075, 8, col); M.loft([[0.8, 0.08, 0.08], [0.92, 0.19, 0.19], [0.94, 0.17, 0.17]], nivel ? 8 : 14, col, 0, 1, 0, 6.2832, false);
    M.loft([[0.9, 0.17, 0.17], [0.905, 0.01, 0.01]], nivel ? 8 : 14, [0.05, 0.1, 0.12], 0, 1, 0, 6.2832, false);
    if (nivel === 0) { M.tubo([-0.1, 0.9, 0], [-0.06, 1.02, 0], 0.018, 0.014, 6, GALV); gotas(M, -0.06, 1.02, 0, liviano ? 6 : 12, 0.55, 0.14, o.x); }
  } else if (c === F.MESA) { // mesa de picnic de hormigón
    M.caja(0, 0.72, 0, 1.6, 0.08, 0.8, HORM); M.caja(0, -0.1, 0, 0.28, 0.82, 0.45, HORM2);
    for (const s of [-1, 1]) { M.caja(0, 0.42, s * 0.68, 1.6, 0.07, 0.3, HORM); if (nivel < 2) for (const x of [-0.55, 0.55]) M.caja(x, -0.1, s * 0.68, 0.14, 0.52, 0.22, HORM2); }
    if (nivel === 0 && r(3) < 0.4) M.quad([-0.36, 0.801, 0.36], [0.36, 0.801, 0.36], [0.36, 0.801, -0.36], [-0.36, 0.801, -0.36], [0.55, 0.53, 0.48]); // tablero de ajedrez
  } else if (c === F.JARDINERA) {
    const R = o.e / 10, m = o.v ? 4 : nivel ? 8 : 14, g = o.v ? Math.PI / 4 : 0, k = o.v ? 1.2 : 1;
    M.loft([[-0.2, R * 0.9 * k, R * 0.9 * k], [0.45, R * k, R * k], [0.52, R * k, R * k]], m, HORM, 0, 1, g, g + 6.2832, false);
    M.loft([[0.5, R * k, R * k], [0.48, R * 0.82 * k, R * 0.82 * k], [0.47, 0.01, 0.01]], m, TIERRA, 0, 1, g, g + 6.2832, false);
    if (nivel < 2) { for (let i = 0; i < (nivel ? 3 : 7); i++) { const a = i * 2.4, q = R * 0.6 * Math.sqrt((i + 0.3) / 7), e = R * (0.22 + 0.18 * r(5 + i)); M.bola([Math.sin(a) * q, 0.52 + e * 0.5, Math.cos(a) * q], e, e * 0.8, e, 7, 4, i % 2 ? HOJA : HOJA2); } ramo(M, 0, 0.66 + R * 0.12, 0, R * 0.65, nivel ? 8 : 26, o, 3); }
  } else if (c === F.FLORES) flores(M, o, nivel, ctx.poligono, ctx.y);
  else if (c === F.TECHO) {
    const [hx, hz] = F.huella(o), col = [[0.20, 0.05, 0.02], [0.02, 0.09, 0.05], [0.16, 0.17, 0.18]][Math.floor(r(2) * 3)], maderas = [0.11, 0.06, 0.03];
    for (const x of [-hx + 0.15, hx - 0.15]) for (const z of [-hz + 0.15, hz - 0.15]) M.caja(x, -0.2, z, 0.12, 2.6, 0.12, maderas);
    const Y = 2.38, H = Math.min(1.1, hz * 0.55), A = hx + 0.25, B = hz + 0.25;
    M.quad([-A, Y, B], [A, Y, B], [A, Y + H, 0], [-A, Y + H, 0], col); M.quad([A, Y, -B], [-A, Y, -B], [-A, Y + H, 0], [A, Y + H, 0], col.map((k) => k * 0.85));
    for (const s of [-1, 1]) M.tri([s * hx, Y, B - 0.25], [s * hx, Y, -B + 0.25], [s * hx, Y + H * 0.85, 0], maderas);
    if (nivel < 2) for (const z of [-hz + 0.15, hz - 0.15]) M.caja(0, 2.26, z, hx * 2, 0.14, 0.1, maderas);
  } else if (c === F.AVION) avion(M, o, nivel);
  else if (c === F.CANON) {
    const col = o.v ? [0.040, 0.066, 0.050] : FIERRO, m = nivel ? 7 : 12;
    M.tubo([0, 0.72, -0.8], [0, 0.95, 1.25], 0.19, 0.11, m, col); M.bola([0, 0.72, -0.8], 0.2, 0.2, 0.17, m, 5, col);
    for (const s of [-1, 1]) { const P = (i, q) => { const a = (i / m) * 6.2832; return [s * 0.42, 0.52 + Math.sin(a) * q, -0.15 + Math.cos(a) * q]; }; for (let i = 0; i < m; i++) { M.quad(P(i, 0.52), P(i + 1, 0.52), P(i + 1, 0.42), P(i, 0.42), col); if (i % 2 === 0 && nivel < 2) M.barra(P(i, 0.45), [s * 0.42, 0.52, -0.15], 0.05, col); } }
    M.barra([-0.44, 0.52, -0.15], [0.44, 0.52, -0.15], 0.1, col); M.caja(0, -0.05, -0.85, 0.3, 0.55, 1.1, [0.11, 0.06, 0.03], 0, 0.36, 0.5);
  } else if (c === F.RELOJ) {
    const col = FIERRO, m = nivel ? 8 : 16;
    M.tubo([0, -0.2, 0], [0, 3.0, 0], 0.11, 0.065, 8, col); if (nivel < 2) M.loft([[-0.1, 0.22, 0.22], [0.35, 0.16, 0.16], [0.5, 0.11, 0.11]], 8, col);
    M.tubo([0, 3.38, -0.1], [0, 3.38, 0.1], 0.4, 0.4, m, col, false);
    for (const s of [1, -1]) { for (let i = 0; i < m; i++) { const a = (i / m) * 6.2832, b = ((i + 1) / m) * 6.2832; M.tri([0, 3.38, s * 0.101], [s * Math.sin(a) * 0.36, 3.38 + Math.cos(a) * 0.36, s * 0.101], [s * Math.sin(b) * 0.36, 3.38 + Math.cos(b) * 0.36, s * 0.101], [0.75, 0.74, 0.68]); } if (nivel === 0) { M.barra([0, 3.38, s * 0.106], [s * 0.14, 3.54, s * 0.106], 0.028, NEGRO); M.barra([0, 3.38, s * 0.11], [s * -0.22, 3.54, s * 0.11], 0.018, NEGRO); } }
  } else if (c === F.PANEL) {
    if (o.v === 2) { M.tubo([0, -0.2, 0], [0, 1.9, 0], 0.05, 0.05, 6, [0.11, 0.06, 0.03]); for (let i = 0; i < 2; i++) M.caja(i ? 0.02 : -0.02, 1.45 + i * 0.22, 0, 0.62, 0.15, 0.05, [0.14, 0.085, 0.04], i * 1.3); return; }
    if (o.v === 1) { M.caja(0, -0.1, 0, 0.62, 2.25, 0.14, [0.02, 0.07, 0.10]); if (nivel < 2) for (const s of [1, -1]) { M.quad([-s * 0.24, 0.9, s * 0.072], [s * 0.24, 0.9, s * 0.072], [s * 0.24, 1.9, s * 0.072], [-s * 0.24, 1.9, s * 0.072], [0.62, 0.64, 0.62]); plano(M, s * 0.075, -s * 0.2, 0.96, s * 0.4, 0.86, o); } return; }
    for (const x of [-0.6, 0.6]) M.caja(x, -0.2, 0, 0.08, 2.0, 0.08, FIERRO);
    M.caja(0, 0.85, 0, 1.25, 0.9, 0.06, [0.03, 0.10, 0.07]);
    if (nivel < 2) { M.quad([-0.56, 0.91, 0.032], [0.56, 0.91, 0.032], [0.56, 1.6, 0.032], [-0.56, 1.6, 0.032], [0.68, 0.66, 0.58]); plano(M, 0.035, -0.5, 0.96, 1.0, 0.58, o); }
  } else if (c === F.BANO) {
    const col = [[0.30, 0.31, 0.30], [0.02, 0.10, 0.08], [0.45, 0.40, 0.30]][Math.floor(r(2) * 3)];
    M.caja(0, -0.2, 0, 1.7, 2.6, 1.9, col); M.caja(0, 2.4, 0, 1.95, 0.12, 2.15, HORM2);
    if (nivel < 2) { M.quad([-0.42, 0.02, 0.953], [0.42, 0.02, 0.953], [0.42, 2.02, 0.953], [-0.42, 2.02, 0.953], col.map((k) => k * 0.55)); M.caja(0.3, 1.0, 0.97, 0.05, 0.14, 0.04, GALV); M.quad([-0.13, 1.45, 0.956], [0.13, 1.45, 0.956], [0.13, 1.72, 0.956], [-0.13, 1.72, 0.956], AZUL); }
  }
}
// Un mapa esquemático (manzanas, un parque, un punto): sin texto.
function plano(M, z, x0, y0, w, h, o) {
  const s = Math.sign(z), P = (u, v, k) => [x0 + u * w, y0 + v * h, z + s * k];
  const rect = (u0, v0, u1, v1, c, k = 0) => M.quad(P(u0, v0, k), P(u1, v0, k), P(u1, v1, k), P(u0, v1, k), c);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) rect(i / 4 + 0.02, j / 3 + 0.03, (i + 1) / 4 - 0.02, (j + 1) / 3 - 0.03, F.azar(o.x, o.z, i * 3 + j) < 0.25 ? [0.12, 0.3, 0.1] : [0.42, 0.40, 0.34]);
  rect(0.46, 0.44, 0.54, 0.56, ROJO, 0.004);
}
// Escala alrededor del eje, con la base en y0: para las figuras sobre su pedestal.
function escala(M, y0, k, hacer) {
  const desde = M.n, { x, y, z } = M; hacer();
  for (let i = desde; i < M.n; i += PASO) { M.a[i] = x + (M.a[i] - x) * k; M.a[i + 1] = y + y0 + (M.a[i + 1] - y) * k; M.a[i + 2] = z + (M.a[i + 2] - z) * k; }
}

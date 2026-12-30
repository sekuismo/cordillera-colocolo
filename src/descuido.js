// Lo que nadie barre ni corta en el sector de la historia: maleza en la solera y en la berma de tierra, papeles, envases y piedras.
// Qué hay y más o menos cuánto se contó a ojo en 48 fotos de calle del sector (Mapillary): berma de tierra en cerca de la mitad, maleza
// en un tercio, papeles sueltos en un cuarto; en
// Avenida Central, bolsas negras amontonadas en 4 de 12. El punto exacto de cada cosa es sorteo, siempre el mismo. No choca. ?descuido=0 lo apaga.
import * as THREE from 'three';
import { VERT, FRAG, tri, quad, caja } from './objetos_calle.js';
import { SECTOR } from './casas_fichas.js';

const CELDA = 16, PASO = 1.6, MAXV = 60000, PLAZO = 0.8; // m, m entre puntos sorteados, vértices, ms por cuadro
const LIMPIO = [[12310, 49000, 105]]; // x, z, radio: el frente del Núcleo Ochagavía se ve barrido
// Avenida Central tiene una berma de tierra más ancha que la vereda de los datos: a menos de 20 m de su eje también cuenta.
const CENTRAL = [10240, 50700, 10207, 50792, 10136, 50989, 9980, 51373, 9870, 51630, 9818, 51750, 9700, 52000];
const enCentral = (x, z) => { for (let i = 0; i < CENTRAL.length - 2; i += 2) { const ex = CENTRAL[i + 2] - CENTRAL[i], ez = CENTRAL[i + 3] - CENTRAL[i + 1], t = Math.max(0, Math.min(1, ((x - CENTRAL[i]) * ex + (z - CENTRAL[i + 1]) * ez) / (ex * ex + ez * ez))); if (Math.hypot(x - CENTRAL[i] - ex * t, z - CENTRAL[i + 1] - ez * t) < 20) return true; } return false; };
const azar = (x, z, s) => { let h = Math.imul(Math.round(x * 10), 73856093) ^ Math.imul(Math.round(z * 10), 19349663) ^ Math.imul(s, 83492791); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };

const mata = (hojas, alto, ancho, cols) => { // hojas sueltas que se abren desde el pie
  const M = [];
  for (let i = 0; i < hojas; i++) {
    const a = i * 2.4, r = ancho * (0.35 + 0.65 * ((i * 0.618) % 1)), h = alto * (0.55 + 0.45 * ((i * 0.377) % 1)), c = Math.cos(a), s = Math.sin(a), g = 0.012 + ancho * 0.05, x = c * r * 0.18, z = s * r * 0.18;
    tri(M, [x - s * g, -0.03, z + c * g], [x + s * g, -0.03, z - c * g], [c * r, h, s * r], cols[i % cols.length]);
  }
  for (let i = 0; i < M.length; i += 10) { M[i + 3] *= 0.3; M[i + 4] = 0.95; M[i + 5] *= 0.3; } // la luz le llega como al suelo
  return M;
};
const papel = (l, a, col) => { const M = []; quad(M, [-l, 0.012, a], [0, 0.035, a * 0.8], [0, 0.03, -a], [-l, 0.01, -a * 0.8], col); quad(M, [0, 0.035, a * 0.8], [l, 0.008, a], [l * 0.9, 0.02, -a], [0, 0.03, -a], col); return M; };
const bulto = (l, h, a, col) => { const M = []; caja(M, 0, -0.01, 0, l, h, a, col); return M; };
const SECA = [[0.23, 0.165, 0.065], [0.18, 0.125, 0.05], [0.27, 0.20, 0.09]], VERDE = [[0.085, 0.13, 0.03], [0.12, 0.16, 0.045], [0.20, 0.19, 0.06]];
const MATAS = [mata(11, 0.30, 0.20, SECA), mata(14, 0.46, 0.28, SECA), mata(10, 0.16, 0.20, VERDE), mata(13, 0.34, 0.26, [...VERDE, SECA[0]])];
const SUELTO = [papel(0.11, 0.08, [0.62, 0.61, 0.57]), papel(0.08, 0.06, [0.50, 0.035, 0.03]), papel(0.15, 0.11, [0.44, 0.36, 0.25]), papel(0.13, 0.09, [0.55, 0.57, 0.60]), bulto(0.19, 0.065, 0.065, [0.18, 0.30, 0.34]), bulto(0.11, 0.06, 0.06, [0.42, 0.05, 0.04])];
const PIEDRAS = [bulto(0.12, 0.06, 0.09, [0.24, 0.22, 0.19]), bulto(0.20, 0.09, 0.14, [0.30, 0.29, 0.27]), bulto(0.08, 0.04, 0.07, [0.27, 0.16, 0.10])];

const lomo = (M, cx, cz, r, h, col) => { // una bolsa llena: media esfera de seis lados, abollada
  const A = [], B = []; for (let i = 0; i < 6; i++) { const a = i * 1.047 + cx, k = 0.85 + 0.3 * ((i * 0.618 + cz * 3) % 1); A.push([cx + Math.cos(a) * r * k, -0.02, cz + Math.sin(a) * r * k]); B.push([cx + Math.cos(a) * r * 0.75 * k, h * 0.68, cz + Math.sin(a) * r * 0.75 * k]); }
  for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; quad(M, A[j], A[i], B[i], B[j], col); tri(M, B[j], B[i], [cx + 0.03, h, cz], col); }
};
const monton = (l, extra) => { const M = []; for (const [x, z, r, h, c] of l) lomo(M, x, z, r, h, c); for (const [x, y, z, a, b, c, col] of extra) caja(M, x, y, z, a, b, c, col); return M; };
const BOLSA = [0.014, 0.014, 0.017], BLANCA = [0.50, 0.50, 0.49];
const MONTONES = [
  monton([[0, 0, 0.36, 0.44, BOLSA], [0.55, 0.16, 0.30, 0.34, BOLSA], [0.2, -0.45, 0.27, 0.30, BLANCA], [-0.48, 0.2, 0.26, 0.28, BOLSA]], [[0.75, 0, -0.3, 0.42, 0.24, 0.32, [0.36, 0.25, 0.13]], [-0.6, 0, -0.3, 0.2, 0.05, 0.14, [0.45, 0.04, 0.03]]]),
  monton([[0, 0, 0.33, 0.38, BOLSA], [0.42, -0.2, 0.28, 0.30, BOLSA]], [[-0.45, 0, 0.1, 0.30, 0.18, 0.24, [0.38, 0.27, 0.15]]]),
];
// Mallas negras de sombra sobre la berma de dos talleres, y los neumáticos que avisan la vulcanización: [x, z del local, largo, fondo].
const SOMBRAS = [[9830, 51751.3, 9, 5.5], [9898.1, 51588.8, 7.5, 5]], RUEDAS = [[9830, 51751.3]];
const malla_ = (w, f) => {
  const M = [], H = 2.75, F = [0.03, 0.03, 0.034], T = [0.05, 0.052, 0.058];
  for (const a of [-1, 1]) for (const b of [-1, 1]) caja(M, a * w / 2, 0, b * f / 2, 0.07, H, 0.07, F);
  for (const b of [-1, 1]) caja(M, 0, H - 0.05, b * f / 2, w, 0.05, 0.05, F);
  for (const a of [-1, 0, 1]) caja(M, a * w / 2, H - 0.05, 0, 0.05, 0.05, f, F);
  for (let i = 0; i < 4; i++) { const u = (k) => -w / 2 - 0.15 + (w + 0.3) * k / 4, y = (k) => H + (k === 0 || k === 4 ? -0.12 : k === 2 ? 0.02 : -0.05); quad(M, [u(i), y(i), f / 2 + 0.15], [u(i + 1), y(i + 1), f / 2 + 0.15], [u(i + 1), y(i + 1), -f / 2 - 0.15], [u(i), y(i), -f / 2 - 0.15], T, 0.3); }
  return M;
};
const rueda = () => { const M = [], N = 14; for (const y0 of [0, 0.23]) for (let i = 0; i < N; i++) { const p = (k, r, y) => [Math.cos(k / N * 6.2832) * r, y0 + y, Math.sin(k / N * 6.2832) * r], c = [0.022, 0.022, 0.024]; quad(M, p(i, 0.42, 0), p(i + 1, 0.42, 0), p(i + 1, 0.42, 0.21), p(i, 0.42, 0.21), c); quad(M, p(i, 0.42, 0.21), p(i + 1, 0.42, 0.21), p(i + 1, 0.24, 0.21), p(i, 0.24, 0.21), c); quad(M, p(i, 0.24, 0.21), p(i + 1, 0.24, 0.21), p(i + 1, 0.24, 0), p(i, 0.24, 0), c); } return M; };

export class Descuido {
  constructor({ veredas, props, env, shadowTex, manifest, liviano, omite }) {
    Object.assign(this, { veredas, props, omite }); this.R = liviano ? 34 : 58; this.celdas = new Map(); this.x = this.z = 1e9; this.cambio = false; this.stats = { cosas: 0, tris: 0 };
    const geo = new THREE.BufferGeometry(), at = (n, s) => { const a = new THREE.BufferAttribute(new Float32Array(MAXV * s), s); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, a); return a; };
    this.at = [at('position', 3), at('normal', 3), at('color', 3), at('luz', 1)]; geo.setDrawRange(0, 0);
    const uniforms = { ...env, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) }, uShadow: { value: shadowTex } };
    this.malla = new THREE.Mesh(geo, new THREE.ShaderMaterial({ defines: { PROFUNDO: 1 }, uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide })); this.malla.frustumCulled = false; this.malla.visible = false;
  }
  _celda(i, j) {
    const l = [], V = this.veredas;
    for (let a = 0; a < CELDA / PASO; a++) for (let b = 0; b < CELDA / PASO; b++) {
      const gx = i * CELDA + a * PASO, gz = j * CELDA + b * PASO, u = azar(gx, gz, 1); let x = gx + azar(gx, gz, 2) * PASO, z = gz + azar(gx, gz, 3) * PASO;
      let p = V.en(x, z), ancha = false;
      if (!p && enCentral(x, z)) { const s = this.props.streets.nearest(x, z, 40); if (s && s.d > s.hw + 1.5 && s.d < s.hw + 24) { p = { s: s.d - s.hw, franja: 11, vereda: 0, total: 11, nx: s.nx, nz: s.nz, pav: false }; ancha = true; } }
      if (!p || (this.omite && this.omite(x, z))) continue;
      let que = null; const t = azar(gx, gz, 4), zona = azar(Math.floor(gx / 48), Math.floor(gz / 48), 5) * 1.1 + 0.65; // hay cuadras peores que otras
      if (p.s > 0.7 && p.s < Math.max(2.4, p.franja) && !(p.s > p.franja && p.pav && p.franja > 0) && azar(gx, gz, 8) < 0.014 * zona) que = MONTONES[t < 0.45 ? 0 : 1];
      else if (p.s < 1) { // se junta en la solera
        if (u < 0.34 * zona) { que = MATAS[t < 0.6 ? 2 : 0]; const m = 0.05 + 0.12 * t - p.s; x += p.nx * m; z += p.nz * m; } else if (u > 1 - 0.09 * zona) { que = SUELTO[Math.floor(t * 6)]; const m = 0.1 + t * 0.5 - p.s; x += p.nx * m; z += p.nz * m; }
      } else if (p.s < p.franja && !p.pav) que = u < 0.13 * zona ? MATAS[Math.floor(t * 4)] : u > 1 - 0.055 * zona ? SUELTO[Math.floor(t * 6)] : u > 1 - 0.10 * zona ? PIEDRAS[Math.floor(t * 3)] : null;
      else if (p.s > p.franja + p.vereda - 0.3) que = u < 0.09 * zona ? MATAS[Math.floor(t * 4)] : u > 1 - 0.02 * zona ? SUELTO[Math.floor(t * 6)] : null;
      else if (u > 1 - 0.010 * zona) que = SUELTO[Math.floor(t * 6)];
      if (!que || LIMPIO.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r) || this.props.buildingNear(x, z, 0.15)) continue;
      const s = this.props.streets.nearest(x, z, 14); if (s && s.d < s.hw - 0.1) continue; // la boca de otra calle
      const y = ancha ? this.props.hf.height(x, z) : V.cota(x, z); if (y > -1e6) l.push(x, y, z, azar(gx, gz, 6) * 6.283, 0.75 + 0.6 * azar(gx, gz, 7), que);
    }
    for (const [q, hace] of [[SOMBRAS, 1], [RUEDAS, 0]]) for (const [lx, lz, w, f] of q) if (Math.floor(lx / CELDA) === i && Math.floor(lz / CELDA) === j) {
      const s = this.props.streets.nearest(lx, lz, 40); if (!s) continue;
      const d = hace ? Math.max(s.hw + 1.6 + f / 2, s.d - 4.6 - f / 2) : s.hw + 1.1, x = lx - s.px + s.nx * d + (hace ? 0 : s.tx * 3), z = lz - s.pz + s.nz * d + (hace ? 0 : s.tz * 3);
      l.push(x, Math.max(V.cota(x, z), this.props.hf.height(x, z)), z, Math.atan2(-s.tz, s.tx), 1, hace ? (this['m' + w] ||= malla_(w, f)) : (this.r ||= rueda()));
    }
    return l;
  }
  update(camera, ahora = performance.now()) {
    const { x, z } = camera.position, R = this.R, dentro = x > SECTOR[0] - R && x < SECTOR[2] + R && z > SECTOR[1] - R && z < SECTOR[3] + R;
    if (!dentro) { if (this.malla.visible) { this.malla.visible = false; this.celdas.clear(); this.x = 1e9; } return; }
    const fin = performance.now() + PLAZO; let falta = false;
    for (let i = Math.floor((x - R) / CELDA); i <= Math.floor((x + R) / CELDA); i++) for (let j = Math.floor((z - R) / CELDA); j <= Math.floor((z + R) / CELDA); j++) {
      const k = i * 65536 + j, c = this.celdas.get(k); if (c && (c.listo || ahora < c.vence)) continue;
      if (performance.now() > fin) { falta = true; continue; }
      const l = this._celda(i, j), igual = c && c.l.length === l.length && l.every((v, n) => v === c.l[n]); // el relieve y las casas de cerca llegan después
      this.celdas.set(k, { i, j, l, vence: ahora + 3000, listo: igual && ++c.van > 2, van: igual ? c.van : 0 }); if (!igual) this.cambio = true;
    }
    if (falta || (!this.cambio && Math.hypot(x - this.x, z - this.z) < 8)) return;
    this.cambio = false; this.x = x; this.z = z; this._llena(x, z, R);
  }
  _llena(x, z, R) {
    const [P, N, C, L] = this.at.map((a) => a.array); let n = 0, cosas = 0;
    for (const [k, c] of this.celdas) {
      if (Math.abs((c.i + 0.5) * CELDA - x) > R + CELDA * 2 || Math.abs((c.j + 0.5) * CELDA - z) > R + CELDA * 2) { this.celdas.delete(k); continue; }
      for (let q = 0; q < c.l.length; q += 6) {
        const l = c.l, dx = l[q] - x, dz = l[q + 2] - z, M = l[q + 5], d = Math.hypot(dx, dz); if (d > R || n + M.length / 10 > MAXV) continue;
        const e = l[q + 4] * Math.min(1, (R - d) / 10), co = Math.cos(l[q + 3]), si = Math.sin(l[q + 3]); cosas++; // en el borde nace chico
        for (let i = 0; i < M.length; i += 10, n++) {
          const o = n * 3; P[o] = dx + (M[i] * co + M[i + 2] * si) * e; P[o + 1] = l[q + 1] + M[i + 1] * e; P[o + 2] = dz + (-M[i] * si + M[i + 2] * co) * e;
          N[o] = M[i + 3] * co + M[i + 5] * si; N[o + 1] = M[i + 4]; N[o + 2] = -M[i + 3] * si + M[i + 5] * co; C[o] = M[i + 6]; C[o + 1] = M[i + 7]; C[o + 2] = M[i + 8]; L[n] = M[i + 9];
        }
      }
    }
    this.malla.position.set(x, 0, z); this.malla.updateMatrixWorld(); this.malla.geometry.setDrawRange(0, n); this.malla.visible = n > 0;
    for (const a of this.at) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } this.stats = { cosas, tris: n / 3 };
  }
}

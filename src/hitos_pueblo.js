// Lo que hace reconocible a un pueblo y no sale de ninguna huella: su iglesia y su plaza, construidas a mano con las
// medidas del relevamiento (tools/relevamientos/). Por ahora, San José de Maipo: la iglesia parroquial (nave de adobe
// de 42 × 10 m, pórtico de arcos y torre de madera con cúpula, Monumento Histórico), los faroles de Comercio, el muro
// alto del ex Sanatorio y la Plaza de Armas
// (pileta central, bancas, faroles, asta, monolitos y los toldos de la feria artesanal). Los senderos y el pasto de la
// plaza ya vienen en la foto del suelo. Todo va en una sola malla, que se arma al acercarse.
import * as THREE from 'three';
import { SOLID_VERT, SOLID_FRAG } from './roadside.js';
import { RUMBO, TRANSVERSALES, enComercio } from './san_jose.js';

const RED = [0.33, 0.07, 0.05], CAL = [0.58, 0.56, 0.52], ZINC = [0.27, 0.09, 0.07], WOOD = [0.20, 0.13, 0.08], IRON = [0.03, 0.08, 0.05];
const STONE = [0.40, 0.36, 0.34], WATER = [0.09, 0.19, 0.15], BLUE = [0.05, 0.13, 0.40], YELLOW = [0.55, 0.42, 0.05], CREAM = [0.5, 0.45, 0.33];

export class Mesher {
  constructor(ax, az) { this.ax = ax; this.az = az; this.pos = []; this.nrm = []; this.col = []; }
  tri(a, b, c, color) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (const p of [a, b, c]) { this.pos.push(p[0] - this.ax, p[1], p[2] - this.az); this.nrm.push(nx, ny, nz); this.col.push(color[0], color[1], color[2]); }
  }
  quad(a, b, c, d, color) { this.tri(a, b, c, color); this.tri(a, c, d, color); }
  // Caja apoyada en y0: largo sx sobre su eje local x, ancho sz. El giro usa la misma convención que las casas.
  box(cx, y0, cz, sx, sy, sz, yaw, color) {
    const c = Math.cos(yaw), s = Math.sin(yaw), P = (lx, y, lz) => [cx + c * lx + s * lz, y, cz - s * lx + c * lz], hx = sx / 2, hz = sz / 2, y1 = y0 + sy;
    const k = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]];
    for (let i = 0; i < 4; i++) { const a = k[i], b = k[(i + 1) % 4]; this.quad(P(a[0], y0, a[1]), P(a[0], y1, a[1]), P(b[0], y1, b[1]), P(b[0], y0, b[1]), color); }
    this.quad(P(-hx, y1, -hz), P(-hx, y1, hz), P(hx, y1, hz), P(hx, y1, -hz), color);
  }
  // Techo a dos aguas: cumbrera a lo largo del eje local x, a h sobre y0.
  gable(cx, y0, cz, sx, sz, h, yaw, color, endColor = color) {
    const c = Math.cos(yaw), s = Math.sin(yaw), P = (lx, y, lz) => [cx + c * lx + s * lz, y, cz - s * lx + c * lz], hx = sx / 2, hz = sz / 2;
    this.quad(P(-hx, y0, -hz), P(-hx, y0 + h, 0), P(hx, y0 + h, 0), P(hx, y0, -hz), color);
    this.quad(P(-hx, y0, hz), P(hx, y0, hz), P(hx, y0 + h, 0), P(-hx, y0 + h, 0), color);
    this.tri(P(-hx, y0, -hz), P(-hx, y0, hz), P(-hx, y0 + h, 0), endColor); this.tri(P(hx, y0, -hz), P(hx, y0 + h, 0), P(hx, y0, hz), endColor);
  }
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    const m = new THREE.Mesh(g, mat); m.position.set(this.ax, 0, this.az); m.updateMatrixWorld(); m.matrixAutoUpdate = false; m.frustumCulled = false;
    return m;
  }
}

// Parte por la mitad los lados de más de `max` metros, desde el valor `desde` de la malla: la profundidad logarítmica se
// interpola entre vértices, y de cerca un muro largo quedaba detrás de lo que tapa.
function afina(M, desde, max) {
  const P = M.pos.splice(desde), N = M.nrm.splice(desde), C = M.col.splice(desde), m2 = max * max, d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const pone = (a, b, c, i) => {
    const l = [d2(a, b), d2(b, c), d2(c, a)], k = l.indexOf(Math.max(...l));
    if (l[k] > m2) { const [p, q, r] = [[a, b, c], [b, c, a], [c, a, b]][k], h = p.map((v, j) => (v + q[j]) / 2); pone(p, h, r, i); pone(h, q, r, i); return; }
    M.pos.push(...a, ...b, ...c); for (let j = 0; j < 3; j++) { M.nrm.push(N[i], N[i + 1], N[i + 2]); M.col.push(C[i], C[i + 1], C[i + 2]); }
  };
  for (let i = 0; i < P.length; i += 9) pone(P.slice(i, i + 3), P.slice(i + 3, i + 6), P.slice(i + 6, i + 9), i);
}

// Busto de medio cuerpo sobre pedestal. Forma según foto de Wikimedia Commons (2009): el de Ambrosio O'Higgins es de piedra
// clara, con casaca abierta, sobre un pedestal de bloques irregulares. El de Bernardo no tiene foto abierta: pedestal liso y
// la misma forma en bronce, estimada. giro: hacia dónde mira (0, al sur). Medidas estimadas en la foto.
const BUSTO_PIEDRA = [0.50, 0.485, 0.44], BUSTO_BRONCE = [0.13, 0.095, 0.06];
const BLOQUES = [[0, 0.33, 0, 0.3], [0.33, 1, 0, 0.3], [0, 0.55, 0.3, 0.55], [0.55, 1, 0.3, 0.62], [0, 0.24, 0.55, 1.0], [0.24, 0.55, 0.55, 0.8], [0.55, 1, 0.62, 0.9], [0.24, 0.62, 0.8, 1.1], [0.62, 1, 0.9, 1.22], [0, 0.24, 1.0, 1.3], [0.24, 0.62, 1.1, 1.3], [0, 0.5, 1.3, 1.5], [0.5, 1, 1.22, 1.5]];
function busto(M, x, y, z, giro, c, bloques) {
  const C = Math.cos(giro), S = Math.sin(giro), P = (a, h, b) => [x + C * a + S * b, y + h, z - S * a + C * b], N = 12;
  // Sólido por anillos ovalados: [alto, radio a lo ancho, radio de fondo, corrimiento a lo ancho, hacia adelante]
  const forma = (A, col) => { for (let k = 0; k + 1 < A.length; k++) for (let i = 0; i < N; i++) { const p = (q, j) => { const t = (j / N) * 2 * Math.PI; return P(q[3] + Math.cos(t) * q[1], q[0], q[4] + Math.sin(t) * q[2]); }; M.quad(p(A[k], i), p(A[k + 1], i), p(A[k + 1], i + 1), p(A[k], i + 1), col); } };
  const caja = (a, h, b, sa, sh, sb, col) => { const q = P(a, h, b); M.box(q[0], q[1], q[2], sa, sh, sb, giro, col); };
  const oscuro = c.map((v) => v * 0.62), claro = c.map((v) => Math.min(1, v * 1.12)), H = 1.5;
  if (bloques) {
    caja(0, 0, 0, 0.94, H, 0.74, STONE.map((v) => v * 0.55));
    for (let f = 0; f < 4; f++) for (const [a, b, p, q] of BLOQUES) {
      const w = f % 2 ? 0.76 : 0.96, e = f % 2 ? 0.49 : 0.39, t = 0.82 + ((a * 7 + p * 11 + f * 3) % 1) * 0.36, col = STONE.map((v) => v * t), u0 = (a - 0.5) * w + 0.012, u1 = (b - 0.5) * w - 0.012;
      const R = [[1, 0, 0, 1], [0, 1, -1, 0], [-1, 0, 0, -1], [0, -1, 1, 0]][f], g = (u, h) => P(R[0] * u + R[1] * e, h, R[2] * u + R[3] * e);
      M.quad(g(u0, p + 0.012), g(u1, p + 0.012), g(u1, q - 0.012), g(u0, q - 0.012), col);
    }
    caja(0, H - 0.02, 0, 1.0, 0.05, 0.8, STONE); caja(-0.12, H + 0.03, 0.2, 0.5, 0.15, 0.1, claro);
  } else { caja(0, 0, 0, 0.98, 0.16, 0.98, STONE); caja(0, 0.16, 0, 0.84, H - 0.26, 0.84, STONE); caja(0, H - 0.1, 0, 0.98, 0.13, 0.98, STONE); }
  const h = H + 0.03;
  forma([[h, 0.23, 0.17, 0, 0], [h + 0.22, 0.235, 0.17, 0, 0], [h + 0.45, 0.28, 0.185, 0, 0], [h + 0.62, 0.32, 0.17, 0, 0], [h + 0.72, 0.27, 0.15, 0, 0], [h + 0.79, 0.12, 0.11, 0, 0.01], [h + 0.86, 0.08, 0.085, 0, 0.02]], c);
  for (const l of [-1, 1]) { // brazos, solapas de la casaca y charreteras
    forma([[h + 0.02, 0.07, 0.08, l * 0.27, 0.05], [h + 0.2, 0.09, 0.1, l * 0.33, 0], [h + 0.45, 0.09, 0.1, l * 0.33, -0.01], [h + 0.64, 0.07, 0.09, l * 0.29, 0], [h + 0.7, 0.01, 0.01, l * 0.25, 0]], c);
    M.quad(P(l * 0.06, h + 0.1, 0.182), P(l * 0.17, h + 0.06, 0.15), P(l * 0.16, h + 0.62, 0.17), P(l * 0.05, h + 0.72, 0.17), claro);
  }
  M.quad(P(-0.05, h + 0.04, 0.178), P(0.05, h + 0.04, 0.178), P(0.045, h + 0.7, 0.186), P(-0.045, h + 0.7, 0.186), oscuro); caja(0, h + 0.16, 0.17, 0.12, 0.09, 0.03, claro);
  // cabeza, pelo recogido atrás y nariz
  forma([[h + 0.83, 0.06, 0.07, 0, 0.03], [h + 0.88, 0.085, 0.1, 0, 0.035], [h + 0.98, 0.105, 0.125, 0, 0.02], [h + 1.08, 0.1, 0.12, 0, 0.01], [h + 1.14, 0.065, 0.08, 0, 0], [h + 1.165, 0.005, 0.005, 0, 0]], c);
  forma([[h + 0.84, 0.05, 0.05, 0, -0.08], [h + 0.92, 0.115, 0.08, 0, -0.05], [h + 1.06, 0.12, 0.1, 0, -0.03], [h + 1.17, 0.07, 0.09, 0, -0.02], [h + 1.19, 0.005, 0.005, 0, -0.02]], oscuro);
  caja(0, h + 0.94, 0.145, 0.025, 0.06, 0.03, claro); for (const l of [-1, 1]) caja(l * 0.042, h + 1.0, 0.128, 0.035, 0.014, 0.015, oscuro);
}

export class PuebloHitos {
  constructor({ hf, env, shadowTex, manifest }) {
    this.hf = hf; this.m = manifest; this.group = new THREE.Group(); this.built = false; this.cajas = []; // cajas: lo que choca a pie
    const u = { ...env, uShadow: { value: shadowTex }, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) } };
    this.mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: SOLID_VERT, fragmentShader: SOLID_FRAG, side: THREE.DoubleSide });
    [this.cx, this.cz] = this.w(-33.64038, -70.3529); // centro de la Plaza de Armas de San José de Maipo
  }
  w(lat, lon) { return [(lon - this.m.core.west) * this.m.mPerDegLon, (this.m.core.north - lat) * this.m.mPerDegLat]; }
  update(px, pz) {
    if (this.built || Math.hypot(px - this.cx, pz - this.cz) > 1100) return;
    this.built = true;
    const M = new Mesher(this.cx, this.cz);
    this._plaza(M); const n = M.pos.length; this._iglesia(M); if (!this.omite || !this.omite(...enComercio(65580, 8.6))) this._sanatorio(M); this._faroles(M); afina(M, n, 3);
    this.group.add(M.mesh(this.mat));
  }
  _iglesia(M) {
    // Planta de OpenStreetMap; alturas medidas en fotos de Wikimedia Commons tomando el ancho del frente (10,3 m) como
    // regla. Ejes propios: p hacia el oriente a lo largo del frente, q hacia la plaza; q = 0 es el frente.
    const [ox, oz] = this.w(-33.639916, -70.352429), yaw = -0.085, c = Math.cos(yaw), s = Math.sin(yaw), y = this.hf.height(ox, oz + 1, true);
    const W = (p, h, q) => [ox + c * p + s * q, y + h, oz - s * p + c * q];
    const caja = (p, h, q, sp, sh, sq, col) => { const o = W(p, 0, q); M.box(o[0], y + h, o[2], sp, sh, sq, yaw, col); };
    const cara = (P, n, col) => { // polígono convexo mirando hacia n = [p, h, q]
      const Q = P.map((k) => W(...k)), [a, b, d] = Q, u = b.map((v, i) => v - a[i]), v = d.map((k, i) => k - a[i]);
      const N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], m = [c * n[0] + s * n[2], n[1], -s * n[0] + c * n[2]];
      const al = N[0] * m[0] + N[1] * m[1] + N[2] * m[2] < 0; for (let i = 1; i < Q.length - 1; i++) al ? M.tri(Q[0], Q[i + 1], Q[i], col) : M.tri(Q[0], Q[i], Q[i + 1], col);
    };
    const ZOC = [0.17, 0.19, 0.22], SOMBRA = [0.10, 0.024, 0.02], ROJO = [0.20, 0.035, 0.032], VINO = [0.17, 0.042, 0.05], ORO = [0.45, 0.265, 0.045], LISTON = [0.42, 0.42, 0.41];
    // Un arco en un muro. e: punto y sentido del muro → [p, q]; a: medio vano; el muro llega de t0 a t1 y hasta arriba `alto`.
    const arco = (e, n, a, t0, t1, imposta, alto) => {
      const K = 12, V = (t, h, f = 0) => { const k = e(t); return [k[0] + n[0] * f, h, k[1] + n[1] * f]; }, N = [n[0], 0, n[1]], R = (k, r) => [Math.cos((k / K) * Math.PI) * r, imposta + Math.sin((k / K) * Math.PI) * r];
      for (const [i, j] of [[t0, -a], [a, t1]]) if (j - i > 0.02) cara([V(i, 0), V(j, 0), V(j, alto), V(i, alto)], N, ROJO);
      for (let k = 0; k < K; k++) {
        const [t, h] = R(k, a), [t2, h2] = R(k + 1, a), [b, g] = R(k, a + 0.32), [b2, g2] = R(k + 1, a + 0.32);
        cara([V(t, h), V(t, alto), V(t2, alto), V(t2, h2)], N, ROJO);
        cara([V(t, h, 0.1), V(b, g, 0.1), V(b2, g2, 0.1), V(t2, h2, 0.1)], N, CAL);                        // arquivolta blanca
        cara([V(t, h, 0.1), V(t2, h2, 0.1), V(t2, h2, -0.6), V(t, h, -0.6)], [0, -1, 0], CAL);              // intradós
      }
      for (const u of [-1, 1]) { const E = e(u * a), F = e(u * (a + 0.4)); cara([V(u * a, 0), V(u * a, imposta), V(u * a, imposta, -0.6), V(u * a, 0, -0.6)], [(E[0] - F[0]) * 1, 0, (E[1] - F[1]) * 1], ROJO); cara([V(u * a, imposta - 0.3, 0.12), V(u * (a + 0.45), imposta - 0.3, 0.12), V(u * (a + 0.45), imposta, 0.12), V(u * a, imposta, 0.12)], N, CAL); }
    };
    // Nave: muros lisos de adobe con zócalo gris, dos ventanas altas a Comercio y techo de zinc rojo.
    const L = 42; caja(0, -2, -3.6 - L / 2, 10, 7.8, L, ROJO); caja(0, -2, -3.6 - L / 2, 10.2, 2.9, L + 0.1, ZOC);
    const n0 = W(0, 5.8, -3.6 - L / 2); M.gable(n0[0], n0[1], n0[2], L, 11.2, 2.0, yaw + Math.PI / 2, ZINC, ROJO);
    for (const q of [-9, -17]) { caja(5.02, 3.3, q, 0.12, 1.9, 1.1, CAL); caja(5.06, 3.45, q, 0.12, 1.6, 0.8, IRON); }
    for (const q of [-12.5, -21, -29.5, -38]) caja(5.05, 0.9, q, 0.25, 4.7, 0.9, ROJO);
    caja(-10.2, -2, -39.6, 10.6, 6.6, 9.6, ROJO); { const o = W(-10.2, 4.6, -39.6); M.gable(o[0], o[1], o[2], 11.2, 10.4, 1.9, yaw, ZINC, ROJO); } // cuerpo del fondo, al poniente
    // Pórtico: tres arcos al frente y uno en cada costado, cuatro columnas blancas sobre pedestal gris.
    for (const p of [-3.2, 0, 3.2]) arco((t) => [p + t, -0.45], [0, 1], 1.12, p < 0 ? -1.95 : -1.6, p > 0 ? 1.95 : 1.6, 3.75, 5.25);
    for (const u of [-1, 1]) arco((t) => [u * 5.15, -2.05 + t], [u, 0], 1.12, -1.6, 1.6, 3.75, 5.25);
    cara([[-5.1, 0, -3.45], [5.1, 0, -3.45], [5.1, 5.2, -3.45], [-5.1, 5.2, -3.45]], [0, 0, 1], SOMBRA); cara([[-5.1, 5.2, -3.6], [5.1, 5.2, -3.6], [5.1, 5.2, -0.5], [-5.1, 5.2, -0.5]], [0, -1, 0], SOMBRA);
    caja(0, -2, -1.9, 10.5, 2.06, 4.2, STONE); caja(0, 0, -3.42, 1.9, 3.3, 0.12, WOOD);                   // piso y puerta
    for (const p of [-4.8, -1.6, 1.6, 4.8]) {
      caja(p, -2, 0, 0.95, 3.1, 0.95, ZOC); caja(p, 1.1, 0, 0.8, 0.22, 0.8, CAL); caja(p, 4.85, 0, 0.8, 0.4, 0.8, CAL);
      for (const g of [0, Math.PI / 4]) { const o = W(p, 1.3, 0); M.box(o[0], o[1], o[2], 0.52, 3.6, 0.52, yaw + g, CAL); }
    }
    caja(0, 5.25, -1.65, 10.6, 0.45, 4.1, CAL); caja(0, 5.7, -1.65, 10.4, 0.4, 3.9, ROJO); caja(0, 6.1, -1.65, 10.9, 0.3, 4.5, CAL); caja(0, 6.4, -1.65, 10.6, 0.35, 4.2, CAL); caja(0, 6.75, -1.75, 10.2, 0.5, 3.8, ROJO); caja(0, 7.25, -1.75, 10.35, 0.12, 3.95, CAL);
    cara([[-2.5, 6.1, 0.72], [2.5, 6.1, 0.72], [0, 7.95, 0.72]], [0, 0, 1], CAL); cara([[-1.75, 6.35, 0.76], [1.75, 6.35, 0.76], [0, 7.6, 0.76]], [0, 0, 1], ROJO); // frontón
    for (const u of [-1, 1]) cara([[0, 7.95, 0.72], [u * 2.5, 6.1, 0.72], [u * 2.5, 6.1, 0], [0, 7.95, 0]], [u, 1, 0], CAL);
    cara(Array.from({ length: 10 }, (_, k) => [Math.cos(k * 0.6283) * 0.42, 6.83 + Math.sin(k * 0.6283) * 0.42, 0.8]), [0, 0, 1], CAL);
    // Torre de tablas color vino con una ventana de celosía por lado, cúpula amarilla dorada (así desde al menos mayo de 2025; antes fue verde), linterna de columnas y cruz.
    const tq = -2.6, r = 1.75; caja(0, 7.2, tq, 4.6, 0.65, 3.6, VINO); caja(0, 7.2, tq, r * 2, 6.1, r * 2, VINO);
    for (const u of [-1, 1]) for (const v of [-1, 1]) caja(u * r, 7.8, tq + v * r, 0.2, 5.5, 0.2, CAL);
    for (const [a, b] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
      const V = (t, h, f) => [a * (r + f) + b * t, h, tq + b * (r + f) - a * t], N = [a, 0, b], medio = (m, h, f, col) => cara([V(-m, 9.1, f), V(m, 9.1, f), ...Array.from({ length: 9 }, (_, k) => V(Math.cos((k / 8) * Math.PI) * m, h + Math.sin((k / 8) * Math.PI) * m, f))], N, col);
      medio(0.72, 11.35, 0.04, CAL); medio(0.5, 11.35, 0.07, LISTON); cara([V(-0.05, 9.1, 0.1), V(0.05, 9.1, 0.1), V(0.05, 11.8, 0.1), V(-0.05, 11.8, 0.1)], N, CAL); cara([V(-0.85, 8.95, 0.12), V(0.85, 8.95, 0.12), V(0.85, 9.12, 0.12), V(-0.85, 9.12, 0.12)], N, CAL);
    }
    caja(0, 13.3, tq, 4.0, 0.22, 4.0, CAL);
    const cupula = (P) => { for (let i = 0; i < P.length - 1; i++) { const [m, h] = P[i], [k, g] = P[i + 1]; for (const [a, b] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) { const V = (t, w, e) => [a * e + b * t, w, tq + b * e - a * t]; cara([V(-m, h, m), V(m, h, m), V(k, g, k), V(-k, g, k)], [a, Math.max(0.05, m - k), b], ORO); } } };
    cupula([[1.72, 13.5], [1.8, 13.95], [1.72, 14.4], [1.45, 14.85], [1.0, 15.15], [0.72, 15.25], [0, 15.3]]);
    caja(0, 15.25, tq, 1.3, 0.2, 1.3, CAL); for (const u of [-0.48, 0, 0.48]) for (const v of [-0.48, 0, 0.48]) if (u || v) caja(u, 15.45, tq + v, 0.16, 1.2, 0.16, CAL);
    caja(0, 16.65, tq, 1.4, 0.2, 1.4, CAL); cupula([[0.62, 16.85], [0.6, 17.1], [0.38, 17.38], [0, 17.5]]);
    caja(0, 17.45, tq, 0.08, 1.25, 0.08, CAL); caja(0, 18.2, tq, 0.62, 0.08, 0.08, CAL);
    for (const u of [-1, 1]) caja(u * 4.2, 7.3, -1.2, 0.07, 4.2, 0.07, CAL); // astas
    this.cajas.push([ox, oz, yaw, -5.1, 5.1, -3.6 - L, -3.5], [ox, oz, yaw, -15.5, -5, -44.4, -34.8], ...[-4.8, -1.6, 1.6, 4.8].map((p) => [ox, oz, yaw, p - 0.5, p + 0.5, -0.75, 0.5]));
  }
  // Frente del ex Sanatorio hacia Comercio, según fotos de Mapillary de 2025: muro rojizo hasta el suelo con pilastras
  // blancas, una ventana y un paño rojizo por tramo, cornisa y antepecho con pilares bajos. Alturas estimadas en las fotos.
  _sanatorio(M) {
    const LAD = [0.20, 0.080, 0.072], TEJA = [0.29, 0.080, 0.058], BLANCO = [0.52, 0.50, 0.47], VIDRIO = [0.05, 0.05, 0.06], rot = -RUMBO, Z0 = 65540.6, N = 12, paso = 3.03;
    const y = this.hf.height(...enComercio(65553, 12), true) - 0.5; // apoyado igual que las casas
    const caja = (z, d, h, largo, alto, fondo, col) => { const [x, w] = enComercio(z, d); M.box(x, y + h, w, largo, alto, fondo, rot, col); };
    const medio = Z0 + (N * paso) / 2, largo = N * paso * Math.hypot(1, 0.0974);
    caja(medio, 8.55, -2, largo, 6.3, 1.1, BLANCO); caja(medio, 7.96, -2, largo, 2.6, 0.1, BLANCO);  // muro y zócalo
    caja(medio, 7.97, 3.45, largo, 0.7, 0.1, LAD); caja(medio, 7.85, 4.15, largo + 0.3, 0.4, 0.5, BLANCO);  // friso y cornisa
    caja(medio, 8.2, 4.55, largo, 0.6, 0.35, TEJA);
    for (let k = 0; k < N; k++) {
      const z = Z0 + (k + 0.5) * paso;
      caja(z - 0.75, 7.98, 0.9, 1.0, 2.55, 0.08, LAD); caja(z + 0.6, 7.99, 1.45, 1.15, 1.5, 0.06, VIDRIO);
      caja(z + 0.6, 7.95, 1.3, 1.35, 0.15, 0.2, BLANCO);
    }
    for (let k = 0; k <= N; k += 2) { const z = Z0 + k * paso; caja(z, 7.93, -2, 0.45, 6.15, 0.18, BLANCO); caja(z, 8.15, 4.55, 0.75, 0.85, 0.5, TEJA); }
    const [x, w] = enComercio(medio, 8.6); this.cajas.push([x, w, rot, -largo / 2, largo / 2, -0.7, 0.7]);
  }
  // Faroles de fierro de Comercio, a ambos lados: se ven en todas las fotos de la calle. La separación es aproximada.
  _faroles(M) {
    const VIDRIO = [0.46, 0.44, 0.38];
    for (let z = 65066; z < 65715; z += 27) for (const u of [-1, 1]) {
      const p = z + (u > 0 ? 0 : 12); if (p === 65564 || TRANSVERSALES.some((t) => Math.abs(t - p) < 8)) continue; // en 65564 caería dentro de una casa
      const [x, w] = enComercio(p, u * 4.75), y = this.hf.height(x, w, true); if (this.omite && this.omite(x, w)) continue; // esa cuadra trae los suyos (cuadra.js)
      M.box(x, y - 0.3, w, 0.32, 0.7, 0.32, 0.785, IRON); M.box(x, y + 0.4, w, 0.2, 0.75, 0.2, 0.785, IRON); M.box(x, y + 1.15, w, 0.11, 2.55, 0.11, 0, IRON);
      M.box(x, y + 3.65, w, 0.3, 0.08, 0.3, 0, IRON); M.box(x, y + 3.73, w, 0.27, 0.42, 0.27, 0, VIDRIO); M.box(x, y + 4.15, w, 0.42, 0.07, 0.42, 0, IRON); M.gable(x, y + 4.22, w, 0.34, 0.34, 0.24, 0, IRON);
    }
  }
  // Choque a pie con la iglesia (las casas chocan en props.js). Devuelve la posición corregida.
  choca(x, z, py) {
    for (const [ox, oz, yaw, a, b, d, e] of this.cajas) {
      const dx = x - ox, dz = z - oz; if (Math.abs(dx) + Math.abs(dz) > 2 * (Math.max(Math.abs(a), Math.abs(b)) + Math.max(Math.abs(d), Math.abs(e)) + 1)) continue; // lejos: ni se gira
      const c = Math.cos(yaw), s = Math.sin(yaw); let p = c * dx - s * dz, q = s * dx + c * dz; const m = 0.35;
      if (p <= a - m || p >= b + m || q <= d - m || q >= e + m || (py !== undefined && py > this.hf.height(ox, oz, true) + 8)) continue;
      const k = [p - a + m, b + m - p, q - d + m, e + m - q], i = k.indexOf(Math.min(...k)); if (i === 0) p = a - m; else if (i === 1) p = b + m; else if (i === 2) q = d - m; else q = e + m;
      x = ox + c * p + s * q; z = oz - s * p + c * q;
    }
    return [x, z];
  }
  _plaza(M) {
    const hf = this.hf, cx = this.cx, cz = this.cz, h = (x, z) => hf.height(x, z, true);
    // Pileta, suelo, faroles, escaños, toldos y árboles: plaza_armas.js. Aquí quedan los bustos, los monolitos y el quiosco.
    // Fuentes: © colaboradores de OpenStreetMap (sitios), fotos de Wikimedia Commons (formas) y de Mapillary, 2025 (monolitos).
    const at = (lat, lon, f) => { const [x, z] = this.w(lat, lon); f(x, h(x, z), z); };
    // Bustos de Ambrosio O'Higgins (piedra blanca) y Bernardo O'Higgins (bronce), sobre pedestal de piedra.
    at(-33.640151, -70.352507, (x, y, z) => busto(M, x, y, z, Math.PI / 2, BUSTO_PIEDRA, true));
    at(-33.640325, -70.353236, (x, y, z) => busto(M, x, y, z, -Math.PI / 2, BUSTO_BRONCE, false));
    // Monolitos de las esquinas: piedra sobre base roja al nororiente y losa clara al norponiente (sitio ± 5 m, cruzando dos fotos).
    { const [x, z] = enComercio(65452, -5.9), y = h(x, z); M.box(x, y, z, 1.7, 0.45, 1.1, 0, [0.3, 0.1, 0.07]); M.box(x, y + 0.45, z, 0.75, 1.7, 0.45, 0, CREAM); }
    { const x = cx - 34, z = cz - 35, y = h(x, z); M.box(x, y, z, 1.1, 1.9, 0.35, 0, CAL); }
    // Quiosco rojo cerca de la esquina con 1 Sur.
    at(-33.640664, -70.352485, (x, y, z) => { M.box(x, y, z, 2.4, 2.2, 2.4, 0, [0.4, 0.07, 0.05]); M.box(x, y + 2.2, z, 2.7, 0.12, 2.7, 0, ZINC); });
  }
}

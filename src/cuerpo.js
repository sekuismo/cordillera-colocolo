// Cuerpos de animal de una sola piel, generados por código. Se describe el animal con "huesos con carne" (cápsulas de
// radio variable), se funden en un campo de distancia y de ahí se saca una malla continua: hombros, ancas y cuello
// salen unidos, sin las junturas que deja armar un animal con esferas y cilindros. Cada vértice queda amarrado a los
// huesos que tiene cerca y la GPU lo mueve con ellos: un animal entero es una sola llamada de dibujo.
import * as THREE from 'three';

// Pieza: { h: hueso, a: [x,y,z], b: [x,y,z], ra, rb, sx: aplaste lateral, k: cuánto se funde con lo demás, lado: ±1 si es de un costado }
const dist = (p, x, y, z) => {
  const cx = (p.a[0] + p.b[0]) / 2, sx = p.sx || 1; x = cx + (x - cx) / sx;
  const bx = p.b[0] - p.a[0], by = p.b[1] - p.a[1], bz = p.b[2] - p.a[2], ax = x - p.a[0], ay = y - p.a[1], az = z - p.a[2];
  const t = Math.min(1, Math.max(0, (ax * bx + ay * by + az * bz) / (bx * bx + by * by + bz * bz + 1e-12)));
  return Math.hypot(ax - bx * t, ay - by * t, az - bz * t) - (p.ra + (p.rb - p.ra) * t);
};
const campo = (ps, x, y, z) => {
  let d = 1e3;
  for (const p of ps) { const e = dist(p, x, y, z), k = p.k ?? 0.02, h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - h * h * k * 0.25; }
  return d;
};

export class Piel {
  constructor() { this.pos = []; this.nrm = []; this.dat = []; this.si = []; this.sw = []; this.idx = []; }
  // dat: cuatro números por vértice que lee el shader del pelaje. pesos: [[hueso, peso], ...]
  vertice(x, y, z, nx, ny, nz, dat, pesos) {
    this.pos.push(x, y, z); this.nrm.push(nx, ny, nz); this.dat.push(...dat);
    const w = pesos.slice().sort((a, b) => b[1] - a[1]).slice(0, 4), s = w.reduce((q, e) => q + e[1], 0) || 1;
    for (let i = 0; i < 4; i++) { this.si.push(w[i] ? w[i][0] : 0); this.sw.push(w[i] ? w[i][1] / s : 0); }
    return this.pos.length / 3 - 1;
  }
  // Superficie del campo (red de superficie: un vértice por celda cruzada). caja: [x0,y0,z0,x1,y1,z1]; paso: lado de la celda.
  // reparte(x, y, z, pesos): deja cambiar los pesos de un vértice; dat(x, y, z, pesos): los datos del pelaje.
  funde(ps, caja, paso, { suave = 0.03, dat, reparte }) {
    const [x0, y0, z0] = caja, N = [0, 1, 2].map((i) => Math.ceil((caja[i + 3] - caja[i]) / paso / 4) * 4 + 1), [nx, ny, nz] = N;
    const D = new Float32Array(nx * ny * nz).fill(1), at = (i, j, k) => (k * ny + j) * nx + i, r = 4 * paso * 0.87 * 1.7 + 0.01;
    // De a bloques de 4: los que están lejos de la piel no se calculan, y los demás solo miran las piezas que tienen cerca.
    const cerca = new Map();
    for (let k = 0; k < nz; k += 4) for (let j = 0; j < ny; j += 4) for (let i = 0; i < nx; i += 4) {
      const c = campo(ps, x0 + (i + 2) * paso, y0 + (j + 2) * paso, z0 + (k + 2) * paso), lejos = Math.abs(c) > r;
      let qs = ps; if (!lejos) { const ds = ps.map((p) => dist(p, x0 + (i + 2) * paso, y0 + (j + 2) * paso, z0 + (k + 2) * paso)), lim = Math.min(...ds) + r * 1.6 + 0.04; cerca.set((k >> 2) * 65536 + (j >> 2) * 256 + (i >> 2), (qs = ps.filter((p, n) => ds[n] < lim))); }
      for (let c2 = k; c2 < Math.min(nz, k + 4); c2++) for (let b = j; b < Math.min(ny, j + 4); b++) for (let a = i; a < Math.min(nx, i + 4); a++)
        D[at(a, b, c2)] = lejos ? c : campo(qs, x0 + a * paso, y0 + b * paso, z0 + c2 * paso);
    }
    const V = new Int32Array(D.length).fill(-1), E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], q = new Float32Array(8), e = paso * 0.5;
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let neg = 0; for (let c = 0; c < 8; c++) { q[c] = D[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]; if (q[c] < 0) neg++; }
      if (!neg || neg === 8) continue;
      let x = 0, y = 0, z = 0, n = 0;
      for (const [a, b] of E) if (q[a] < 0 !== q[b] < 0) { const t = q[a] / (q[a] - q[b]); x += (a & 1) + ((b & 1) - (a & 1)) * t; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++; }
      x = x0 + (i + x / n) * paso; y = y0 + (j + y / n) * paso; z = z0 + (k + z / n) * paso;
      const qs = cerca.get((k >> 2) * 65536 + (j >> 2) * 256 + (i >> 2)) || ps; let gx, gy, gz;
      for (let v = 0; v < 2; v++) { // se apoya el vértice sobre la superficie exacta: la malla no queda con escalones
        gx = campo(qs, x + e, y, z) - campo(qs, x - e, y, z); gy = campo(qs, x, y + e, z) - campo(qs, x, y - e, z); gz = campo(qs, x, y, z + e) - campo(qs, x, y, z - e);
        const g = Math.hypot(gx, gy, gz) || 1; gx /= g; gy /= g; gz /= g;
        if (!v) { const d = Math.max(-paso, Math.min(paso, (campo(qs, x, y, z) * paso) / g)); x -= gx * d; y -= gy * d; z -= gz * d; }
      }
      const ds = qs.map((p) => (p.lado && p.lado * x < -0.004 ? 1e3 : dist(p, x, y, z))), m = Math.min(...ds), W = new Map();
      qs.forEach((p, c) => { const w = Math.max(0, 1 - (ds[c] - m) / (p.suave || suave)); if (w > 0) W.set(p.h, Math.max(W.get(p.h) || 0, w * w)); });
      let pesos = [...W]; if (reparte) pesos = reparte(x, y, z, pesos);
      V[at(i, j, k)] = this.vertice(x, y, z, gx, gy, gz, dat(x, y, z, pesos), pesos);
    }
    const cara = (a, b, c, d, inv) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (inv) this.idx.push(a, c, b, a, d, c); else this.idx.push(a, b, c, a, c, d); };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const s = D[at(i, j, k)] < 0;
      if (s !== D[at(i + 1, j, k)] < 0) cara(V[at(i, j - 1, k - 1)], V[at(i, j, k - 1)], V[at(i, j, k)], V[at(i, j - 1, k)], !s);
      if (s !== D[at(i, j + 1, k)] < 0) cara(V[at(i - 1, j, k - 1)], V[at(i - 1, j, k)], V[at(i, j, k)], V[at(i, j, k - 1)], !s);
      if (s !== D[at(i, j, k + 1)] < 0) cara(V[at(i - 1, j - 1, k)], V[at(i, j - 1, k)], V[at(i, j, k)], V[at(i - 1, j, k)], !s);
    }
    return this;
  }
  // Lámina de nu × nv puntos: f(u, v) → { p: [x,y,z], dat, pesos }, con u y v de 0 a 1.
  lamina(nu, nv, f) {
    const base = this.pos.length / 3, P = [], A = new THREE.Vector3(), B = new THREE.Vector3();
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(f(i / nu, j / nv));
    const p = (i, j) => P[Math.min(nv, Math.max(0, j)) * (nu + 1) + Math.min(nu, Math.max(0, i))].p;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = p(i + 1, j), b = p(i - 1, j), c = p(i, j + 1), d = p(i, j - 1), e = P[j * (nu + 1) + i];
      A.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]).cross(B.set(c[0] - d[0], c[1] - d[1], c[2] - d[2])).normalize();
      if (e.n) A.set(...e.n).normalize();
      this.vertice(...e.p, A.x, A.y, A.z, e.dat, e.pesos);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1; this.idx.push(a, b, c, b, c + 1, c); }
    return this;
  }
  geometria() {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nrm, 3)); g.setAttribute('aDat', f(this.dat, 4));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(this.si), 4)); g.setAttribute('skinWeight', f(this.sw, 4));
    g.setIndex(this.idx); return g;
  }
}

// Huesos sueltos, sin jerarquía: update() de cada animal calcula dónde va cada uno, en metros y respecto del animal (no
// del mundo: a 50 km del origen, un hueso en coordenadas del mundo temblaría varios milímetros en la GPU).
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
export class Huesos {
  constructor(n) { this.h = Array.from({ length: n }, () => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; }); }
  pon(i, pos, quat) { this.h[i].matrixWorld.makeRotationFromQuaternion(quat).setPosition(pos); }
  // Hueso que nace en `a` y apunta a `b`; `costado` fija el giro sobre su propio eje.
  tramo(i, a, b, costado) {
    Y.subVectors(b, a).normalize(); Z.crossVectors(costado, Y).normalize(); X.crossVectors(Y, Z);
    this.h[i].matrixWorld.makeBasis(X, Y, Z).setPosition(a);
  }
  malla(geo, mat) { // se llama con los huesos en la postura en que se modeló la piel
    const m = new THREE.SkinnedMesh(geo, mat); m.frustumCulled = false; m.bindMode = THREE.DetachedBindMode;
    m.bind(new THREE.Skeleton(this.h), new THREE.Matrix4()); return m;
  }
}

// Dos tramos de largo l1 y l2 desde `h` hasta `t`, con la articulación doblada hacia `polo`. Deja la articulación en
// `k` y, si `t` no se alcanza, lo acerca hasta donde llega la pata.
const D1 = new THREE.Vector3(), P1 = new THREE.Vector3();
export function dobla(h, t, l1, l2, polo, k) {
  D1.subVectors(t, h); const d = D1.length() || 1e-5, dc = Math.min((l1 + l2) * 0.998, Math.max(Math.abs(l1 - l2) + 0.004, d)); D1.divideScalar(d);
  if (dc !== d) t.copy(h).addScaledVector(D1, dc);
  const a = (l1 * l1 + dc * dc - l2 * l2) / (2 * dc), s = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  P1.copy(polo).addScaledVector(D1, -polo.dot(D1)).normalize();
  k.copy(h).addScaledVector(D1, a).addScaledVector(P1, s); return dc === d;
}

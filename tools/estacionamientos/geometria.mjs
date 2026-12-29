// Cajas orientadas, cápsulas, círculos y polígonos, con un índice de grilla. Solo para el generador.
export function esquinas(c) {
  const { x, z, ax, az, hl, hw } = c, o = [];
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) o.push([x + ax * hl * a - az * hw * b, z + az * hl * a + ax * hw * b]);
  return o;
}
// Distancia al cuadrado de un tramo a la caja (0 si la toca), en los ejes de la caja.
function tramoCaja(c, px, pz, qx, qz) {
  const u = (x, z) => (x - c.x) * c.ax + (z - c.z) * c.az, v = (x, z) => (z - c.z) * c.ax - (x - c.x) * c.az;
  const a0 = u(px, pz), b0 = v(px, pz), a1 = u(qx, qz), b1 = v(qx, qz), A = c.hl, B = c.hw;
  let t0 = 0, t1 = 1, corta = true;
  for (const [p, d, m] of [[a0, a1 - a0, A], [b0, b1 - b0, B]]) {
    if (Math.abs(d) < 1e-9) { if (Math.abs(p) > m) { corta = false; break; } continue; }
    const s = (-m - p) / d, t = (m - p) / d; t0 = Math.max(t0, Math.min(s, t)); t1 = Math.min(t1, Math.max(s, t));
  }
  if (corta && t0 <= t1) return 0;
  const pc = (a, b) => { const x = Math.max(Math.abs(a) - A, 0), y = Math.max(Math.abs(b) - B, 0); return x * x + y * y; };
  let m = Math.min(pc(a0, b0), pc(a1, b1));
  const dx = a1 - a0, dy = b1 - b0, l2 = dx * dx + dy * dy || 1;
  for (const [ea, eb] of [[-A, -B], [A, -B], [A, B], [-A, B]]) { const t = Math.max(0, Math.min(1, ((ea - a0) * dx + (eb - b0) * dy) / l2)); m = Math.min(m, (a0 + dx * t - ea) ** 2 + (b0 + dy * t - eb) ** 2); }
  return m;
}
export function caja(x, z, ax, az, hl, hw, que = '') {
  const l = Math.hypot(ax, az) || 1;
  const c = { tipo: 'caja', que, x, z, ax: ax / l, az: az / l, hl, hw };
  const ex = Math.abs(c.ax) * hl + Math.abs(c.az) * hw, ez = Math.abs(c.az) * hl + Math.abs(c.ax) * hw;
  c.bb = [x - ex, z - ez, x + ex, z + ez];
  c.choca = (r) => { // ejes separadores
    const dx = r.x - c.x, dz = r.z - c.z;
    for (const [nx, nz] of [[c.ax, c.az], [-c.az, c.ax], [r.ax, r.az], [-r.az, r.ax]]) {
      const pa = c.hl * Math.abs(c.ax * nx + c.az * nz) + c.hw * Math.abs(-c.az * nx + c.ax * nz), pb = r.hl * Math.abs(r.ax * nx + r.az * nz) + r.hw * Math.abs(-r.az * nx + r.ax * nz);
      if (Math.abs(dx * nx + dz * nz) >= pa + pb) return false;
    }
    return true;
  };
  return c;
}
export function capsula(ax, az, bx, bz, r, que = '') {
  const s = { tipo: 'capsula', que, ax, az, bx, bz, r, bb: [Math.min(ax, bx) - r, Math.min(az, bz) - r, Math.max(ax, bx) + r, Math.max(az, bz) + r] };
  s.choca = (c) => tramoCaja(c, ax, az, bx, bz) < r * r;
  return s;
}
export const circulo = (x, z, r, que = '') => capsula(x, z, x, z, r, que);
export function dentroPol(P, x, z) {
  let si = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < ((P[j][0] - P[i][0]) * (z - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) si = !si;
  return si;
}
export function poligono(P, que = '') {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, z] of P) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); }
  const o = { tipo: 'poligono', que, P, bb: [a, b, c, d] };
  o.cruza = (r) => { for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (tramoCaja(r, P[j][0], P[j][1], P[i][0], P[i][1]) === 0) return true; return false; };
  o.choca = (r) => dentroPol(P, r.x, r.z) || o.cruza(r);
  return o;
}
export class Indice {
  constructor(g = 16) { this.g = g; this.m = new Map(); this.grandes = []; }
  pon(o) {
    const g = this.g, [a, b, c, d] = o.bb;
    if ((c - a) * (d - b) > 4e6) { this.grandes.push(o); return; }
    for (let i = Math.floor(a / g); i <= Math.floor(c / g); i++) for (let j = Math.floor(b / g); j <= Math.floor(d / g); j++) { const k = i * 100003 + j; let l = this.m.get(k); if (!l) this.m.set(k, (l = [])); l.push(o); }
  }
  *cerca(a, b, c, d) {
    const g = this.g, vistos = new Set();
    for (let i = Math.floor(a / g); i <= Math.floor(c / g); i++) for (let j = Math.floor(b / g); j <= Math.floor(d / g); j++) for (const o of this.m.get(i * 100003 + j) || []) if (!vistos.has(o)) { vistos.add(o); yield o; }
    yield* this.grandes;
  }
  choca(r, ignora) {
    const g = this.g, [a, b, c, d] = r.bb;
    for (let i = Math.floor(a / g); i <= Math.floor(c / g); i++) for (let j = Math.floor(b / g); j <= Math.floor(d / g); j++) {
      const l = this.m.get(i * 100003 + j); if (!l) continue;
      for (const o of l) if (o.bb[0] < c && o.bb[2] > a && o.bb[1] < d && o.bb[3] > b && !(ignora && ignora(o)) && o.choca(r)) return o;
    }
    for (const o of this.grandes) if (!(ignora && ignora(o)) && o.choca(r)) return o;
    return null;
  }
}

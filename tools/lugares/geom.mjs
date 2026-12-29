// Geometría chica que comparten el generador y la revisión de las bencineras, techos y copas.
export const area = (p) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 2; };
export const centro = (p) => {
  const a = area(p);
  if (Math.abs(a) < 0.5) return [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
  let x = 0, z = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const c = p[j][0] * p[i][1] - p[i][0] * p[j][1]; x += (p[j][0] + p[i][0]) * c; z += (p[j][1] + p[i][1]) * c; }
  return [x / (6 * a), z / (6 * a)];
};
export const dentro = (p, x, z) => {
  let d = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) d = !d;
  return d;
};
export const aBorde = (p, x, z) => {
  let m = 1e9;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, az] = p[j], ex = p[i][0] - ax, ez = p[i][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)));
    m = Math.min(m, Math.hypot(x - ax - ex * t, z - az - ez * t));
  }
  return m;
};
// Rectángulo de centro (cx, cz), eje largo en el ángulo a (en el plano x, z) y medios lados u, v.
export const rect = (cx, cz, a, u, v) => {
  const c = Math.cos(a), s = Math.sin(a);
  return [[-u, -v], [u, -v], [u, v], [-u, v]].map(([p, q]) => [cx + p * c - q * s, cz + p * s + q * c]);
};
// El rectángulo más chico que encierra el contorno: { cx, cz, a, u, v } con u >= v.
export function caja(p) {
  let mejor = null;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = Math.atan2(p[i][1] - p[j][1], p[i][0] - p[j][0]), c = Math.cos(a), s = Math.sin(a);
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (const [x, z] of p) { const u = x * c + z * s, v = -x * s + z * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const A = (u1 - u0) * (v1 - v0);
    if (!mejor || A < mejor.A) { const u = (u0 + u1) / 2, v = (v0 + v1) / 2; mejor = { A, cx: u * c - v * s, cz: u * s + v * c, a, u: (u1 - u0) / 2, v: (v1 - v0) / 2 }; }
  }
  if (mejor.v > mejor.u) { [mejor.u, mejor.v] = [mejor.v, mejor.u]; mejor.a += Math.PI / 2; }
  return mejor;
}
// Puntos de una rejilla de paso `d` que caen dentro del contorno (siempre incluye el centro y las esquinas).
export function muestras(p, d = 1) {
  const x0 = Math.min(...p.map((q) => q[0])), x1 = Math.max(...p.map((q) => q[0])), z0 = Math.min(...p.map((q) => q[1])), z1 = Math.max(...p.map((q) => q[1]));
  const out = [];
  for (let x = x0 + d / 2; x < x1; x += d) for (let z = z0 + d / 2; z < z1; z += d) if (dentro(p, x, z)) out.push([x, z]);
  const c = centro(p);
  for (const [x, z] of p) out.push([x + (c[0] - x) * 0.02, z + (c[1] - z) * 0.02]);
  out.push(c);
  return out;
}
export const azar = (x, z, k = 0) => { let h = Math.imul(Math.round(x * 4), 374761393) ^ Math.imul(Math.round(z * 4), 668265263) ^ Math.imul(k + 1, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// Las casas que dibuja el juego, desde el volcado de la huella (tools/huella/dorada.mjs --datos): x, z, giro, medidas, alto.
export function casaDe(c, i) {
  const q = -c[i + 3], L = Math.floor(q / 1000) * 0.1, A = (q - Math.floor(q / 1000) * 1000) * 0.1;
  if (!(L > 0)) return null;
  const g = c[i + 2] % (2 * Math.PI), co = Math.cos(g), si = Math.sin(g), x = c[i], z = c[i + 1], hl = L / 2, ha = A / 2;
  const p = [[-hl, -ha], [hl, -ha], [hl, ha], [-hl, ha]].map(([lx, lz]) => [x + co * lx + si * lz, z - si * lx + co * lz]);
  return { x, z, co, si, hl, ha, p, alto: c[i + 4] };
}
export const enCasa = (h, x, z, m = 0) => { const ox = x - h.x, oz = z - h.z; return Math.abs(h.co * ox - h.si * oz) < h.hl + m && Math.abs(h.si * ox + h.co * oz) < h.ha + m; };

// ¿Se ve un letrero desde la calle? Lo usan signs.js (para elegir dónde ponerlo) y tools/letreros/visibles.mjs (para medir).
// Tres observadores a 1,7 m: en la vereda frente al local y 15 m a cada lado. Tapan las casas, los muros del centro, las torres
// y los cierros que no dejan ver. Se ve si desde alguno queda a menos de 70 grados de su normal y libres 2 de 3 puntos del tablero.
import { alto } from './cierros.js';
import { antetecho, esLocal } from './frentes_local.js';

const R = 46, COS = Math.cos(70 * Math.PI / 180), LEJOS = 45;

// Los observadores de un local: [[x, z, altura del ojo], …] y la calle (n: de la calle al local; t: a lo largo), o null sin calle.
export function mirones(streets, hf, x, z) {
  const st = streets && streets.nearest(x, z, 60); if (!st) return null;
  const { nx, nz, tx, tz, hw, d, px, pz } = st, fx = x - px, fz = z - pz, a = Math.max(0, Math.min(hw + 1, d - 0.5));
  const o = [0, -15, 15].map((t) => { const ox = fx + nx * a + tx * t, oz = fz + nz * a + tz * t; return [ox, oz, hf.height(ox, oz, true) + 1.7]; });
  return { o, nx, nz, tx, tz, hw, d, fx, fz };
}

// Cierro opaco: muro, tabla, portones de plancha y de tabla, seto, pirca, y la reja con plancha o lamas detrás (ver cierros.js).
export const tapa = (v) => { const k = Math.floor(v), tapada = ((v % 1) * 500) % 1 > 0.5; return k === 1 || k === 2 || k === 4 || k === 5 || k === 8 || k === 9 || ((k === 0 || k === 3 || k === 6) && tapada); };

// Lo que puede tapar alrededor de (x, z). casas: cajas; panos: tramos con su alto. Se junta una vez por local.
export function entorno({ props, hf, urban, solidos }, x, z, celdas = new Map()) { // celdas: los cierros ya leídos
  const casas = [], cierros = [], muros = [], caja = (cx, cz, c, s, hx, hz, y1, tipo, v, alza) => { if (Math.hypot(cx - x, cz - z) < R + Math.max(hx, hz)) casas.push({ x: cx, z: cz, c, s, hx, hz, y1, tipo, v, alza, r: Math.hypot(hx, hz) }); };
  if (props.real && props.types) {
    const C = props.types[5].cell, m = props.real[5];
    for (let i = Math.floor((x - R - 20) / C); i <= Math.floor((x + R + 20) / C); i++) for (let j = Math.floor((z - R - 20) / C); j <= Math.floor((z + R + 20) / C); j++) {
      const l = m.get(i * 65536 + j); if (!l) continue;
      for (let k = 0; k < l.length; k += 5) {
        const q = -l[k + 3]; if (!(q > 0) || Math.abs(l[k] - x) > R + 30 || Math.abs(l[k + 1] - z) > R + 30) continue;
        const L = Math.floor(q / 1000) * 0.1, W = (q - Math.floor(q / 1000) * 1000) * 0.1, v = l[k + 4], rot = l[k + 2] % (2 * Math.PI);
        caja(l[k], l[k + 1], Math.cos(rot), Math.sin(rot), L / 2, W / 2, hf.height(l[k], l[k + 1], true) - 0.5 + Math.max(1, Math.floor(v)) * 2.9 + 0.8, 'casa', v, esLocal(l[k + 2]) ? antetecho(v) : 0);
      }
    }
    const D = props.types[8].cell;
    for (let i = Math.floor((x - R) / D); i <= Math.floor((x + R) / D); i++) for (let j = Math.floor((z - R) / D); j <= Math.floor((z + R) / D); j++) {
      let l = celdas.get(i * 65536 + j); if (!l) celdas.set(i * 65536 + j, (l = props._realCell(8, i, j)));
      for (let k = 0; k < l.length; k += 6) {
        const c = Math.cos(l[k + 3]), s = Math.sin(l[k + 3]), h = l[k + 4] / 2, v = l[k + 5];
        cierros.push({ ax: l[k] - c * h, az: l[k + 2] + s * h, bx: l[k] + c * h, bz: l[k + 2] - s * h, y0: l[k + 1], y1: l[k + 1] + 0.15 + alto(v), v, giro: l[k + 3], largo: l[k + 4] });
      }
    }
  }
  if (solidos) { // torres y villas: los bloques macizos de city.js
    for (const b of solidos.b) {
      if (!b.nt || Math.abs(b.x - x) > R + 80 || Math.abs(b.z - z) > R + 80) continue;
      let a = 1e9, z1 = -1e9, y = -1e9; for (const [t, h] of b.T) { a = Math.min(a, t); z1 = Math.max(z1, t); y = Math.max(y, h); }
      const m = (a + z1) / 2; caja(b.x + b.nt[0] * m, b.z + b.nt[1] * m, b.nt[0], -b.nt[1], (z1 - a) / 2, b.S, y, 'torre');
    }
  }
  for (const u of urban ? urban.zonas : []) {
    const lx = x - u.x0, lz = z - u.z0; if (lx < -R || lz < -R || x > u.x1 + R || z > u.z1 + R) continue;
    const vistos = new Set();
    for (let j = Math.floor((lz - R) / 8); j <= Math.floor((lz + R) / 8); j++) for (let i = Math.floor((lx - R) / 8); i <= Math.floor((lx + R) / 8); i++) for (const w of u.segs.get(j * 4096 + i) || []) {
      if (vistos.has(w)) continue; vistos.add(w);
      muros.push({ ax: w.ax + u.x0, az: w.az + u.z0, bx: w.ax + w.dx * w.L + u.x0, bz: w.az + w.dz * w.L + u.z0, y1: u.b[w.e].techo, w, u });
    }
  }
  return { casas, cierros, muros, opacos: cierros.filter((c) => tapa(c.v)) };
}

// Qué tapa el tramo del ojo (ox, oz, oy) al punto (qx, qz, qy): 'casa', 'torre', 'edificio', 'cierro' o null.
export function corta(E, ox, oz, oy, qx, qz, qy) {
  const dx = qx - ox, dz = qz - oz, dy = qy - oy;
  const l2 = dx * dx + dz * dz || 1e-9;
  for (const b of E.casas) {
    const k0 = Math.max(0, Math.min(1, ((b.x - ox) * dx + (b.z - oz) * dz) / l2)), ex = b.x - ox - dx * k0, ez = b.z - oz - dz * k0; if (ex * ex + ez * ez > b.r * b.r) continue; // lejos del rayo
    // recorte del segmento contra la caja, en sus ejes
    const ax = b.c * (ox - b.x) - b.s * (oz - b.z), az = b.s * (ox - b.x) + b.c * (oz - b.z), ux = b.c * dx - b.s * dz, uz = b.s * dx + b.c * dz;
    let t0 = 0, t1 = 0.999;
    if (Math.abs(ux) < 1e-9) { if (Math.abs(ax) >= b.hx) continue; } else { let p = (-b.hx - ax) / ux, q = (b.hx - ax) / ux; if (p > q) [p, q] = [q, p]; t0 = Math.max(t0, p); t1 = Math.min(t1, q); }
    if (Math.abs(uz) < 1e-9) { if (Math.abs(az) >= b.hz) continue; } else { let p = (-b.hz - az) / uz, q = (b.hz - az) / uz; if (p > q) [p, q] = [q, p]; t0 = Math.max(t0, p); t1 = Math.min(t1, q); }
    if (t0 < t1 && t0 > 0 && oy + dy * t0 < b.y1) return b.tipo; // t0 = 0: el ojo está dentro de la caja y no cuenta
  }
  for (const [l, n] of [[E.muros, 'edificio'], [E.opacos, 'cierro']]) for (const m of l) {
    const ex = m.bx - m.ax, ez = m.bz - m.az, den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue;
    const t = ((m.ax - ox) * ez - (m.az - oz) * ex) / den; if (t <= 0 || t >= 0.999) continue;
    const k = ((m.ax - ox) * dz - (m.az - oz) * dx) / den; if (k < 0 || k > 1) continue;
    if (oy + dy * t < m.y1) return n;
  }
  return null;
}

// p: { x, y, z, yaw, w, h, dos (se lee por los dos lados) }. Devuelve null si se ve; si no, por qué: 'angulo', 'lejos' o lo que tapa.
export function porQueNo(E, M, p) {
  const nx = Math.sin(p.yaw), nz = Math.cos(p.yaw), tx = nz, tz = -nx, qy = p.y - p.h * 0.2;
  let causa = null; M.vio = null; // desde cuál se vio
  for (const [i, [ox, oz, oy]] of M.o.entries()) {
    const vx = ox - p.x, vz = oz - p.z, d = Math.hypot(vx, vz), cos = (vx * nx + vz * nz) / (d || 1);
    if (d > LEJOS) { causa ||= 'lejos'; continue; }
    if ((p.dos ? Math.abs(cos) : cos) <= COS) { causa ||= 'angulo'; continue; }
    const lado = cos < 0 ? -1 : 1; let libres = 0, por = null;
    for (const k of [0, -0.35, 0.35]) {
      const c = corta(E, ox, oz, oy, p.x + tx * p.w * k + nx * 0.02 * lado, p.z + tz * p.w * k + nz * 0.02 * lado, qy);
      if (c) por = c; else libres++;
    }
    if (libres >= 2) { M.vio = i; return null; }
    if (por && (causa === null || causa === 'angulo' || causa === 'lejos')) causa = por;
  }
  return causa || 'lejos';
}

// En una esquina el letrero puede mirar a la otra calle: ¿se ve desde la que tiene enfrente? (Si sí, no se muda.)
export function deFrente(E, streets, hf, p) {
  const nx = Math.sin(p.yaw), nz = Math.cos(p.yaw);
  for (let d = 3; d <= 30; d += 2) {
    const x = p.x + nx * d, z = p.z + nz * d, st = streets.nearest(x, z, 20);
    if (st && st.d < st.hw + 1.2) return !porQueNo(E, { o: [[x, z, hf.height(x, z, true) + 1.7]] }, p);
  }
  return false;
}

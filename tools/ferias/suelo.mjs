// Lo que hay en la calle donde puede ir una feria: calzadas del juego, casas, cierros y árboles finales (huella.mjs), postes del
// tendido, objetos de calle, canchas, piscinas, edificios altos, villas y pasos sobre nivel. Lo usan arma.mjs y revisa.mjs.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { obstaculos, Rejilla, URBANO } from '../lugares/obstaculos.mjs';
import { leer as leerCanchas, dentro as enCancha, CANCHA, PISO, PIEZA, PISCINA } from '../../src/canchas_datos.js';

export const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const aTramo = (x, z, s) => {
  const dx = s.bx - s.ax, dz = s.bz - s.az, t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - s.ax - dx * t, z - s.az - dz * t);
};

export async function suelo(huella) {
  const O = await obstaculos(repo, huella), discos = new Rejilla(), canchas = new Rejilla();
  const disco = (x, z, r, que) => discos.pon({ x, z, r, que }, x - r - 3, z - r - 3, x + r + 3, z + r + 3);
  for (const f of fs.readdirSync(huella)) {
    if (!f.endsWith('.arboles.f64')) continue;
    const b = fs.readFileSync(path.join(huella, f)), a = new Float64Array(b.buffer, b.byteOffset, b.length / 8);
    for (let i = 0; i < a.length; i += 5) disco(a[i], a[i + 1], 0.12 * a[i + 3] + 0.1, 'árbol');
  }
  // postes del tendido, con la regla de roadside.js: cada 38 m, a 1,3 m de la calzada
  const vistos = new Set();
  for (const l of O.calles.c.values()) for (const s of l) {
    if (vistos.has(s) || !s.calle) continue; vistos.add(s);
    const L = Math.hypot(s.bx - s.ax, s.bz - s.az); if (L < 2) continue;
    const tx = (s.bx - s.ax) / L, tz = (s.bz - s.az) / L, a0 = s.ax * tx + s.az * tz;
    for (let q = Math.ceil(a0 / 38); q <= Math.floor((a0 + L) / 38); q++) { const d = q * 38 - a0; disco(s.ax + tx * d - tz * (s.hw + 1.3), s.az + tz * d + tx * (s.hw + 1.3), 0.15, 'poste'); }
  }
  // semáforos, grifos, vallas, basureros, bancas y quioscos
  for (const dir of ['objetos_calle', 'vereda_viva']) for (const f of fs.readdirSync(path.join(repo, 'data', dir))) {
    const m = f.match(/^(-?\d+)_(-?\d+)\.bin$/); if (!m) continue;
    const b = zlib.gunzipSync(fs.readFileSync(path.join(repo, 'data', dir, f)));
    for (let k = 0, n = b.readUInt32LE(4), o = 8; k < n; k++, o += 8) {
      const tipo = b[o + 4], r = [0.2, 0.2, 0.25, 0, 2.0, 0.5, 0.4, 0.9, 1.2][tipo];
      if (r) disco(+m[1] * 4096 + b.readUInt16LE(o) / 10, +m[2] * 4096 + b.readUInt16LE(o + 2) / 10, r, 'objeto');
    }
  }
  for (const f of fs.readdirSync(path.join(repo, 'data/canchas'))) {
    const m = f.match(/^(-?\d+)_(-?\d+)\.bin$/); if (!m) continue;
    const b = zlib.gunzipSync(fs.readFileSync(path.join(repo, 'data/canchas', f)));
    for (const c of leerCanchas(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), +m[1], +m[2])) {
      if (c.clase === PIEZA) { disco(c.x, c.z, 1.6, 'juego'); continue; }
      const r = Math.hypot(c.L || 1, c.W || 1) / 2 + 2; canchas.pon(c, c.x - r, c.z - r, c.x + r, c.z + r);
    }
  }
  O.discos = discos; O.canchas = canchas;

  // ¿Qué estorba a un rectángulo de centro (x, z), eje (ux, uz), medio largo a y medio ancho b? null si nada.
  O.estorba = (x, z, ux, uz, a, b) => {
    const R = Math.hypot(a, b), local = (px, pz) => [(px - x) * ux + (pz - z) * uz, (pz - z) * ux - (px - x) * uz];
    const toca = (px, pz, r) => { const [u, v] = local(px, pz); return Math.hypot(Math.max(0, Math.abs(u) - a), Math.max(0, Math.abs(v) - b)) < r; };
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const d of discos.en(x + i * R, z + j * R)) if (toca(d.x, d.z, d.r)) return d.que;
    for (let i = 0; i <= 6; i++) for (let j = 0; j <= 4; j++) {
      const u = (i / 3 - 1) * a, v = (j / 2 - 1) * b, px = x + u * ux - v * uz, pz = z + u * uz + v * ux;
      if (O.casa(px, pz, 0.05)) return 'casa';
      if (O.cierro(px, pz, 0.25)) return 'cierro';
      if (O.urbano(px, pz)) return 'centro';
      for (const c of canchas.en(px, pz)) if ((c.clase === CANCHA || c.clase === PISO || c.clase === PISCINA) && enCancha(c, px, pz, 0.2)) return 'cancha';
    }
    return null;
  };
  // Tramos de calzada cerca de (x, z).
  O.cerca = (x, z, r = 24) => { const s = new Set(); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const t of O.calles.en(x + i * r, z + j * r)) s.add(t); return s; };
  O.aTramo = aTramo;
  return O;
}
export { URBANO };

// ¿Se pisan dos rectángulos {x, z, ux, uz, a, b}? (ejes separadores, con 4 cm de holgura)
export function chocan(p, q) {
  const dx = q.x - p.x, dz = q.z - p.z;
  for (const [ex, ez] of [[p.ux, p.uz], [-p.uz, p.ux], [q.ux, q.uz], [-q.uz, q.ux]]) {
    const rp = p.a * Math.abs(p.ux * ex + p.uz * ez) + p.b * Math.abs(p.ux * ez - p.uz * ex);
    const rq = q.a * Math.abs(q.ux * ex + q.uz * ez) + q.b * Math.abs(q.ux * ez - q.uz * ex);
    if (Math.abs(dx * ex + dz * ez) > rp + rq - 0.04) return false;
  }
  return true;
}

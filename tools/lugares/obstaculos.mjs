// Lo que no se puede pisar al poner canchas, juegos y piscinas: calzadas, veredas, casas, torres, edificios de villas y cierros.
// Se usan las calles y veredas del juego tal como están en data/, y las casas y cierros FINALES que deja la huella dorada:
//   node tools/huella/dorada.mjs . antes.json --datos <carpeta>
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { registerHooks } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';

export const URBANO = [13117, 42594, 14322, 43814]; // el centro lo dibuja urban.js: ahí no se pone nada
const G = 32; // m: celda de la rejilla

export class Rejilla {
  constructor() { this.c = new Map(); }
  pon(o, x0, z0, x1, z1) {
    for (let i = Math.floor(x0 / G); i <= Math.floor(x1 / G); i++) for (let j = Math.floor(z0 / G); j <= Math.floor(z1 / G); j++) {
      const k = i * 100000 + j; let l = this.c.get(k); if (!l) this.c.set(k, (l = [])); l.push(o);
    }
  }
  en(x, z) { return this.c.get(Math.floor(x / G) * 100000 + Math.floor(z / G)) || []; }
}

const aTramo = (x, z, ax, az, bx, bz) => {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
};

export function lineas(archivo) {
  const b = zlib.gunzipSync(fs.readFileSync(archivo)), hl = b.readUInt32LE(0), h = JSON.parse(b.subarray(4, 4 + hl));
  let p = 4 + hl;
  const v = () => { let r = 0, s = 0; for (;;) { const q = b[p++]; r += (q & 127) * 2 ** s; s += 7; if (q < 128) return r; } };
  const zz = (n) => (n % 2 ? -(n + 1) / 2 : n / 2), out = [];
  for (const k of h.classes) for (let i = 0; i < k.count; i++) {
    const hw = v() / 20, n = v(); let x = 0, y = 0; const q = [];
    for (let j = 0; j < n; j++) { x += zz(v()); y += zz(v()); q.push(x * h.unit, y * h.unit); }
    out.push({ clase: k.name, hw, q });
  }
  return out;
}

export async function obstaculos(repo, huella) {
  const D = path.join(repo, 'data'), calles = new Rejilla(), veredas = new Rejilla(), casas = new Rejilla(), cierros = new Rejilla();
  const tramo = (ax, az, bx, bz, hw, calle) => {
    const s = { ax, az, bx, bz, hw, calle };
    calles.pon(s, Math.min(ax, bx) - hw - 2, Math.min(az, bz) - hw - 2, Math.max(ax, bx) + hw + 2, Math.max(az, bz) + hw + 2);
  };
  for (const f of ['lines', 'streets_ter', 'streets_res']) for (const l of lineas(path.join(D, f + '.bin'))) {
    if (!['pav', 'ter', 'res', 'dirt'].includes(l.clase)) continue;
    for (let i = 0; i + 3 < l.q.length; i += 2) tramo(l.q[i], l.q[i + 1], l.q[i + 2], l.q[i + 3], l.hw, true);
  }
  { // vías interiores para autos (las mismas de src/paso.js)
    const b = zlib.gunzipSync(fs.readFileSync(path.join(D, 'interiores.bin'))), n = b.readUInt32LE(4); let o = 8, X = 0, Y = 0;
    const u = () => { let r = 0, s = 0, q; do { q = b[o++]; r |= (q & 127) << s; s += 7; } while (q > 127); return r; }, z = () => { const v = u(); return (v >>> 1) ^ -(v & 1); };
    for (let i = 0; i < n; i++) {
      const k = u(), hw = u() / 20, q = u();
      for (let j = 0; j < q; j++) { const x0 = X, y0 = Y; X += z(); Y += z(); if (j && k <= 2 && hw >= 1.5) tramo(x0 * 0.2, y0 * 0.2, X * 0.2, Y * 0.2, hw, false); }
    }
  }
  for (const f of fs.readdirSync(path.join(D, 'veredas'))) {
    if (!f.endsWith('.bin')) continue;
    const b = zlib.gunzipSync(fs.readFileSync(path.join(D, 'veredas', f))), n = b.readUInt32LE(0); let p = 4;
    for (let r = 0; r < n; r++) {
      const m = b.readUInt16LE(p); p += 2; let antes = null;
      for (let i = 0; i < m; i++, p += 14) {
        const x = b.readUInt32LE(p) / 100, z = b.readUInt32LE(p + 4) / 100, a = (b.readUInt16LE(p + 8) / 65536) * 2 * Math.PI, w = (b[p + 10] + b[p + 11] + b[p + 12]) / 10;
        const c = [x, z, x + Math.cos(a) * w, z + Math.sin(a) * w];
        if (antes) {
          const q = [antes[0], antes[1], c[0], c[1], c[2], c[3], antes[2], antes[3]], xs = [q[0], q[2], q[4], q[6]], zs = [q[1], q[3], q[5], q[7]];
          veredas.pon(q, Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs));
        }
        antes = c;
      }
    }
  }
  const rect = (R, cx, cz, ux, uz, hl, ha, extra = 0) => {
    const r = Math.hypot(hl, ha) + 2 + extra;
    R.pon({ cx, cz, ux, uz, hl, ha }, cx - r, cz - r, cx + r, cz + r);
  };
  let nc = 0;
  for (const f of fs.readdirSync(huella)) {
    const b = fs.readFileSync(path.join(huella, f)), a = new Float64Array(b.buffer, b.byteOffset, b.length / 8);
    if (f.endsWith('.casas.f64')) for (let i = 0; i < a.length; i += 5) {
      const q = -a[i + 3], L = Math.floor(q / 1000) * 0.1, A = (q - Math.floor(q / 1000) * 1000) * 0.1;
      if (L <= 0) continue;
      const rot = a[i + 2] % (2 * Math.PI);
      rect(casas, a[i], a[i + 1], Math.cos(rot), -Math.sin(rot), L / 2, A / 2); nc++;
    }
    if (f.endsWith('.cierros.f64')) for (let i = 0; i < a.length; i += 5) {
      const x = a[i], z = a[i + 1], g = a[i + 2], l = a[i + 3];
      const s = { ax: x - (Math.cos(g) * l) / 2, az: z + (Math.sin(g) * l) / 2, bx: x + (Math.cos(g) * l) / 2, bz: z - (Math.sin(g) * l) / 2 };
      cierros.pon(s, Math.min(s.ax, s.bx) - 3, Math.min(s.az, s.bz) - 3, Math.max(s.ax, s.bx) + 3, Math.max(s.az, s.bz) + 3);
    }
  }
  if (!nc) throw new Error('falta la huella: node tools/huella/dorada.mjs . antes.json --datos <carpeta>');
  for (const [x, z, L, W, a] of JSON.parse(fs.readFileSync(path.join(D, 'skyline.json')))) rect(casas, x, z, Math.cos(a / 1000), Math.sin(a / 1000), L / 2, W / 2);

  // villas por tipología: los mismos edificios que dibuja el juego (src/conjuntos.js)
  registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: pathToFileURL(path.join(repo, 'vendor/three.module.min.js')).href, shortCircuit: true } : n(s, c)) });
  const real = globalThis.fetch;
  globalThis.location = { search: '', href: 'http://localhost/' };
  globalThis.fetch = async (u) => { const f = fileURLToPath(String(u).split('?')[0]); return fs.existsSync(f) ? new Response(fs.readFileSync(f)) : new Response(null, { status: 404 }); };
  const { Conjuntos } = await import(pathToFileURL(path.join(repo, 'src/conjuntos.js')).href);
  const villas = await Conjuntos.carga({ hf: { height: () => 0 }, env: {} });
  for (const m of villas.indice) await villas.baja(m.id);
  globalThis.fetch = real;
  for (const e of villas.ed) rect(casas, e.x, e.z, e.ux, e.uz, e.largo / 2, e.ancho / 2);

  const enRect = (r, x, z, m) => { const dx = x - r.cx, dz = z - r.cz; return Math.abs(dx * r.ux + dz * r.uz) < r.hl + m && Math.abs(dz * r.ux - dx * r.uz) < r.ha + m; };
  const enQuad = (q, x, z) => {
    let dentro = false;
    for (let i = 0, j = 3; i < 4; j = i++) {
      const xi = q[i * 2], zi = q[i * 2 + 1], xj = q[j * 2], zj = q[j * 2 + 1];
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) dentro = !dentro;
    }
    return dentro;
  };
  const O = {
    calles, casas, cierros,
    calzada: (x, z, m = 0.1) => calles.en(x, z).some((s) => aTramo(x, z, s.ax, s.az, s.bx, s.bz) < s.hw + m),
    vereda: (x, z) => veredas.en(x, z).some((q) => enQuad(q, x, z)),
    casa: (x, z, m = 0) => casas.en(x, z).some((r) => enRect(r, x, z, m)),
    cierro: (x, z, m) => cierros.en(x, z).some((s) => aTramo(x, z, s.ax, s.az, s.bx, s.bz) < m),
    urbano: (x, z) => x > URBANO[0] - 5 && x < URBANO[2] + 5 && z > URBANO[1] - 5 && z < URBANO[3] + 5,
    ocupado: (x, z) => O.calzada(x, z) || O.vereda(x, z) || O.casa(x, z) || O.urbano(x, z),
    // la calle más cercana (no los pasillos): [distancia, ux, uz, px, pz, medio ancho] o null
    calle(x, z) {
      let m = null;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const s of calles.en(x + i * G, z + j * G)) {
        if (!s.calle) continue;
        const d = aTramo(x, z, s.ax, s.az, s.bx, s.bz);
        if (!m || d < m[0]) {
          const l = Math.hypot(s.bx - s.ax, s.bz - s.az) || 1, ux = (s.bx - s.ax) / l, uz = (s.bz - s.az) / l, t = Math.max(0, Math.min(l, (x - s.ax) * ux + (z - s.az) * uz));
          m = [d, ux, uz, s.ax + ux * t, s.az + uz * t, s.hw];
        }
      }
      return m;
    },
  };
  return O;
}

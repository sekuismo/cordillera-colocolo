// Puntos para mirar una feria: desde el pasillo, desde la esquina y de lejos. Lee data/ferias/ y lista.csv.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { leer, punto, PASO } from '../../src/ferias_datos.js';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), D = path.join(repo, 'data/ferias');
export function ferias() {
  const idx = JSON.parse(fs.readFileSync(path.join(D, 'index.json'))), F = new Map();
  for (const f of fs.readdirSync(D)) if (f.endsWith('.bin')) { const b = zlib.gunzipSync(fs.readFileSync(path.join(D, f))); for (const r of leer(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))) F.set(r.id, r); }
  const csv = fs.readFileSync(path.join(repo, 'tools/ferias/lista.csv'), 'utf8').trim().split('\n').slice(1).map((l) => [...l.matchAll(/("(?:[^"]|"")*"|[^,]*)(,|$)/g)].map((m) => m[1].replace(/^"|"$/g, '')));
  const fila = new Map(csv.map((c) => [+c[0], { comuna: c[1], nombre: c[2], calle: c[3], confianza: c[4], puestos: +c[5] }]));
  return idx.map(([id, x, z, R, d, h0, h1, nombre]) => ({ id, x, z, R, d, h0: h0 / 4, h1: h1 / 4, nombre, ...fila.get(id), f: F.get(id) }));
}
export const diaDe = (q) => [0, 6, 3, 5, 2, 4, 1].find((d) => q.d & (1 << d));
// En el metro m del recorrido: punto y dirección.
export function en(q, m) {
  const f = q.f, o = punto(f, m), a = punto(f, m - 3), b = punto(f, m + 3), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return { x: o[0], z: o[1], ux: (b[0] - a[0]) / l, uz: (b[1] - a[1]) / l };
}
export function vistas(q) {
  const L = q.f.ranuras.length * PASO, m = Math.min(L * 0.45, L - 20), a = en(q, Math.max(0, m)), ini = en(q, 0);
  const V = (ojo, mira, pies) => ({ pies, ojo, mira });
  return {
    pasillo: V([a.x, 1.62, a.z], [a.x + a.ux * 10, 1.25, a.z + a.uz * 10], [a.x - a.ux * 3, a.z - a.uz * 3]),
    esquina: V([ini.x - ini.ux * 11 - ini.uz * 1.5, 2.3, ini.z - ini.uz * 11 + ini.ux * 1.5], [ini.x + ini.ux * 8, 1.3, ini.z + ini.uz * 8], [ini.x - ini.ux * 14, ini.z - ini.uz * 14]),
    lejos: V([a.x - a.ux * 55 - a.uz * 30, 26, a.z - a.uz * 55 + a.ux * 30], [a.x + a.ux * 5, 1, a.z + a.uz * 5], [a.x - a.ux * 20, a.z - a.uz * 20]),
  };
}

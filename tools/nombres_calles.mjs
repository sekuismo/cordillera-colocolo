// Correcciones a los nombres de calle de OpenStreetMap (erratas, tildes y eñes), contrastadas con el INE y con
// direcciones. Las usa build_street_names.mjs; para corregir los datos ya armados: node tools/nombres_calles.mjs
//
// nombres_calles_correcciones.json: [[nombre actual, nombre corregido, [[x, z], …]], …]. Con puntos, solo cambia el
// tramo que pasa a menos de 25 m de uno de ellos (metros del mundo); sin puntos, cambia en toda el área. Un nombre
// corregido vacío quita el rótulo ("entrada", "automac": pistas de servicio, no calles).
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DATA } from './config.mjs';

const ZONE = 4096, R2 = 25 * 25;
const lista = new Map();
for (const [de, a, cerca] of JSON.parse(await fs.readFile(new URL('./nombres_calles_correcciones.json', import.meta.url), 'utf8'))) {
  if (!lista.has(de)) lista.set(de, []);
  lista.get(de).push({ a, cerca });
}
const toca = (pts, x, z) => {
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const ax = pts[i], az = pts[i + 1], dx = pts[i + 2] - ax, dz = pts[i + 3] - az, l = dx * dx + dz * dz;
    const t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)) : 0, ex = ax + dx * t - x, ez = az + dz * t - z;
    if (ex * ex + ez * ez < R2) return true;
  }
  return false;
};
// pts: [x0, z0, x1, z1, …] en metros del mundo.
export function corregirNombre(nombre, pts) {
  for (const { a, cerca } of lista.get(nombre) || []) if (!cerca || cerca.some(([x, z]) => toca(pts, x, z))) return a;
  return nombre;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = path.join(DATA, 'zones', 'names'); let zonas = 0, tramos = 0;
  for (const f of await fs.readdir(dir)) {
    if (f === 'index.json') continue;
    const [ix, iz] = f.slice(0, -5).split('_').map(Number), antes = await fs.readFile(path.join(dir, f), 'utf8'), m = new Map();
    for (const [n, c, ...ts] of JSON.parse(antes)) for (const t of ts) {
      const nuevo = lista.has(n) ? corregirNombre(n, t.map((v, i) => v + (i % 2 ? iz : ix) * ZONE)) : n;
      if (nuevo !== n) tramos++;
      if (!nuevo) continue;
      const e = m.get(nuevo); if (e) { e.c = Math.min(e.c, c); e.t.push(t); } else m.set(nuevo, { c, t: [t] });
    }
    const body = JSON.stringify([...m].map(([n, e]) => [n, e.c, ...e.t]));
    if (body !== antes.trimEnd()) { await fs.writeFile(path.join(dir, f), body); zonas++; }
  }
  console.log(`${tramos} tramos corregidos en ${zonas} zonas`);
}

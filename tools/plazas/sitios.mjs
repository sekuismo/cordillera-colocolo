// Las vistas de las láminas y del informe: por cada plaza o parque, desde la entrada y desde adentro.
//   node tools/plazas/sitios.mjs sitios.json
import fs from 'node:fs';
import zlib from 'node:zlib';
import { leer, ZONA, SENDEROS, FAROL, BANCA } from '../../src/plazas_datos.js';
import { amuebla, enPoli } from '../../src/plazas_armado.js';

export const LUGARES = [
  ['maipu', 'w196801551'], ['la_florida', 'w552924593'], ['puente_alto', 'w447570279'], ['nunoa', 'w225735295'], ['quilicura', 'w544020731'], ['san_bernardo', 'w222513039'],
  ['independencia', 'w733359432'], ['pudahuel', 'w262150695'], ['penalolen', 'w447470467'], ['la_pintana', 'w230935139'], ['recoleta', 'w734645655'], ['san_miguel', 'w90955796'],
  ['las_condes', 'w348441963'], ['quinta_normal', 'w323641503'], ['providencia', 'w297301116'], ['el_bosque', 'w721785480'], ['renca', 'w607217717'], ['las_piramides', 'w432261693'],
  ['parque_quinta', 'w23394922'], ['parque_ohiggins', 'w14817188'], ['parque_araucano', 'w22371383'], ['parque_hurtado', 'w220750456'],
];
const json = JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('plazas.json.gz', import.meta.url))));
const zonas = new Map();
const zona = (i, j) => { const k = i + '_' + j; if (!zonas.has(k)) { const f = new URL(`../../data/plazas/${k}.bin`, import.meta.url); let l = []; if (fs.existsSync(f)) { const b = zlib.gunzipSync(fs.readFileSync(f)); l = leer(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), i, j); } zonas.set(k, l); } return zonas.get(k); };
export function lugar(id) {
  const p = json.parque.find((q) => q.id === id).p, cx = p.reduce((s, q) => s + q[0], 0) / p.length, cz = p.reduce((s, q) => s + q[1], 0) / p.length;
  let mejor = null, md = 1e9;
  for (const o of zona(Math.floor(cx / ZONA), Math.floor(cz / ZONA))) { const d = Math.hypot((o.x0 + o.x1) / 2 - cx, (o.z0 + o.z1) / 2 - cz); if (d < md) { md = d; mejor = o; } }
  let n = 0; const a = amuebla(mejor, () => { const v = (mejor.bits[n >> 3] >> (n & 7)) & 1; n++; return v === 1; });
  return { o: mejor, ...a, cx, cz };
}
const rumbo = (dx, dz) => Math.round(((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360);
export function vistas(nombre, id) {
  const { o, cosas, cx, cz } = lugar(id), P = o.p;
  const senderos = o.lineas.filter((l) => SENDEROS.includes(l.tipo)).sort((a, b) => b.p.length - a.p.length);
  const muebles = cosas.filter((c) => c.t === BANCA || c.t === FAROL);
  // lo más amoblado manda: el centro de las bancas y faroles más juntos
  let foco = [cx, cz], mejor = -1;
  for (const c of muebles) { const k = muebles.filter((q) => Math.hypot(q.x - c.x, q.z - c.z) < 25).length - Math.hypot(c.x - cx, c.z - cz) / 200; if (k > mejor) { mejor = k; foco = [c.x, c.z]; } }
  // entrada: un punto del borde desde donde se vea el foco, unos 2 m por fuera
  const fines = senderos.flatMap((l) => [[l.p[0], l.p[1]], [l.p[l.p.length - 2], l.p[l.p.length - 1]]]);
  const borde = []; for (let i = 0; i < P.length; i += 2) { const j = (i + 2) % P.length; for (let t = 0; t < 1; t += 0.25) borde.push([P[i] + (P[j] - P[i]) * t, P[i + 1] + (P[j + 1] - P[i + 1]) * t]); }
  const nota = (q) => { const d = Math.hypot(q[0] - foco[0], q[1] - foco[1]); return -Math.abs(d - 22) + (fines.some((f) => Math.hypot(f[0] - q[0], f[1] - q[1]) < 4) ? 12 : 0); };
  const e = borde.sort((a, b) => nota(b) - nota(a))[0];
  let dx = foco[0] - e[0], dz = foco[1] - e[1]; const d = Math.hypot(dx, dz) || 1;
  const entrada = { n: nombre + '_entrada', x: +(e[0] - (dx / d) * 1.5).toFixed(1), z: +(e[1] - (dz / d) * 1.5).toFixed(1), r: rumbo(dx, dz), baja: 1.1 };
  // adentro: sobre un sendero, mirando a lo largo
  let dentro = null, md = -1e9;
  for (const l of senderos) for (let i = 2; i < l.p.length; i += 2) {
    const ax = l.p[i - 2], az = l.p[i - 1], L = Math.hypot(l.p[i] - ax, l.p[i + 1] - az); if (L < 4) continue;
    const ux = (l.p[i] - ax) / L, uz = (l.p[i + 1] - az) / L;
    for (const s of [1, -1]) {
      const x = s > 0 ? ax : l.p[i], z = s > 0 ? az : l.p[i + 1];
      const k = muebles.filter((q) => { const vx = q.x - x, vz = q.z - z, av = (vx * ux + vz * uz) * s; return av > 3 && av < 30 && Math.abs(vx * uz - vz * ux) < av * 0.7; }).length + Math.min(L, 30) / 15;
      if (k > md) { md = k; dentro = { n: nombre + '_dentro', x: +x.toFixed(1), z: +z.toFixed(1), r: rumbo(ux * s, uz * s), baja: 1.1 }; }
    }
  }
  if (!dentro) { const x = enPoli(P, cx, cz) ? cx : foco[0], z = enPoli(P, cx, cz) ? cz : foco[1]; dentro = { n: nombre + '_dentro', x: +x.toFixed(1), z: +z.toFixed(1), r: (entrada.r + 120) % 360, baja: 1.1 }; }
  return [entrada, dentro];
}
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(LUGARES.flatMap(([n, id]) => vistas(n, id))));

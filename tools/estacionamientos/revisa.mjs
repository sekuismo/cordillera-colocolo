// Revisión aparte: ningún vehículo montado en nada. No usa las pruebas del generador: muestrea puntos (cada 25 cm) de la planta
// de cada vehículo, leída de data/estacionamientos/, y pregunta por cada punto.
//   node tools/estacionamientos/revisa.mjs <carpeta de trabajo de generar.mjs>
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fuentes, lee } from './comun.mjs';
import { leer, ANCHO, LARGO } from '../../src/estacionamientos_datos.js';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(fileURLToPath(import.meta.url), '../../..'), trabajo = process.argv[2];
const S = await fuentes(repo), { F } = S;
const G = 8, mapa = new Map(), clave = (i, j) => i * 100003 + j;
const pon = (x0, z0, x1, z1, o) => { for (let i = Math.floor(x0 / G); i <= Math.floor(x1 / G); i++) for (let j = Math.floor(z0 / G); j <= Math.floor(z1 / G); j++) { let l = mapa.get(clave(i, j)); if (!l) mapa.set(clave(i, j), (l = [])); l.push(o); } };
const caja = (x, z, ax, az, hl, hw, que) => { const r = Math.hypot(hl, hw); pon(x - r, z - r, x + r, z + r, { que, en: (px, pz) => Math.abs((px - x) * ax + (pz - z) * az) <= hl && Math.abs((pz - z) * ax - (px - x) * az) <= hw }); };
const tramo = (a, b, c, d, r, que) => { const ex = c - a, ez = d - b, l2 = ex * ex + ez * ez || 1; pon(Math.min(a, c) - r, Math.min(b, d) - r, Math.max(a, c) + r, Math.max(b, d) + r, { que, en: (px, pz) => { const t = Math.max(0, Math.min(1, ((px - a) * ex + (pz - b) * ez) / l2)); return (px - a - ex * t) ** 2 + (pz - b - ez * t) ** 2 < r * r; } }); };
for (const f of fs.readdirSync(trabajo).filter((f) => /^obs\d\.gz$/.test(f))) {
  const o = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(trabajo, f))));
  for (const [x, z, ax, az, hl, hw] of o.rects) caja(x, z, ax, az, hl, hw, 'casa o edificio');
  for (const [a, b, c, d, r] of o.segs) tramo(a, b, c, d, r * 0.7, 'muro o reja');
  for (const [x, z] of o.circs) tramo(x, z, x, z, 0.25, 'árbol');
}
{ const { montar } = await import('../huella/arnes.mjs'), J = await montar({ repo });
  for (const n of ['pav', 'ter', 'res', 'dirt']) { const c = J.data.lines[n]; if (!c) continue; for (let k = 0; k < c.types.length; k++) if (c.types[k] / 20 >= 1.5) for (let i = c.offsets[k]; i < c.offsets[k + 1] - 1; i++) tramo(c.coords[i * 2], c.coords[i * 2 + 1], c.coords[i * 2 + 2], c.coords[i * 2 + 3], c.types[k] / 20, 'calle'); } }
for (const v of S.interiores) if (v.k <= 2) for (let i = 1; i < v.p.length; i++) tramo(...v.p[i - 1], ...v.p[i], v.hw * 0.6, 'pasillo');
for (const o of S.portones) tramo(o.x, o.z, o.x, o.z, o.r - 0.4, 'portón');
for (const o of S.canchas) if (o.clase !== F.PIEZA) { const r = Math.hypot(o.L || 1, o.W || 1) / 2 + 1; pon(o.x - r, o.z - r, o.x + r, o.z + r, { que: 'cancha', en: (x, z) => F.dentro(o, x, z) }); }
// los vehículos y lo parado que pone la propia capa
const autos = [];
const dir = path.join(repo, 'data/estacionamientos');
for (const k of JSON.parse(fs.readFileSync(path.join(dir, 'index.json')))) {
  const b = lee(path.join(dir, k + '.bin')), [i, j] = k.split('_').map(Number), { filas, cosas } = leer(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), i, j);
  for (const f of filas) for (let q = 0; q < f.n; q++) autos.push({ x: f.x - f.az * ANCHO[f.k] * q, z: f.z + f.ax * ANCHO[f.k] * q, ax: f.ax, az: f.az, k: f.k });
  for (const [a, b_, c, d] of cosas.rejas || []) tramo(a, b_, c, d, 0.05, 'reja propia');
  for (const [x, z, a] of cosas.casetas || []) caja(x, z, Math.cos(a), Math.sin(a), 1.2, 1.0, 'caseta');
  for (const [x, z] of cosas.pes || []) tramo(x, z, x, z, 0.1, 'letrero');
}
// planta mayor de cada clase (con lo que el juego la corre dentro del puesto)
const HL = [2.42, 2.42, 2.42, 2.42, 2.3, 6.02, 2.92, 2.23, 2.2, 2.42, 2.42], HW = [1.04, 1.04, 1.04, 1.04, 0.95, 1.28, 1.03, 0.9, 0.95, 1.04, 1.04];
const cuenta = {}, ejemplo = {};
const planta = (a) => { let ax = a.ax, az = a.az; if (a.k === 4) { const co = Math.cos(0.42), si = Math.sin(0.42); [ax, az] = [ax * co - az * si, ax * si + az * co]; } return { x: a.x, z: a.z, ax, az, hl: HL[a.k], hw: HW[a.k] }; };
const P = autos.map(planta), celdas = new Map();
P.forEach((p, n) => { const k = clave(Math.floor(p.x / 16), Math.floor(p.z / 16)); let l = celdas.get(k); if (!l) celdas.set(k, (l = [])); l.push(n); });
let montados = 0;
P.forEach((p, n) => {
  const vecinos = [], i = Math.floor(p.x / 16), j = Math.floor(p.z / 16);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const m of celdas.get(clave(i + a, j + b)) || []) if (m !== n && Math.hypot(P[m].x - p.x, P[m].z - p.z) < p.hl + P[m].hl + 1) vecinos.push(P[m]);
  let mal = null;
  for (let u = -p.hl; !mal && u <= p.hl + 1e-9; u += p.hl / Math.ceil(p.hl / 0.25)) for (let v = -p.hw; !mal && v <= p.hw + 1e-9; v += p.hw / Math.ceil(p.hw / 0.25)) {
    const x = p.x + p.ax * u - p.az * v, z = p.z + p.az * u + p.ax * v;
    for (const o of mapa.get(clave(Math.floor(x / G), Math.floor(z / G))) || []) if (!(autos[n].k === 7 && (o.que === 'calle' || o.que === 'pasillo')) && o.en(x, z)) { mal = o.que; break; }
    if (!mal) for (const q of vecinos) if (Math.abs((x - q.x) * q.ax + (z - q.z) * q.az) < q.hl - 0.02 && Math.abs((z - q.z) * q.ax - (x - q.x) * q.az) < q.hw - 0.12) { mal = 'otro vehículo'; break; }
  }
  if (mal) { montados++; cuenta[mal] = (cuenta[mal] || 0) + 1; (ejemplo[mal] ||= []).length < 3 && ejemplo[mal].push([Math.round(p.x), Math.round(p.z), autos[n].k]); }
});
// fuera de su contorno (los taxis van en la calle y las automotoras de un punto no tienen contorno)
const lotes = JSON.parse(fs.readFileSync(path.join(trabajo, 'lotes_fin.json'))), pols = new Map();
const dentro = (Q, x, z) => { let si = false; for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) if ((Q[i][1] > z) !== (Q[j][1] > z) && x < ((Q[j][0] - Q[i][0]) * (z - Q[i][1])) / (Q[j][1] - Q[i][1]) + Q[i][0]) si = !si; return si; };
const borde = (Q, x, z) => { let m = Infinity; for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) { const ex = Q[i][0] - Q[j][0], ez = Q[i][1] - Q[j][1], t = Math.max(0, Math.min(1, ((x - Q[j][0]) * ex + (z - Q[j][1]) * ez) / (ex * ex + ez * ez || 1))); m = Math.min(m, Math.hypot(x - Q[j][0] - ex * t, z - Q[j][1] - ez * t)); } return m; };
for (const l of lotes) if (l.n) { const xs = l.p.map((q) => q[0]), zs = l.p.map((q) => q[1]); for (let i = Math.floor(Math.min(...xs) / 64); i <= Math.floor(Math.max(...xs) / 64); i++) for (let j = Math.floor(Math.min(...zs) / 64); j <= Math.floor(Math.max(...zs) / 64); j++) { let q = pols.get(clave(i, j)); if (!q) pols.set(clave(i, j), (q = [])); q.push(l); } }
let fuera = 0, sinContorno = 0;
autos.forEach((a) => {
  if (a.k === 7) return;
  const L = LARGO[a.k] / 2, W = ANCHO[a.k] / 2, pts = [[-L, -W], [L, -W], [L, W], [-L, W]].map(([u, v]) => [a.x + a.ax * u - a.az * v, a.z + a.az * u + a.ax * v]);
  const cerca = pols.get(clave(Math.floor(a.x / 64), Math.floor(a.z / 64))) || [], propio = cerca.filter((l) => dentro(l.p, a.x, a.z));
  if (!propio.length) { if (a.k === 4) { sinContorno++; return; } if (!cerca.some((l) => borde(l.p, a.x, a.z) < 0.5)) { fuera++; return; } return; }
  // un puesto dibujado en OSM manda sobre el contorno que lo rodea
  if (!propio.some((l) => l.clase === 'puesto' || pts.every(([x, z]) => dentro(l.p, x, z) || borde(l.p, x, z) <= 0.3))) fuera++;
});
console.log(JSON.stringify({ vehiculos: autos.length, montados, porQue: cuenta, ejemplos: ejemplo, fueraDeContorno: fuera, automotorasSinContorno: sinContorno }, null, 1));

// Lo que ya hay en el suelo alrededor de un punto, leído de los mismos datos que usa el juego. choca(rect) devuelve el
// nombre de lo que toca, o null. rect = [x, z, ux, uz, medio largo, medio ancho].
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { juego } from '../puentes/juego.mjs';

export const repo = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const imp = (f) => import(pathToFileURL(path.join(repo, 'src', f)).href);
const crudo = (f) => { const b = fs.readFileSync(path.join(repo, 'data', f)); return b[0] === 31 && b[1] === 139 ? zlib.gunzipSync(b) : b; };
const hay = (f) => fs.existsSync(path.join(repo, 'data', f));
const ab = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const dseg = (x, z, ax, az, bx, bz) => { const ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(x - ax - ex * t, z - az - ez * t); };

export async function cargar() {
  const avisar = console.error; console.error = () => {};
  const J = await juego(repo);
  console.error = avisar;
  const [C, E, M, P, Q, K] = await Promise.all(['canchas_datos.js', 'estacionamientos_datos.js', 'monumentos_datos.js', 'plazas_datos.js', 'equipamiento.js', 'campo.js'].map(imp));
  const JSONl = (f) => JSON.parse(fs.readFileSync(path.join(repo, 'data', f), 'utf8'));
  // caminos, calles y senderos: [ax, az, bx, bz, semiancho, clase]
  const vias = new Map(), CEL = 64;
  const via = (ax, az, bx, bz, hw, que) => {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 32)), v = [ax, az, bx, bz, hw, que], vistos = new Set();
    for (let s = 0; s <= n; s++) { const x = ax + ((bx - ax) * s) / n, z = az + ((bz - az) * s) / n; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) vistos.add((Math.floor(x / CEL) + i) * 65536 + Math.floor(z / CEL) + j); }
    for (const k of vistos) { let l = vias.get(k); if (!l) vias.set(k, (l = [])); l.push(v); }
  };
  // overlay.cells ya trae todo lo que se pinta como vía (calles, huellas, senderos) con su semiancho
  for (const c of J.props.streets.cells.values()) {
    const g = c.mesh.geometry, seg = g.attributes.iSeg.array, wc = g.attributes.iWC.array;
    for (let i = 0; i < g.instanceCount; i++) if (wc[i * 2 + 1] < 4.5) via(seg[i * 4], seg[i * 4 + 1], seg[i * 4 + 2], seg[i * 4 + 3], Math.max(0.6, wc[i * 2]), 'via');
  }
  for (const s of JSONl('senderos.json').items) { const p = s[s.length - 1]; for (let i = 2; i < p.length; i += 2) via(p[i - 2], p[i - 1], p[i], p[i + 1], 0.8, 'sendero'); }
  const zona = new Map();
  async function deZona(i, j) {
    const key = i + '_' + j; let z = zona.get(key); if (z) return z;
    const L = []; // [x, z, radio, qué]
    const r = await J.zona(key, { crudo: true, cierros: true });
    const casas = r.datos || [];
    for (let k = 0; k < casas.length; k += 5) { const med = casas[k + 3], v = casas[k + 4], q = -med, f = 1 + Math.floor(v) * 0.05, hx = med < 0 ? Math.floor(q / 1000) * 0.05 : 3.5 * med * f, hz = med < 0 ? (q - Math.floor(q / 1000) * 1000) * 0.05 : 2.7 * med * f; L.push([casas[k], casas[k + 1], Math.hypot(hx, hz), 'casa']); }
    const reja = r.rejas || [];
    for (let k = 0; k < reja.length; k += 5) L.push([reja[k], reja[k + 1], Math.abs(reja[k + 3]) / 2, 'cierro']);
    if (hay(`canchas/${key}.bin`)) for (const o of C.leer(ab(crudo(`canchas/${key}.bin`)), i, j)) L.push([o.x, o.z, Math.hypot(o.L || 3, o.W || 3) / 2, 'cancha']);
    if (hay(`estacionamientos/${key}.bin`)) for (const f of E.leer(ab(crudo(`estacionamientos/${key}.bin`)), i, j).filas) { const W = E.ANCHO[f.k]; for (let n = 0; n < f.n; n++) L.push([f.x - f.az * W * n, f.z + f.ax * W * n, E.LARGO[f.k] / 2, 'estacionamiento']); }
    if (hay(`monumentos/${key}.bin`)) for (const o of M.leer(ab(crudo(`monumentos/${key}.bin`)), i, j)) L.push([o.x, o.z, Math.hypot(...M.huella(o)), 'monumento']);
    if (hay(`plazas/${key}.bin`)) for (const o of P.leer(ab(crudo(`plazas/${key}.bin`)), i, j)) for (const c of o.cosas || []) L.push([c.x ?? c[1], c.z ?? c[2], 1, 'mueble de plaza']);
    if (hay(`equip/${key}.bin`)) for (const o of Q.leerZona(JSON.parse(crudo(`equip/${key}.bin`)), i, j).obj) L.push([o.x, o.z, o.R + 1, 'equipamiento']);
    if (hay(`campo/${key}.bin`)) for (const o of K.leerZona(JSON.parse(crudo(`campo/${key}.bin`)), i, j).obj) if (Number.isFinite(o.x)) L.push([o.x, o.z, o.k === 'A' ? 4 : 2, 'obra de campo']);
    for (const d of ['objetos_calle', 'vereda_viva']) if (hay(`${d}/${key}.bin`)) { const b = crudo(`${d}/${key}.bin`), v = new DataView(ab(b)); for (let k = 0, n = v.getUint32(4, true), o = 8; k < n; k++, o += 8) L.push([i * 4096 + v.getUint16(o, true) / 10, j * 4096 + v.getUint16(o + 2, true) / 10, 1, 'objeto de calle']); }
    zona.set(key, (z = L)); return z;
  }
  const cerros = Object.values(JSONl('cerros.json')).map((c) => c.caja);
  const aMano = (x, z) => cerros.some(([x0, z0, w, h]) => x > x0 && x < x0 + w && z > z0 && z < z0 + h) || !!J.urban?.dentro(x, z);
  async function choca([x, z, ux, uz, l, w]) {
    const puntos = [];
    for (let a = -1; a <= 1; a += 0.25) for (const b of [-1, 0, 1]) puntos.push([x + ux * l * a - uz * w * b, z + uz * l * a + ux * w * b]);
    for (const [px, pz] of puntos) for (const [ax, az, bx, bz, hw, que] of vias.get(Math.floor(px / CEL) * 65536 + Math.floor(pz / CEL)) || []) if (dseg(px, pz, ax, az, bx, bz) < hw) return que;
    const cosas = [];
    for (let i = Math.floor((x - 60) / 4096); i <= Math.floor((x + 60) / 4096); i++) for (let j = Math.floor((z - 60) / 4096); j <= Math.floor((z + 60) / 4096); j++) { const l = await deZona(i, j); for (const c of l) cosas.push(c); }
    for (const [cx, cz, r, que] of cosas) if (puntos.some(([px, pz]) => Math.hypot(px - cx, pz - cz) < r)) return que;
    return null;
  }
  return { J, choca, aMano };
}

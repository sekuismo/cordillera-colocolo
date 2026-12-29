// Elige los lugares con foto y guarda su clasificación:  node tools/parecido/lugares.mjs [--por-comuna 7] [--salida lugares.json]
// Pide a Mapillary las fotos cercanas a los puntos de cada comuna (comunas.json) y se queda con la mejor de cada punto. No baja las fotos.
// El token va en el encabezado: lo agrega la red del entorno, o MAPILLARY_TOKEN si está puesto. Nunca se escribe en un archivo.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { aTexto, NADA } from './comun.mjs';
import { celdasDe, rumboDe } from './foto.mjs';

// El fetch de Node solo pasa por el proxy del entorno si se le pide al arrancar.
if (process.env.HTTPS_PROXY && !process.env.NODE_USE_ENV_PROXY) process.exit(spawnSync(process.execPath, process.argv.slice(1), { stdio: 'inherit', env: { ...process.env, NODE_USE_ENV_PROXY: '1' } }).status ?? 1);

const aqui = import.meta.dirname, op = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const POR = +op('por-comuna', 7), SALIDA = op('salida', path.join(aqui, 'lugares.json')), DESDE = op('desde', '2018-01-01'), RADIO = 350;
const M = JSON.parse(fs.readFileSync(path.join(aqui, '../../data/manifest.json'), 'utf8')), comunas = JSON.parse(fs.readFileSync(path.join(aqui, 'comunas.json'), 'utf8'));
const aLon = (x) => M.core.west + x / M.mPerDegLon, aLat = (z) => M.core.north - z / M.mPerDegLat;
const CAMPOS = 'id,computed_geometry,computed_rotation,camera_type,camera_parameters,width,height,captured_at,creator';
let pedidos = 0;
async function pide(ruta) {
  for (let i = 0; ; i++) {
    pedidos++;
    const r = await fetch('https://graph.mapillary.com/' + ruta, { headers: { Authorization: 'OAuth ' + (process.env.MAPILLARY_TOKEN || 'red') }, signal: AbortSignal.timeout(30000) }).catch((e) => ({ ok: false, status: 0, text: async () => e.message }));
    if (r.ok) return r.json();
    const t = (await r.text()).slice(0, 200);
    if (/access token/i.test(t)) throw new Error('Mapillary no aceptó el token: ' + t);
    if (i === 2) throw new Error(`HTTP ${r.status}: ${t}`);
    await new Promise((ok) => setTimeout(ok, 1500 * 2 ** i));
  }
}
const lugares = [], faltan = {};
async function punto(comuna, x, z) {
  const e = RADIO / M.mPerDegLon, n = RADIO / M.mPerDegLat, lon = aLon(x), lat = aLat(z);
  const { data } = await pide(`images?fields=${CAMPOS}&bbox=${[lon - e, lat - n, lon + e, lat + n].map((v) => v.toFixed(6))}&start_captured_at=${DESDE}T00:00:00Z&limit=200`);
  const cerca = (m) => Math.hypot((m.computed_geometry.coordinates[0] - lon) * M.mPerDegLon, (m.computed_geometry.coordinates[1] - lat) * M.mPerDegLat);
  const sirven = data.filter((m) => m.computed_geometry && m.computed_rotation && ['perspective', 'spherical', 'equirectangular', 'fisheye'].includes(m.camera_type));
  sirven.sort((a, b) => cerca(a) - cerca(b) || (a.id < b.id ? -1 : 1));
  for (const m of sirven.slice(0, 4)) {
    const det = (await pide(`${m.id}/detections?fields=value,geometry`)).data || [], rumbo = Math.round(rumboDe(m) * 10) / 10, celdas = celdasDe(m, det, rumbo);
    const visto = celdas.filter((c) => c !== NADA).length / celdas.length; if (visto < 0.5) continue; // muy tapada o sin detecciones
    const [lo, la] = m.computed_geometry.coordinates;
    return { id: m.id, comuna, x: Math.round((lo - M.core.west) * M.mPerDegLon * 10) / 10, z: Math.round((M.core.north - la) * M.mPerDegLat * 10) / 10, rumbo, fecha: new Date(m.captured_at).toISOString().slice(0, 10), autor: m.creator?.username || '', foto: aTexto(celdas) };
  }
  return null;
}
const cola = Object.entries(comunas).flatMap(([c, p]) => { const L = []; for (let i = 0; i < p.length && L.length < POR; i += 2) L.push([c, p[i], p[i + 1]]); return L; });
const total = cola.length;
let fatal = null;
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let q; !fatal && (q = cola.shift());) try { const l = await punto(...q); if (l && !lugares.some((o) => o.id === l.id)) lugares.push(l); else faltan[q[0]] = (faltan[q[0]] || 0) + 1; }
  catch (e) { if (/token/.test(e.message)) fatal = e; else { console.error(q[0], e.message); faltan[q[0]] = (faltan[q[0]] || 0) + 1; } }
}));
if (fatal) { console.error(fatal.message); process.exit(1); }
lugares.sort((a, b) => a.comuna.localeCompare(b.comuna, 'es') || (a.id < b.id ? -1 : 1));
fs.writeFileSync(SALIDA, '[\n' + lugares.map((l) => JSON.stringify(l)).join(',\n') + '\n]\n');
console.log(`${lugares.length} de ${total} puntos con foto útil, ${pedidos} pedidos. Sin foto útil:`, Object.entries(faltan).map(([c, n]) => `${c} ${n}`).join(', ') || 'ninguno');

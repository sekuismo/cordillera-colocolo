// Elige al azar (con semilla) lugares y, para cada uno, un punto de la calle desde donde se vea: {id, x, z, yaw} y la cámara.
//   node tools/lugares/vistas.mjs <repo> casas cuantos semilla [clases, ej. bbbbbbttttww] > vistas.json
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { montar } from '../huella/arnes.mjs';
import { casaDe, enCasa } from './geom.mjs';

const [repo, huella] = process.argv.slice(2, 4).map((p) => path.resolve(p)), N = +process.argv[4] || 12, clases = process.argv[6] || '';
let s = +process.argv[5] || 11;
const azar = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
const J = await montar({ repo }), { props } = J, calles = props.streets;
const { leerZona } = await import(path.join(repo, 'src/servicentros.js'));
const dir = path.join(repo, 'data/servicentros'), obj = [];
for (const k of JSON.parse(fs.readFileSync(path.join(dir, 'index.json')))) {
  const [i, j] = k.split('_').map(Number); obj.push(...leerZona(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir, k + '.bin')))), i, j).obj);
}
const casas = new Map();
const leeCasas = (k) => {
  let l = casas.get(k); if (l) return l;
  casas.set(k, (l = [])); const f = path.join(huella, k + '.casas.f64');
  if (fs.existsSync(f)) { const d = fs.readFileSync(f), c = new Float64Array(d.buffer, d.byteOffset, d.length / 8); for (let i = 0; i < c.length; i += 5) { const h = casaDe(c, i); if (h) l.push(h); } }
  return l;
};
const centroDe = (o) => {
  const P = o.k === 'w' ? [[o.x, o.z]] : o.k === 't' ? o.P : o.T[0] || [[o.t.x, o.t.z]];
  return [P.reduce((a, q) => a + q[0], 0) / P.length, P.reduce((a, q) => a + q[1], 0) / P.length];
};
function vista(o) {
  const [cx, cz] = centroDe(o), H = leeCasas(Math.floor(cx / 4096) + '_' + Math.floor(cz / 4096)).filter((h) => Math.hypot(h.x - cx, h.z - cz) < 90);
  const ideal = o.k === 'w' ? Math.max(35, o.h * 2) : o.k === 'b' ? 30 : 18;
  let mejor = null;
  for (let a = 0; a < 48; a++) for (let d = 10; d <= ideal + 40; d += 3) {
    const x = cx + d * Math.cos(a * 0.1309), z = cz + d * Math.sin(a * 0.1309);
    if (!calles.pisa(x, z, 1.5)) continue; // en la calzada o en la vereda
    let tapa = 0; for (let t = 1; t < d - 6; t += 1.5) { const px = x + ((cx - x) * t) / d, pz = z + ((cz - z) * t) / d; if (H.some((h) => enCasa(h, px, pz, 0.3))) tapa++; }
    const nota = tapa * 100 + Math.abs(d - ideal);
    if (!mejor || nota < mejor.nota) mejor = { nota, x, z, d, tapa };
  }
  if (!mejor) return null;
  return { id: `${o.k}@${Math.round(cx)},${Math.round(cz)}`, x: +mejor.x.toFixed(1), z: +mejor.z.toFixed(1), yaw: +Math.atan2(cx - mejor.x, cz - mejor.z).toFixed(3), cx, cz, h: o.k === 'w' ? o.h : o.h || 4, k: o.k, tapa: mejor.tapa };
}
const out = [], bolsas = {};
for (const o of obj) (bolsas[o.k] ||= []).push(o);
const todo = [...obj];
let sinCalle = 0;
for (let i = 0; out.length < N && todo.length; i++) {
  const l = clases ? bolsas[clases[out.length]] : todo, k = Math.floor(azar() * l.length), o = l.splice(k, 1)[0];
  const v = vista(o); if (v) out.push(v); else sinCalle++;
}
process.stdout.write(JSON.stringify(out));
console.error('elegidos', out.length, 'descartados por no tener calle a la vista', sinCalle);
process.exit(0);

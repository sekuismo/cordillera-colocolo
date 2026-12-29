// Criterio 3 y 4: ningún muro ni reja nueva sobre la calzada, ningún edificio nuevo montado sobre otro ni sobre uno que queda.
//   node tools/lugares/revisa_equip.mjs . casas      (casas: el volcado de la huella dorada)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import zlib from 'node:zlib';
import { montar } from '../huella/arnes.mjs';
import { area, centro, dentro, muestras, casaDe } from './geom.mjs';

const [repo, huella] = process.argv.slice(2).map((p) => path.resolve(p));
const J = await montar({ repo }), calles = J.props.streets;
const { leerZona } = await import(pathToFileURL(path.join(repo, 'src/equipamiento.js')).href);
const dir = path.join(repo, 'data/equip'), obj = [], tapadas = new Set(), casas = new Map();
const REJ = 48, en = (m, x, z) => m.get(Math.floor(x / REJ) * 65536 + Math.floor(z / REJ)) || [];
const mete = (m, o, p) => { const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]); for (let i = Math.floor(Math.min(...xs) / REJ); i <= Math.floor(Math.max(...xs) / REJ); i++) for (let j = Math.floor(Math.min(...zs) / REJ); j <= Math.floor(Math.max(...zs) / REJ); j++) { const k = i * 65536 + j; let l = m.get(k); if (!l) m.set(k, (l = [])); l.push(o); } };
for (const k of JSON.parse(fs.readFileSync(path.join(dir, 'index.json')))) {
  const [i, j] = k.split('_').map(Number), z = leerZona(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir, k + '.bin')))), i, j);
  obj.push(...z.obj); for (const t of z.tapadas) tapadas.add(t);
}
for (const f of fs.readdirSync(huella).filter((f) => f.endsWith('.casas.f64'))) {
  const b = fs.readFileSync(path.join(huella, f)), c = new Float64Array(b.buffer, b.byteOffset, b.length / 8);
  for (let i = 0; i < c.length; i += 5) { const h = casaDe(c, i); if (h && !tapadas.has(Math.round(h.x * 16) * 1e7 + Math.round(h.z * 16))) mete(casas, h, h.p); }
}
const nuevos = new Map(); for (const o of obj) mete(nuevos, o, o.P);
let muroCalle = 0, rejaCalle = 0, sobreNuevo = 0, sobreCasa = 0, sobreTorre = 0, metros = 0, mreja = 0;
const sobre = (a, b, f) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 0.5)); for (let k = 0; k <= n; k++) f(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n); return L; };
const ejemplos = [];
for (const o of obj) {
  let en1 = 0; for (let i = 0; i < o.P.length; i++) metros += sobre(o.P[i], o.P[(i + 1) % o.P.length], (x, z) => { if (calles.pisa(x, z, 0)) en1++; });
  if (en1) { muroCalle++; ejemplos.push(['muro en calzada', Math.round(o.x), Math.round(o.z), en1]); }
  for (const s of o.reja || []) { let n = 0; mreja += sobre([s[0], s[1]], [s[2], s[3]], (x, z) => { if (calles.pisa(x, z, 0)) n++; }); if (n) { rejaCalle++; ejemplos.push(['reja en calzada', Math.round(s[0]), Math.round(s[1]), n]); } }
  const m = muestras(o.P, 0.5);
  let choca = 0; const vecinos = new Set();
  for (const [x, z] of m) { for (const q of en(nuevos, x, z)) if (q !== o && dentro(q.P, x, z)) { choca++; break; } for (const h of en(casas, x, z)) vecinos.add(h); }
  if (choca * 0.25 > 3) { sobreNuevo++; ejemplos.push(['sobre otro nuevo', Math.round(o.x), Math.round(o.z), choca * 0.25]); }
  for (const h of vecinos) {
    let d = 0, n = 0; for (let a = -0.9; a <= 0.91; a += 0.2) for (let b = -0.9; b <= 0.91; b += 0.2, n++) { const lx = a * h.hl, lz = b * h.ha; if (dentro(o.P, h.x + h.co * lx + h.si * lz, h.z - h.si * lx + h.co * lz)) d++; }
    if (d / n > 0.2) { sobreCasa++; ejemplos.push(['sobre casa', Math.round(o.x), Math.round(o.z), +(d / n).toFixed(2)]); }
  }
  if (m.filter(([x, z]) => J.city.solidos.techo(x, z, 1e5) > -1e9).length > m.length * 0.25) sobreTorre++;
}
console.log(JSON.stringify({ edificios: obj.length, metrosDeMuro: Math.round(metros), metrosDeReja: Math.round(mreja), conMuroEnCalzada: muroCalle, rejasEnCalzada: rejaCalle, montadosSobreOtroNuevo: sobreNuevo, sobreCasaQueQueda: sobreCasa, sobreTorre }, null, 1));
console.log(ejemplos.slice(0, 12).join('\n'));
process.exit(0);

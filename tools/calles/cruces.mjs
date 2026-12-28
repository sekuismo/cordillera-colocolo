// Pasos de cebra y cruces con semáforo de OSM (ODbL) sobre las calles del juego: node cruces.mjs <repo> <cruces_osm.json> <salida.bin>
//   cruces_osm.json sale de cruces_osm.py. Cada cruce se lleva al eje de su calle y toma su ancho y su rumbo.
// Salida: 12 bytes por cruce, ordenados por celda de 2 km: x y z en decímetros (int32), rumbo × 10.000 (int16), semiancho en decímetros y tipo (1 semáforo; 2 un sentido a favor; 4 en contra).
import fs from 'node:fs'; import { montar } from '../huella/arnes.mjs';
const [repo, entra, sale] = process.argv.slice(2), J = await montar({ repo }), S = J.props.streets, C = JSON.parse(fs.readFileSync(entra)), R = [], n = {};
const suma = (k) => (n[k] = (n[k] || 0) + 1), cerca = new Map();
for (const c of C) {
  if (c.que !== 'crossing' || c.cruce === 'unmarked' || c.marca === 'no' || c.marca === 'surface') { suma('no es paso pintado'); continue; }
  const sem = (c.cruce || '').startsWith('traffic_signals'), cebra = !sem && (['zebra', 'yes', 'ladder', 'lines'].includes(c.marca) || ['zebra', 'marked', 'uncontrolled'].includes(c.cruce));
  if (!sem && !cebra) { suma('sin dato de pintura'); continue; }
  const s = S.nearest(c.x, c.z, 9); if (!s) { suma('sin calle en el juego'); continue; }
  const giro = s.tx * c.tx + s.tz * c.tz; if (Math.abs(giro) < 0.9) { suma('otra dirección'); continue; }
  if (s.hw < 2 || s.d > s.hw) { suma('lejos del eje'); continue; }
  const x = c.x - s.px, z = c.z - s.pz, tx = giro < 0 ? -s.tx : s.tx, tz = giro < 0 ? -s.tz : s.tz, k = Math.round(x / 8) + ',' + Math.round(z / 8);
  let rep = false; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const o of cerca.get(Math.round(x / 8) + a + ',' + (Math.round(z / 8) + b)) || []) if (Math.hypot(o.x - x, o.z - z) < 5 && Math.abs(o.tx * tx + o.tz * tz) > 0.8) rep = true;
  if (rep) { suma('repetido'); continue; }
  // el pavimento del juego: sobre tierra no se pinta
  const L = S.tramos(x, z, 1.5), t = L.find((q) => Math.abs(q.tx * tx + q.tz * tz) > 0.95); if (process.env.VER && R.length < 2) console.log(t);
  const o = { x, z, tx, tz, hw: s.hw, tipo: (sem ? 1 : 0) + (c.ow === 'yes' ? 2 : c.ow === '-1' ? 4 : 0) }; if (!cerca.has(k)) cerca.set(k, []); cerca.get(k).push(o); R.push(o); suma(sem ? 'semáforo' : 'cebra');
}
R.sort((a, b) => Math.floor(a.x / 2048) - Math.floor(b.x / 2048) || Math.floor(a.z / 2048) - Math.floor(b.z / 2048) || a.x - b.x);
const B = Buffer.alloc(R.length * 12); R.forEach((o, i) => { B.writeInt32LE(Math.round(o.x * 10), i * 12); B.writeInt32LE(Math.round(o.z * 10), i * 12 + 4); B.writeInt16LE(Math.round(Math.atan2(o.tz, o.tx) * 10000), i * 12 + 8); B.writeUInt8(Math.min(255, Math.round(o.hw * 10)), i * 12 + 10); B.writeUInt8(o.tipo, i * 12 + 11); });
fs.writeFileSync(sale, B); console.log(R.length, 'cruces', B.length, 'bytes', n);

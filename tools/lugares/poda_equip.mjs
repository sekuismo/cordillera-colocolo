// Saca de data/equip/ los colegios y jardines que se habían puesto sobre una casa del juego por no tener contorno en
// OpenStreetMap, y devuelve esa casa: comparados con su foto, la casa con su letrero se parecía más. Quedan los de 400 m² o más.
// node tools/lugares/poda_equip.mjs [carpeta de datos] [--mide]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
const mide = process.argv.includes('--mide'), dir = process.argv.slice(2).find((a) => !a.startsWith('--')) || path.join(path.dirname(fileURLToPath(import.meta.url)), '../../data/equip');
const TOPE = 400, n = { salen: 0, quedan: 0, casas: 0 };
const dentro = (p, x, z) => { let d = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) d = !d; return d; };
const lejos = (p, x, z) => { if (dentro(p, x, z)) return 0; let m = 1e9; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [ax, az] = p[j], dx = p[i][0] - ax, dz = p[i][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return m; };
// los contornos que sí son de OpenStreetMap, por su centro
const osm = new Set(), aqui = path.dirname(fileURLToPath(import.meta.url));
const caja = (p) => { const xs = p.map((a) => a[0]), zs = p.map((a) => a[1]); return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2]; };
for (const l of Object.values(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(aqui, 'equipamiento.json.gz')))))) for (const e of Array.isArray(l) ? l : []) for (const b of [...(e.e ? [e] : []), ...(e.b || [])]) { if (!b.p?.length) continue; const [x, z] = caja(b.p); for (const a of [-1, 0, 1]) for (const d of [-1, 0, 1]) osm.add((Math.round(x * 2) + a) + ',' + (Math.round(z * 2) + d)); }
const area = (p) => { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return Math.abs(s / 2); };
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.bin'))) {
  const j = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir, f))));
  const planta = j.o.map((o) => { const p = []; let x = 0, z = 0; for (let i = 0; i < o[5].length; i += 2) { x += o[5][i]; z += o[5][i + 1]; p.push([x / 10, z / 10]); } return p; });
  let q = []; { let ux = 0; for (let i = 0; i < j.q.length; i += 2) { ux += j.q[i]; q.push([ux, j.q[i + 1]]); } }
  const fuera = new Set();
  const [zx, zz] = f.slice(0, -4).split('_').map((v) => +v * 4096);
  j.o.forEach((o, i) => {
    const p = planta[i]; if (o[0] >> 4 !== 0 || p.length !== 4 || !(o[3] & 1)) return;
    const [bx, bz] = caja(p); if (osm.has(Math.round((bx + zx) * 2) + ',' + Math.round((bz + zz) * 2))) return;
    const cx = p.reduce((s, a) => s + a[0], 0) / 4, cz = p.reduce((s, a) => s + a[1], 0) / 4;
    const casa = q.some(([a, b]) => Math.hypot(a / 16 - cx, b / 16 - cz) < 0.2), recta = Math.abs(Math.hypot(p[0][0] - p[2][0], p[0][1] - p[2][1]) - Math.hypot(p[1][0] - p[3][0], p[1][1] - p[3][1])) < 0.4;
    if (!casa || !recta) return;
    if (area(p) >= TOPE) { n.quedan++; return; }
    fuera.add(i); n.salen++;
  });
  if (!fuera.size) continue;
  const quedan = planta.filter((_, i) => !fuera.has(i)), salen = planta.filter((_, i) => fuera.has(i)), antes = q.length;
  // vuelve la casa que estaba ahí y las que solo este edificio tapaba
  q = q.filter(([a, b]) => { const x = a / 16, z = b / 16; const suya = salen.some((p) => Math.hypot((p[0][0] + p[2][0]) / 2 - x, (p[0][1] + p[2][1]) / 2 - z) < 0.2); if (suya) return quedan.some((p) => lejos(p, x, z) < 0.5); return !salen.some((p) => lejos(p, x, z) < 8) || quedan.some((p) => lejos(p, x, z) < 8); });
  n.casas += antes - q.length;
  const o = j.o.filter((_, i) => !fuera.has(i)), plano = []; let ua = 0; for (const [a, b] of q) { plano.push(a - ua, b); ua = a; }
  if (!mide) fs.writeFileSync(path.join(dir, f), zlib.gzipSync(JSON.stringify({ o, q: plano }), { level: 9 }));
}
console.log(`colegios que salen: ${n.salen}; sobre casa de ${TOPE} m² o más, quedan: ${n.quedan}; casas que vuelven: ${n.casas}`);

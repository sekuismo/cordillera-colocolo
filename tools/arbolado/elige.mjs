// Elige, para cada comuna, un tramo de calle con árboles y desde dónde mirarlo (datos reales, sin navegador).
//   node tools/arbolado/elige.mjs   → escribe tools/arbolado/calles.json
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { montar } from '../huella/arnes.mjs';
const repo = fileURLToPath(new URL('../..', import.meta.url));
const J = await montar({ repo });
const C = [['providencia', -33.4310, -70.6130], ['nunoa', -33.4560, -70.5990], ['santiago', -33.4520, -70.6620], ['lascondes', -33.4150, -70.5750], ['vitacura', -33.3920, -70.5820], ['lareina', -33.4450, -70.5500], ['penalolen', -33.4850, -70.5450], ['laflorida', -33.5220, -70.5860], ['puentealto', -33.6000, -70.5750], ['sanmiguel', -33.4970, -70.6520],
  ['maipu', -33.5100, -70.7600], ['pudahuel', -33.4420, -70.7450], ['quilicura', -33.3620, -70.7300], ['recoleta', -33.4070, -70.6420], ['independencia', -33.4180, -70.6660], ['estacioncentral', -33.4620, -70.6950], ['lacisterna', -33.5300, -70.6620], ['sanbernardo', -33.5920, -70.7000]];
const out = [];
for (const [n, lat, lon] of C) {
  const X = (lon - J.manifest.core.west) * J.manifest.mPerDegLon, Z = (J.manifest.core.north - lat) * J.manifest.mPerDegLat;
  const r = await J.zona(`${Math.floor(X / 4096)}_${Math.floor(Z / 4096)}`, { crudo: true }), p = r.plantas?.arbol || [], S = J.props.streets, T = [];
  for (let i = 0; i < p.length; i += 5) if (Math.hypot(p[i] - X, p[i + 1] - Z) < 500) T.push([p[i], p[i + 1]]);
  let mejor = null;
  for (const [x, z] of T) {
    const st = S.nearest(x, z, 16); if (!st || st.hw < 3 || st.hw > 9 || st.d > st.hw + 5) continue;
    const cx = x - st.nx * st.d, cz = z - st.nz * st.d, tx = st.tx, tz = st.tz, nx = st.nx, nz = st.nz, hw = st.hw;
    for (const s of [1, -1]) { // árboles en los 60 m de adelante, a los dos lados de esa calle, y que la calle siga
      const fin = S.nearest(cx + s * tx * 40, cz + s * tz * 40, 8); if (!fin || fin.d > 3) continue;
      let c = 0; for (const [a, b] of T) { const u = ((a - cx) * tx + (b - cz) * tz) * s, v = Math.abs((a - cx) * tz - (b - cz) * tx); if (u > 6 && u < 60 && v < hw + 7) c++; }
      if (!mejor || c > mejor.c) mejor = { c, x: cx + nx * hw * 0.35, z: cz + nz * hw * 0.35, g: (Math.atan2(s * tx, -s * tz) * 180) / Math.PI };
    }
  }
  if (!mejor) { console.log(n, 'sin calle', T.length); continue; }
  out.push({ n, x: +mejor.x.toFixed(1), z: +mejor.z.toFixed(1), g: Math.round((mejor.g + 360) % 360) });
  console.log(n, mejor.c, JSON.stringify(out.at(-1)));
}
fs.writeFileSync(new URL('calles.json', import.meta.url), '[\n' + out.map((o) => JSON.stringify(o)).join(',\n') + '\n]\n');

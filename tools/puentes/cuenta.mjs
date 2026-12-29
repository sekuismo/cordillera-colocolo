// Cuántas casas, árboles y paños de cierro dejan de dibujarse porque un paso sobre nivel los atraviesa (props.cortado, main.js),
// en todas las zonas con un puente elevado cerca. También cuenta los conjuntos y torres cortados.
//   node tools/puentes/cuenta.mjs
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { juego } from './juego.mjs';

const J = await juego(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'));
const { infra, props, zones, manifest } = J;
for (const [k, f] of infra.features) infra._build(k, f);
const S = props.zoneSize, zonas = new Set();
for (const b of infra.bridges) if (b.elev) for (const q of b.st) for (const [dx, dz] of [[-40, -40], [40, -40], [-40, 40], [40, 40]]) zonas.add(Math.floor((q.x + dx) / S) + '_' + Math.floor((q.z + dz) / S));
const n = { zonas: 0, casas: 0, arboles: 0, cierros: 0 }, total = { casas: 0, arboles: 0, cierros: 0 };
for (const key of zonas) {
  let z; try { z = await J.zona(key, { cierros: true, crudo: true }); } catch { continue; }
  if (z.error) continue;
  n.zonas++;
  const mira = (p, ti, que) => { if (!p) return; for (let i = 0; i < p.length; i += 5) { total[que]++; if (props.cortado(ti, p[i], p[i + 1], p[i + 2], p[i + 3], p[i + 4])) n[que]++; } };
  mira(z.datos, 5, 'casas'); mira(z.rejas, 8, 'cierros');
  for (const [nombre, ti] of [['arbol', 3], ['alto', 6], ['palma', 9]]) mira(z.plantas?.[nombre], ti, 'arboles');
}
// villas y torres: no se quitan, solo se cuentan
const rect = (x, z, L, W, a, alto) => infra.cortaRect(x, z, a, L / 2, W / 2, alto);
let torres = 0; for (const [x, z, L, W, a] of J.data.skyline || []) if (rect(x, z, L, W, a, 6)) torres++;
console.log(JSON.stringify({ ...n, de: total, torres_cortadas: torres }));

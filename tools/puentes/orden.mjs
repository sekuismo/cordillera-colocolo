// ¿El resultado depende del orden en que se calculan los puentes? Calcula todos en tres órdenes (derecho, al revés y
// salteado), cada uno en un proceso nuevo, y compara perfiles y pilares.
//   node tools/puentes/orden.mjs
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sha } from '../huella/arnes.mjs';
import { juego } from './juego.mjs';

const orden = process.argv[2];
if (orden === undefined) {
  const yo = fileURLToPath(import.meta.url), h = [0, 1, 2].map((i) => execFileSync(process.execPath, [yo, String(i)], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim().split('\n'));
  let mal = 0;
  for (let i = 0; i < h[0].length; i++) if (h[0][i] !== h[1][i] || h[0][i] !== h[2][i]) { mal++; if (mal < 12) console.log('distinto:', h[0][i], '|', h[1][i], '|', h[2][i]); }
  console.log(mal ? `DEPENDE DEL ORDEN: ${mal} puentes distintos` : `igual en los tres órdenes (${h[0].length} puentes)`);
  process.exit(mal ? 1 : 0);
}
const { infra } = await juego(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'));
const B = infra.bridges.slice();
if (orden === '1') B.reverse();
if (orden === '2') B.sort((a, b) => ((a.id * 7919) % 2233) - ((b.id * 7919) % 2233));
for (const b of B) infra._profile(b);
for (const b of infra.bridges) console.log(b.id, sha(b.st.map((e) => [e.x, e.z, e.y].map((v) => v.toFixed(3)))), sha((b.elev ? b.elev.pilas : []).map((k) => [k.x, k.z, k.top].map((v) => v.toFixed(3)))));
